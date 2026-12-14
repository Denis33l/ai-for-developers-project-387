import { Link } from "react-router";

import { Button } from "@/components/ui/button";

const steps = [
  "Администратор публикует свободные слоты",
  "Гость выбирает подходящее время",
  "Запись подтверждена — встреча в календаре",
];

export function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <span className="font-semibold">Запись на звонок</span>
          <Link
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            to="/admin"
          >
            Вход для администратора
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-12 px-6 py-12">
        <section className="space-y-4">
          <h1 className="text-4xl font-semibold tracking-tight">Запись на звонок</h1>
          <p className="text-lg text-muted-foreground">
            Администратор публикует свободное время, а гость выбирает подходящий слот и записывается
            на звонок без регистрации.
          </p>
          <Button asChild size="lg">
            <Link to="/book">Записаться</Link>
          </Button>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">Как это работает</h2>
          <ol className="space-y-3">
            {steps.map((step, index) => (
              <li className="flex items-start gap-3" key={step}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-medium">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
