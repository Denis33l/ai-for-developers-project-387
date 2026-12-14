import { Link } from "react-router";

import { CreateMeetingTypeForm } from "@/components/CreateMeetingTypeForm";
import { MeetingTypesPanel } from "@/components/MeetingTypesPanel";
import { UpcomingBookingsPanel } from "@/components/UpcomingBookingsPanel";

export function AdminPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="font-semibold">Админка</span>
          <Link
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            to="/"
          >
            На главную
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-6 py-12 lg:grid-cols-2">
        <div className="space-y-10">
          <section aria-labelledby="create-meeting-type-heading" className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-3xl font-semibold tracking-tight">Админка</h1>
              <p className="text-muted-foreground">
                Создайте тип встречи — гость сможет на него записаться.
              </p>
            </div>

            <div className="space-y-4 rounded-lg border p-4">
              <h2 className="text-xl font-semibold tracking-tight" id="create-meeting-type-heading">
                Новый тип встречи
              </h2>
              <CreateMeetingTypeForm />
            </div>
          </section>

          <section aria-labelledby="admin-meeting-types-heading" className="space-y-4">
            <h2 className="text-2xl font-semibold tracking-tight" id="admin-meeting-types-heading">
              Типы встреч
            </h2>
            <MeetingTypesPanel />
          </section>
        </div>

        <section aria-labelledby="admin-upcoming-bookings-heading" className="space-y-4">
          <h2
            className="text-2xl font-semibold tracking-tight"
            id="admin-upcoming-bookings-heading"
          >
            Предстоящие встречи
          </h2>
          <UpcomingBookingsPanel />
        </section>
      </main>
    </div>
  );
}
