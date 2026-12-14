import { zApiHealthResponse } from "@app/api-client/zod";
import { describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";

describe("GET /api/health", () => {
  it("starts and responds", async () => {
    const app = buildApp();

    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(zApiHealthResponse.parse(response.json())).toEqual({ status: "ok" });
    await app.close();
  });
});
