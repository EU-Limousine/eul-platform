/** Enquiries feature ↔ API (Orval-generated hooks). Fix names here only if generation differs. */
import { useQueryClient } from '@tanstack/react-query';
import {
  useCompaniesList,
  useEnquiriesLinkCompany,
  useEnquiriesList,
  useEnquiriesUpdate,
  type EnquiriesListParams,
} from '@eul/api-client';

export const useEnquiries = (params: EnquiriesListParams) =>
  useEnquiriesList(params, { query: { placeholderData: (previous) => previous } });

/** No optimistic update: the list refreshes after the API answers. */
export function useUpdateEnquiry() {
  const queryClient = useQueryClient();
  return useEnquiriesUpdate({
    mutation: { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['/enquiries'] }) },
  });
}

/** Link a request to a business client (or unlink); refreshes the inbox and the client's counts. */
export function useLinkEnquiryCompany() {
  const queryClient = useQueryClient();
  return useEnquiriesLinkCompany({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ['/enquiries'] });
        await queryClient.invalidateQueries({ predicate: ({ queryKey }) => String(queryKey[0]).startsWith('/companies') });
      },
    },
  });
}

/** Active business clients for the "linked to" select (first 100 is plenty). */
export const useActiveCompanies = (enabled: boolean) =>
  useCompaniesList({ isActive: true, pageSize: 100 }, { query: { enabled, staleTime: 60_000 } });
