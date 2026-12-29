import { ApiError } from './api-error';

/** The API's field errors as `{ field: message }` (API design 8.1), the first message per field. */
export function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  const byField: Record<string, string> = {};
  for (const item of error.fieldErrors) byField[item.field] ??= item.message;
  return byField;
}

/** Whether a refusal names fields and only ones of `fields`, so that the form says all of it under them. */
export function onlyFields(error: unknown, fields: ReadonlySet<string>): boolean {
  return (
    error instanceof ApiError &&
    error.fieldErrors.length > 0 &&
    error.fieldErrors.every((one) => fields.has(one.field))
  );
}

/**
 * What a form can tell is wrong before anything is sent, as field → message, in the shape of the API's refusal so
 * that it is shown the same way; `null` when nothing is.
 */
export function formProblems(problems: Record<string, string | false | undefined>): ApiError | null {
  const errors = Object.entries(problems).flatMap(([field, message]) =>
    message ? [{ field, code: 'FORM', message }] : [],
  );
  return errors.length > 0 ? new ApiError(400, 'VALIDATION_FAILED', '', null, errors) : null;
}
