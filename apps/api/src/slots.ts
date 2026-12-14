import { addCalendarDays, isWeekend, moscowStartOfDay, toMoscowDate } from "./moscow.js";
import type { Booking, MeetingType } from "./store.js";

export const BOOKING_WINDOW_DAYS = 14;
export const WORKDAY_START_MINUTES = 9 * 60;
export const WORKDAY_END_MINUTES = 17 * 60;
export const SLOT_STEP_MINUTES = 15;

export type Slot = {
  dateStart: string;
  dateEnd: string;
};

export type DaySlots = {
  date: string;
  slots: Slot[];
};

function overlapsBooking(startMs: number, endMs: number, bookings: readonly Booking[]): boolean {
  return bookings.some((booking) => {
    const bookingStart = new Date(booking.dateStart).getTime();
    const bookingEnd = new Date(booking.dateEnd).getTime();
    return bookingStart < endMs && startMs < bookingEnd;
  });
}

export function findFreeSlot(
  meetingType: MeetingType,
  bookings: readonly Booking[],
  now: Date,
  dateStart: string,
): Slot | null {
  const targetMs = new Date(dateStart).getTime();

  for (const day of calculateSlots(meetingType, bookings, now)) {
    const slot = day.slots.find(
      (candidate) => new Date(candidate.dateStart).getTime() === targetMs,
    );

    if (slot) {
      return slot;
    }
  }

  return null;
}

export function calculateSlots(
  meetingType: MeetingType,
  bookings: readonly Booking[],
  now: Date,
): DaySlots[] {
  const firstDate = toMoscowDate(now);
  const nowMs = now.getTime();
  const durationMs = meetingType.durationMinutes * 60 * 1000;
  const days: DaySlots[] = [];

  for (let offset = 0; offset < BOOKING_WINDOW_DAYS; offset += 1) {
    const date = addCalendarDays(firstDate, offset);
    const slots: Slot[] = [];

    if (!isWeekend(date)) {
      const dayStartMs = moscowStartOfDay(date).getTime();

      for (
        let minutes = WORKDAY_START_MINUTES;
        minutes + meetingType.durationMinutes <= WORKDAY_END_MINUTES;
        minutes += SLOT_STEP_MINUTES
      ) {
        const startMs = dayStartMs + minutes * 60 * 1000;
        if (startMs <= nowMs) {
          continue;
        }

        const endMs = startMs + durationMs;
        if (overlapsBooking(startMs, endMs, bookings)) {
          continue;
        }

        slots.push({
          dateStart: new Date(startMs).toISOString(),
          dateEnd: new Date(endMs).toISOString(),
        });
      }
    }

    days.push({ date, slots });
  }

  return days;
}
