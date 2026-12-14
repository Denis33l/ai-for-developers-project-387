import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import {
  apiCreateBooking,
  type Booking,
  type CreateBookingRequest,
  type Slot,
} from "@app/api-client";

import { ErrorPanel } from "@/components/ErrorPanel";
import { FormAlert } from "@/components/FormAlert";
import { FormField } from "@/components/FormField";
import { Button } from "@/components/ui/button";
import { isErrorResponse } from "@/lib/api";
import {
  bookingDetailFields,
  type BookingFieldErrors,
  SLOT_CONFLICT_MESSAGE,
  validateGuestDraft,
} from "@/lib/booking-validation";
import { clearFieldError, controlClassName, fieldErrorsFromDetails } from "@/lib/form-errors";

const NETWORK_MESSAGE = "Не удалось создать запись. Попробуйте ещё раз.";

type GuestBookingFormProps = {
  conflict: boolean;
  meetingTypeId: string;
  onBooked: (booking: Booking) => void;
  onConflict: (message: string) => void;
  onMeetingTypeMissing: (message: string) => void;
  onRefreshSlots: () => void;
  slot: Slot;
};

export function GuestBookingForm({
  conflict,
  meetingTypeId,
  onBooked,
  onConflict,
  onMeetingTypeMissing,
  onRefreshSlots,
  slot,
}: GuestBookingFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [comment, setComment] = useState("");
  const [fieldErrors, setFieldErrors] = useState<BookingFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState(false);
  const [errorSlotStart, setErrorSlotStart] = useState<string | null>(null);
  const [lastInput, setLastInput] = useState<CreateBookingRequest | null>(null);

  const errorsVisible = errorSlotStart === slot.dateStart;
  const visibleFieldErrors = errorsVisible ? fieldErrors : {};
  const visibleFormError = errorsVisible ? formError : null;
  const visibleNetworkError = errorsVisible && networkError;

  const mutation = useMutation({
    mutationFn: async (input: CreateBookingRequest) => {
      const { data, error } = await apiCreateBooking({ body: input });

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error("Booking response is empty");
      }

      return data;
    },
    onSuccess: (booking) => {
      onBooked(booking);
    },
    onError: (error) => {
      setNetworkError(false);

      if (!isErrorResponse(error)) {
        setFormError(null);
        setNetworkError(true);
        setErrorSlotStart(slot.dateStart);
        return;
      }

      if (error.error.code === "slot_not_available") {
        onConflict(SLOT_CONFLICT_MESSAGE);
        return;
      }

      if (error.error.code === "not_found") {
        onMeetingTypeMissing(error.error.message);
        return;
      }

      setErrorSlotStart(slot.dateStart);
      setFormError(error.error.message);
      setFieldErrors(fieldErrorsFromDetails(error.error.details, bookingDetailFields));
    },
  });

  function submit(input: CreateBookingRequest) {
    setLastInput(input);
    mutation.mutate(input);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (conflict) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedComment = comment.trim();
    const errors = validateGuestDraft(trimmedName, trimmedEmail, trimmedComment);

    setFormError(null);
    setNetworkError(false);
    setErrorSlotStart(slot.dateStart);

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    submit({
      meetingTypeId,
      dateStart: slot.dateStart,
      guest: {
        name: trimmedName,
        email: trimmedEmail,
        ...(trimmedComment ? { comment: trimmedComment } : {}),
      },
    });
  }

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit}>
      {visibleFormError ? <FormAlert message={visibleFormError} /> : null}

      {visibleNetworkError ? (
        <ErrorPanel
          message={NETWORK_MESSAGE}
          onRetry={() => {
            if (lastInput) {
              mutation.mutate(lastInput);
            }
          }}
        />
      ) : null}

      <FormField error={visibleFieldErrors.name} id="guest-name" label="Имя">
        <input
          aria-describedby={visibleFieldErrors.name ? "guest-name-error" : undefined}
          aria-invalid={Boolean(visibleFieldErrors.name)}
          autoComplete="name"
          className={controlClassName}
          id="guest-name"
          onChange={(event) => {
            setName(event.target.value);
            setFieldErrors((current) => clearFieldError(current, "name"));
          }}
          type="text"
          value={name}
        />
      </FormField>

      <FormField error={visibleFieldErrors.email} id="guest-email" label="Email">
        <input
          aria-describedby={visibleFieldErrors.email ? "guest-email-error" : undefined}
          aria-invalid={Boolean(visibleFieldErrors.email)}
          autoComplete="email"
          className={controlClassName}
          id="guest-email"
          onChange={(event) => {
            setEmail(event.target.value);
            setFieldErrors((current) => clearFieldError(current, "email"));
          }}
          type="email"
          value={email}
        />
      </FormField>

      <FormField error={visibleFieldErrors.comment} id="guest-comment" label="Комментарий">
        <textarea
          aria-describedby={visibleFieldErrors.comment ? "guest-comment-error" : undefined}
          aria-invalid={Boolean(visibleFieldErrors.comment)}
          className={controlClassName}
          id="guest-comment"
          onChange={(event) => {
            setComment(event.target.value);
            setFieldErrors((current) => clearFieldError(current, "comment"));
          }}
          rows={3}
          value={comment}
        />
      </FormField>

      {conflict ? (
        <Button onClick={onRefreshSlots} type="button" variant="outline">
          Обновить слоты
        </Button>
      ) : (
        <Button disabled={mutation.isPending} type="submit">
          Подтвердить
        </Button>
      )}
    </form>
  );
}
