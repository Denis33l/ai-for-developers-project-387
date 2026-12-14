import {
  zApiListMeetingTypesQuery,
  zCreateBookingRequest,
  zCreateMeetingTypeRequest,
} from "@app/api-client/zod";

import { validationError, type ErrorResponse, type ValidationIssue } from "./errors.js";
import type { CreateBookingInput, CreateMeetingTypeInput } from "./store.js";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; response: ErrorResponse };

const FIELD_MESSAGES: Record<string, string> = {
  title: "Укажите название от 1 до 100 символов",
  description: "Описание не должно превышать 500 символов",
  durationMinutes: "Выберите длительность от 15 до 240 минут",
  meetingTypeId: "Выберите тип встречи",
  dateStart: "Выберите свободное время",
  "guest.name": "Укажите имя от 1 до 100 символов",
  "guest.email": "Укажите корректный email",
  "guest.comment": "Комментарий не должен превышать 500 символов",
  limit: "Укажите limit от 1 до 50",
  offset: "Укажите offset целым числом не меньше 0",
};

const DEFAULT_LIMIT = 10;
const DEFAULT_OFFSET = 0;

type ZodIssueLike = { path: ReadonlyArray<PropertyKey> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

function fieldOf(issue: ZodIssueLike): string {
  return issue.path.map(String).join(".");
}

function issuesFrom(error: { issues: ReadonlyArray<ZodIssueLike> }): ValidationIssue[] {
  const seen = new Set<string>();
  const issues: ValidationIssue[] = [];

  for (const issue of error.issues) {
    const field = fieldOf(issue);
    if (seen.has(field)) {
      continue;
    }

    seen.add(field);
    issues.push({ field, message: FIELD_MESSAGES[field] ?? "Проверьте значение поля" });
  }

  return issues;
}

export function parseCreateMeetingTypeBody(body: unknown): ParseResult<CreateMeetingTypeInput> {
  const source = isRecord(body) ? body : {};
  const description = trimString(source.description);
  const candidate: Record<string, unknown> = {
    title: trimString(source.title),
    durationMinutes: source.durationMinutes,
  };

  if (description !== undefined && description !== "") {
    candidate.description = description;
  }

  const parsed = zCreateMeetingTypeRequest.safeParse(candidate);
  if (!parsed.success) {
    return { ok: false, response: validationError(issuesFrom(parsed.error)) };
  }

  return { ok: true, value: parsed.data };
}

export function parseCreateBookingBody(body: unknown): ParseResult<CreateBookingInput> {
  const source = isRecord(body) ? body : {};
  const guestSource = isRecord(source.guest) ? source.guest : {};
  const comment = trimString(guestSource.comment);
  const guest: Record<string, unknown> = {
    name: trimString(guestSource.name),
    email: trimString(guestSource.email),
  };

  if (comment !== undefined && comment !== "") {
    guest.comment = comment;
  }

  const parsed = zCreateBookingRequest.safeParse({
    meetingTypeId: source.meetingTypeId,
    dateStart: source.dateStart,
    guest,
  });

  if (!parsed.success) {
    return { ok: false, response: validationError(issuesFrom(parsed.error)) };
  }

  return { ok: true, value: parsed.data };
}

function parseIntegerParam(
  raw: unknown,
  fallback: number,
  field: "limit" | "offset",
  issues: ValidationIssue[],
): number {
  if (raw === undefined) {
    return fallback;
  }

  if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
    issues.push({ field, message: FIELD_MESSAGES[field] ?? "Проверьте значение поля" });
    return fallback;
  }

  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    issues.push({ field, message: FIELD_MESSAGES[field] ?? "Проверьте значение поля" });
    return fallback;
  }

  return value;
}

export function parseMeetingTypesQuery(
  query: unknown,
): ParseResult<{ limit: number; offset: number }> {
  const source = isRecord(query) ? query : {};
  const issues: ValidationIssue[] = [];
  const limit = parseIntegerParam(source.limit, DEFAULT_LIMIT, "limit", issues);
  const offset = parseIntegerParam(source.offset, DEFAULT_OFFSET, "offset", issues);

  if (issues.length > 0) {
    return { ok: false, response: validationError(issues) };
  }

  const parsed = zApiListMeetingTypesQuery.safeParse({ limit, offset });
  if (!parsed.success) {
    return { ok: false, response: validationError(issuesFrom(parsed.error)) };
  }

  return { ok: true, value: parsed.data };
}
