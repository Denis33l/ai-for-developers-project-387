import type { ErrorResponse } from "@app/api-client";

export function isErrorResponse(value: unknown): value is ErrorResponse {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }

  return typeof value.error === "object" && value.error !== null;
}
