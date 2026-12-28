import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PrivacyEraseResultDto } from '@eul/api-client';
import { FormAlert, FormField, inputClass, SecondaryButton } from '@/shared/ui/form';
import { Modal } from '@/shared/ui/modal';
import { errorMessage } from '@/shared/ui/states';
import { Button } from '@/shared/ui/shadcn/button';
import { useEraseData } from './api';

interface Props {
  email: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onErased: (result: PrivacyEraseResultDto) => void;
}

/** Irreversible: the admin types the email again and gives a reason (stored in the audit log). */
export function EraseDialog({ email, open, onOpenChange, onErased }: Props) {
  const { t } = useTranslation();
  const erase = useEraseData();
  const [confirm, setConfirm] = useState('');
  const [reason, setReason] = useState('');
  const matches = confirm.trim().toLowerCase() === email.trim().toLowerCase();
  const canErase = matches && reason.trim().length >= 5 && !erase.isPending;

  function submit() {
    erase.mutate(
      { data: { email, reason: reason.trim() } },
      {
        onSuccess: (result) => {
          setConfirm('');
          setReason('');
          onErased(result);
        },
      },
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('privacy.erase.title')}
      description={t('privacy.erase.description')}
      footer={
        <>
          <SecondaryButton onClick={() => onOpenChange(false)}>{t('common.cancel')}</SecondaryButton>
          <Button variant="destructive" disabled={!canErase} onClick={submit}>
            {erase.isPending ? t('privacy.erase.erasing') : t('privacy.erase.confirmButton')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ul className="list-disc space-y-1 pl-5 text-sm text-text">
          <li>{t('privacy.erase.removes')}</li>
          <li>{t('privacy.erase.keeps')}</li>
          <li>{t('privacy.erase.openBookings')}</li>
        </ul>
        <FormField label={t('privacy.erase.reason')} htmlFor="erase-reason" hint={t('privacy.erase.reasonHint')}>
          <input id="erase-reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </FormField>
        <FormField label={t('privacy.erase.typeEmail', { email })} htmlFor="erase-confirm">
          <input id="erase-confirm" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </FormField>
        <FormAlert message={erase.isError ? errorMessage(erase.error, t('privacy.erase.failed')) : null} />
      </div>
    </Modal>
  );
}
