import {
  zApiCreateMeetingTypeResponse,
  zApiListSlotsResponse,
  zErrorResponse,
} from "@app/api-client/zod";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildApp } from "../src/app.js";

const NOT_FOUND_MESSAGE = "Тип встречи не найден";

let app: FastifyInstance;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T07:07:00.000Z"));
  app = buildApp();
});

afterEach(async () => {
  await app.close();
  vi.useRealTimers();
});

async function createMeetingType(durationMinutes = 30) {
  const response = await app.inject({
    method: "POST",
    url: "/api/meeting-types",
    payload: { title: "Консультация", durationMinutes },
  });

  expect(response.statusCode).toBe(201);
  return zApiCreateMeetingTypeResponse.parse(response.json());
}

function listSlots(meetingTypeId: string) {
  return app.inject({
    method: "GET",
    url: `/api/meeting-types/${meetingTypeId}/slots`,
  });
}

function startsOf(slots: Array<{ dateStart: string }>) {
  return slots.map((slot) => slot.dateStart);
}

describe("GET /api/meeting-types/{meetingTypeId}/slots", () => {
  it("returns exactly 14 Moscow dates in window order", async () => {
    const meetingType = await createMeetingType();

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    expect(days.map((day) => day.date)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });

  it("keeps weekends in the window with no slots", async () => {
    const meetingType = await createMeetingType();

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    for (const [index, date] of [
      "2026-12-12",
      "2026-12-13",
      "2026-12-19",
      "2026-12-20",
    ].entries()) {
      const day = days.find((candidate) => candidate.date === date);
      expect(day, `weekend ${index + 1}`).toBeDefined();
      expect(day?.slots).toEqual([]);
    }
  });

  it("builds the 09:00–17:00 grid with 15-minute starts and no past starts", async () => {
    const meetingType = await createMeetingType(30);

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    const today = days[0];
    expect(today?.date).toBe("2026-12-07");

    const slots = today?.slots ?? [];
    expect(slots[0]).toEqual({
      dateStart: "2026-12-07T07:15:00.000Z",
      dateEnd: "2026-12-07T07:45:00.000Z",
    });
    expect(slots.at(-1)).toEqual({
      dateStart: "2026-12-07T13:30:00.000Z",
      dateEnd: "2026-12-07T14:00:00.000Z",
    });
    expect(slots.every((slot) => new Date(slot.dateStart).getTime() > Date.now())).toBe(true);

    for (let index = 1; index < slots.length; index += 1) {
      const current = slots[index];
      const previous = slots[index - 1];
      if (!current || !previous) {
        continue;
      }

      expect(new Date(current.dateStart).getTime() - new Date(previous.dateStart).getTime()).toBe(
        15 * 60 * 1000,
      );
    }
  });

  it("starts every full workday at 09:00 Moscow time", async () => {
    const meetingType = await createMeetingType(15);

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    const tomorrow = days.find((day) => day.date === "2026-12-08");
    expect(tomorrow?.slots[0]).toEqual({
      dateStart: "2026-12-08T06:00:00.000Z",
      dateEnd: "2026-12-08T06:15:00.000Z",
    });
  });

  it("fits the last start so the slot ends by 17:00 Moscow time", async () => {
    const meetingType = await createMeetingType(240);

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    const tomorrow = days.find((day) => day.date === "2026-12-08");
    expect(tomorrow?.slots.at(-1)).toEqual({
      dateStart: "2026-12-08T10:00:00.000Z",
      dateEnd: "2026-12-08T14:00:00.000Z",
    });

    const starts = startsOf(tomorrow?.slots ?? []);
    expect(starts).toContain("2026-12-08T06:00:00.000Z");
    expect(starts).not.toContain("2026-12-08T10:15:00.000Z");
  });

  it("leaves today empty when every start has already passed", async () => {
    const meetingType = await createMeetingType(30);
    vi.setSystemTime(new Date("2026-12-07T14:30:00.000Z"));

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    expect(days[0]).toEqual({ date: "2026-12-07", slots: [], busy: [] });
    expect(days[1]?.slots[0]).toEqual({
      dateStart: "2026-12-08T06:00:00.000Z",
      dateEnd: "2026-12-08T06:30:00.000Z",
    });
  });

  it("shifts the window when the current date changes", async () => {
    const meetingType = await createMeetingType();
    vi.setSystemTime(new Date("2026-12-08T05:00:00.000Z"));

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    expect(days).toHaveLength(14);
    expect(days[0]?.date).toBe("2026-12-08");
    expect(days.at(-1)?.date).toBe("2026-12-21");
  });

  it.each([
    { name: "unknown id", id: "99999999-9999-4999-8999-999999999999" },
    { name: "malformed id", id: "not-a-uuid" },
  ])("returns 404 for an $name", async ({ id }) => {
    const response = await listSlots(id);

    expect(response.statusCode).toBe(404);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("not_found");
    expect(error.error.message).toBe(NOT_FOUND_MESSAGE);
  });
});

describe("GET /api/meeting-types/{meetingTypeId}/slots busy intervals", () => {
  const GUEST = { name: "Анна", email: "anna@example.com", comment: "Секрет гостя" };

  async function book(meetingTypeId: string, dateStart: string) {
    const response = await app.inject({
      method: "POST",
      url: "/api/bookings",
      payload: { meetingTypeId, dateStart, guest: GUEST },
    });

    expect(response.statusCode).toBe(201);
  }

  it("returns an empty busy list for a day without bookings", async () => {
    const meetingType = await createMeetingType();

    const response = await listSlots(meetingType.id);

    const days = zApiListSlotsResponse.parse(response.json());
    expect(days.every((day) => Array.isArray(day.busy) && day.busy.length === 0)).toBe(true);
  });

  it("exposes a booked interval in busy and removes its start from slots", async () => {
    const meetingType = await createMeetingType(30);
    await book(meetingType.id, "2026-12-08T06:00:00.000Z");

    const response = await listSlots(meetingType.id);

    expect(response.statusCode).toBe(200);
    const days = zApiListSlotsResponse.parse(response.json());
    const tomorrow = days.find((day) => day.date === "2026-12-08");
    expect(tomorrow?.busy).toEqual([
      { dateStart: "2026-12-08T06:00:00.000Z", dateEnd: "2026-12-08T06:30:00.000Z" },
    ]);
    expect(startsOf(tomorrow?.slots ?? [])).not.toContain("2026-12-08T06:00:00.000Z");
  });

  it("does not leak guest data, booking id or meeting type into busy", async () => {
    const meetingType = await createMeetingType(30);
    await book(meetingType.id, "2026-12-08T06:00:00.000Z");

    const response = await listSlots(meetingType.id);
    const body = response.body;

    expect(body).not.toContain("Анна");
    expect(body).not.toContain("anna@example.com");
    expect(body).not.toContain("Секрет гостя");
    expect(body).not.toContain(meetingType.title);
    const tomorrow = zApiListSlotsResponse
      .parse(response.json())
      .find((day) => day.date === "2026-12-08");
    expect(Object.keys(tomorrow?.busy[0] ?? {}).sort()).toEqual(["dateEnd", "dateStart"]);
  });

  it("treats a booking that ends exactly at the next start as adjacent", async () => {
    const meetingType = await createMeetingType(30);
    await book(meetingType.id, "2026-12-08T06:00:00.000Z");

    const response = await listSlots(meetingType.id);

    const tomorrow = zApiListSlotsResponse
      .parse(response.json())
      .find((day) => day.date === "2026-12-08");
    expect(startsOf(tomorrow?.slots ?? [])).toContain("2026-12-08T06:30:00.000Z");
  });

  it("drops a booking from busy once its dateEnd is not in the future", async () => {
    const meetingType = await createMeetingType(30);
    await book(meetingType.id, "2026-12-08T06:00:00.000Z");
    vi.setSystemTime(new Date("2026-12-08T06:30:00.000Z"));

    const response = await listSlots(meetingType.id);

    const tomorrow = zApiListSlotsResponse
      .parse(response.json())
      .find((day) => day.date === "2026-12-08");
    expect(tomorrow?.busy).toEqual([]);
  });

  it("sorts busy intervals by dateStart", async () => {
    const meetingType = await createMeetingType(30);
    await book(meetingType.id, "2026-12-08T07:00:00.000Z");
    await book(meetingType.id, "2026-12-08T06:00:00.000Z");

    const response = await listSlots(meetingType.id);

    const tomorrow = zApiListSlotsResponse
      .parse(response.json())
      .find((day) => day.date === "2026-12-08");
    expect(tomorrow?.busy.map((interval) => interval.dateStart)).toEqual([
      "2026-12-08T06:00:00.000Z",
      "2026-12-08T07:00:00.000Z",
    ]);
  });
});
