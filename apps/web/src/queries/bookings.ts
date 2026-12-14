import { useQuery } from "@tanstack/react-query";

import { apiListBookings } from "@app/api-client";

const bookingsQueryKey = ["bookings"] as const;

export function useUpcomingBookings() {
  return useQuery({
    queryKey: bookingsQueryKey,
    queryFn: async () => {
      const { data, error } = await apiListBookings();

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error("Bookings response is empty");
      }

      return data;
    },
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
}
