import type { Booking, CreateMeetingTypeRequest, MeetingType } from "@app/api-client";
import { focusManager } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type FetchRoute, jsonResponse, stubFetch } from "@/test/fetch";
import { makeBooking, makeMeetingType } from "@/test/fixtures";
import { renderWithRouter } from "@/test/render";

import { AdminPage } from "./AdminPage";

const BOOKINGS_PATH = "/api/bookings";
const MEETING_TYPES_PATH = "/api/meeting-types";

function bookingsRoute(items: Booking[] | (() => Booking[])): FetchRoute {
  return {
    method: "GET",
    path: BOOKINGS_PATH,
    respond: () => {
      const current = typeof items === "function" ? items() : items;
      return jsonResponse(current);
    },
  };
}

const DURATIONS = Array.from({ length: 16 }, (_unused, index) => 15 + index * 15);

function listResponse(items: MeetingType[], total = items.length) {
  return jsonResponse({ items, total });
}

function stubMeetingTypes(items: MeetingType[]) {
  return stubFetch([
    { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse(items) },
    bookingsRoute([]),
  ]);
}

describe("AdminPage", () => {
  it("shows the creation form with every allowed duration and the types list", async () => {
    let resolveResponse: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => pending },
      bookingsRoute([]),
    ]);

    renderWithRouter(<AdminPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Админка" })).toBeInTheDocument();
    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("Админка")).toBeInTheDocument();
    expect(within(banner).queryByText("Панель администратора")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Название")).toBeInTheDocument();
    expect(screen.getByLabelText("Описание")).toBeInTheDocument();

    const duration = screen.getByLabelText("Длительность") as HTMLSelectElement;
    expect(duration).toHaveValue("30");
    expect(Array.from(duration.options).map((option) => Number(option.value))).toEqual(DURATIONS);

    expect(screen.getByText("Загрузка типов встреч…")).toBeInTheDocument();

    resolveResponse(listResponse([makeMeetingType({ title: "Консультация" })]));

    const list = await screen.findByRole("list", { name: "Типы встреч" });
    expect(within(list).getByText("Консультация")).toBeInTheDocument();
  });

  it("creates a meeting type, clears the form and refreshes the list", async () => {
    const user = userEvent.setup();
    const createdTypes: MeetingType[] = [];
    const postedBodies: CreateMeetingTypeRequest[] = [];
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse(createdTypes) },
      bookingsRoute([]),
      {
        method: "POST",
        path: MEETING_TYPES_PATH,
        respond: async (request) => {
          const body = (await request.json()) as CreateMeetingTypeRequest;
          postedBodies.push(body);
          const created = makeMeetingType({ ...body, id: "22222222-2222-4222-8222-222222222222" });
          createdTypes.push(created);
          return jsonResponse(created, 201);
        },
      },
    ]);

    renderWithRouter(<AdminPage />);

    const title = screen.getByLabelText("Название");
    const description = screen.getByLabelText("Описание");
    const duration = screen.getByLabelText("Длительность");

    await user.type(title, "  Консультация  ");
    await user.type(description, "   ");
    await user.selectOptions(duration, "45");
    await user.click(screen.getByRole("button", { name: "Создать тип встречи" }));

    expect(await screen.findByText("Тип встречи «Консультация» создан")).toBeInTheDocument();
    expect(title).toHaveValue("");
    expect(description).toHaveValue("");
    expect(duration).toHaveValue("30");
    expect(postedBodies).toEqual([{ title: "Консультация", durationMinutes: 45 }]);

    const list = await screen.findByRole("list", { name: "Типы встреч" });
    expect(await within(list).findByText("Консультация")).toBeInTheDocument();
  });

  it("validates the title and description before sending", async () => {
    const user = userEvent.setup();
    const { calls } = stubMeetingTypes([]);

    renderWithRouter(<AdminPage />);

    await user.click(screen.getByRole("button", { name: "Создать тип встречи" }));
    expect(screen.getByText("Укажите название от 1 до 100 символов")).toBeInTheDocument();
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(0);

    await user.type(screen.getByLabelText("Название"), "Консультация");
    fireEvent.change(screen.getByLabelText("Описание"), { target: { value: "a".repeat(501) } });
    await user.click(screen.getByRole("button", { name: "Создать тип встречи" }));

    expect(screen.getByText("Описание не должно превышать 500 символов")).toBeInTheDocument();
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(0);
  });

  it("maps a server validation error to the form fields", async () => {
    const user = userEvent.setup();
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute([]),
      {
        method: "POST",
        path: MEETING_TYPES_PATH,
        respond: () =>
          jsonResponse(
            {
              error: {
                code: "validation_error",
                message: "Проверьте заполнение формы",
                details: [
                  { field: "title", message: "Название не подошло" },
                  { field: "durationMinutes", message: "Длительность не подошла" },
                ],
              },
            },
            400,
          ),
      },
    ]);

    renderWithRouter(<AdminPage />);

    await user.type(screen.getByLabelText("Название"), "Консультация");
    await user.click(screen.getByRole("button", { name: "Создать тип встречи" }));

    expect(await screen.findByText("Проверьте заполнение формы")).toBeInTheDocument();
    expect(screen.getByText("Название не подошло")).toBeInTheDocument();
    expect(screen.getByText("Длительность не подошла")).toBeInTheDocument();
  });

  it("loads the next page of meeting types on demand", async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 10 }, (_unused, index) =>
      makeMeetingType({
        id: `3333333${index}-3333-4333-8333-333333333333`,
        title: `Тип ${index + 1}`,
      }),
    );
    const secondPage = [makeMeetingType({ title: "Тип 11" }), makeMeetingType({ title: "Тип 12" })];
    stubFetch([
      {
        method: "GET",
        path: MEETING_TYPES_PATH,
        respond: (request) => {
          const offset = Number(new URL(request.url).searchParams.get("offset") ?? "0");
          return offset === 0 ? listResponse(firstPage, 12) : listResponse(secondPage, 12);
        },
      },
      bookingsRoute([]),
    ]);

    renderWithRouter(<AdminPage />);

    expect(await screen.findByText("Тип 10")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Показать ещё" }));

    expect(await screen.findByText("Тип 12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Показать ещё" })).not.toBeInTheDocument();
  });

  it("shows empty, loading and error states for the types list", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    stubFetch([
      {
        method: "GET",
        path: MEETING_TYPES_PATH,
        respond: () => {
          attempts += 1;
          if (attempts === 1) {
            return jsonResponse({ error: { code: "internal_error", message: "Сломалось" } }, 500);
          }

          return listResponse([]);
        },
      },
      bookingsRoute([]),
    ]);

    renderWithRouter(<AdminPage />);

    expect(await screen.findByText("Не удалось загрузить типы встреч")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Пока нет типов встреч")).toBeInTheDocument();
  });

  it("reports a network failure when creating a meeting type", async () => {
    const user = userEvent.setup();
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute([]),
      {
        method: "POST",
        path: MEETING_TYPES_PATH,
        respond: () => Promise.reject(new TypeError("Failed to fetch")),
      },
    ]);

    renderWithRouter(<AdminPage />);

    await user.type(screen.getByLabelText("Название"), "Консультация");
    await user.click(screen.getByRole("button", { name: "Создать тип встречи" }));

    expect(
      await screen.findByText("Не удалось создать тип встречи. Попробуйте ещё раз."),
    ).toBeInTheDocument();
  });
});

describe("AdminPage upcoming bookings feed", () => {
  afterEach(() => {
    vi.useRealTimers();
    focusManager.setFocused(undefined);
  });

  it("shows upcoming bookings with Moscow time, guest details and id", async () => {
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute([
        makeBooking({
          id: "44444444-4444-4444-8444-444444444444",
          meetingType: { id: "11111111-1111-4111-8111-111111111111", title: "Консультация" },
          dateStart: "2026-12-08T06:00:00.000Z",
          dateEnd: "2026-12-08T06:30:00.000Z",
          guest: { name: "Анна", email: "anna@example.com", comment: "Позвоните за 5 минут" },
        }),
        makeBooking({
          id: "55555555-5555-4555-8555-555555555555",
          meetingType: { id: "66666666-6666-4666-8666-666666666666", title: "Звонок" },
          dateStart: "2026-12-08T07:00:00.000Z",
          dateEnd: "2026-12-08T07:15:00.000Z",
          guest: { name: "Борис", email: "boris@example.com" },
        }),
      ]),
    ]);

    renderWithRouter(<AdminPage />);

    const list = await screen.findByRole("list", { name: "Предстоящие встречи" });
    const rows = within(list).getAllByRole("listitem");
    const first = rows.at(0);
    const second = rows.at(1);

    if (!first || !second) {
      throw new Error("Expected two upcoming bookings");
    }

    expect(within(first).getByText("Консультация")).toBeInTheDocument();
    expect(within(first).getByText("вт, 8 декабря в 09:00 – 09:30 · 30 мин")).toBeInTheDocument();
    expect(within(first).getByText("Анна")).toBeInTheDocument();
    expect(within(first).getByText("anna@example.com")).toBeInTheDocument();
    expect(within(first).getByText("Позвоните за 5 минут")).toBeInTheDocument();
    expect(within(first).getByText("44444444-4444-4444-8444-444444444444")).toBeInTheDocument();

    expect(within(second).getByText("Звонок")).toBeInTheDocument();
    expect(within(second).getByText("Борис")).toBeInTheDocument();
    expect(within(second).queryByText("Позвоните за 5 минут")).not.toBeInTheDocument();
    expect(within(second).getByText("55555555-5555-4555-8555-555555555555")).toBeInTheDocument();
  });

  it("shows the end time and duration of an upcoming booking", async () => {
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute([
        makeBooking({
          id: "77777777-7777-4777-8777-777777777777",
          meetingType: { id: "11111111-1111-4111-8111-111111111111", title: "Длинная" },
          dateStart: "2026-12-08T06:00:00.000Z",
          dateEnd: "2026-12-08T10:00:00.000Z",
        }),
        makeBooking({
          id: "88888888-8888-4888-8888-888888888888",
          meetingType: { id: "66666666-6666-4666-8666-666666666666", title: "Через полночь" },
          dateStart: "2026-12-08T20:30:00.000Z",
          dateEnd: "2026-12-08T21:15:00.000Z",
        }),
      ]),
    ]);

    renderWithRouter(<AdminPage />);

    const list = await screen.findByRole("list", { name: "Предстоящие встречи" });
    const rows = within(list).getAllByRole("listitem");
    const first = rows.at(0);
    const second = rows.at(1);

    if (!first || !second) {
      throw new Error("Expected two upcoming bookings");
    }

    expect(within(first).getByText("вт, 8 декабря в 09:00 – 13:00 · 240 мин")).toBeInTheDocument();
    expect(
      within(second).getByText("вт, 8 декабря в 23:30 – ср, 9 декабря в 00:15 · 45 мин"),
    ).toBeInTheDocument();
  });

  it("refreshes the feed and the last-updated time on demand", async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T07:07:00.000Z"));

    const bookings = [makeBooking({ id: "77777777-7777-4777-8777-777777777777" })];
    const { calls } = stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute(bookings),
    ]);

    renderWithRouter(<AdminPage />);

    expect(await screen.findByText("Обновлено в 10:07")).toBeInTheDocument();
    const bookingsCalls = () =>
      calls.filter((call) => call.method === "GET" && call.url.pathname === BOOKINGS_PATH);
    const callsBeforeRefresh = bookingsCalls().length;

    vi.setSystemTime(new Date("2026-12-07T07:09:00.000Z"));
    bookings.push(
      makeBooking({
        id: "88888888-8888-4888-8888-888888888888",
        dateStart: "2026-12-08T07:00:00.000Z",
        dateEnd: "2026-12-08T07:30:00.000Z",
      }),
    );

    await user.click(screen.getByRole("button", { name: "Обновить" }));

    expect(await screen.findByText("Обновлено в 10:09")).toBeInTheDocument();
    expect(bookingsCalls().length).toBeGreaterThan(callsBeforeRefresh);
    expect(await screen.findByText("88888888-8888-4888-8888-888888888888")).toBeInTheDocument();
  });

  it("does not refetch the feed when the window regains focus", async () => {
    const { calls } = stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute([makeBooking()]),
    ]);

    renderWithRouter(<AdminPage />);
    await screen.findByRole("list", { name: "Предстоящие встречи" });

    const bookingsCalls = () =>
      calls.filter((call) => call.method === "GET" && call.url.pathname === BOOKINGS_PATH);
    const callsBeforeFocus = bookingsCalls().length;

    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(bookingsCalls()).toHaveLength(callsBeforeFocus);
  });

  it("shows a skeleton while the feed is loading", async () => {
    let resolveFeed: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      resolveFeed = resolve;
    });
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      { method: "GET", path: BOOKINGS_PATH, respond: () => pending },
    ]);

    renderWithRouter(<AdminPage />);

    expect(screen.getByText("Загрузка предстоящих встреч…")).toBeInTheDocument();

    resolveFeed(jsonResponse([makeBooking()]));

    expect(await screen.findByRole("list", { name: "Предстоящие встречи" })).toBeInTheDocument();
    expect(screen.queryByText("Загрузка предстоящих встреч…")).not.toBeInTheDocument();
  });

  it("shows an empty state when there are no upcoming bookings", async () => {
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      bookingsRoute([]),
    ]);

    renderWithRouter(<AdminPage />);

    expect(await screen.findByText("Пока нет предстоящих встреч")).toBeInTheDocument();
  });

  it("shows a network error with retry for the feed", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    stubFetch([
      { method: "GET", path: MEETING_TYPES_PATH, respond: () => listResponse([]) },
      {
        method: "GET",
        path: BOOKINGS_PATH,
        respond: () => {
          attempts += 1;
          if (attempts === 1) {
            throw new TypeError("network down");
          }

          return jsonResponse([makeBooking()]);
        },
      },
    ]);

    renderWithRouter(<AdminPage />);

    expect(await screen.findByText("Не удалось загрузить предстоящие встречи")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByRole("list", { name: "Предстоящие встречи" })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });
});
