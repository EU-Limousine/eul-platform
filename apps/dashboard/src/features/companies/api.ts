/** Business clients ↔ API (Orval-generated hooks). Fix names here only if generation differs. */
import { useQueryClient } from '@tanstack/react-query';
import {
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
