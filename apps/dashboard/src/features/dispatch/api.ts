/**
 * The dispatch feature's only contact with the API: thin wrappers around the Orval-generated hooks.
 * If generated names change, fix them here only.
 */
import { useQueryClient } from '@tanstack/react-query';
import {
  getBookingDispatchGetQueryKey,
  getBookingsDetailQueryKey,
  getDispatchSettingsGetQueryKey,
  useBookingDispatchGet,
  useBookingDispatchStart,
  useDispatchSettingsGet,
  useDispatchSettingsSet,
  useDriversList,
} from '@eul/api-client';

const LIVE_REFRESH_MS = 15_000;

export function useDispatchSettings() {
  return useDispatchSettingsGet();
}

/** No optimistic update: the switch shows what the API saved. */
export function useSaveDispatchSettings() {
  const queryClient = useQueryClient();
  return useDispatchSettingsSet({
    mutation: { onSuccess: (saved) => queryClient.setQueryData(getDispatchSettingsGetQueryKey(), saved) },
  });
}

export function useOnDutyDrivers() {
  return useDriversList({ isActive: true, isAvailable: true, pageSize: 100 }, { query: { refetchInterval: 30_000 } });
}

export function useBookingDispatch(bookingId: string) {
  return useBookingDispatchGet(bookingId, { query: { refetchInterval: LIVE_REFRESH_MS } });
}

export function useStartDispatch(bookingId: string) {
  const queryClient = useQueryClient();
  return useBookingDispatchStart({
    mutation: {
      onSettled: async () => {
        // The worker sends the offers a moment later; refresh now and again shortly.
        const refresh = () =>
          Promise.all([
            queryClient.invalidateQueries({ queryKey: getBookingDispatchGetQueryKey(bookingId) }),
            queryClient.invalidateQueries({ queryKey: getBookingsDetailQueryKey(bookingId) }),
          ]);
        await refresh();
        window.setTimeout(() => void refresh(), 2_500);
      },
    },
  });
}
