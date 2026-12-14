import { zGuestData } from "@app/api-client";

export const SLOT_CONFLICT_MESSAGE =
  "Это время уже недоступно. Обновите список слотов и выберите другое.";

export const bookingFieldMessages = {
  name: "Укажите имя от 1 до 100 символов",
  email: "Укажите корректный email",
  comment: "Комментарий не должен превышать 500 символов",
} as const;

export type BookingGuestField = keyof typeof bookingFieldMessages;

export type BookingFieldErrors = Partial<Record<BookingGuestField, string>>;

export const bookingDetailFields: Record<string, BookingGuestField> = {
  "guest.name": "name",
  "guest.email": "email",
  "guest.comment": "comment",
};

const guestEmailSchema = zGuestData.shape.email;

export function validateGuestDraft(
  name: string,
  email: string,
  comment: string,
): BookingFieldErrors {
  const errors: BookingFieldErrors = {};

  if (name.length < 1 || name.length > 100) {
    errors.name = bookingFieldMessages.name;
  }

  if (!guestEmailSchema.safeParse(email).success) {
    errors.email = bookingFieldMessages.email;
  }

  if (comment.length > 500) {
    errors.comment = bookingFieldMessages.comment;
  }

  return errors;
}
