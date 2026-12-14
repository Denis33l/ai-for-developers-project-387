import { vi } from "vitest";

export type FetchCall = {
  method: string;
  url: URL;
};

export type FetchRoute = {
  method?: string;
  path: string | RegExp;
  respond: (request: Request) => Response | Promise<Response>;
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function matchesPath(pattern: string | RegExp, pathname: string): boolean {
  return typeof pattern === "string" ? pattern === pathname : pattern.test(pathname);
}

export function stubFetch(routes: FetchRoute[]) {
  const calls: FetchCall[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const request = input instanceof Request ? input : new Request(input);
    const url = new URL(request.url);
    calls.push({ method: request.method, url });

    const route = routes.find(
      (candidate) =>
        (!candidate.method || candidate.method === request.method) &&
        matchesPath(candidate.path, url.pathname),
    );

    if (!route) {
      return jsonResponse({ error: { code: "not_found", message: "Маршрут не найден" } }, 404);
    }

    return route.respond(request);
  });

  vi.stubGlobal("fetch", fetchMock);

  return { calls, fetchMock };
}
