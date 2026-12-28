import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { CompanyDto } from '@eul/api-client';
import { applyApiErrors } from '@/shared/lib/form-errors';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { Modal } from '@/shared/ui/modal';
import { useCreateCompany, useUpdateCompany } from './api';
import { bpsToInput, parsePercent } from './company-format';

const BILLING_MODES = ['INVOICE', 'CARD'] as const;
const CURRENCIES = ['DKK', 'EUR', 'USD'] as const;

// Same rules as the API (the API checks again).
const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(160),
  vatNumber: z.string().trim().regex(/^([A-Za-z]{0,2}[0-9A-Za-z ]{6,14})?$/, 'Enter a CVR number (8 digits) or a VAT number'),
  billingEmail: z.email('Enter a valid email'),
  billingAddress: z.string().trim().max(400),
  contactName: z.string().trim().max(120),
  contactPhone: z.string().trim().regex(/^(\+?[0-9 ()-]{6,20})?$/, 'Use digits, spaces and an optional +'),
  billingMode: z.enum(BILLING_MODES),
  paymentTermsDays: z.string().trim().regex(/^\d{1,3}$/, 'Whole days').refine((v) => Number(v) <= 120, 'At most 120 days'),
  discountBps: z.string().refine((v) => parsePercent(v) !== null, 'A percentage from 0 to 100, e.g. 10 or 12.5'),
  currency: z.enum(CURRENCIES),
  notes: z.string().trim().max(2000),
  isActive: z.boolean(),
});
type Values = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company?: CompanyDto; // undefined = add new
}

/** Add or edit a business client. Discount and payment terms changes are audited by the API. */
export function CompanyFormDialog({ open, onOpenChange, company }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateCompany();
  const update = useUpdateCompany();
  const [formError, setFormError] = useState<string | null>(null);
  const isNew = !company;

  const { register, handleSubmit, reset, setError, watch, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset({
      name: company?.name ?? '',
      vatNumber: company?.vatNumber ?? '',
      billingEmail: company?.billingEmail ?? '',
      billingAddress: company?.billingAddress ?? '',
      contactName: company?.contactName ?? '',
      contactPhone: company?.contactPhone ?? '',
      billingMode: company?.billingMode ?? 'INVOICE',
      paymentTermsDays: String(company?.paymentTermsDays ?? 14),
      discountBps: company ? bpsToInput(company.discountBps) : '0',
      currency: company?.currency ?? 'DKK',
      notes: company?.notes ?? '',
      isActive: company?.isActive ?? true,
    });
  }, [open, company, reset]);

  const saving = create.isPending || update.isPending;
  const invoice = watch('billingMode') === 'INVOICE';

  const onSubmit = handleSubmit((v) => {
    setFormError(null);
    const data = {
      name: v.name,
      vatNumber: v.vatNumber || null,
      billingEmail: v.billingEmail,
      billingAddress: v.billingAddress || null,
      contactName: v.contactName || null,
      contactPhone: v.contactPhone || null,
      billingMode: v.billingMode,
      paymentTermsDays: Number(v.paymentTermsDays),
      discountBps: parsePercent(v.discountBps) ?? 0,
      currency: v.currency,
      notes: v.notes || null,
    };
    const onError = (error: unknown) => setFormError(applyApiErrors(error, setError, t('common.saveError')));
    if (company) {
      update.mutate({ id: company.id, data: { ...data, isActive: v.isActive } }, { onSuccess: () => onOpenChange(false), onError });
    } else {
      create.mutate(
        { data },
        {
          onSuccess: (created) => {
            onOpenChange(false);
            void navigate({ to: '/companies/$companyId', params: { companyId: created.id } });
          },
          onError,
        },
      );
    }
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isNew ? t('companies.add') : t('companies.edit')}
      description={isNew ? t('companies.addHint') : undefined}
      width="w-[min(680px,94vw)]"
      footer={
        <>
          <SecondaryButton onClick={() => onOpenChange(false)}>{t('common.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" form="company-form" disabled={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </PrimaryButton>
        </>
      }
    >
      <form id="company-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert message={formError} />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <FormField label={t('companies.fields.name')} htmlFor="name" error={errors.name?.message}>
            <input id="name" className={inputClass} aria-invalid={!!errors.name} {...register('name')} />
          </FormField>
          <FormField label={t('companies.fields.vatNumber')} htmlFor="vatNumber" error={errors.vatNumber?.message}>
            <input id="vatNumber" className={inputClass} aria-invalid={!!errors.vatNumber} {...register('vatNumber')} />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('companies.fields.contactName')} htmlFor="contactName" error={errors.contactName?.message}>
            <input id="contactName" className={inputClass} aria-invalid={!!errors.contactName} {...register('contactName')} />
          </FormField>
          <FormField label={t('companies.fields.contactPhone')} htmlFor="contactPhone" error={errors.contactPhone?.message}>
            <input id="contactPhone" type="tel" className={inputClass} aria-invalid={!!errors.contactPhone} {...register('contactPhone')} />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('companies.fields.billingEmail')} htmlFor="billingEmail" error={errors.billingEmail?.message} hint={t('companies.billingEmailHint')}>
            <input id="billingEmail" type="email" className={inputClass} aria-invalid={!!errors.billingEmail} {...register('billingEmail')} />
          </FormField>
          <FormField label={t('companies.fields.billingAddress')} htmlFor="billingAddress" error={errors.billingAddress?.message}>
            <input id="billingAddress" className={inputClass} aria-invalid={!!errors.billingAddress} {...register('billingAddress')} />
          </FormField>
        </div>

        <fieldset className="space-y-4 rounded-control border border-border p-4">
          <legend className="px-1 text-sm font-medium">{t('companies.terms')}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('companies.fields.billingMode')} htmlFor="billingMode" error={errors.billingMode?.message} hint={t(`companies.billingModeHints.${invoice ? 'INVOICE' : 'CARD'}`)}>
              <select id="billingMode" className={inputClass} {...register('billingMode')}>
                {BILLING_MODES.map((m) => (
                  <option key={m} value={m}>{t(`companies.billingModes.${m}`)}</option>
                ))}
              </select>
            </FormField>
            <FormField label={t('companies.fields.paymentTermsDays')} htmlFor="paymentTermsDays" error={errors.paymentTermsDays?.message}>
              <input id="paymentTermsDays" inputMode="numeric" className={inputClass} aria-invalid={!!errors.paymentTermsDays} {...register('paymentTermsDays')} />
            </FormField>
            <FormField label={t('companies.fields.discountPercent')} htmlFor="discountBps" error={errors.discountBps?.message} hint={t('companies.discountHint')}>
              <input id="discountBps" inputMode="decimal" className={inputClass} aria-invalid={!!errors.discountBps} {...register('discountBps')} />
            </FormField>
            <FormField label={t('companies.fields.currency')} htmlFor="currency" error={errors.currency?.message}>
              <select id="currency" className={inputClass} {...register('currency')}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </FormField>
          </div>
        </fieldset>

        <FormField label={t('companies.fields.notes')} htmlFor="notes" error={errors.notes?.message} hint={t('companies.notesHint')}>
          <textarea id="notes" rows={3} className={inputClass} aria-invalid={!!errors.notes} {...register('notes')} />
        </FormField>

        {!isNew && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register('isActive')} /> {t('companies.fields.active')}
          </label>
        )}
      </form>
    </Modal>
  );
}
