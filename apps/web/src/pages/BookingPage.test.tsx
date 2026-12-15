import type { BusyInterval, DaySlots, Slot } from "@app/api-client";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, stubFetch } from "@/test/fetch";
import { makeBooking, makeDaySlots, makeMeetingType, makeSlot } from "@/test/fixtures";
import { renderWithRouter } from "@/test/render";

import { BookingPage } from "./BookingPage";

// Окно слотов в фикстурах фиксировано на декабрь 2026: время фиксируем до него, иначе старты считаются прошедшими.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-07T07:07:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const SLOTS_PATH = /^\/api\/meeting-types\/[^/]+\/slots$/;
const WINDOW_DATES = [
  "2026-12-07",
  "2026-12-08",
  "2026-12-09",
  "2026-12-10",
  "2026-12-11",
  "2026-12-12",
  "2026-12-13",
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
  "2026-12-19",
  "2026-12-20",
];

function makeWindow(daySlots: Record<string, Slot[]> = {}): DaySlots[] {
  return WINDOW_DATES.map((date) => makeDaySlots(date, daySlots[date] ?? []));
}

function listResponse(items: ReturnType<typeof makeMeetingType>[], total = items.length) {
  return jsonResponse({ items, total });
}

describe("BookingPage", () => {
  it("shows a loading state and then the public meeting types", async () => {
    let resolveResponse: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    stubFetch([{ method: "GET", path: "/api/meeting-types", respond: () => pending }]);

    renderWithRouter(<BookingPage />);

    expect(screen.getByText("Загрузка типов встреч…")).toBeInTheDocument();

    resolveResponse(
      listResponse([
        makeMeetingType({
          title: "Консультация",
          description: "Обсуждение проекта",
          durationMinutes: 30,
        }),
      ]),
    );

    expect(await screen.findByText("Консультация")).toBeInTheDocument();
    expect(screen.getByText("Обсуждение проекта")).toBeInTheDocument();
    expect(screen.getByText("30 мин")).toBeInTheDocument();
    expect(screen.queryByText("Загрузка типов встреч…")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Вход для администратора" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "На главную" })).not.toBeInTheDocument();
  });

  it("shows an empty state when there are no meeting types", async () => {
    stubFetch([{ method: "GET", path: "/api/meeting-types", respond: () => listResponse([]) }]);

    renderWithRouter(<BookingPage />);

    expect(await screen.findByText("Пока нет типов встреч")).toBeInTheDocument();
  });

  it("shows a network error and retries the request", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: () => {
          attempts += 1;
          return attempts === 1
            ? jsonResponse({ error: { code: "internal_error", message: "Сломалось" } }, 500)
            : listResponse([makeMeetingType({ title: "Консультация" })]);
        },
      },
    ]);

    renderWithRouter(<BookingPage />);

    expect(await screen.findByText("Не удалось загрузить типы встреч")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Консультация")).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("loads the next page of meeting types on demand", async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 10 }, (_unused, index) =>
      makeMeetingType({
        id: `1111111${index}-1111-4111-8111-111111111111`,
        title: `Тип ${index + 1}`,
      }),
    );
    const secondPage = [makeMeetingType({ title: "Тип 11" })];
    const { calls } = stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: (request) => {
          const url = new URL(request.url);
          const offset = Number(url.searchParams.get("offset") ?? "0");
          return offset === 0 ? listResponse(firstPage, 11) : listResponse(secondPage, 11);
        },
      },
    ]);

    renderWithRouter(<BookingPage />);

    expect(await screen.findByText("Тип 10")).toBeInTheDocument();
    expect(screen.queryByText("Тип 11")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Показать ещё" }));

    expect(await screen.findByText("Тип 11")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Показать ещё" })).not.toBeInTheDocument();
    expect(calls.some((call) => call.url.searchParams.get("offset") === "10")).toBe(true);
    expect(calls.every((call) => call.url.searchParams.get("limit") === "10")).toBe(true);
  });

  it("loads the 14-day calendar after selecting a meeting type", async () => {
    const user = userEvent.setup();
    const window = makeWindow({
      "2026-12-07": [makeSlot("2026-12-07T07:15:00.000Z"), makeSlot("2026-12-07T08:00:00.000Z")],
    });
    const { calls } = stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: () => listResponse([makeMeetingType({ title: "Консультация" })]),
      },
      { method: "GET", path: SLOTS_PATH, respond: () => jsonResponse(window) },
    ]);

    renderWithRouter(<BookingPage />);

    await user.click(await screen.findByRole("button", { name: /Консультация/ }));

    const days = await screen.findByRole("list", { name: "Дни записи" });
    const dayButtons = within(days).getAllByRole("button");
    expect(dayButtons).toHaveLength(14);
    expect(calls.some((call) => SLOTS_PATH.test(call.url.pathname))).toBe(true);

    const weekend = within(days).getByRole("button", { name: /^сб, 12 декабря$/ });
    expect(weekend).not.toBeDisabled();
    expect(weekend).toHaveAttribute("aria-disabled", "true");
    expect(weekend).toHaveAccessibleDescription("Выходной день");
    weekend.focus();
    expect(weekend).toHaveFocus();
    await user.click(weekend);
    expect(weekend).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByRole("list", { name: "Слоты дня" })).not.toBeInTheDocument();

    const emptyWorkday = within(days).getByRole("button", { name: /^вт, 8 декабря$/ });
    expect(emptyWorkday).not.toBeDisabled();
    expect(emptyWorkday).toHaveAttribute("aria-disabled", "true");
    expect(emptyWorkday).toHaveAccessibleDescription("Нет свободных слотов");
    expect(emptyWorkday).toHaveAttribute("title", "Нет свободных слотов");

    const monday = within(days).getByRole("button", { name: /^пн, 7 декабря$/ });
    expect(monday).toBeEnabled();
    await user.click(monday);

    expect(monday).toHaveAttribute("aria-pressed", "true");
    const slots = screen.getByRole("list", { name: "Слоты дня" });
    expect(
      within(slots)
        .getAllByRole("button")
        .map((slot) => slot.textContent),
    ).toEqual(["10:15", "11:00"]);
  });

  it("shows a skeleton while the slots are loading", async () => {
    const user = userEvent.setup();
    let resolveSlots: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      resolveSlots = resolve;
    });
    stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: () => listResponse([makeMeetingType({ title: "Консультация" })]),
      },
      { method: "GET", path: SLOTS_PATH, respond: () => pending },
    ]);

    renderWithRouter(<BookingPage />);

    await user.click(await screen.findByRole("button", { name: /Консультация/ }));

    expect(screen.getByText("Загрузка слотов…")).toBeInTheDocument();

    resolveSlots(
      jsonResponse(makeWindow({ "2026-12-07": [makeSlot("2026-12-07T07:15:00.000Z")] })),
    );

    expect(await screen.findByRole("list", { name: "Дни записи" })).toBeInTheDocument();
    expect(screen.queryByText("Загрузка слотов…")).not.toBeInTheDocument();
  });

  it("shows an empty state when the whole window has no slots", async () => {
    const user = userEvent.setup();
    stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: () => listResponse([makeMeetingType({ title: "Консультация" })]),
      },
      { method: "GET", path: SLOTS_PATH, respond: () => jsonResponse(makeWindow()) },
    ]);

    renderWithRouter(<BookingPage />);

    await user.click(await screen.findByRole("button", { name: /Консультация/ }));

    expect(
      await screen.findByText("На ближайшие 14 дней свободных слотов нет"),
    ).toBeInTheDocument();
  });

  it("shows a slots error and retries the request", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: () => listResponse([makeMeetingType({ title: "Консультация" })]),
      },
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () => {
          attempts += 1;
          return attempts === 1
            ? jsonResponse({ error: { code: "not_found", message: "Сломалось" } }, 500)
            : jsonResponse(makeWindow({ "2026-12-07": [makeSlot("2026-12-07T07:15:00.000Z")] }));
        },
      },
    ]);

    renderWithRouter(<BookingPage />);

    await user.click(await screen.findByRole("button", { name: /Консультация/ }));

    expect(await screen.findByText("Не удалось загрузить слоты")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByRole("list", { name: "Дни записи" })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });
});

const BOOKINGS_PATH = "/api/bookings";
const SLOT_START = "2026-12-08T06:00:00.000Z";
const NEXT_SLOT_START = "2026-12-08T06:30:00.000Z";
const SLOT_UNAVAILABLE_MESSAGE =
  "Это время уже недоступно. Обновите список слотов и выберите другое.";

const MEETING_TYPES_ROUTE = {
  method: "GET",
  path: "/api/meeting-types",
  respond: () => listResponse([makeMeetingType({ title: "Консультация" })]),
};

function slotsRoute(slots: Slot[] | (() => Slot[])) {
  return {
    method: "GET",
    path: SLOTS_PATH,
    respond: () => {
      const current = typeof slots === "function" ? slots() : slots;
      return jsonResponse(makeWindow({ "2026-12-08": current }));
    },
  };
}

async function openGuestForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: /Консультация/ }));
  await user.click(await screen.findByRole("button", { name: /^вт, 8 декабря$/ }));
  await user.click(await screen.findByRole("button", { name: "09:00" }));
}

async function fillGuest(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Имя"), "Анна");
  await user.type(screen.getByLabelText("Email"), "Anna@Example.COM");
  await user.type(screen.getByLabelText("Комментарий"), "Позвоните за 5 минут");
}

describe("BookingPage booking flow", () => {
  it("shows the guest form with labelled fields after a slot is picked", async () => {
    const user = userEvent.setup();
    stubFetch([MEETING_TYPES_ROUTE, slotsRoute([makeSlot(SLOT_START)])]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);

    expect(screen.getByLabelText("Имя")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Комментарий")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Подтвердить" })).toBeInTheDocument();
  });

  it("validates guest fields on the client before sending", async () => {
    const user = userEvent.setup();
    const { calls } = stubFetch([
      MEETING_TYPES_ROUTE,
      slotsRoute([makeSlot(SLOT_START)]),
      { method: "POST", path: BOOKINGS_PATH, respond: () => jsonResponse(makeBooking(), 201) },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);

    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(screen.getByText("Укажите имя от 1 до 100 символов")).toBeInTheDocument();
    expect(screen.getByText("Укажите корректный email")).toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toHaveAttribute("aria-invalid", "true");
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(0);
  });

  it.each(["a@b.c", "a@b.12", "a..b@x.co"])(
    "rejects the client-invalid email %s before sending",
    async (email) => {
      const user = userEvent.setup();
      const { calls } = stubFetch([
        MEETING_TYPES_ROUTE,
        slotsRoute([makeSlot(SLOT_START)]),
        { method: "POST", path: BOOKINGS_PATH, respond: () => jsonResponse(makeBooking(), 201) },
      ]);

      renderWithRouter(<BookingPage />);
      await openGuestForm(user);
      await user.type(screen.getByLabelText("Имя"), "Анна");
      await user.type(screen.getByLabelText("Email"), email);
      await user.click(screen.getByRole("button", { name: "Подтвердить" }));

      expect(screen.getByText("Укажите корректный email")).toBeInTheDocument();
      expect(calls.filter((call) => call.method === "POST")).toHaveLength(0);
    },
  );

  it("confirms the booking with type, Moscow time and guest details", async () => {
    const user = userEvent.setup();
    let postedBody: unknown;
    const { calls } = stubFetch([
      MEETING_TYPES_ROUTE,
      slotsRoute([makeSlot(SLOT_START), makeSlot(NEXT_SLOT_START)]),
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: async (request) => {
          postedBody = await request.json();
          return jsonResponse(
            makeBooking({
              guest: {
                name: "Анна",
                email: "Anna@Example.COM",
                comment: "Позвоните за 5 минут",
              },
            }),
            201,
          );
        },
      },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Запись подтверждена")).toBeInTheDocument();
    const banner = screen.getByRole("status");
    expect(within(banner).getByText("Консультация, вт, 8 декабря в 09:00")).toBeInTheDocument();

    const details = screen.getByRole("region", { name: "Детали записи" });
    expect(within(details).getByText("Консультация")).toBeInTheDocument();
    expect(within(details).getByText("вт, 8 декабря в 09:00")).toBeInTheDocument();
    expect(within(details).getByText("Анна")).toBeInTheDocument();
    expect(within(details).getByText("Anna@Example.COM")).toBeInTheDocument();
    expect(within(details).getByText("Позвоните за 5 минут")).toBeInTheDocument();
    expect(within(details).queryByText(/Номер записи/)).not.toBeInTheDocument();
    expect(screen.queryByText("22222222-2222-4222-8222-222222222222")).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Записаться ещё" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "На главную" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "На главную" })).toBeInTheDocument();
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    expect(postedBody).toEqual({
      meetingTypeId: "11111111-1111-4111-8111-111111111111",
      dateStart: SLOT_START,
      guest: { name: "Анна", email: "Anna@Example.COM", comment: "Позвоните за 5 минут" },
    });
  });

  it("omits an empty comment from the request", async () => {
    const user = userEvent.setup();
    let postedBody: unknown;
    stubFetch([
      MEETING_TYPES_ROUTE,
      slotsRoute([makeSlot(SLOT_START)]),
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: async (request) => {
          postedBody = await request.json();
          return jsonResponse(makeBooking(), 201);
        },
      },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await user.type(screen.getByLabelText("Имя"), "Анна");
    await user.type(screen.getByLabelText("Email"), "anna@example.com");
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Запись подтверждена")).toBeInTheDocument();
    expect(postedBody).toEqual({
      meetingTypeId: "11111111-1111-4111-8111-111111111111",
      dateStart: SLOT_START,
      guest: { name: "Анна", email: "anna@example.com" },
    });
  });

  it("maps a server validation error to the matching field", async () => {
    const user = userEvent.setup();
    stubFetch([
      MEETING_TYPES_ROUTE,
      slotsRoute([makeSlot(SLOT_START)]),
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: () =>
          jsonResponse(
            {
              error: {
                code: "validation_error",
                message: "Проверьте заполнение формы",
                details: [{ field: "guest.email", message: "Укажите корректный email" }],
              },
            },
            400,
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Проверьте заполнение формы")).toBeInTheDocument();
    expect(screen.getByText("Укажите корректный email")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Email")).toHaveValue("Anna@Example.COM");
  });

  it("keeps guest input after a conflict, refetches slots and offers a refresh", async () => {
    const user = userEvent.setup();
    let slotsCalls = 0;
    const { calls } = stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () => {
          slotsCalls += 1;
          return jsonResponse(
            slotsCalls === 1
              ? makeWindow({ "2026-12-08": [makeSlot(SLOT_START), makeSlot(NEXT_SLOT_START)] })
              : windowWithBusy(
                  "2026-12-08",
                  [makeSlot(NEXT_SLOT_START)],
                  [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
                ),
          );
        },
      },
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: () =>
          jsonResponse(
            { error: { code: "slot_not_available", message: "Другое сообщение о занятости" } },
            409,
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText(SLOT_UNAVAILABLE_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText("Другое сообщение о занятости")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toHaveValue("Анна");
    expect(screen.getByLabelText("Email")).toHaveValue("Anna@Example.COM");
    expect(screen.getByLabelText("Комментарий")).toHaveValue("Позвоните за 5 минут");

    expect(await screen.findByRole("button", { name: "Обновить слоты" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Подтвердить" })).not.toBeInTheDocument();

    const form = screen.getByLabelText("Имя").closest("form");
    if (!form) {
      throw new Error("Expected the guest form");
    }

    fireEvent.submit(form);
    expect(screen.queryByRole("button", { name: "Подтвердить" })).not.toBeInTheDocument();
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);

    await waitFor(() => {
      expect(slotsCalls).toBeGreaterThan(1);
    });
    expect(screen.getByRole("button", { name: "09:30" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "09:00 занято" })).toBeDisabled();

    const callsBeforeRefresh = slotsCalls;
    await user.click(screen.getByRole("button", { name: "Обновить слоты" }));
    await waitFor(() => {
      expect(slotsCalls).toBeGreaterThan(callsBeforeRefresh);
    });

    await user.click(screen.getByRole("button", { name: "09:30" }));
    expect(screen.getByRole("button", { name: "Подтвердить" })).toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toHaveValue("Анна");
    expect(screen.getByLabelText("Email")).toHaveValue("Anna@Example.COM");
    expect(screen.getByLabelText("Комментарий")).toHaveValue("Позвоните за 5 минут");
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });

  it("returns to type selection and drops the stale type after a 404", async () => {
    const user = userEvent.setup();
    let meetingTypesCalls = 0;
    stubFetch([
      {
        method: "GET",
        path: "/api/meeting-types",
        respond: () => {
          meetingTypesCalls += 1;
          return meetingTypesCalls === 1
            ? listResponse([makeMeetingType({ title: "Консультация" })])
            : listResponse([]);
        },
      },
      slotsRoute([makeSlot(SLOT_START)]),
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: () =>
          jsonResponse({ error: { code: "not_found", message: "Тип встречи не найден" } }, 404),
      },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Тип встречи не найден")).toBeInTheDocument();
    expect(
      screen.getByText("Выберите тип встречи, чтобы увидеть свободные слоты."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Подтвердить" })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(meetingTypesCalls).toBeGreaterThan(1);
    });
    expect(await screen.findByText("Пока нет типов встреч")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Консультация/ })).not.toBeInTheDocument();
  });

  it("retries the booking request after a network failure", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    stubFetch([
      MEETING_TYPES_ROUTE,
      slotsRoute([makeSlot(SLOT_START)]),
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: () => {
          attempts += 1;
          if (attempts === 1) {
            throw new TypeError("network down");
          }

          return jsonResponse(makeBooking(), 201);
        },
      },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(
      await screen.findByText("Не удалось создать запись. Попробуйте ещё раз."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Запись подтверждена")).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("resets to slot selection and refetches slots for another booking", async () => {
    const user = userEvent.setup();
    let slotsCalls = 0;
    stubFetch([
      MEETING_TYPES_ROUTE,
      slotsRoute(() => {
        slotsCalls += 1;
        return [makeSlot(SLOT_START), makeSlot(NEXT_SLOT_START)];
      }),
      { method: "POST", path: BOOKINGS_PATH, respond: () => jsonResponse(makeBooking(), 201) },
    ]);

    renderWithRouter(<BookingPage />);
    await openGuestForm(user);
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));
    expect(await screen.findByText("Запись подтверждена")).toBeInTheDocument();

    const callsBeforeReset = slotsCalls;
    await user.click(screen.getByRole("button", { name: "Записаться ещё" }));

    expect(screen.queryByText("Запись подтверждена")).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Дни записи" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Подтвердить" })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(slotsCalls).toBeGreaterThan(callsBeforeReset);
    });
  });
});

function windowWithBusy(date: string, slots: Slot[], busy: BusyInterval[]): DaySlots[] {
  return WINDOW_DATES.map((windowDate) =>
    windowDate === date ? makeDaySlots(windowDate, slots, busy) : makeDaySlots(windowDate, [], []),
  );
}

describe("BookingPage busy starts", () => {
  const TUESDAY = "2026-12-08";
  const NOW_BEFORE_WINDOW = "2026-12-07T07:07:00.000Z";

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW_BEFORE_WINDOW));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function openTuesday(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: /Консультация/ }));
    await user.click(await screen.findByRole("button", { name: /^вт, 8 декабря$/ }));
    return screen.getByRole("list", { name: "Слоты дня" });
  }

  it("shows starts overlapping a busy interval as disabled with the label «занято»", async () => {
    const user = userEvent.setup();
    // Бронь 09:00–09:30 по Москве (06:00–06:30 UTC): 09:00 занят, 09:15 пересекается частично.
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () =>
          jsonResponse(
            windowWithBusy(
              TUESDAY,
              [makeSlot(NEXT_SLOT_START), makeSlot("2026-12-08T07:00:00.000Z")],
              [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
            ),
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    const slots = await openTuesday(user);

    const nineOClock = within(slots).getByRole("button", { name: "09:00 занято" });
    expect(nineOClock).toBeDisabled();
    expect(within(slots).getByRole("button", { name: "09:15 занято" })).toBeDisabled();
    expect(within(slots).getByRole("button", { name: "09:30" })).toBeEnabled();
  });

  it("does not select a busy start on click", async () => {
    const user = userEvent.setup();
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () =>
          jsonResponse(
            windowWithBusy(
              TUESDAY,
              [makeSlot(NEXT_SLOT_START)],
              [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
            ),
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    const slots = await openTuesday(user);

    await user.click(within(slots).getByRole("button", { name: "09:00 занято" }));

    expect(screen.queryByLabelText("Имя")).not.toBeInTheDocument();
    expect(screen.getByText("Выберите свободный слот, чтобы записаться.")).toBeInTheDocument();
  });

  it("keeps a start that begins exactly when a busy interval ends available", async () => {
    const user = userEvent.setup();
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () =>
          jsonResponse(
            windowWithBusy(
              TUESDAY,
              [makeSlot(NEXT_SLOT_START)],
              [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
            ),
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    const slots = await openTuesday(user);

    await user.click(within(slots).getByRole("button", { name: "09:30" }));

    expect(await screen.findByLabelText("Имя")).toBeInTheDocument();
  });

  it("does not show past starts as disabled", async () => {
    const user = userEvent.setup();
    vi.setSystemTime(new Date("2026-12-08T06:10:00.000Z"));
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () =>
          jsonResponse(
            windowWithBusy(
              TUESDAY,
              [makeSlot("2026-12-08T07:00:00.000Z")],
              [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
            ),
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    const slots = await openTuesday(user);

    expect(within(slots).queryByRole("button", { name: "09:00 занято" })).not.toBeInTheDocument();
    expect(within(slots).getByRole("button", { name: "09:15 занято" })).toBeDisabled();
  });

  it("marks the booked start as disabled after a 201 refetch", async () => {
    const user = userEvent.setup();
    let slotsCalls = 0;
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () => {
          slotsCalls += 1;
          return jsonResponse(
            slotsCalls === 1
              ? windowWithBusy(TUESDAY, [makeSlot(SLOT_START), makeSlot(NEXT_SLOT_START)], [])
              : windowWithBusy(
                  TUESDAY,
                  [makeSlot(NEXT_SLOT_START)],
                  [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
                ),
          );
        },
      },
      { method: "POST", path: BOOKINGS_PATH, respond: () => jsonResponse(makeBooking(), 201) },
    ]);

    renderWithRouter(<BookingPage />);
    const slots = await openTuesday(user);
    await user.click(within(slots).getByRole("button", { name: "09:00" }));
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Запись подтверждена")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "09:00 занято" })).toBeDisabled();
    expect(slotsCalls).toBeGreaterThan(1);
  });

  it("keeps the raced start disabled after a 409 and preserves guest input", async () => {
    const user = userEvent.setup();
    let slotsCalls = 0;
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () => {
          slotsCalls += 1;
          return jsonResponse(
            slotsCalls === 1
              ? windowWithBusy(TUESDAY, [makeSlot(SLOT_START), makeSlot(NEXT_SLOT_START)], [])
              : windowWithBusy(
                  TUESDAY,
                  [makeSlot(NEXT_SLOT_START)],
                  [{ dateStart: SLOT_START, dateEnd: NEXT_SLOT_START }],
                ),
          );
        },
      },
      {
        method: "POST",
        path: BOOKINGS_PATH,
        respond: () =>
          jsonResponse({ error: { code: "slot_not_available", message: "Занято" } }, 409),
      },
    ]);

    renderWithRouter(<BookingPage />);
    const slots = await openTuesday(user);
    await user.click(within(slots).getByRole("button", { name: "09:00" }));
    await fillGuest(user);
    await user.click(screen.getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText(SLOT_UNAVAILABLE_MESSAGE)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "09:00 занято" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Обновить слоты" })).toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toHaveValue("Анна");
    expect(screen.getByLabelText("Email")).toHaveValue("Anna@Example.COM");
    expect(screen.getByLabelText("Комментарий")).toHaveValue("Позвоните за 5 минут");
  });

  it("keeps a day with only busy starts selectable without the empty-window message", async () => {
    const user = userEvent.setup();
    // Весь рабочий день 09:00–17:00 по Москве занят: свободных стартов нет.
    stubFetch([
      MEETING_TYPES_ROUTE,
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () =>
          jsonResponse(
            windowWithBusy(
              TUESDAY,
              [],
              [{ dateStart: SLOT_START, dateEnd: "2026-12-08T14:00:00.000Z" }],
            ),
          ),
      },
    ]);

    renderWithRouter(<BookingPage />);
    await user.click(await screen.findByRole("button", { name: /Консультация/ }));

    const days = await screen.findByRole("list", { name: "Дни записи" });
    const tuesday = within(days).getByRole("button", { name: /^вт, 8 декабря$/ });
    expect(tuesday).toHaveAttribute("aria-disabled", "false");
    expect(screen.getByText("На ближайшие 14 дней свободных слотов нет")).toBeInTheDocument();

    await user.click(tuesday);

    const slots = screen.getByRole("list", { name: "Слоты дня" });
    expect(within(slots).getByRole("button", { name: "09:00 занято" })).toBeDisabled();
    expect(within(slots).getByRole("button", { name: "16:30 занято" })).toBeDisabled();
    expect(within(slots).queryByRole("button", { name: /^\d{2}:\d{2}$/ })).not.toBeInTheDocument();
  });
});
