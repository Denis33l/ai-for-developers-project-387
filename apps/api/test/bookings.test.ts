import {
  zApiCreateBookingResponse,
  zApiCreateMeetingTypeResponse,
  zApiListBookingsResponse,
  zApiListSlotsResponse,
  zErrorResponse,
} from "@app/api-client/zod";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildApp } from "../src/app.js";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALIDATION_MESSAGE = "Проверьте заполнение формы";
const NOT_FOUND_MESSAGE = "Тип встречи не найден";
const SLOT_UNAVAILABLE_MESSAGE =
  "Это время уже недоступно. Обновите список слотов и выберите другое.";

const NOW = "2026-12-07T07:07:00.000Z";
const TOMORROW_START = "2026-12-08T06:00:00.000Z";

let app: FastifyInstance;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  app = buildApp();
});

afterEach(async () => {
  await app.close();
  vi.useRealTimers();
});

async function createMeetingType(title = "Консультация", durationMinutes = 30) {
  const response = await app.inject({
    method: "POST",
    url: "/api/meeting-types",
    payload: { title, durationMinutes },
  });

  expect(response.statusCode).toBe(201);
  return zApiCreateMeetingTypeResponse.parse(response.json());
}

type GuestPayload = {
  name?: unknown;
  email?: unknown;
  comment?: unknown;
  [key: string]: unknown;
};

function createBooking(payload: unknown) {
  return app.inject({
    method: "POST",
    url: "/api/bookings",
    payload: payload as Record<string, unknown>,
  });
}

function bookSlot(
  meetingTypeId: string,
  dateStart: string,
  guest: GuestPayload = { name: "Анна", email: "anna@example.com" },
) {
  return createBooking({ meetingTypeId, dateStart, guest });
}

function listSlots(meetingTypeId: string) {
  return app.inject({
    method: "GET",
    url: `/api/meeting-types/${meetingTypeId}/slots`,
  });
}

describe("POST /api/bookings", () => {
  it("creates a Booking with a full model and a server-computed dateEnd", async () => {
    const meetingType = await createMeetingType("Консультация", 45);

    const response = await bookSlot(meetingType.id, TOMORROW_START, {
      name: "  Анна  ",
      email: "Anna@Example.COM",
      comment: "  Позвоните за 5 минут  ",
    });

    expect(response.statusCode).toBe(201);
    const booking = zApiCreateBookingResponse.parse(response.json());
    expect(booking.id).toMatch(UUID_V4);
    expect(booking).toMatchObject({
      meetingType: { id: meetingType.id, title: "Консультация" },
      dateStart: TOMORROW_START,
      dateEnd: "2026-12-08T06:45:00.000Z",
      guest: {
        name: "Анна",
        email: "Anna@Example.COM",
        comment: "Позвоните за 5 минут",
      },
      createdAt: NOW,
    });
  });

  it("omits a blank comment and ignores unknown fields", async () => {
    const meetingType = await createMeetingType();

    const response = await bookSlot(meetingType.id, TOMORROW_START, {
      name: "Анна",
      email: "anna@example.com",
      comment: "   ",
      nickname: "ignored",
    });

    expect(response.statusCode).toBe(201);
    const raw = response.json() as Record<string, unknown>;
    expect(raw).not.toHaveProperty("nickname");
    const booking = zApiCreateBookingResponse.parse(raw);
    expect(booking.guest).not.toHaveProperty("comment");
  });

  it("accepts a UTC instant without milliseconds", async () => {
    const meetingType = await createMeetingType();

    const response = await bookSlot(meetingType.id, "2026-12-08T06:00:00Z");

    expect(response.statusCode).toBe(201);
    const booking = zApiCreateBookingResponse.parse(response.json());
    expect(booking.dateStart).toBe(TOMORROW_START);
    expect(booking.dateEnd).toBe("2026-12-08T06:30:00.000Z");
  });

  it.each([
    {
      name: "missing meetingTypeId",
      payload: { dateStart: TOMORROW_START, guest: {} },
      field: "meetingTypeId",
    },
    {
      name: "malformed meetingTypeId",
      payload: { meetingTypeId: "not-a-uuid", dateStart: TOMORROW_START, guest: {} },
      field: "meetingTypeId",
    },
    {
      name: "missing dateStart",
      payload: { meetingTypeId: "11111111-1111-4111-8111-111111111111", guest: {} },
      field: "dateStart",
    },
    {
      name: "dateStart with a timezone offset",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: "2026-12-08T09:00:00+03:00",
        guest: {},
      },
      field: "dateStart",
    },
    {
      name: "dateStart of the wrong type",
      payload: { meetingTypeId: "11111111-1111-4111-8111-111111111111", dateStart: 12, guest: {} },
      field: "dateStart",
    },
    {
      name: "missing guest name",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { email: "a@example.com" },
      },
      field: "guest.name",
    },
    {
      name: "blank guest name",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "   ", email: "a@example.com" },
      },
      field: "guest.name",
    },
    {
      name: "too long guest name",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "a".repeat(101), email: "a@example.com" },
      },
      field: "guest.name",
    },
    {
      name: "missing guest email",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "Анна" },
      },
      field: "guest.email",
    },
    {
      name: "invalid guest email",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "Анна", email: "not-an-email" },
      },
      field: "guest.email",
    },
    {
      name: "too long guest email",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "Анна", email: `${"a".repeat(243)}@example.com` },
      },
      field: "guest.email",
    },
    {
      name: "too long guest comment",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "Анна", email: "a@example.com", comment: "a".repeat(501) },
      },
      field: "guest.comment",
    },
    {
      name: "null guest comment",
      payload: {
        meetingTypeId: "11111111-1111-4111-8111-111111111111",
        dateStart: TOMORROW_START,
        guest: { name: "Анна", email: "a@example.com", comment: null },
      },
      field: "guest.comment",
    },
  ])("rejects $name with a validation error", async ({ payload, field }) => {
    const response = await createBooking(payload);

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("validation_error");
    expect(error.error.message).toBe(VALIDATION_MESSAGE);
    expect(error.error.details?.map((issue) => issue.field)).toContain(field);
  });

  it("reports guest field errors when the guest object is missing", async () => {
    const response = await createBooking({
      meetingTypeId: "11111111-1111-4111-8111-111111111111",
      dateStart: TOMORROW_START,
    });

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    const fields = error.error.details?.map((issue) => issue.field) ?? [];
    expect(fields).toEqual(expect.arrayContaining(["guest.name", "guest.email"]));
  });

  it("returns a validation envelope for a malformed JSON body", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/bookings",
      headers: { "content-type": "application/json" },
      payload: '{"guest":',
    });

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("validation_error");
    expect(error.error.message).toBe(VALIDATION_MESSAGE);
  });

  it("returns 404 for an unknown meeting type", async () => {
    const response = await bookSlot("99999999-9999-4999-8999-999999999999", TOMORROW_START);

    expect(response.statusCode).toBe(404);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("not_found");
    expect(error.error.message).toBe(NOT_FOUND_MESSAGE);
  });

  it("returns 409 for an already booked slot without leaking foreign data", async () => {
    const meetingType = await createMeetingType();
    const first = await bookSlot(meetingType.id, TOMORROW_START, {
      name: "Анна",
      email: "anna@example.com",
      comment: "Секретный комментарий",
    });
    expect(first.statusCode).toBe(201);
    const existing = zApiCreateBookingResponse.parse(first.json());

    const response = await bookSlot(meetingType.id, TOMORROW_START, {
      name: "Борис",
      email: "boris@example.com",
    });

    expect(response.statusCode).toBe(409);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("slot_not_available");
    expect(error.error.message).toBe(SLOT_UNAVAILABLE_MESSAGE);
    expect(error.error).not.toHaveProperty("details");
    const raw = response.body;
    expect(raw).not.toContain("Анна");
    expect(raw).not.toContain("Секретный комментарий");
    expect(raw).not.toContain(existing.id);
  });

  it("rejects an overlapping slot of another meeting type", async () => {
    const longType = await createMeetingType("Консультация", 60);
    const shortType = await createMeetingType("Звонок", 15);
    expect((await bookSlot(longType.id, TOMORROW_START)).statusCode).toBe(201);

    const overlap = await bookSlot(shortType.id, "2026-12-08T06:15:00.000Z");

    expect(overlap.statusCode).toBe(409);
    expect(zErrorResponse.parse(overlap.json()).error.message).toBe(SLOT_UNAVAILABLE_MESSAGE);
  });

  it("allows the adjacent slot of another meeting type", async () => {
    const longType = await createMeetingType("Консультация", 60);
    const shortType = await createMeetingType("Звонок", 15);
    expect((await bookSlot(longType.id, TOMORROW_START)).statusCode).toBe(201);

    const adjacent = await bookSlot(shortType.id, "2026-12-08T07:00:00.000Z");

    expect(adjacent.statusCode).toBe(201);
    const booking = zApiCreateBookingResponse.parse(adjacent.json());
    expect(booking.dateStart).toBe("2026-12-08T07:00:00.000Z");
    expect(booking.dateEnd).toBe("2026-12-08T07:15:00.000Z");
  });

  it.each([
    { name: "a start off the 15-minute grid", dateStart: "2026-12-08T06:07:00.000Z" },
    { name: "a start outside the booking window", dateStart: "2026-12-22T06:00:00.000Z" },
    { name: "a weekend start", dateStart: "2026-12-12T06:00:00.000Z" },
    { name: "a past start", dateStart: "2026-12-07T05:00:00.000Z" },
    { name: "a start that does not fit before 17:00", dateStart: "2026-12-08T13:45:00.000Z" },
  ])("returns 409 for $name", async ({ dateStart }) => {
    const meetingType = await createMeetingType();

    const response = await bookSlot(meetingType.id, dateStart);

    expect(response.statusCode).toBe(409);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("slot_not_available");
    expect(error.error.message).toBe(SLOT_UNAVAILABLE_MESSAGE);
    expect(error.error).not.toHaveProperty("details");
  });

  it("removes the booked slot from the slots calendar across meeting types", async () => {
    const bookedType = await createMeetingType("Консультация", 30);
    const otherType = await createMeetingType("Звонок", 15);
    expect((await bookSlot(bookedType.id, TOMORROW_START)).statusCode).toBe(201);

    const otherResponse = await listSlots(otherType.id);
    expect(otherResponse.statusCode).toBe(200);
    const otherDays = zApiListSlotsResponse.parse(otherResponse.json());
    const otherStarts = otherDays.flatMap((day) => day.slots.map((slot) => slot.dateStart));
    expect(otherStarts).not.toContain("2026-12-08T06:00:00.000Z");
    expect(otherStarts).not.toContain("2026-12-08T06:15:00.000Z");
    expect(otherStarts).toContain("2026-12-08T06:30:00.000Z");

    const ownResponse = await listSlots(bookedType.id);
    expect(ownResponse.statusCode).toBe(200);
    const ownDays = zApiListSlotsResponse.parse(ownResponse.json());
    const ownStarts = ownDays.flatMap((day) => day.slots.map((slot) => slot.dateStart));
    expect(ownStarts).not.toContain("2026-12-08T06:00:00.000Z");
    expect(ownStarts).toContain("2026-12-08T06:30:00.000Z");
  });

  it("creates exactly one Booking for concurrent requests on the same slot", async () => {
    const meetingType = await createMeetingType();

    const responses = await Promise.all(
      Array.from({ length: 5 }, (_unused, index) =>
        bookSlot(meetingType.id, TOMORROW_START, {
          name: `Гость ${index + 1}`,
          email: `guest${index + 1}@example.com`,
        }),
      ),
    );

    const created = responses.filter((response) => response.statusCode === 201);
    const rejected = responses.filter((response) => response.statusCode === 409);
    expect(created).toHaveLength(1);
    expect(rejected).toHaveLength(4);

    const booking = zApiCreateBookingResponse.parse(created[0]?.json());
    expect(booking.dateStart).toBe(TOMORROW_START);

    for (const response of rejected) {
      const error = zErrorResponse.parse(response.json());
      expect(error.error.message).toBe(SLOT_UNAVAILABLE_MESSAGE);
    }

    const slotsResponse = await listSlots(meetingType.id);
    const days = zApiListSlotsResponse.parse(slotsResponse.json());
    const starts = days.flatMap((day) => day.slots.map((slot) => slot.dateStart));
    expect(starts).not.toContain(TOMORROW_START);
    expect(starts).toContain("2026-12-08T06:30:00.000Z");
  });
});

describe("GET /api/bookings", () => {
  function listBookings() {
    return app.inject({
      method: "GET",
      url: "/api/bookings",
    });
  }

  it("returns an empty list when there are no bookings", async () => {
    const response = await listBookings();

    expect(response.statusCode).toBe(200);
    expect(zApiListBookingsResponse.parse(response.json())).toEqual([]);
  });

  it("returns future and ongoing bookings sorted by start without past ones", async () => {
    const meetingType = await createMeetingType();
    const laterStart = "2026-12-09T06:00:00.000Z";
    const pastStart = "2026-12-08T06:00:00.000Z";
    const ongoingStart = "2026-12-08T07:00:00.000Z";

    expect((await bookSlot(meetingType.id, laterStart)).statusCode).toBe(201);
    expect((await bookSlot(meetingType.id, pastStart)).statusCode).toBe(201);
    expect((await bookSlot(meetingType.id, ongoingStart)).statusCode).toBe(201);

    vi.setSystemTime(new Date("2026-12-08T07:10:00.000Z"));

    const response = await listBookings();

    expect(response.statusCode).toBe(200);
    const bookings = zApiListBookingsResponse.parse(response.json());
    expect(bookings.map((booking) => booking.dateStart)).toEqual([ongoingStart, laterStart]);
    expect(bookings[0]).toMatchObject({
      meetingType: { id: meetingType.id, title: "Консультация" },
      dateStart: ongoingStart,
      dateEnd: "2026-12-08T07:30:00.000Z",
      guest: { name: "Анна", email: "anna@example.com" },
    });
  });
});
