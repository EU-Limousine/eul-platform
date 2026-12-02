import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PrivacyEraseResultDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { Card } from '@/shared/ui/card';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { PageTitle } from '@/shared/ui/page-title';
import { errorMessage } from '@/shared/ui/states';
import { downloadJson, useExportData } from './api';
import { EraseDialog } from './erase-dialog';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * GDPR requests (Art. 15 access, Art. 17 erasure). The admin looks up the email the customer used,
 * downloads everything as JSON to send them, or erases it. Both actions are written to the audit log.
 */
export function PrivacyPage() {
  const { t } = useTranslation();
  const canErase = useCan('customers.erase');
  const exportData = useExportData();
  const [email, setEmail] = useState('');
  const [summary, setSummary] = useState<string | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [erased, setErased] = useState<PrivacyEraseResultDto | null>(null);
  const valid = EMAIL.test(email.trim());

  function onExport() {
    setErased(null);
    exportData.mutate(
      { data: { email: email.trim() } },
      {
        onSuccess: (result) => {
          if (!result.found) {
            setSummary(t('privacy.export.nothing'));
            return;
          }
          downloadJson(result, `privacy-export-${result.exportedAt.slice(0, 10)}.json`);
          setSummary(
            t('privacy.export.done', {
              bookings: result.bookings.length,
              enquiries: result.enquiries.length,
              checkouts: result.checkouts.length,
            }),
          );
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <PageTitle>{t('privacy.title')}</PageTitle>
        <p className="max-w-[70ch] text-sm text-text-muted">{t('privacy.intro')}</p>
      </div>

      <Card title={t('privacy.lookup')}>
        <div className="max-w-xl space-y-4">
          <FormField label={t('privacy.email')} htmlFor="privacy-email" hint={t('privacy.emailHint')}>
            <input
              id="privacy-email"
              type="email"
              className={inputClass}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setSummary(null);
              }}
              autoComplete="off"
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <PrimaryButton disabled={!valid || exportData.isPending} onClick={onExport}>
              {exportData.isPending ? t('privacy.export.working') : t('privacy.export.button')}
            </PrimaryButton>
            {canErase && (
              <SecondaryButton disabled={!valid} onClick={() => setEraseOpen(true)}>
                {t('privacy.erase.button')}
              </SecondaryButton>
            )}
          </div>
          <FormAlert message={exportData.isError ? errorMessage(exportData.error, t('privacy.export.failed')) : null} />
          {summary && (
            <p role="status" className="text-sm text-text">
              {summary}
            </p>
          )}
          {erased && (
            <p role="status" className="rounded-control bg-success-bg px-3 py-2 text-sm text-text">
              {t('privacy.erase.done', {
                bookings: erased.counts.bookings,
                checkouts: erased.counts.checkouts,
                enquiries: erased.counts.enquiries,
                notifications: erased.counts.notifications,
                auditEntries: erased.counts.auditEntries,
              })}
            </p>
          )}
        </div>
      </Card>

      <EraseDialog
        email={email.trim()}
        open={eraseOpen}
        onOpenChange={setEraseOpen}
        onErased={(result) => {
          setEraseOpen(false);
          setErased(result);
          setSummary(null);
        }}
      />
    </div>
  );
}
