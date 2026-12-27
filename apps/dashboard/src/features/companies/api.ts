/** Business clients ↔ API (Orval-generated hooks). Fix names here only if generation differs. */
import { useQueryClient } from '@tanstack/react-query';
import {
  usePortalUsersInvite,
  usePortalUsersList,
  usePortalUsersResend,
  usePortalUsersUpdate,
  useBookingsList,
  useCompaniesCreate,
  useCompaniesCreateOrder,
  useCompaniesGet,
  useCompaniesList,
  useCompaniesUpdate,
  useEnquiriesList,
  useVehiclesListCategories,
  type CompaniesListParams,
} from '@eul/api-client';

export const useCompanies = (params: CompaniesListParams) =>
  useCompaniesList(params, { query: { placeholderData: (previous) => previous } });

export const useCompany = (id: string) => useCompaniesGet(id);

/** Active vehicle classes for the order form (quote-only ones need a price typed in). */
export function useBookableClasses() {
  const query = useVehiclesListCategories();
  return { ...query, data: query.data?.filter((c) => c.isActive) };
}

/** The company's rides, newest pickup first. */
export const useCompanyRides = (companyId: string, page: number) =>
  useBookingsList({ companyId, sort: '-pickupAt', page, pageSize: 10 }, { query: { placeholderData: (previous) => previous } });

/** Requests (website messages) linked to the company, newest first. */
export const useCompanyRequests = (companyId: string, enabled: boolean) =>
  useEnquiriesList({ companyId, pageSize: 10 }, { query: { enabled } });

/** Lists ("/companies") and one account ("/companies/<id>") alike. */
const isCompanyQuery = ({ queryKey }: { queryKey: readonly unknown[] }) => String(queryKey[0]).startsWith('/companies');

function useRefreshCompanies() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ predicate: isCompanyQuery });
}

export function useCreateCompany() {
  const refresh = useRefreshCompanies();
  return useCompaniesCreate({ mutation: { onSuccess: refresh } });
}

export function useUpdateCompany() {
  const refresh = useRefreshCompanies();
  return useCompaniesUpdate({ mutation: { onSuccess: refresh } });
}

/** No optimistic update (money): wait for the API, then refresh rides and counts. */
export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useCompaniesCreateOrder({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ['/bookings'] });
        await queryClient.invalidateQueries({ predicate: isCompanyQuery });
      },
    },
  });
}

// ───────── Portal users (slice 4) ─────────

export const usePortalUsers = (companyId: string) => usePortalUsersList(companyId);

/** Refreshes the portal users list (and the company's counts) after a change. No optimistic updates. */
function useRefreshPortalUsers(companyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ predicate: ({ queryKey }) => String(queryKey[0]).startsWith(`/companies/${companyId}`) });
}

export function useInvitePortalUser(companyId: string) {
  const refresh = useRefreshPortalUsers(companyId);
  return usePortalUsersInvite({ mutation: { onSuccess: refresh } });
}

export function useResendPortalInvite(companyId: string) {
  const refresh = useRefreshPortalUsers(companyId);
  return usePortalUsersResend({ mutation: { onSuccess: refresh } });
}

export function useUpdatePortalUser(companyId: string) {
  const refresh = useRefreshPortalUsers(companyId);
  return usePortalUsersUpdate({ mutation: { onSuccess: refresh } });
}
