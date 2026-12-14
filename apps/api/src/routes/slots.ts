import type { FastifyInstance } from "fastify";

import { notFoundError } from "../errors.js";
import { calculateSlots } from "../slots.js";
import type { Store } from "../store.js";

type SlotParams = {
  meetingTypeId: string;
};

export function registerSlotRoutes(app: FastifyInstance, store: Store) {
  app.get<{ Params: SlotParams }>(
    "/api/meeting-types/:meetingTypeId/slots",
    async (request, reply) => {
      const meetingType = store.findMeetingType(request.params.meetingTypeId);

      if (!meetingType) {
        return reply.status(404).send(notFoundError());
      }

      return calculateSlots(meetingType, store.bookings, new Date());
    },
  );
}
