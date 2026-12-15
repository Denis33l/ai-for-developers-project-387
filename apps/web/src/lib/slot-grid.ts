import type { BusyInterval, Slot } from "@app/api-client";

import { isWeekendDate } from "@/lib/format";

// Правило сетки дублирует API (apps/api/src/slots.ts): 09:00 + k × 15 минут,
// старт + длительность ≤ 17:00, Europe/Moscow (UTC+3 без перехода на летнее время).
// Изменение правила нужно вносить в двух местах: это известный долг из спецификации #21.
const WORKDAY_START_MINUTES = 9 * 60;
const WORKDAY_END_MINUTES = 17 * 60;
const SLOT_STEP_MINUTES = 15;
const MINUTE_MS = 60 * 1000;

export type DisabledStart = {
  dateStart: string;
  dateEnd: string;
};

function overlapsBusy(startMs: number, endMs: number, busy: readonly BusyInterval[]): boolean {
  return busy.some((interval) => {
    const busyStart = Date.parse(interval.dateStart);
    const busyEnd = Date.parse(interval.dateEnd);
    return busyStart < endMs && startMs < busyEnd;
  });
}

/**
 * Старты сетки дня, которые строго в будущем, не входят в свободные слоты
 * и чей отрезок [start, start + duration) пересекает занятый интервал.
 */
export function disabledStartsOf({
  date,
  slots,
  busy,
  durationMinutes,
  nowMs,
}: {
  date: string;
  slots: readonly Slot[];
  busy: readonly BusyInterval[];
  durationMinutes: number;
  nowMs: number;
}): DisabledStart[] {
  if (isWeekendDate(date) || busy.length === 0) {
    return [];
  }

  const freeStarts = new Set(slots.map((slot) => slot.dateStart));
  const dayStartMs = Date.parse(`${date}T00:00:00+03:00`);
  const durationMs = durationMinutes * MINUTE_MS;
  const starts: DisabledStart[] = [];

  for (
    let minutes = WORKDAY_START_MINUTES;
    minutes + durationMinutes <= WORKDAY_END_MINUTES;
    minutes += SLOT_STEP_MINUTES
  ) {
    const startMs = dayStartMs + minutes * MINUTE_MS;
    const endMs = startMs + durationMs;
    const dateStart = new Date(startMs).toISOString();

    if (startMs <= nowMs || freeStarts.has(dateStart)) {
      continue;
    }

    if (overlapsBusy(startMs, endMs, busy)) {
      starts.push({ dateStart, dateEnd: new Date(endMs).toISOString() });
    }
  }

  return starts;
}
