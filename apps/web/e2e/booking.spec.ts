import { expect, test, type Page } from "@playwright/test";

import {
  zApiCreateBookingResponse,
  zApiCreateMeetingTypeResponse,
  zApiListBookingsResponse,
  zApiListSlotsResponse,
  zCreateBookingRequest,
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

test("guest books a slot created in the admin page against the real API", async ({ page }) => {
  const title = `E2E консультация ${Date.now()}`;
  const guest = {
    name: "Тестовый Гость",
    email: "e2e@example.com",
    comment: "Сквозной сценарий без подмены API",
  };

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

  await page.goto("/book");
  await selectMeetingType(page, title);

  const firstAvailableDay = page
    .locator('[aria-label="Дни записи"] button[aria-disabled="false"]')
    .first();
  await expect(firstAvailableDay).toBeVisible();
  await firstAvailableDay.click();

  const firstSlot = page.locator('[aria-label="Слоты дня"] button').first();
  await expect(firstSlot).toBeVisible();
  const bookedTime = (await firstSlot.textContent())?.trim();
  expect(bookedTime).toMatch(/^\d{2}:\d{2}$/);
  await firstSlot.click();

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

  await page.goto("/admin");
  const listBookingsResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith("/api/bookings") && response.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Обновить" }).click();

  const listBookingsResponse = await listBookingsResponsePromise;
  expect(listBookingsResponse.status()).toBe(200);
  const bookings = zApiListBookingsResponse.parse(await listBookingsResponse.json());
  expect(bookings.some((item) => item.id === booking.id)).toBe(true);

  const upcomingBookings = page.getByRole("list", { name: "Предстоящие встречи" });
  await expect(upcomingBookings.getByText(title)).toBeVisible();
  await expect(upcomingBookings.getByText(guest.name)).toBeVisible();
  await expect(upcomingBookings.getByText(guest.email)).toBeVisible();
});
