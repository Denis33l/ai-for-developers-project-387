import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { zErrorResponse } from "@app/api-client/zod";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";

const INDEX_HTML = '<!doctype html><html><body><div id="root"></div></body></html>';
const ASSET_JS = "console.log('asset');";

let webDistDir: string;
let app: FastifyInstance;

beforeEach(async () => {
  webDistDir = await mkdtemp(path.join(tmpdir(), "web-dist-"));
  await mkdir(path.join(webDistDir, "assets"), { recursive: true });
  await writeFile(path.join(webDistDir, "index.html"), INDEX_HTML);
  await writeFile(path.join(webDistDir, "assets", "app.js"), ASSET_JS);
  app = buildApp({ webDistDir });
});

afterAll(async () => {
  await app?.close();
  await rm(webDistDir, { recursive: true, force: true });
});

describe("serving the built web app", () => {
  it("serves index.html at the root", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/",
      headers: { accept: "text/html" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('id="root"');
  });

  it("serves index.html for a client-side route", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/admin",
      headers: { accept: "text/html" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('id="root"');
  });

  it("serves a static asset", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/app.js" });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(ASSET_JS);
  });

  it("keeps the JSON error envelope for unknown API routes", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/unknown",
      headers: { accept: "text/html" },
    });

    expect(response.statusCode).toBe(404);
    expect(zErrorResponse.parse(response.json()).error.code).toBe("not_found");
  });

  it("returns 404 for a missing asset instead of index.html", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/missing.js" });

    expect(response.statusCode).toBe(404);
    expect(zErrorResponse.parse(response.json()).error.code).toBe("not_found");
  });
});
