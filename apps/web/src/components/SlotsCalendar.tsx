import { useState } from "react";

import type { Slot } from "@app/api-client";

import { ErrorPanel } from "@/components/ErrorPanel";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { isWeekendDate, formatMoscowDayLabel, formatMoscowTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSlots } from "@/queries/slots";

type SlotsCalendarProps = {
  meetingTypeId: string;
  onSelectSlot?: (slot: Slot | null) => void;
  selectedSlotStart?: string | null;
};

function dayHint(date: string): string {
  return isWeekendDate(date) ? "Выходной день" : "Нет свободных слотов";
}

function dayHintId(date: string): string {
  return `day-hint-${date}`;
}

export function SlotsCalendar({
  meetingTypeId,
  onSelectSlot,
  selectedSlotStart = null,
}: SlotsCalendarProps) {
  const query = useSlots(meetingTypeId);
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

  const days = query.data;
  const hasAnySlots = days.some((day) => day.slots.length > 0);

  if (!hasAnySlots) {
    return (
      <p className="text-sm text-muted-foreground">На ближайшие 14 дней свободных слотов нет</p>
    );
  }

  const selectedDay = days.find((day) => day.date === selectedDate);
  const selectedSlots: Slot[] = selectedDay?.slots ?? [];

  return (
    <div className="space-y-5">
      <ul aria-label="Дни записи" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {days.map((day) => {
          const disabled = day.slots.length === 0;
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
          <h3 className="text-sm font-medium">Свободные слоты</h3>
          <ul aria-label="Свободные слоты" className="flex flex-wrap gap-2">
            {selectedSlots.map((slot) => {
              const selected = slot.dateStart === selectedSlotStart;

              return (
                <li key={slot.dateStart}>
                  <button
                    aria-pressed={selected}
                    className={cn(
                      "rounded-lg border bg-card px-3 py-2 text-sm tabular-nums transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                      selected && "border-primary ring-2 ring-primary/30",
                    )}
                    onClick={() => {
                      onSelectSlot?.(slot);
                    }}
                    title={`${formatMoscowTime(slot.dateStart)}–${formatMoscowTime(slot.dateEnd)}`}
                    type="button"
                  >
                    {formatMoscowTime(slot.dateStart)}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Выберите день, чтобы увидеть свободные слоты.
        </p>
      )}
    </div>
  );
}
