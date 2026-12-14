const MOSCOW_TIME_ZONE = "Europe/Moscow";
const MOSCOW_UTC_OFFSET_HOURS = 3;

const moscowTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MOSCOW_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const moscowDayFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MOSCOW_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "long",
});

const moscowDateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: MOSCOW_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

const moscowDayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MOSCOW_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatDuration(minutes: number): string {
  return `${minutes} мин`;
}

export function formatMoscowTime(iso: string): string {
  return moscowTimeFormatter.format(new Date(iso));
}

export function formatMoscowDateTime(iso: string): string {
  return moscowDateTimeFormatter.format(new Date(iso));
}

export function formatMoscowDateTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const sameDay = moscowDayKeyFormatter.format(start) === moscowDayKeyFormatter.format(end);
  const endLabel = sameDay ? moscowTimeFormatter.format(end) : moscowDateTimeFormatter.format(end);
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);

  return `${moscowDateTimeFormatter.format(start)} – ${endLabel} · ${formatDuration(minutes)}`;
}

function moscowNoon(date: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return new Date(Number.NaN);
  }

  return new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      12 - MOSCOW_UTC_OFFSET_HOURS,
    ),
  );
}

export function formatMoscowDayLabel(date: string): string {
  return moscowDayFormatter.format(moscowNoon(date));
}

export function isWeekendDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) {
    return false;
  }

  const weekday = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  ).getUTCDay();

  return weekday === 0 || weekday === 6;
}
