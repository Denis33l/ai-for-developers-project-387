import { zErrorResponse } from "@app/api-client/zod";
import { describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";

describe("unknown routes", () => {
  it("returns the standard error envelope", async () => {
    const app = buildApp();

    const response = await app.inject({ method: "GET", url: "/api/unknown" });

    expect(response.statusCode).toBe(404);
    const error = zErrorResponse.parse(response.json());
    expect(error.error.code).toBe("not_found");
    expect(error.error.message).toBe("Маршрут не найден");
    expect(error.error).not.toHaveProperty("details");
    await app.close();
  });
});
