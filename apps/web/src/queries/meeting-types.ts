import { useInfiniteQuery } from "@tanstack/react-query";

import { apiListMeetingTypes } from "@app/api-client";

export const MEETING_TYPES_PAGE_SIZE = 10;
export const meetingTypesQueryKey = ["meeting-types"] as const;

export function useMeetingTypes() {
  return useInfiniteQuery({
    queryKey: meetingTypesQueryKey,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await apiListMeetingTypes({
        query: { limit: MEETING_TYPES_PAGE_SIZE, offset: pageParam },
      });

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error("Meeting types response is empty");
      }

      return data;
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((total, page) => total + page.items.length, 0);
      return loaded < lastPage.total ? loaded : undefined;
    },
  });
}
