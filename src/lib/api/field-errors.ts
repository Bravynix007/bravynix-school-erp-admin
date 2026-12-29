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
