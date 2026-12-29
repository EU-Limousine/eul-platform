import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { PartnerDto, SettlementPeriod } from '@eul/api-client';
import { applyApiErrors } from '@/shared/lib/form-errors';
import { bpsToInput, parsePercent } from '@/shared/lib/percent';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { Modal } from '@/shared/ui/modal';
import { useCreatePartner, useUpdatePartner } from './api';

export const PERIODS = ['WEEKLY', 'BIWEEKLY', 'MONTHLY'] as const satisfies readonly SettlementPeriod[];
const PHONE = /^(\+?[0-9 ()-]{6,20})?$/;

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(160),
  cvr: z.string().trim().regex(/^([0-9A-Za-z -]{4,20})?$/, 'Digits and letters only'),
  contactName: z.string().trim().max(120),
  email: z.email('Enter a valid email'),
  phone: z.string().trim().regex(PHONE, 'Use digits, spaces and an optional +'),
  address: z.string().trim().max(300),
  bankAccount: z.string().trim().max(120),
  commission: z.string().refine((v): boolean => parsePercent(v) !== null, 'A percentage from 0 to 100, e.g. 20 or 12.5'),
  settlementPeriod: z.enum(PERIODS),
  isActive: z.boolean(),
  notes: z.string().trim().max(1000),
});
type Values = z.infer<typeof schema>;

const orUndefined = (v: string) => (v.trim() ? v.trim() : undefined);

/** Add or edit a partner company: contact, bank account, EU Limousine's commission and how often it is settled. */
export function PartnerFormDialog({ open, onOpenChange, partner }: { open: boolean; onOpenChange: (open: boolean) => void; partner?: PartnerDto }) {
  const { t } = useTranslation();
  const create = useCreatePartner();
  const update = useUpdatePartner();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset({
      name: partner?.name ?? '',
      cvr: partner?.cvr ?? '',
      contactName: partner?.contactName ?? '',
      email: partner?.email ?? '',
      phone: partner?.phone ?? '',
      address: partner?.address ?? '',
      bankAccount: partner?.bankAccount ?? '',
      commission: partner ? bpsToInput(partner.commissionBps) : '',
      settlementPeriod: partner?.settlementPeriod ?? 'WEEKLY',
      isActive: partner?.isActive ?? true,
      notes: partner?.notes ?? '',
    });
  }, [open, partner, reset]);

  const saving = create.isPending || update.isPending;
  const onSubmit = handleSubmit((v) => {
    setFormError(null);
    const data = {
      name: v.name,
      cvr: orUndefined(v.cvr),
      contactName: orUndefined(v.contactName),
      email: v.email,
      phone: orUndefined(v.phone),
      address: orUndefined(v.address),
      bankAccount: orUndefined(v.bankAccount),
      commissionBps: parsePercent(v.commission) ?? 0,
      settlementPeriod: v.settlementPeriod,
      isActive: v.isActive,
      notes: orUndefined(v.notes),
    };
    const options = {
      onSuccess: () => onOpenChange(false),
      onError: (error: unknown) => setFormError(applyApiErrors(error, setError, t('common.saveError'))),
    };
    if (partner) update.mutate({ id: partner.id, data }, options);
    else create.mutate({ data }, options);
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={partner ? t('partners.edit') : t('partners.add')}
      description={t('partners.formHint')}
      width="w-[min(640px,94vw)]"
      footer={
        <>
          <SecondaryButton onClick={() => onOpenChange(false)}>{t('common.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" form="partner-form" disabled={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </PrimaryButton>
        </>
      }
    >
      <form id="partner-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert message={formError} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('partners.fields.name')} htmlFor="p-name" error={errors.name?.message}>
            <input id="p-name" className={inputClass} aria-invalid={!!errors.name} {...register('name')} />
          </FormField>
          <FormField label={t('partners.fields.cvr')} htmlFor="p-cvr" error={errors.cvr?.message}>
            <input id="p-cvr" className={inputClass} aria-invalid={!!errors.cvr} {...register('cvr')} />
          </FormField>
          <FormField label={t('partners.fields.contactName')} htmlFor="p-contact" error={errors.contactName?.message}>
            <input id="p-contact" className={inputClass} {...register('contactName')} />
          </FormField>
          <FormField label={t('partners.fields.email')} htmlFor="p-email" error={errors.email?.message}>
            <input id="p-email" type="email" className={inputClass} aria-invalid={!!errors.email} {...register('email')} />
          </FormField>
          <FormField label={t('partners.fields.phone')} htmlFor="p-phone" error={errors.phone?.message}>
            <input id="p-phone" type="tel" className={inputClass} aria-invalid={!!errors.phone} {...register('phone')} />
          </FormField>
          <FormField label={t('partners.fields.address')} htmlFor="p-address" error={errors.address?.message}>
            <input id="p-address" className={inputClass} {...register('address')} />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label={t('partners.fields.commission')} htmlFor="p-commission" error={errors.commission?.message} hint={t('partners.commissionHint')}>
            <input id="p-commission" inputMode="decimal" className={inputClass} aria-invalid={!!errors.commission} {...register('commission')} />
          </FormField>
          <FormField label={t('partners.fields.settlementPeriod')} htmlFor="p-period">
            <select id="p-period" className={inputClass} {...register('settlementPeriod')}>
              {PERIODS.map((p) => (
                <option key={p} value={p}>{t(`payouts.periods.${p}`)}</option>
              ))}
            </select>
          </FormField>
          <FormField label={t('partners.fields.bankAccount')} htmlFor="p-bank" error={errors.bankAccount?.message} hint={t('partners.bankHint')}>
            <input id="p-bank" autoComplete="off" className={inputClass} {...register('bankAccount')} />
          </FormField>
        </div>
        <FormField label={t('partners.fields.notes')} htmlFor="p-notes" error={errors.notes?.message}>
          <textarea id="p-notes" rows={2} className={inputClass} {...register('notes')} />
        </FormField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register('isActive')} /> {t('partners.fields.active')}
        </label>
      </form>
    </Modal>
  );
}
