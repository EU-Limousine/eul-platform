/** Partners and payouts ↔ API (Orval-generated hooks). Fix names here only if generation differs. */
import { useQueryClient } from '@tanstack/react-query';
import {
  useDriversGet,
  useDriversList,
  usePartnersCreate,
  usePartnersGet,
  usePartnersList,
  usePartnersUpdate,
  usePayoutsCreate,
  usePayoutsDetail,
  usePayoutsDriverEarnings,
  usePayoutsList,
  usePayoutsMarkPaid,
  usePayoutsPartnerEarnings,
  usePayoutsPreview,
  usePayoutsRemove,
  useVehiclesListVehicles,
  type PartnersListParams,
  type PayoutsListParams,
  type PayoutsPreviewParams,
} from '@eul/api-client';
import type { Period } from './periods';

export const usePartners = (params: PartnersListParams) => usePartnersList(params, { query: { placeholderData: (previous) => previous } });
/** Active partners for selects (first 100 is plenty). */
export const useActivePartners = (enabled = true) => usePartnersList({ isActive: true, pageSize: 100 }, { query: { enabled } });
export const usePartner = (id: string) => usePartnersGet(id);
export const usePartnerDrivers = (partnerId: string) => useDriversList({ partnerId, pageSize: 100 });
export const usePartnerVehicles = (partnerId: string) => useVehiclesListVehicles({ partnerId, pageSize: 100 });
export const useDriver = (id: string) => useDriversGet(id);

export type EarningsSource = { driverId: string } | { partnerId: string };

/** Earnings of one driver or one partner company in a period (only the matching request runs). */
export function useEarnings(source: EarningsSource, period: Period) {
  const driverId = 'driverId' in source ? source.driverId : '';
  const partnerId = 'partnerId' in source ? source.partnerId : '';
  const driver = usePayoutsDriverEarnings(driverId, period, { query: { enabled: !!driverId, placeholderData: (previous) => previous } });
  const partner = usePayoutsPartnerEarnings(partnerId, period, { query: { enabled: !!partnerId, placeholderData: (previous) => previous } });
  return driverId ? driver : partner;
}

export const usePayoutPreview = (params: PayoutsPreviewParams) => usePayoutsPreview(params, { query: { placeholderData: (previous) => previous } });
export const useStatements = (params: PayoutsListParams) => usePayoutsList(params, { query: { placeholderData: (previous) => previous } });
export const useStatement = (id: string | null) => usePayoutsDetail(id ?? '', { query: { enabled: !!id } });

function useRefreshPartners() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['/partners'] });
}

/** Statements change previews, earnings and lists: refresh everything under /payouts (no optimistic money updates). */
function useRefreshPayouts() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/payouts') });
}

export function useCreatePartner() {
  const refresh = useRefreshPartners();
  return usePartnersCreate({ mutation: { onSuccess: refresh } });
}

export function useUpdatePartner() {
  const refresh = useRefreshPartners();
  return usePartnersUpdate({ mutation: { onSuccess: refresh } });
}

export function useCreateStatements() {
  const refresh = useRefreshPayouts();
  return usePayoutsCreate({ mutation: { onSettled: refresh } });
}

export function useMarkPaid() {
  const refresh = useRefreshPayouts();
  return usePayoutsMarkPaid({ mutation: { onSettled: refresh } });
}

export function useDeleteStatement() {
  const refresh = useRefreshPayouts();
  return usePayoutsRemove({ mutation: { onSettled: refresh } });
}
