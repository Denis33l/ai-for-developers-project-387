import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import type { Booking, MeetingType, Slot } from "@app/api-client";

import { GuestBookingForm } from "@/components/GuestBookingForm";
import { MeetingTypesPanel } from "@/components/MeetingTypesPanel";
import { SlotsCalendar } from "@/components/SlotsCalendar";
import { SuccessBanner } from "@/components/SuccessBanner";
import { Button } from "@/components/ui/button";
import { formatMoscowDateTime } from "@/lib/format";
import { meetingTypesQueryKey } from "@/queries/meeting-types";
import { slotsQueryKey } from "@/queries/slots";

function BookingDetails({ booking }: { booking: Booking }) {
  return (
    <section aria-labelledby="booking-details-heading" className="space-y-4">
      <h3 className="text-lg font-medium" id="booking-details-heading">
        Детали записи
      </h3>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Тип встречи</dt>
          <dd className="text-right font-medium">{booking.meetingType.title}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Дата и время</dt>
          <dd className="text-right font-medium">{formatMoscowDateTime(booking.dateStart)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Имя</dt>
          <dd className="text-right">{booking.guest.name}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="break-all text-right">{booking.guest.email}</dd>
        </div>
        {booking.guest.comment ? (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Комментарий</dt>
            <dd className="text-right">{booking.guest.comment}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

export function BookingPage() {
  const queryClient = useQueryClient();
  const [selectedMeetingTypeId, setSelectedMeetingTypeId] = useState<string | null>(null);
  const [selectedDurationMinutes, setSelectedDurationMinutes] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Booking | null>(null);

  function refreshSlots() {
    if (selectedMeetingTypeId) {
      void queryClient.invalidateQueries({ queryKey: slotsQueryKey(selectedMeetingTypeId) });
    }
  }

  function handleSelectMeetingType(meetingType: MeetingType) {
    setSelectedMeetingTypeId(meetingType.id);
    setSelectedDurationMinutes(meetingType.durationMinutes);
    setSelectedSlot(null);
    setConflict(false);
    setNotice(null);
    setConfirmation(null);
  }

  function handleSelectSlot(slot: Slot | null) {
    setSelectedSlot(slot);
    setConflict(false);
    setNotice(null);
  }

  function handleBooked(booking: Booking) {
    setConfirmation(booking);
    setSelectedSlot(null);
    setConflict(false);
    setNotice(null);
    refreshSlots();
  }

  function handleConflict(message: string) {
    setConflict(true);
    setNotice(message);
    refreshSlots();
  }

  function handleMeetingTypeMissing(message: string) {
    setSelectedMeetingTypeId(null);
    setSelectedSlot(null);
    setConflict(false);
    setNotice(message);
    void queryClient.invalidateQueries({ queryKey: meetingTypesQueryKey });
  }

  function handleBookAgain() {
    setConfirmation(null);
    setSelectedSlot(null);
    setConflict(false);
    setNotice(null);
    refreshSlots();
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link className="font-semibold" to="/">
            Запись на звонок
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-12">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Запись</h1>
          <p className="text-muted-foreground">Выберите тип встречи, чтобы записаться на звонок.</p>
        </div>

        {confirmation ? (
          <SuccessBanner
            details={`${confirmation.meetingType.title}, ${formatMoscowDateTime(confirmation.dateStart)}`}
            message="Запись подтверждена"
          />
        ) : null}

        {notice ? (
          <div
            aria-live="assertive"
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            role="alert"
          >
            {notice}
          </div>
        ) : null}

        <div className="grid gap-8 lg:grid-cols-3">
          <section aria-labelledby="booking-meeting-types-heading" className="space-y-4">
            <h2
              className="text-2xl font-semibold tracking-tight"
              id="booking-meeting-types-heading"
            >
              Типы встреч
            </h2>
            <MeetingTypesPanel
              onSelect={handleSelectMeetingType}
              selectedId={selectedMeetingTypeId}
            />
          </section>

          <section aria-labelledby="booking-calendar-heading" className="space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight" id="booking-calendar-heading">
              Календарь
            </h2>
            {selectedMeetingTypeId ? (
              <SlotsCalendar
                key={selectedMeetingTypeId}
                durationMinutes={selectedDurationMinutes}
                meetingTypeId={selectedMeetingTypeId}
                onSelectSlot={handleSelectSlot}
                selectedSlotStart={conflict ? null : (selectedSlot?.dateStart ?? null)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Выберите тип встречи, чтобы увидеть свободные слоты.
              </p>
            )}
          </section>

          <section aria-labelledby="booking-guest-heading" className="space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight" id="booking-guest-heading">
              Ваша запись
            </h2>

            {confirmation ? (
              <>
                <BookingDetails booking={confirmation} />
                <div className="flex flex-wrap gap-3">
                  <Button onClick={handleBookAgain} type="button">
                    Записаться ещё
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/">На главную</Link>
                  </Button>
                </div>
              </>
            ) : selectedMeetingTypeId && selectedSlot ? (
              <div className="space-y-4">
                {conflict ? null : (
                  <p className="text-sm text-muted-foreground">
                    Выбранное время:{" "}
                    <span className="font-medium text-foreground">
                      {formatMoscowDateTime(selectedSlot.dateStart)}
                    </span>
                  </p>
                )}
                <h3 className="text-lg font-medium">Ваши данные</h3>
                <GuestBookingForm
                  conflict={conflict}
                  meetingTypeId={selectedMeetingTypeId}
                  onBooked={handleBooked}
                  onConflict={handleConflict}
                  onMeetingTypeMissing={handleMeetingTypeMissing}
                  onRefreshSlots={refreshSlots}
                  slot={selectedSlot}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Выберите свободный слот, чтобы записаться.
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
