import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";

import { routeNotFoundError, validationError } from "./errors.js";
import { registerBookingRoutes } from "./routes/bookings.js";
import { registerMeetingTypeRoutes } from "./routes/meeting-types.js";
import { registerSlotRoutes } from "./routes/slots.js";
import { createStore } from "./store.js";

export type BuildAppOptions = {
  logger?: boolean;
  webDistDir?: string;
};

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  const store = createStore();
  const webDistDir = options.webDistDir ?? process.env.WEB_DIST_DIR;

  app.setErrorHandler((error: FastifyError, _request, reply) => {
    if (error.statusCode === 400) {
      return reply.status(400).send(validationError());
    }

    return reply.send(error);
  });

  app.get("/api/health", async () => ({ status: "ok" as const }));

  registerMeetingTypeRoutes(app, store);
  registerSlotRoutes(app, store);
  registerBookingRoutes(app, store);

  app.setNotFoundHandler((request, reply) => {
    const isApiRoute = request.url.startsWith("/api/");
    const acceptsHtml = request.headers.accept?.includes("text/html") ?? false;

    if (webDistDir && !isApiRoute && acceptsHtml) {
      return reply.sendFile("index.html");
    }

    return reply.status(404).send(routeNotFoundError());
  });

  if (webDistDir) {
    app.register(fastifyStatic, { root: webDistDir });
  }

  return app;
}
