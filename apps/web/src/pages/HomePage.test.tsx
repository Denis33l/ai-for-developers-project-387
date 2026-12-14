import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithRouter } from "@/test/render";

import { HomePage } from "./HomePage";

describe("HomePage", () => {
  it("explains the service and links to the booking and admin pages", () => {
    renderWithRouter(<HomePage />);

    expect(screen.getByRole("heading", { level: 1, name: "Запись на звонок" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Как это работает" })).toBeInTheDocument();
    const steps = [
      "Администратор публикует свободные слоты",
      "Гость выбирает подходящее время",
      "Запись подтверждена — встреча в календаре",
    ];
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(steps.length);
    steps.forEach((step, index) => {
      expect(items[index]).toHaveTextContent(step);
    });
    expect(screen.getByRole("link", { name: "Записаться" })).toHaveAttribute("href", "/book");
    expect(screen.getByRole("link", { name: "Вход для администратора" })).toHaveAttribute(
      "href",
      "/admin",
    );
  });
});
