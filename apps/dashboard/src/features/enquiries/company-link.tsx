import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { EnquiryDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { inputClass } from '@/shared/ui/form';
import { useActiveCompanies, useLinkEnquiryCompany } from './api';

/**
 * Which business client a request came from. Linked automatically when the sender books for a
 * client; staff can link or unlink it here, so it shows on the client's account.
 */
export function CompanyLink({ enquiry, onSaved }: { enquiry: EnquiryDto; onSaved: (enquiry: EnquiryDto) => void }) {
  const { t } = useTranslation();
  const canWrite = useCan('enquiries.write');
  const canReadCompanies = useCan('companies.read');
  const canLink = canWrite && canReadCompanies;
  const companies = useActiveCompanies(canLink);
  const link = useLinkEnquiryCompany();

  if (!canLink) {
    return enquiry.companyName ?? <span className="text-text-muted">{t('enquiries.noCompany')}</span>;
  }

  // The linked client may be switched off (not in the active list): keep it as an option.
  const options = companies.data?.items ?? [];
  const missing = enquiry.companyId && !options.some((c) => c.id === enquiry.companyId);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="enquiry-company" className="sr-only">{t('enquiries.fields.businessClient')}</label>
      <select
        id="enquiry-company"
        className={`${inputClass} max-w-xs py-1`}
        value={enquiry.companyId ?? ''}
        disabled={link.isPending || companies.isPending}
        onChange={(e) =>
          link.mutate({ id: enquiry.id, data: { companyId: e.target.value || null } }, { onSuccess: (saved) => onSaved(saved) })
        }
      >
        <option value="">{t('enquiries.noCompany')}</option>
        {missing && <option value={enquiry.companyId ?? ''}>{enquiry.companyName}</option>}
        {options.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      {enquiry.companyId && (
        <Link to="/companies/$companyId" params={{ companyId: enquiry.companyId }} className="text-sm underline-offset-2 hover:underline">
          {t('enquiries.openCompany')}
        </Link>
      )}
      {link.isError && <span role="alert" className="text-xs text-danger">{t('common.saveError')}</span>}
    </div>
  );
}
