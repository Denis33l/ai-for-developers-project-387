import { expect, test, type Page } from "@playwright/test";

import {
  zApiCreateBookingResponse,
  zApiCreateMeetingTypeResponse,
  zApiListBookingsResponse,
  zApiListSlotsResponse,
  zCreateBookingRequest,
  zErrorResponse,
} from "@app/api-client/zod";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function selectMeetingType(page: Page, title: string) {
  const meetingType = page.getByRole("button", { name: new RegExp(escapeRegExp(title)) });
  const showMore = page.getByRole("button", { name: "Показать ещё" });

  while (!(await meetingType.isVisible()) && (await showMore.isVisible())) {
    await showMore.click();
  }

  await meetingType.click();
}

// Свободный старт: кнопка слота без disabled (занятые старты disabled с подписью «занято»).
const freeStarts = (page: Page) => page.locator('[aria-label="Слоты дня"] button:not([disabled])');

// День с двумя и более свободными стартами: занятый старт перед свободным не должен ломать выбор.
// День с одними занятыми стартами тоже aria-disabled="false", поэтому проверяем содержимое.
async function selectDayWithFreeStarts(page: Page) {
  const availableDays = page.locator('[aria-label="Дни записи"] button[aria-disabled="false"]');
  const dayStarts = page.locator('[aria-label="Слоты дня"] button');
  await expect(availableDays.first()).toBeVisible();

  const dayCount = await availableDays.count();
  for (let index = 0; index < dayCount; index += 1) {
    await availableDays.nth(index).click();
    await expect(dayStarts.first()).toBeVisible();
    if ((await freeStarts(page).count()) >= 2) {
      return;
    }
  }

  throw new Error("В окне записи нет дня с двумя свободными стартами");
}

async function createMeetingType(page: Page, title: string) {
  await page.goto("/admin");
  await page.getByLabel("Название").fill(title);
  await page.getByLabel("Описание").fill("Тип встречи для браузерного теста");
  await page.getByLabel("Длительность").selectOption("30");

  const createMeetingTypeResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/meeting-types") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Создать тип встречи" }).click();

  const createMeetingTypeResponse = await createMeetingTypeResponsePromise;
  expect(createMeetingTypeResponse.status()).toBe(201);
  const meetingType = zApiCreateMeetingTypeResponse.parse(await createMeetingTypeResponse.json());
  expect(meetingType.title).toBe(title);
  await expect(page.getByText(`Тип встречи «${title}» создан`)).toBeVisible();

  return meetingType;
}

const moscowTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hour: "2-digit",
  minute: "2-digit",
});

test("guest books a slot created in the admin page against the real API", async ({ page }) => {
  const title = `E2E консультация ${Date.now()}`;
  const guest = {
    name: "Тестовый Гость",
    email: "e2e@example.com",
    comment: "Сквозной сценарий без подмены API",
  };

  const meetingType = await createMeetingType(page, title);

  await page.goto("/book");
  await selectMeetingType(page, title);

  await selectDayWithFreeStarts(page);

  const firstFreeStart = freeStarts(page).first();
  await expect(firstFreeStart).toBeVisible();
  const bookedTime = (await firstFreeStart.textContent())?.trim();
  expect(bookedTime).toMatch(/^\d{2}:\d{2}$/);
  await firstFreeStart.click();

  await page.getByLabel("Имя").fill(guest.name);
  await page.getByLabel("Email").fill(guest.email);
  await page.getByLabel("Комментарий").fill(guest.comment);

  const createBookingResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/bookings") && response.request().method() === "POST",
  );
  // Первый GET слотов после отправки формы — перезапрос после 201.
  const refetchedSlotsPromise = page.waitForResponse(
    (response) =>
      /\/api\/meeting-types\/[^/]+\/slots$/.test(new URL(response.url()).pathname) &&
      response.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Подтвердить" }).click();

  const createBookingResponse = await createBookingResponsePromise;
  expect(createBookingResponse.status()).toBe(201);
  const requestBody = zCreateBookingRequest.parse(createBookingResponse.request().postDataJSON());
  expect(requestBody.meetingTypeId).toBe(meetingType.id);
  expect(requestBody.guest).toMatchObject(guest);

  const booking = zApiCreateBookingResponse.parse(await createBookingResponse.json());
  expect(booking.meetingType).toEqual({ id: meetingType.id, title });
  expect(booking.guest).toMatchObject(guest);

  await expect(page.getByRole("status")).toContainText("Запись подтверждена");
  await expect(page.getByRole("heading", { name: "Детали записи" })).toBeVisible();

  const refetchedSlots = zApiListSlotsResponse.parse(await (await refetchedSlotsPromise).json());
  const bookedDay = refetchedSlots.find((day) =>
    day.busy.some(
      (interval) =>
        interval.dateStart === booking.dateStart && interval.dateEnd === booking.dateEnd,
    ),
  );
  expect(bookedDay).toBeDefined();
  expect(bookedDay?.slots.some((slot) => slot.dateStart === booking.dateStart)).toBe(false);

  const bookedStart = page.getByRole("button", { name: `${bookedTime} занято` });
  await expect(bookedStart).toBeVisible();
  await expect(bookedStart).toBeDisabled();
  await expect(bookedStart).toHaveText(bookedTime ?? "");

  // Защита от повтора: занятый старт не попадает в число свободных и не становится выбранным.
  await expect(freeStarts(page).filter({ hasText: bookedTime ?? "" })).toHaveCount(0);

  // Занятый старт стоит раньше свободных: выбор следующего свободного старта не ломается.
  const nextFreeStart = freeStarts(page).first();
  await expect(nextFreeStart).toBeVisible();
  const nextFreeTime = (await nextFreeStart.textContent())?.trim();
  expect(nextFreeTime).toMatch(/^\d{2}:\d{2}$/);
  expect(nextFreeTime).not.toBe(bookedTime);
  expect((nextFreeTime ?? "") > (bookedTime ?? "")).toBe(true);
  await nextFreeStart.click();
  await expect(nextFreeStart).toHaveAttribute("aria-pressed", "true");

  // Клик по занятому старту не меняет выбор: кнопка disabled, выбранным остаётся свободный старт.
  await bookedStart.click({ force: true });
  await expect(nextFreeStart).toHaveAttribute("aria-pressed", "true");
  await expect(bookedStart).toBeDisabled();

  await page.goto("/admin");
  const listBookingsResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith("/api/bookings") && response.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Обновить" }).click();

  const listBookingsResponse = await listBookingsResponsePromise;
  expect(listBookingsResponse.status()).toBe(200);
  const bookings = zApiListBookingsResponse.parse(await listBookingsResponse.json());
  expect(bookings.some((item) => item.id === booking.id)).toBe(true);

  // Строка ищется по уникальному названию типа: гость с тем же именем может остаться от прошлых запусков.
  const upcomingBookings = page.getByRole("list", { name: "Предстоящие встречи" });
  const bookingRow = upcomingBookings.getByRole("listitem").filter({ hasText: title });
  await expect(bookingRow).toHaveCount(1);
  await expect(bookingRow.getByText(guest.name)).toBeVisible();
  await expect(bookingRow.getByText(guest.email)).toBeVisible();
});

test("second guest gets 409 for a slot booked concurrently and keeps the form", async ({
  page,
}) => {
  const title = `E2E гонка ${Date.now()}`;
  const firstGuest = {
    name: "Первый Гость",
    email: "first@example.com",
    comment: "Занял слот через API",
  };
  const secondGuest = {
    name: "Второй Гость",
    email: "second@example.com",
    comment: "Нажал подтвердить после занятия",
  };

  const meetingType = await createMeetingType(page, title);

  await page.goto("/book");
  const slotsResponsePromise = page.waitForResponse(
    (response) =>
      /\/api\/meeting-types\/[^/]+\/slots$/.test(new URL(response.url()).pathname) &&
      response.request().method() === "GET",
  );
  await selectMeetingType(page, title);

  const slotsResponse = await slotsResponsePromise;
  expect(slotsResponse.status()).toBe(200);
  const days = zApiListSlotsResponse.parse(await slotsResponse.json());
  const dayIndex = days.findIndex((day) => day.slots.length >= 2);
  expect(dayIndex).toBeGreaterThanOrEqual(0);
  const day = days[dayIndex];
  if (!day) {
    throw new Error("В окне записи нет дня с двумя свободными стартами");
  }

  await page.locator('[aria-label="Дни записи"] button').nth(dayIndex).click();

  const firstFreeStart = freeStarts(page).first();
  await expect(firstFreeStart).toBeVisible();
  const bookedTime = (await firstFreeStart.textContent())?.trim();
  expect(bookedTime).toMatch(/^\d{2}:\d{2}$/);
  await firstFreeStart.click();

  const slot = day.slots[0];
  if (!slot) {
    throw new Error("У выбранного дня нет свободного старта");
  }
  expect(bookedTime).toBe(moscowTime.format(new Date(slot.dateStart)));

  await page.getByLabel("Имя").fill(secondGuest.name);
  await page.getByLabel("Email").fill(secondGuest.email);
  await page.getByLabel("Комментарий").fill(secondGuest.comment);

  // Первый гость занимает тот же слот через настоящий API, пока форма второго открыта.
  const occupyResponse = await page.request.post("/api/bookings", {
    data: {
      meetingTypeId: meetingType.id,
      dateStart: slot.dateStart,
      guest: firstGuest,
    },
  });
  expect(occupyResponse.status()).toBe(201);
  const occupiedBooking = zApiCreateBookingResponse.parse(await occupyResponse.json());
  expect(occupiedBooking.meetingType).toEqual({ id: meetingType.id, title });
  expect(occupiedBooking.dateStart).toBe(slot.dateStart);

  const createBookingResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/bookings") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Подтвердить" }).click();

  const conflictResponse = await createBookingResponsePromise;
  expect(conflictResponse.status()).toBe(409);
  const conflictBody = zErrorResponse.parse(await conflictResponse.json());
  expect(conflictBody.error.code).toBe("slot_not_available");

  await expect(page.getByRole("alert")).toContainText(
    "Это время уже недоступно. Обновите список слотов и выберите другое.",
  );
  await expect(page.getByRole("button", { name: "Обновить слоты" })).toBeVisible();
  await expect(page.getByLabel("Имя")).toHaveValue(secondGuest.name);
  await expect(page.getByLabel("Email")).toHaveValue(secondGuest.email);
  await expect(page.getByLabel("Комментарий")).toHaveValue(secondGuest.comment);

  const busyStart = page.getByRole("button", { name: `${bookedTime} занято` });
  await expect(busyStart).toBeVisible();
  await expect(busyStart).toBeDisabled();
  await expect(busyStart).toHaveText(bookedTime ?? "");
  await expect(freeStarts(page).filter({ hasText: bookedTime ?? "" })).toHaveCount(0);
});
