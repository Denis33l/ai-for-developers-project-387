import type { DaySlots, Slot } from "@app/api-client";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { jsonResponse, stubFetch } from "@/test/fetch";
import { makeDaySlots, makeSlot } from "@/test/fixtures";
import { renderWithRouter } from "@/test/render";

import { SlotsCalendar } from "./SlotsCalendar";

const SLOTS_PATH = /^\/api\/meeting-types\/[^/]+\/slots$/;
const TUESDAY = "2026-12-08";
// 09:00 по Москве = 06:00 UTC. Старт 09:00 уже начался, 09:30 ещё в будущем.
const NINE_OCLOCK = "2026-12-08T06:00:00.000Z";
const NINE_THIRTY = "2026-12-08T06:30:00.000Z";
const WEDNESDAY = "2026-12-09";
const WEDNESDAY_NINE_OCLOCK = "2026-12-09T06:00:00.000Z";
const NOW_AFTER_NINE = "2026-12-08T06:10:00.000Z";

function windowWith(slots: Slot[]): DaySlots[] {
  return [makeDaySlots(TUESDAY, slots, [])];
}

function renderCalendar(onSelectSlot = vi.fn<(slot: Slot | null) => void>()) {
  return renderWithRouter(
    <SlotsCalendar
      durationMinutes={30}
      meetingTypeId="11111111-1111-4111-8111-111111111111"
      onSelectSlot={onSelectSlot}
    />,
  );
}

describe("SlotsCalendar free starts vs current time", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW_AFTER_NINE));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not show a cached free start that has already begun as available", async () => {
    const user = userEvent.setup();
    stubFetch([
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () => jsonResponse(windowWith([makeSlot(NINE_OCLOCK), makeSlot(NINE_THIRTY)])),
      },
    ]);

    renderCalendar();
    await user.click(await screen.findByRole("button", { name: /^вт, 8 декабря$/ }));

    const slots = screen.getByRole("list", { name: "Слоты дня" });
    expect(within(slots).queryByRole("button", { name: "09:00" })).not.toBeInTheDocument();
    expect(within(slots).queryByRole("button", { name: "09:00 занято" })).not.toBeInTheDocument();
    expect(within(slots).getByRole("button", { name: "09:30" })).toBeEnabled();
  });

  it("does not select a free start that has already begun", async () => {
    const user = userEvent.setup();
    const onSelectSlot = vi.fn<(slot: Slot | null) => void>();
    stubFetch([
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () =>
          jsonResponse([
            makeDaySlots(TUESDAY, [makeSlot(NINE_OCLOCK)], []),
            makeDaySlots(WEDNESDAY, [makeSlot(WEDNESDAY_NINE_OCLOCK)], []),
          ]),
      },
    ]);

    renderCalendar(onSelectSlot);
    const day = await screen.findByRole("button", { name: /^вт, 8 декабря$/ });
    expect(day).toHaveAttribute("aria-disabled", "true");
    await user.click(day);

    expect(screen.queryByRole("list", { name: "Слоты дня" })).not.toBeInTheDocument();
    expect(onSelectSlot).not.toHaveBeenCalled();
  });

  it("treats a free start equal to the current time as already started", async () => {
    const user = userEvent.setup();
    vi.setSystemTime(new Date(NINE_OCLOCK));
    const onSelectSlot = vi.fn<(slot: Slot | null) => void>();
    stubFetch([
      {
        method: "GET",
        path: SLOTS_PATH,
        respond: () => jsonResponse(windowWith([makeSlot(NINE_OCLOCK), makeSlot(NINE_THIRTY)])),
      },
    ]);

    renderCalendar(onSelectSlot);
    await user.click(await screen.findByRole("button", { name: /^вт, 8 декабря$/ }));

    const slots = screen.getByRole("list", { name: "Слоты дня" });
    expect(within(slots).queryByRole("button", { name: "09:00" })).not.toBeInTheDocument();
    await user.click(within(slots).getByRole("button", { name: "09:30" }));
    expect(onSelectSlot).toHaveBeenLastCalledWith({
      dateStart: NINE_THIRTY,
      dateEnd: expect.any(String),
    });
  });
});
