import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_SLOW_THRESHOLD_MS = 3000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30000;
const DEFAULT_WARMUP_TIMEOUT_MS = 90000;
const DEFAULT_WARMUP_ATTEMPTS = 2;
const DEFAULT_WARMUP_DELAY_MS = 5000;

export const AUDIT_ENDPOINTS = [
  { path: "/", label: "Главная страница", accept: "text/html" },
  { path: "/book", label: "Страница записи", accept: "text/html" },
  { path: "/api/health", label: "Health API", accept: "application/json" },
];

export function normalizeAppUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    throw new Error(
      "APP_URL не задан. Укажите адрес проверяемого приложения в переменной репозитория APP_URL.",
    );
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`APP_URL не является корректным URL: ${raw}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`APP_URL должен начинаться с http:// или https://: ${raw}`);
  }

  return url.toString().replace(/\/$/, "");
}

export function slugifyPath(pathname) {
  const slug = String(pathname)
    .replace(/^\/+/, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "root";
}

export function fingerprintFor(finding) {
  const base = `audit-${finding.kind}-${slugifyPath(finding.endpoint)}`;
  if (finding.kind === "http-error") {
    return `${base}-${finding.status}`;
  }
  return base;
}

function joinUrl(appUrl, endpointPath) {
  if (endpointPath === "/") {
    return `${appUrl}/`;
  }
  return `${appUrl}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;
}

function parseCurlOutput(stdout) {
  const [statusLine = "000", timeLine = "0", sizeLine = "0", contentTypeLine = ""] = String(
    stdout ?? "",
  )
    .trim()
    .split(/\r?\n/);
  const status = Number.parseInt(statusLine, 10);
  const timeSeconds = Number.parseFloat(timeLine);
  const sizeBytes = Number.parseInt(sizeLine, 10);

  return {
    status: Number.isFinite(status) ? status : 0,
    timeMs: Number.isFinite(timeSeconds) ? Math.round(timeSeconds * 1000) : 0,
    sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
    contentType: contentTypeLine.trim() || null,
  };
}

export async function measureWithCurl(url, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const accept = options.accept ?? "*/*";
  const devNull = process.platform === "win32" ? "NUL" : "/dev/null";
  const args = [
    "-sS",
    "-L",
    "--connect-timeout",
    String(Math.min(15, Math.ceil(timeoutMs / 1000))),
    "--max-time",
    String(Math.max(1, Math.ceil(timeoutMs / 1000))),
    "-H",
    `Accept: ${accept}`,
    "-o",
    devNull,
    "-w",
    "%{http_code}\n%{time_total}\n%{size_download}\n%{content_type}",
    url,
  ];

  try {
    const { stdout } = await execFileAsync("curl", args, {
      encoding: "utf8",
      timeout: timeoutMs + 5000,
    });
    const parsed = parseCurlOutput(stdout);
    const error = parsed.status === 0 ? "curl не получил HTTP-ответ" : undefined;
    return {
      ...parsed,
      ...(error ? { error } : {}),
    };
  } catch (error) {
    const parsed = parseCurlOutput(error.stdout ?? "");
    const errorMessage = error.killed
      ? "curl превысил тайм-аут"
      : String(error.stderr ?? "").trim() || error.message || "curl завершился с ошибкой";
    return {
      ...parsed,
      error: errorMessage,
    };
  }
}

export function buildReport(input) {
  const appUrl = normalizeAppUrl(input.appUrl);
  const slowThresholdMs = input.slowThresholdMs ?? DEFAULT_SLOW_THRESHOLD_MS;
  const endpoints = (input.endpoints ?? []).map((endpoint) => ({
    ...endpoint,
    ok: endpoint.status >= 200 && endpoint.status < 400,
  }));
  const allDown = endpoints.length > 0 && endpoints.every((endpoint) => endpoint.status === 0);
  const findings = [];

  if (!allDown) {
    for (const endpoint of endpoints) {
      if (endpoint.status === 0) {
        const finding = {
          kind: "endpoint-unreachable",
          endpoint: endpoint.path,
          title: `Нет ответа от «${endpoint.label}» (${endpoint.path})`,
          problem: `Запрос к ${endpoint.path} не получил ответа: ${endpoint.error ?? "сетевая ошибка"}.`,
          suggestedAction: `Проверить доступность адреса ${endpoint.path} и маршрут в приложении.`,
          evidence: { status: 0, error: endpoint.error ?? "сетевая ошибка" },
        };
        findings.push({ ...finding, fingerprint: fingerprintFor(finding) });
      } else if (endpoint.status >= 400) {
        const finding = {
          kind: "http-error",
          endpoint: endpoint.path,
          status: endpoint.status,
          title: `HTTP ${endpoint.status} для «${endpoint.label}» (${endpoint.path})`,
          problem: `Запрос к ${endpoint.path} вернул HTTP ${endpoint.status}.`,
          suggestedAction: `Проверить обработку адреса ${endpoint.path} и причину ответа HTTP ${endpoint.status}.`,
          evidence: {
            status: endpoint.status,
            timeMs: endpoint.timeMs,
            thresholdMs: slowThresholdMs,
          },
        };
        findings.push({ ...finding, fingerprint: fingerprintFor(finding) });
      } else if (endpoint.timeMs > slowThresholdMs) {
        const finding = {
          kind: "slow-response",
          endpoint: endpoint.path,
          title: `Медленный ответ «${endpoint.label}» (${endpoint.path})`,
          problem: `Запрос к ${endpoint.path} отвечал ${endpoint.timeMs} мс при пороге ${slowThresholdMs} мс.`,
          suggestedAction: `Проверить время ответа ${endpoint.path} и найти причину превышения порога ${slowThresholdMs} мс.`,
          evidence: {
            status: endpoint.status,
            timeMs: endpoint.timeMs,
            thresholdMs: slowThresholdMs,
          },
        };
        findings.push({ ...finding, fingerprint: fingerprintFor(finding) });
      }
    }
  }

  if (input.training) {
    for (const finding of findings) {
      finding.fingerprint = `training-${finding.fingerprint}`;
    }
  }

  const status = allDown ? "no_data" : "ok";
  let summary;
  if (status === "no_data") {
    summary = "Нет данных: приложение не ответило ни на один запрос.";
  } else if (findings.length === 0) {
    summary = "Находок нет: проверенные адреса ответили в пределах порога.";
  } else {
    summary = `Находок: ${findings.length}.`;
  }

  return {
    schemaVersion: 1,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    appUrl,
    source: input.source ?? "curl",
    training: Boolean(input.training),
    ...(input.trainingNote ? { trainingNote: input.trainingNote } : {}),
    ...(input.demoCase ? { demoCase: input.demoCase } : {}),
    status,
    summary,
    endpoints,
    findings,
  };
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function collectAuditReport(options = {}) {
  const appUrl = normalizeAppUrl(options.appUrl ?? process.env.APP_URL);
  const slowThresholdMs =
    options.slowThresholdMs ??
    Number(process.env.AUDIT_SLOW_THRESHOLD_MS ?? DEFAULT_SLOW_THRESHOLD_MS);
  const requestTimeoutMs =
    options.requestTimeoutMs ??
    Number(process.env.AUDIT_REQUEST_TIMEOUT_MS ?? DEFAULT_REQUEST_TIMEOUT_MS);
  const warmupTimeoutMs =
    options.warmupTimeoutMs ??
    Number(process.env.AUDIT_WARMUP_TIMEOUT_MS ?? DEFAULT_WARMUP_TIMEOUT_MS);
  const warmupAttempts =
    options.warmupAttempts ?? Number(process.env.AUDIT_WARMUP_ATTEMPTS ?? DEFAULT_WARMUP_ATTEMPTS);
  const warmupDelayMs =
    options.warmupDelayMs ?? Number(process.env.AUDIT_WARMUP_DELAY_MS ?? DEFAULT_WARMUP_DELAY_MS);

  for (let attempt = 1; attempt <= warmupAttempts; attempt += 1) {
    const warmup = await measureWithCurl(joinUrl(appUrl, "/api/health"), {
      timeoutMs: warmupTimeoutMs,
      accept: "application/json",
    });
    if (warmup.status > 0 || attempt === warmupAttempts) {
      break;
    }
    await delay(warmupDelayMs);
  }

  const endpoints = [];
  for (const endpoint of AUDIT_ENDPOINTS) {
    const measurement = await measureWithCurl(joinUrl(appUrl, endpoint.path), {
      timeoutMs: requestTimeoutMs,
      accept: endpoint.accept,
    });
    endpoints.push({
      path: endpoint.path,
      label: endpoint.label,
      url: joinUrl(appUrl, endpoint.path),
      status: measurement.status,
      timeMs: measurement.timeMs,
      sizeBytes: measurement.sizeBytes,
      contentType: measurement.contentType,
      ...(measurement.error ? { error: measurement.error } : {}),
    });
  }

  return buildReport({
    appUrl,
    endpoints,
    slowThresholdMs,
    source: "curl",
    training: false,
  });
}

export async function loadDemoReport(demoCase, options = {}) {
  const normalizedCase = demoCase === "regression" ? "regression" : "finding";
  const fixturePath = path.resolve(
    options.fixturesDir ?? path.join(scriptDir, "..", "docs", "audit"),
    normalizedCase === "regression" ? "demo-regression.json" : "demo-finding.json",
  );
  const raw = await readFile(fixturePath, "utf8");
  const fixture = JSON.parse(raw);
  return {
    ...fixture,
    generatedAt: (options.now ?? new Date()).toISOString(),
    ...(options.appUrl ? { appUrl: normalizeAppUrl(options.appUrl) } : {}),
  };
}

export async function writeReport(report, outputPath) {
  const resolved = path.resolve(outputPath);
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return resolved;
}

function parseCliArgs(argv) {
  const args = { output: "audit-reports/audit-report.json", demo: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--output") {
      args.output = argv[index + 1];
      index += 1;
    } else if (arg === "--demo") {
      args.demo = argv[index + 1] === "regression" ? "regression" : "finding";
      index += 1;
    }
  }
  return args;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const appUrl = normalizeAppUrl(process.env.APP_URL);
  const report = args.demo
    ? await loadDemoReport(args.demo, { appUrl })
    : await collectAuditReport({ appUrl });
  const written = await writeReport(report, args.output);
  const status = report.status === "ok" ? `находок: ${report.findings.length}` : "нет данных";
  console.log(`Отчёт аудита сохранён: ${written} (${status})`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
