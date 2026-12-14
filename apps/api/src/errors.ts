import { zErrorResponse, zValidationIssue } from "@app/api-client/zod";

export type ErrorResponse = ReturnType<typeof zErrorResponse.parse>;
export type ValidationIssue = ReturnType<typeof zValidationIssue.parse>;

export const VALIDATION_MESSAGE = "Проверьте заполнение формы";
export const NOT_FOUND_MESSAGE = "Тип встречи не найден";
export const SLOT_UNAVAILABLE_MESSAGE =
  "Это время уже недоступно. Обновите список слотов и выберите другое.";
export const ROUTE_NOT_FOUND_MESSAGE = "Маршрут не найден";

export function routeNotFoundError(): ErrorResponse {
  return {
    error: {
      code: "not_found",
      message: ROUTE_NOT_FOUND_MESSAGE,
    },
  };
}

export function notFoundError(): ErrorResponse {
  return {
    error: {
      code: "not_found",
      message: NOT_FOUND_MESSAGE,
    },
  };
}

export function slotUnavailableError(): ErrorResponse {
  return {
    error: {
      code: "slot_not_available",
      message: SLOT_UNAVAILABLE_MESSAGE,
    },
  };
}

export function validationError(details: ValidationIssue[] = []): ErrorResponse {
  return {
    error: {
      code: "validation_error",
      message: VALIDATION_MESSAGE,
      ...(details.length > 0 ? { details } : {}),
    },
  };
}
