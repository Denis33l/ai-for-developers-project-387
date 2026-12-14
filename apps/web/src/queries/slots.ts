import { useQuery } from "@tanstack/react-query";

import { apiListSlots } from "@app/api-client";

export const slotsQueryKey = (meetingTypeId: string) => ["slots", meetingTypeId] as const;

export function useSlots(meetingTypeId: string) {
  return useQuery({
    queryKey: slotsQueryKey(meetingTypeId),
    queryFn: async () => {
      const { data, error } = await apiListSlots({
        path: { meetingTypeId },
      });

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error("Slots response is empty");
      }

      return data;
    },
  });
}
