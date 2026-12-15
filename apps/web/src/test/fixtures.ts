import type { Booking, BusyInterval, DaySlots, MeetingType, Slot } from "@app/api-client";

export function makeMeetingType(overrides: Partial<MeetingType> = {}): MeetingType {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Консультация",
    durationMinutes: 30,
    ...overrides,
  };
}

export function makeSlot(dateStart: string, durationMinutes = 30): Slot {
  return {
    dateStart,
    dateEnd: new Date(new Date(dateStart).getTime() + durationMinutes * 60_000).toISOString(),
  };
}

export function makeDaySlots(
  date: string,
  slots: Slot[] = [],
  busy: BusyInterval[] = [],
): DaySlots {
  return { date, slots, busy };
}

export function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    meetingType: { id: "11111111-1111-4111-8111-111111111111", title: "Консультация" },
    dateStart: "2026-12-08T06:00:00.000Z",
    dateEnd: "2026-12-08T06:30:00.000Z",
    guest: { name: "Анна", email: "anna@example.com" },
    createdAt: "2026-12-07T07:07:00.000Z",
    ...overrides,
  };
}
