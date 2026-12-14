import { randomUUID } from "node:crypto";

import type { FastifyInstance } from "fastify";

import type { MeetingType, Store } from "../store.js";
import { parseCreateMeetingTypeBody, parseMeetingTypesQuery } from "../validation.js";

export function registerMeetingTypeRoutes(app: FastifyInstance, store: Store) {
  app.post("/api/meeting-types", async (request, reply) => {
    const parsed = parseCreateMeetingTypeBody(request.body);
    if (!parsed.ok) {
      return reply.status(400).send(parsed.response);
    }

    const input = parsed.value;
    const meetingType: MeetingType = {
      id: randomUUID(),
      title: input.title,
      ...(input.description ? { description: input.description } : {}),
      durationMinutes: input.durationMinutes,
    };

    store.meetingTypes.push(meetingType);

    return reply.status(201).send(meetingType);
  });

  app.get("/api/meeting-types", async (request, reply) => {
    const parsed = parseMeetingTypesQuery(request.query);
    if (!parsed.ok) {
      return reply.status(400).send(parsed.response);
    }

    const { limit, offset } = parsed.value;

    return {
      items: store.meetingTypes.slice(offset, offset + limit),
      total: store.meetingTypes.length,
    };
  });
}
