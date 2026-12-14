import type { ValidationIssue } from "@app/api-client";

export const controlClassName =
  "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function fieldErrorsFromDetails<T extends string>(
  details: ValidationIssue[] | undefined,
  fields: Record<string, T>,
): Partial<Record<T, string>> {
  const errors: Partial<Record<T, string>> = {};

  for (const issue of details ?? []) {
    const field = fields[issue.field];
    if (field) {
      errors[field] = issue.message;
    }
  }

  return errors;
}

export function clearFieldError<T extends string>(
  errors: Partial<Record<T, string>>,
  field: T,
): Partial<Record<T, string>> {
  if (!errors[field]) {
    return errors;
  }

  const next = { ...errors };
  delete next[field];
  return next;
}
