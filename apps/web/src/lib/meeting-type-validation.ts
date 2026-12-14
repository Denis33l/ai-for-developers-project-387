export const meetingTypeFieldMessages = {
  title: "Укажите название от 1 до 100 символов",
  description: "Описание не должно превышать 500 символов",
  durationMinutes: "Выберите длительность от 15 до 240 минут",
} as const;

export type MeetingTypeField = keyof typeof meetingTypeFieldMessages;

export type MeetingTypeFieldErrors = Partial<Record<MeetingTypeField, string>>;

export const meetingTypeDetailFields: Record<string, MeetingTypeField> = {
  title: "title",
  description: "description",
  durationMinutes: "durationMinutes",
};

export function validateMeetingTypeDraft(
  title: string,
  description: string,
): MeetingTypeFieldErrors {
  const errors: MeetingTypeFieldErrors = {};

  if (title.length < 1 || title.length > 100) {
    errors.title = meetingTypeFieldMessages.title;
  }

  if (description.length > 500) {
    errors.description = meetingTypeFieldMessages.description;
  }

  return errors;
}
