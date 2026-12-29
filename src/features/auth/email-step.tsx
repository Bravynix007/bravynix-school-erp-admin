'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/inline-alert';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { authApi } from '@/lib/auth/auth-api';
import { useWords, type Translate } from '@/words/words';
import { loginErrorMessage } from './login-errors';

/** The messages are read when a check fails, so they are in the language then on screen. */
export function emailSchema(t: Translate) {
  return z.object({
    email: z
      .string()
      .trim()
      .min(1, { error: () => t('emailRequired') })
      .pipe(z.email({ error: () => t('emailInvalid') })),
  });
}

type EmailForm = z.infer<ReturnType<typeof emailSchema>>;

/** Screen 1: email and "Send code", for everyone (PRD 6.5). */
export function EmailStep({
  defaultEmail = '',
  onSent,
}: {
  defaultEmail?: string;
  onSent(email: string, resendAfterSeconds: number): void;
}) {
  const t = useWords();
  const form = useForm<EmailForm>({
    resolver: zodResolver(emailSchema(t)),
    defaultValues: { email: defaultEmail },
  });

  const send = useMutation({
    mutationFn: (email: string) => authApi.requestOtp(email),
    onSuccess: (result, email) => onSent(email, result.resendAfterSeconds),
    onError: (error, email) => {
      // A code went out less than a minute ago: it is still valid, so go on.
      if (error instanceof ApiError && error.code === 'OTP_RESEND_TOO_SOON') {
        onSent(email, error.retryAfterSeconds ?? 60);
        return;
      }
      const field = error instanceof ApiError ? error.fieldError('email') : undefined;
      if (field) form.setError('email', { message: field.message });
    },
  });

  const serverError =
    send.error && !(send.error instanceof ApiError && send.error.fieldError('email'))
      ? loginErrorMessage(t, send.error)
      : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit(({ email }) => send.mutate(email.toLowerCase()))}
    >
      <div>
        <h1 className="text-h2 font-semibold">{t('loginTitle')}</h1>
        <p className="mt-1 text-body text-ink-secondary">{t('loginSubtitle')}</p>
      </div>
      {serverError ? <InlineAlert tone="error">{serverError}</InlineAlert> : null}
      <TextField
        label={t('emailLabel')}
        type="email"
        autoComplete="username"
        autoFocus
        maxLength={254}
        error={form.formState.errors.email?.message}
        {...form.register('email')}
      />
      <Button type="submit" loading={send.isPending} className="w-full">
        {t('sendCode')}
      </Button>
      <p className="text-caption text-ink-secondary">{t('webAuthenticatorNote')}</p>
    </form>
  );
}
