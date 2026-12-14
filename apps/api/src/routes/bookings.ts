import { randomUUID } from "node:crypto";

import type { FastifyInstance } from "fastify";

import { notFoundError, slotUnavailableError } from "../errors.js";
import { findFreeSlot } from "../slots.js";
import type { Booking, Store } from "../store.js";
import { parseCreateBookingBody } from "../validation.js";

export function registerBookingRoutes(app: FastifyInstance, store: Store) {
  app.get("/api/bookings", async () => {
    const nowMs = Date.now();

    return store.bookings
      .filter((booking) => new Date(booking.dateEnd).getTime() > nowMs)
      .sort(
        (left, right) => new Date(left.dateStart).getTime() - new Date(right.dateStart).getTime(),
      );
  });

  app.post("/api/bookings", async (request, reply) => {
    const parsed = parseCreateBookingBody(request.body);
    if (!parsed.ok) {
      return reply.status(400).send(parsed.response);
    }

    const input = parsed.value;
    const meetingType = store.findMeetingType(input.meetingTypeId);

    if (!meetingType) {
      return reply.status(404).send(notFoundError());
    }

    const now = new Date();
    const slot = findFreeSlot(meetingType, store.bookings, now, input.dateStart);

    if (!slot) {
      return reply.status(409).send(slotUnavailableError());
    }

    const booking: Booking = {
      id: randomUUID(),
      meetingType: { id: meetingType.id, title: meetingType.title },
      dateStart: slot.dateStart,
      dateEnd: slot.dateEnd,
      guest: input.guest,
      createdAt: now.toISOString(),
    };

    store.bookings.push(booking);

    return reply.status(201).send(booking);
  });
}
