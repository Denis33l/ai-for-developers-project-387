import {
  zApiCreateMeetingTypeResponse,
  zApiListMeetingTypesResponse,
  zErrorResponse,
} from "@app/api-client/zod";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALIDATION_MESSAGE = "Проверьте заполнение формы";

let app: FastifyInstance;

beforeEach(() => {
  app = buildApp();
});

afterEach(async () => {
  await app.close();
});

function createMeetingType(payload: unknown) {
  return app.inject({
    method: "POST",
    url: "/api/meeting-types",
    payload: payload as Record<string, unknown>,
  });
}

function listMeetingTypes(query = "") {
  return app.inject({ method: "GET", url: `/api/meeting-types${query}` });
}

async function seedMeetingTypes(count: number) {
  for (let index = 1; index <= count; index += 1) {
    const response = await createMeetingType({
      title: `Тип ${index}`,
      durationMinutes: 30,
    });
    expect(response.statusCode).toBe(201);
  }
}

describe("POST /api/meeting-types", () => {
  it("creates a meeting type with trimmed strings and a UUID v4", async () => {
    const response = await createMeetingType({
      title: "  Консультация  ",
      description: "  Обсуждение проекта  ",
      durationMinutes: 30,
    });

    expect(response.statusCode).toBe(201);
    const body = zApiCreateMeetingTypeResponse.parse(response.json());
    expect(body).toMatchObject({
      title: "Консультация",
      description: "Обсуждение проекта",
      durationMinutes: 30,
    });
    expect(body.id).toMatch(UUID_V4);
  });

  it("omits an empty description instead of storing blank text", async () => {
    const response = await createMeetingType({
      title: "Консультация",
      description: "   ",
      durationMinutes: 45,
    });

    expect(response.statusCode).toBe(201);
    const raw = response.json() as Record<string, unknown>;
    expect(raw).not.toHaveProperty("description");
    expect(zApiCreateMeetingTypeResponse.parse(raw)).toMatchObject({
      title: "Консультация",
      durationMinutes: 45,
    });
  });

  it("ignores unknown fields", async () => {
    const response = await createMeetingType({
      title: "Консультация",
      durationMinutes: 30,
      extra: "ignored",
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).not.toHaveProperty("extra");
  });

  it.each([
    { name: "blank title", payload: { title: "   ", durationMinutes: 30 }, field: "title" },
    {
      name: "too long title",
      payload: { title: "a".repeat(101), durationMinutes: 30 },
      field: "title",
    },
    {
      name: "too long description",
      payload: { title: "Консультация", description: "a".repeat(501), durationMinutes: 30 },
      field: "description",
    },
    {
      name: "unsupported duration",
      payload: { title: "Консультация", durationMinutes: 20 },
      field: "durationMinutes",
    },
    { name: "missing duration", payload: { title: "Консультация" }, field: "durationMinutes" },
    {
      name: "duration of the wrong type",
      payload: { title: "Консультация", durationMinutes: "30" },
      field: "durationMinutes",
    },
    {
      name: "null description",
      payload: { title: "Консультация", description: null, durationMinutes: 30 },
      field: "description",
    },
  ])("rejects $name with a validation error", async ({ payload, field }) => {
    const response = await createMeetingType(payload);

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("validation_error");
    expect(error.error.message).toBe(VALIDATION_MESSAGE);
    expect(error.error.details?.map((issue) => issue.field)).toContain(field);
  });

  it("reports every missing required field", async () => {
    const response = await createMeetingType({});

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    const fields = error.error.details?.map((issue) => issue.field) ?? [];
    expect(fields).toEqual(expect.arrayContaining(["title", "durationMinutes"]));
  });

  it("returns a validation envelope for a malformed JSON body", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/meeting-types",
      headers: { "content-type": "application/json" },
      payload: '{"title":',
    });

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("validation_error");
    expect(error.error.message).toBe(VALIDATION_MESSAGE);
  });
});

describe("GET /api/meeting-types", () => {
  it("returns the first page of meeting types in creation order", async () => {
    await seedMeetingTypes(12);

    const response = await listMeetingTypes();

    expect(response.statusCode).toBe(200);
    const body = zApiListMeetingTypesResponse.parse(response.json());
    expect(body.total).toBe(12);
    expect(body.items).toHaveLength(10);
    expect(body.items.map((item) => item.title)).toEqual([
      "Тип 1",
      "Тип 2",
      "Тип 3",
      "Тип 4",
      "Тип 5",
      "Тип 6",
      "Тип 7",
      "Тип 8",
      "Тип 9",
      "Тип 10",
    ]);
  });

  it("respects limit and offset", async () => {
    await seedMeetingTypes(12);

    const response = await listMeetingTypes("?limit=5&offset=10");

    expect(response.statusCode).toBe(200);
    const body = zApiListMeetingTypesResponse.parse(response.json());
    expect(body.total).toBe(12);
    expect(body.items.map((item) => item.title)).toEqual(["Тип 11", "Тип 12"]);
  });

  it("accepts the limit boundary and an offset past the end", async () => {
    await seedMeetingTypes(3);

    const response = await listMeetingTypes("?limit=50&offset=10");

    expect(response.statusCode).toBe(200);
    const body = zApiListMeetingTypesResponse.parse(response.json());
    expect(body.items).toEqual([]);
    expect(body.total).toBe(3);
  });

  it.each([
    { name: "zero limit", query: "?limit=0", field: "limit" },
    { name: "limit above fifty", query: "?limit=51", field: "limit" },
    { name: "fractional limit", query: "?limit=1.5", field: "limit" },
    { name: "non-numeric limit", query: "?limit=abc", field: "limit" },
    { name: "repeated limit", query: "?limit=1&limit=2", field: "limit" },
    { name: "negative offset", query: "?offset=-1", field: "offset" },
    { name: "fractional offset", query: "?offset=1.5", field: "offset" },
    { name: "non-numeric offset", query: "?offset=abc", field: "offset" },
  ])("rejects $name with a validation error", async ({ query, field }) => {
    const response = await listMeetingTypes(query);

    expect(response.statusCode).toBe(400);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("validation_error");
    expect(error.error.message).toBe(VALIDATION_MESSAGE);
    expect(error.error.details?.map((issue) => issue.field)).toContain(field);
  });
});
