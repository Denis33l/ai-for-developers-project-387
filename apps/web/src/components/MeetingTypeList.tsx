import type { MeetingType } from "@app/api-client";

import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type MeetingTypeListProps = {
  items: MeetingType[];
  onSelect?: (meetingTypeId: string) => void;
  selectedId?: string | null;
};

export function MeetingTypeList({ items, onSelect, selectedId = null }: MeetingTypeListProps) {
  return (
    <ul aria-label="Типы встреч" className="space-y-3">
      {items.map((item) => {
        const selected = item.id === selectedId;
        const content = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{item.title}</span>
              <span className="shrink-0 text-sm text-muted-foreground">
                {formatDuration(item.durationMinutes)}
              </span>
            </span>
            {item.description ? (
              <span className="mt-1 block text-sm text-muted-foreground">{item.description}</span>
            ) : null}
          </>
        );

        return (
          <li key={item.id}>
            {onSelect ? (
              <button
                aria-pressed={selected}
                className={cn(
                  "w-full rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  selected && "border-primary ring-2 ring-primary/30",
                )}
                onClick={() => {
                  onSelect(item.id);
                }}
                type="button"
              >
                {content}
              </button>
            ) : (
              <div className="rounded-lg border bg-card p-4">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
