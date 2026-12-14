import type { Booking } from "@app/api-client";

import { ErrorPanel } from "@/components/ErrorPanel";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { Button } from "@/components/ui/button";
import { formatDuration, formatMoscowDateTime, formatMoscowTime } from "@/lib/format";
import { useUpcomingBookings } from "@/queries/bookings";

const MS_PER_MINUTE = 60_000;

function BookingRow({ booking }: { booking: Booking }) {
  const start = new Date(booking.dateStart);
  const end = new Date(booking.dateEnd);
  const durationMinutes = Math.round((end.getTime() - start.getTime()) / MS_PER_MINUTE);

  return (
    <li className="space-y-1 rounded-lg border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">{booking.meetingType.title}</p>
        <p className="text-sm text-muted-foreground">
          {formatMoscowDateTime(booking.dateStart)}
          {" – "}
          {formatMoscowTime(booking.dateEnd)}
          {" · "}
          {formatDuration(durationMinutes)}
        </p>
      </div>
      <p className="text-sm">{booking.guest.name}</p>
      <p className="break-all text-sm text-muted-foreground">{booking.guest.email}</p>
      {booking.guest.comment ? (
        <p className="text-sm text-muted-foreground">{booking.guest.comment}</p>
      ) : null}
      <p className="break-all font-mono text-xs text-muted-foreground">{booking.id}</p>
    </li>
  );
}

export function UpcomingBookingsPanel() {
  const query = useUpcomingBookings();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          Обновить
        </Button>
        {query.dataUpdatedAt > 0 ? (
          <p aria-live="polite" className="text-xs text-muted-foreground">
            Обновлено в {formatMoscowTime(new Date(query.dataUpdatedAt).toISOString())}
          </p>
        ) : null}
      </div>

      {query.isPending ? <LoadingSkeleton label="Загрузка предстоящих встреч…" /> : null}

      {query.isError ? (
        <ErrorPanel
          message="Не удалось загрузить предстоящие встречи"
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : null}

      {query.isSuccess && query.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Пока нет предстоящих встреч</p>
      ) : null}

      {query.isSuccess && query.data.length > 0 ? (
        <ul aria-label="Предстоящие встречи" className="space-y-3">
          {query.data.map((booking) => (
            <BookingRow booking={booking} key={booking.id} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
