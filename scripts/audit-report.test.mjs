import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import {
  buildReport,
  collectAuditReport,
  fingerprintFor,
  loadDemoReport,
  normalizeAppUrl,
  slugifyPath,
} from "./audit-report.mjs";

function measurement(path, overrides = {}) {
  return {
    path,
    label: path,
    url: `https://example.test${path}`,
    status: 200,
    timeMs: 120,
    sizeBytes: 100,
    contentType: "text/html",
    ...overrides,
  };
}

test("buildReport возвращает ok без находок для быстрых успешных ответов", () => {
  const report = buildReport({
    appUrl: "https://example.test",
    generatedAt: "2026-01-01T00:00:00.000Z",
    slowThresholdMs: 3000,
    endpoints: [measurement("/"), measurement("/api/health")],
  });

  assert.equal(report.status, "ok");
  assert.deepEqual(report.findings, []);
  assert.equal(report.endpoints.length, 2);
  assert.match(report.summary, /Находок нет/);
});

test("buildReport возвращает no_data без находок, когда приложение не отвечает", () => {
  const report = buildReport({
    appUrl: "https://example.test",
    slowThresholdMs: 3000,
    endpoints: [
      measurement("/", { status: 0, timeMs: 0, error: "Connection refused" }),
      measurement("/api/health", { status: 0, timeMs: 0, error: "Connection refused" }),
    ],
  });

  assert.equal(report.status, "no_data");
  assert.deepEqual(report.findings, []);
  assert.match(report.summary, /Нет данных/);
});

test("buildReport формирует стабильные отпечатки для ошибок и медленных ответов", () => {
  const slow = buildReport({
    appUrl: "https://example.test",
    slowThresholdMs: 3000,
    endpoints: [measurement("/book", { timeMs: 4000 })],
  });
  const slowAgain = buildReport({
    appUrl: "https://example.test",
    slowThresholdMs: 3000,
    endpoints: [measurement("/book", { timeMs: 5000 })],
  });
  const error = buildReport({
    appUrl: "https://example.test",
    slowThresholdMs: 3000,
    endpoints: [measurement("/api/health", { status: 503 })],
  });

  assert.equal(slow.findings.length, 1);
  assert.equal(slow.findings[0].fingerprint, "audit-slow-response-book");
  assert.equal(slow.findings[0].fingerprint, slowAgain.findings[0].fingerprint);
  assert.equal(error.findings[0].fingerprint, "audit-http-error-api-health-503");
  assert.notEqual(slow.findings[0].fingerprint, error.findings[0].fingerprint);
});

test("отпечаток и слаг адреса детерминированы", () => {
  assert.equal(slugifyPath("/"), "root");
  assert.equal(slugifyPath("/book"), "book");
  assert.equal(slugifyPath("/api/health"), "api-health");
  assert.equal(
    fingerprintFor({ kind: "slow-response", endpoint: "/book" }),
    "audit-slow-response-book",
  );
  assert.equal(
    fingerprintFor({ kind: "http-error", endpoint: "/api/health", status: 503 }),
    "audit-http-error-api-health-503",
  );
});

test("normalizeAppUrl отклоняет пустой и некорректный адрес", () => {
  assert.equal(normalizeAppUrl("https://example.test/"), "https://example.test");
  assert.throws(() => normalizeAppUrl(""), /APP_URL не задан/);
  assert.throws(() => normalizeAppUrl("not-a-url"), /не является корректным URL/);
  assert.throws(() => normalizeAppUrl("ftp://example.test"), /http:\/\/ или https:\/\//);
});

test("учебные отчёты явно помечены как учебные и содержат подготовленную находку", async () => {
  const finding = await loadDemoReport("finding", { appUrl: "https://example.test" });
  const regression = await loadDemoReport("regression", { appUrl: "https://example.test" });

  assert.equal(finding.training, true);
  assert.equal(finding.demoCase, "finding");
  assert.equal(finding.appUrl, "https://example.test");
  assert.ok(finding.findings.length > 0);
  assert.match(finding.findings[0].fingerprint, /^training-audit-/);

  assert.equal(regression.training, true);
  assert.equal(regression.demoCase, "regression");
  assert.ok(regression.findings.length > 0);
  assert.match(regression.findings[0].fingerprint, /^training-audit-/);
  assert.notEqual(regression.findings[0].fingerprint, finding.findings[0].fingerprint);
});

test("отпечатки учебных находок не пересекаются с боевыми", async () => {
  const finding = await loadDemoReport("finding");
  const real = buildReport({
    appUrl: "https://example.test",
    slowThresholdMs: 3000,
    endpoints: [measurement("/book", { timeMs: 4000 })],
  });

  const training = buildReport({
    appUrl: "https://example.test",
    slowThresholdMs: 3000,
    training: true,
    endpoints: [measurement("/book", { timeMs: 4000 })],
  });

  assert.notEqual(finding.findings[0].fingerprint, real.findings[0].fingerprint);
  assert.match(training.findings[0].fingerprint, /^training-audit-/);
  assert.notEqual(training.findings[0].fingerprint, real.findings[0].fingerprint);
});

test("collectAuditReport собирает реальный отчёт через curl на локальном сервере", async (t) => {
  const server = http.createServer((request, response) => {
    if (request.url === "/api/health") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end('{"status":"ok"}');
      return;
    }
    if (request.url === "/" || request.url === "/book") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end("<!doctype html><html><body>ok</body></html>");
      return;
    }
    response.writeHead(404, { "content-type": "application/json" });
    response.end('{"error":"not_found"}');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const appUrl = `http://127.0.0.1:${address.port}`;
  const report = await collectAuditReport({ appUrl, warmupAttempts: 0, requestTimeoutMs: 5000 });

  assert.equal(report.status, "ok");
  assert.equal(report.source, "curl");
  assert.equal(report.training, false);
  assert.equal(report.endpoints.length, 3);
  for (const endpoint of report.endpoints) {
    assert.equal(endpoint.status, 200);
    assert.ok(endpoint.timeMs >= 0);
  }
  assert.deepEqual(report.findings, []);
});

test("collectAuditReport помечает недоступное приложение как no_data", async () => {
  const report = await collectAuditReport({
    appUrl: "http://127.0.0.1:1",
    warmupAttempts: 0,
    requestTimeoutMs: 1000,
  });

  assert.equal(report.status, "no_data");
  assert.deepEqual(report.findings, []);
  assert.ok(report.endpoints.every((endpoint) => endpoint.status === 0));
});
