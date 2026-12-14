import {
  zBooking,
  zCreateBookingRequest,
  zCreateMeetingTypeRequest,
  zMeetingType,
} from "@app/api-client/zod";

export type MeetingType = ReturnType<typeof zMeetingType.parse>;
export type CreateMeetingTypeInput = ReturnType<typeof zCreateMeetingTypeRequest.parse>;
export type CreateBookingInput = ReturnType<typeof zCreateBookingRequest.parse>;
export type Booking = ReturnType<typeof zBooking.parse>;

export type Store = {
  meetingTypes: MeetingType[];
  bookings: Booking[];
  findMeetingType: (id: string) => MeetingType | undefined;
};

export function createStore(): Store {
  const meetingTypes: MeetingType[] = [];
  const bookings: Booking[] = [];

  return {
    meetingTypes,
    bookings,
    findMeetingType: (id) => meetingTypes.find((candidate) => candidate.id === id),
  };
}
