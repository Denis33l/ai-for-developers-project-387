import { useEffect, useState } from "react";

import type { Slot } from "@app/api-client";

import { ErrorPanel } from "@/components/ErrorPanel";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { isWeekendDate, formatMoscowDayLabel, formatMoscowTime } from "@/lib/format";
import { disabledStartsOf } from "@/lib/slot-grid";
import { cn } from "@/lib/utils";
import { useSlots } from "@/queries/slots";

type SlotsCalendarProps = {
  meetingTypeId: string;
  durationMinutes: number;
  onSelectSlot?: (slot: Slot | null) => void;
  selectedSlotStart?: string | null;
};

type StartItem = {
  dateStart: string;
  dateEnd: string;
  busy: boolean;
};

const NOW_REFRESH_INTERVAL_MS = 30 * 1000;

// Текущее время для расчёта прошедших стартов; обновляется, чтобы старт не застревал как занятый после своего начала.
function useNowMs(): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, NOW_REFRESH_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, []);

  return nowMs;
}

function dayHint(date: string): string {
  return isWeekendDate(date) ? "Выходной день" : "Нет свободных слотов";
}

function dayHintId(date: string): string {
  return `day-hint-${date}`;
}

export function SlotsCalendar({
  meetingTypeId,
  durationMinutes,
  onSelectSlot,
  selectedSlotStart = null,
}: SlotsCalendarProps) {
  const query = useSlots(meetingTypeId);
  const nowMs = useNowMs();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  if (query.isPending) {
    return <LoadingSkeleton label="Загрузка слотов…" />;
  }

  if (query.isError) {
    return (
      <ErrorPanel
        message="Не удалось загрузить слоты"
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  const days = query.data.map((day) => {
    // Кэш ответа может содержать старты, которые уже начались: доступен только строго будущий старт.
    const freeSlots = day.slots.filter((slot) => Date.parse(slot.dateStart) > nowMs);

    return {
      date: day.date,
      slots: freeSlots,
      disabledStarts: disabledStartsOf({
        date: day.date,
        slots: freeSlots,
        busy: day.busy,
        durationMinutes,
        nowMs,
      }),
    };
  });
  const hasFreeSlots = days.some((day) => day.slots.length > 0);
  const hasAnyStart = days.some((day) => day.slots.length > 0 || day.disabledStarts.length > 0);

  if (!hasAnyStart) {
    return (
      <p className="text-sm text-muted-foreground">На ближайшие 14 дней свободных слотов нет</p>
    );
  }

  const selectedDay = days.find((day) => day.date === selectedDate);
  const selectedItems: StartItem[] = selectedDay
    ? [
        ...selectedDay.slots.map((slot) => ({ ...slot, busy: false })),
        ...selectedDay.disabledStarts.map((start) => ({ ...start, busy: true })),
      ].sort((left, right) => Date.parse(left.dateStart) - Date.parse(right.dateStart))
    : [];

  return (
    <div className="space-y-5">
      {hasFreeSlots ? null : (
        <p className="text-sm text-muted-foreground">На ближайшие 14 дней свободных слотов нет</p>
      )}

      <ul aria-label="Дни записи" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {days.map((day) => {
          const disabled = day.slots.length === 0 && day.disabledStarts.length === 0;
          const selected = day.date === selectedDate;
          const hint = disabled ? dayHint(day.date) : null;

          return (
            <li key={day.date}>
              <button
                aria-describedby={hint ? dayHintId(day.date) : undefined}
                aria-disabled={disabled}
                aria-pressed={selected}
                className={cn(
                  "w-full rounded-lg border bg-card px-3 py-2 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  disabled ? "cursor-not-allowed opacity-50" : "hover:border-primary/60",
                  selected && "border-primary ring-2 ring-primary/30",
                )}
                onClick={() => {
                  if (disabled) {
                    return;
                  }

                  setSelectedDate(day.date);
                  onSelectSlot?.(null);
                }}
                title={hint ?? undefined}
                type="button"
              >
                {formatMoscowDayLabel(day.date)}
              </button>
              {hint ? (
                <span className="sr-only" id={dayHintId(day.date)}>
                  {hint}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>

      {selectedDate ? (
        <div className="space-y-3">
          <h3 className="text-sm font-medium">Слоты дня</h3>
          <ul aria-label="Слоты дня" className="flex flex-wrap gap-2">
            {selectedItems.map((item) => {
              if (item.busy) {
                return (
                  <li key={item.dateStart}>
                    <button
                      aria-label={`${formatMoscowTime(item.dateStart)} занято`}
                      className="rounded-lg border bg-muted px-3 py-2 text-sm text-muted-foreground tabular-nums cursor-not-allowed line-through opacity-60"
                      disabled
                      type="button"
                    >
                      {formatMoscowTime(item.dateStart)}
                    </button>
                  </li>
                );
              }

              const selected = item.dateStart === selectedSlotStart;

              return (
                <li key={item.dateStart}>
                  <button
                    aria-pressed={selected}
                    className={cn(
                      "rounded-lg border bg-card px-3 py-2 text-sm tabular-nums transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                      selected && "border-primary ring-2 ring-primary/30",
                    )}
                    onClick={() => {
                      onSelectSlot?.({ dateStart: item.dateStart, dateEnd: item.dateEnd });
                    }}
                    title={`${formatMoscowTime(item.dateStart)}–${formatMoscowTime(item.dateEnd)}`}
                    type="button"
                  >
                    {formatMoscowTime(item.dateStart)}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Выберите день, чтобы увидеть слоты.</p>
      )}
    </div>
  );
}
