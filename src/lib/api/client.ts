import { env } from '@/lib/env';
import { tokenStore } from '@/lib/auth/token-store';
import { ApiError } from './api-error';
import { isEnvelope, type ApiEnvelope } from './envelope';

/** Sent on refresh and logout so a cross-site form cannot call them (API design 6.1). */
export const CONSOLE_CSRF_HEADER = { 'X-Requested-With': 'bravynix-console' } as const;

const TIMEOUT_MS = 15_000;

/** Serialises refreshes across tabs: the refresh cookie is single use (API design 6.3). */
const REFRESH_LOCK = 'bravynix-console-refresh';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | readonly (string | number)[] | undefined | null>;
  headers?: Record<string, string>;
  /** For the 7 operations that need one (API design 14). Reuse it on retry. */
  idempotencyKey?: string;
  /**
   * Skip the access token, e.g. for the OTP and MFA calls. An anonymous call
   * never refreshes or ends the session: its 401s belong to the sign-in flow.
   */
  anonymous?: boolean;
  signal?: AbortSignal;
  /**
   * How the browser may use its HTTP cache. A list the console is managing (the masters with `includeHidden`) uses
   * `no-cache`, so the browser revalidates it and the screen never shows a change late (API design 10.4g).
   */
  cache?: RequestCache;
}

type Fetch = typeof fetch;

/** `ok: false` when the API refused the refresh: the session is over (API design 8.2). */
export type RefreshResult = { ok: true } | { ok: false; error: ApiError };

/**
 * Whether a failed refresh means the session is over. Only an answer that
 * might change on a later try keeps it: no answer at all, a timeout, a 5xx,
 * or 429 (API design 8.2). Every other 4xx, such as 400, 401 or 403, ends it,
 * so the operator is never held on "Can't reach the server" by a refusal.
 */
export function refreshRefused(error: ApiError): boolean {
  return error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;
}

export interface ApiClientConfig {
  baseUrl: string;
  fetch?: Fetch;
  language?: () => string;
  /** Called when the session cannot be recovered; the app shows "Session ended". */
  onSessionEnded?: (error: ApiError) => void;
}

function buildUrl(baseUrl: string, path: string, query?: RequestOptions['query']): string {
  const url = new URL(`${baseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    // Repeated values mean OR: status=1&status=2 (API design 13.1).
    for (const item of Array.isArray(value) ? value : [value]) {
      url.searchParams.append(key, String(item));
    }
  }
  return url.toString();
}

function toApiError(response: Response, body: unknown): ApiError {
  const retryAfter = Number(response.headers.get('Retry-After'));
  if (isEnvelope(body)) {
    const { code, message, errors, requestId, data } = body;
    // Error details such as `attemptsLeft` or `reason` come in `data` (API design 8).
    const details =
      typeof data === 'object' && data !== null && !Array.isArray(data)
        ? (data as Record<string, unknown>)
        : {};
    return new ApiError(
      response.status,
      code,
      message,
      requestId,
      errors ?? [],
      details,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
    );
  }
  return new ApiError(
    response.status,
    response.status >= 500 ? 'INTERNAL_ERROR' : 'UNEXPECTED_RESPONSE',
    'Something went wrong',
    response.headers.get('X-Request-Id'),
  );
}

/** Runs `task` while holding a lock shared by every tab, where the browser has Web Locks (API design 6.3). */
async function withTabLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? await locks.request(REFRESH_LOCK, task) : task();
}

/**
 * The one way the console calls the API. It unwraps the envelope, turns
 * errors into `ApiError`, and on 401 TOKEN_EXPIRED refreshes the access
 * token once and repeats the call (API design 8.2).
 */
export class ApiClient {
  private refreshing: Promise<RefreshResult> | null = null;
  private readonly fetchImpl: Fetch;
  private onSessionEnded: ((error: ApiError) => void) | undefined;

  constructor(private readonly config: ApiClientConfig) {
    this.fetchImpl = config.fetch ?? ((...args) => fetch(...args));
    this.onSessionEnded = config.onSessionEnded;
  }

  setSessionEndedHandler(handler: ((error: ApiError) => void) | undefined): void {
    this.onSessionEnded = handler;
  }

  request<T>(path: string, options: RequestOptions = {}): Promise<ApiEnvelope<T>> {
    return this.withSession(options, () => this.send<T>(path, options));
  }

  /** For the calls that answer with a file instead of the envelope; a refusal still comes in one. */
  file(path: string, options: RequestOptions = {}): Promise<Blob> {
    return this.withSession(options, () => this.receive(path, options));
  }

  /** Makes a call, refreshing an expired access token once and making it again. */
  private async withSession<R>(options: RequestOptions, call: () => Promise<R>): Promise<R> {
    const usedToken = tokenStore.get();
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof ApiError) || options.anonymous) throw error;
      if (error.status === 401 && error.code === 'TOKEN_EXPIRED') {
        const current = tokenStore.get();
        // Signed out while this call was in flight: there is no session to
        // refresh, and ending it again would replace "signed out" with
        // "session ended" (API design 6.4).
        if (current === null) throw error;
        // Another call may have refreshed while this one was in flight.
        if (current === usedToken) {
          const result = await this.refresh();
          if (!result.ok) this.endSession(result.error);
        }
        return this.retry(call);
      }
      if (error.isSessionEnded) this.endSession(error);
      throw error;
    }
  }

  /** Data only, for the common case. */
  async data<T>(path: string, options?: RequestOptions): Promise<T> {
    return (await this.request<T>(path, options)).data as T;
  }

  /**
   * Exchanges the HttpOnly refresh cookie for a new access token. Resolves
   * `ok: false` with the API's refusal when the session is over (see
   * `refreshRefused`). A network failure, timeout, 5xx or 429 rejects with
   * that `ApiError` and ends nothing: the cookie may still be good (API
   * design 8.2).
   *
   * Calls in this tab share one request, and tabs take turns through a Web
   * Lock, because a refresh token is single use and a second use ends the
   * session (API design 6.3). A tab that waited sends the cookie the first
   * tab's answer has just set.
   */
  refresh(): Promise<RefreshResult> {
    this.refreshing ??= withTabLock(() => this.doRefresh()).finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<RefreshResult> {
    try {
      const envelope = await this.send<{ accessToken: string }>('auth/refresh', {
        method: 'POST',
        anonymous: true,
        headers: CONSOLE_CSRF_HEADER,
      });
      const token = envelope.data?.accessToken;
      if (!token) throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      tokenStore.set(token);
      return { ok: true };
    } catch (error) {
      if (!(error instanceof ApiError) || !refreshRefused(error)) throw error;
      tokenStore.clear();
      return { ok: false, error };
    }
  }

  /** The repeat after a refresh: any 401 now is final, and so is the session (API design 8.2). */
  private async retry<R>(call: () => Promise<R>): Promise<R> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) this.endSession(error);
      throw error;
    }
  }

  private endSession(error: ApiError): never {
    tokenStore.clear();
    this.onSessionEnded?.(error);
    throw error;
  }

  private async send<T>(path: string, options: RequestOptions): Promise<ApiEnvelope<T>> {
    const response = await this.exchange(path, options, 'application/json');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) throw toApiError(response, body);
    if (!isEnvelope(body)) throw toApiError(response, body);
    return body as ApiEnvelope<T>;
  }

  private async receive(path: string, options: RequestOptions): Promise<Blob> {
    const response = await this.exchange(path, options, '*/*');
    if (!response.ok) throw toApiError(response, await response.json().catch(() => null));
    try {
      return await response.blob();
    } catch (error) {
      // The connection was lost part of the way.
      throw ApiError.network(error);
    }
  }

  /** One request and its answer, whatever the answer says. */
  private async exchange(path: string, options: RequestOptions, accept: string): Promise<Response> {
    const headers: Record<string, string> = {
      Accept: accept,
      'Accept-Language': this.config.language?.() ?? 'en',
      'X-Request-Id': crypto.randomUUID(),
      ...options.headers,
    };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    const token = tokenStore.get();
    if (token && !options.anonymous) headers.Authorization = `Bearer ${token}`;

    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

    try {
      return await this.fetchImpl(buildUrl(this.config.baseUrl, path, options.query), {
        method: options.method ?? 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        // Sends the refresh cookie to /v1/auth on the API's domain.
        credentials: 'include',
        cache: options.cache,
        signal,
      });
    } catch (error) {
      throw ApiError.network(error);
    }
  }
}

export const api = new ApiClient({
  baseUrl: env.NEXT_PUBLIC_API_BASE_URL,
  // The language of the page on screen (src/words/words.tsx); English everywhere a Super Admin works.
  language: () => document.documentElement.lang || 'en',
});
