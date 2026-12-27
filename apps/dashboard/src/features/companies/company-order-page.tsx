import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Plus } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { CompanyDto, CompanyOrderCreatedDto } from '@eul/api-client';
import { copenhagenToday, formatDateTime, formatMoney } from '@/shared/lib/format';
import { applyApiErrors } from '@/shared/lib/form-errors';
import { Card } from '@/shared/ui/card';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { PageTitle } from '@/shared/ui/page-title';
import { ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useBookableClasses, useCompany, useCreateOrder } from './api';
import { formatDiscount } from './company-format';
import { emptyRide, MAX_RIDES, orderSchema, toOrderRequest, type OrderValues } from './order-form';
import { OrderRideFields } from './order-ride-fields';

const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'rm'] as const;

/** Book one or more vehicles on a business client's account (phone or email booking). */
export function CompanyOrderPage({ companyId }: { companyId: string }) {
  const { t } = useTranslation();
  const company = useCompany(companyId);
  const classes = useBookableClasses();
  const [done, setDone] = useState<CompanyOrderCreatedDto | null>(null);

  return (
    <section className="space-y-5">
      <Link to="/companies/$companyId" params={{ companyId }} className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
        <ArrowLeft size={16} aria-hidden /> {company.data?.name ?? t('companies.title')}
      </Link>

      {company.isPending || classes.isPending ? (
        <SkeletonRows rows={8} />
      ) : company.isError ? (
        <ErrorState error={company.error} onRetry={() => void company.refetch()} />
      ) : classes.isError || !classes.data ? (
        <ErrorState error={classes.error} onRetry={() => void classes.refetch()} />
      ) : done ? (
        <OrderDone company={company.data} order={done} onAnother={() => setDone(null)} />
      ) : (
        <OrderForm company={company.data} classes={classes.data} onDone={setDone} />
      )}
    </section>
  );
}

function OrderForm({
  company,
  classes,
  onDone,
}: {
  company: CompanyDto;
  classes: NonNullable<ReturnType<typeof useBookableClasses>['data']>;
  onDone: (order: CompanyOrderCreatedDto) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateOrder();
  const [formError, setFormError] = useState<string | null>(null);

  const { control, register, handleSubmit, setError, getValues, formState: { errors } } = useForm<OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      bookerName: company.contactName ?? '',
      bookerEmail: company.billingEmail,
      bookerPhone: company.contactPhone ?? '',
      costCentre: '',
      language: 'en',
      sendEmail: true,
      rides: [emptyRide(copenhagenToday())],
    },
  });
  const rides = useFieldArray({ control, name: 'rides' });

  // Keep the first error in view after a failed submit.
  useEffect(() => {
    if (formError) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [formError]);

  const onSubmit = handleSubmit((v) => {
    setFormError(null);
    // Quote-only classes have no online price: the price agreed with the client is required (the API checks again).
    let missingPrice = false;
    v.rides.forEach((r, i) => {
      const cls = classes.find((c) => c.id === r.categoryId);
      if (cls?.quoteOnly && !r.manualPriceMinor.trim()) {
        setError(`rides.${i}.manualPriceMinor`, { type: 'required', message: t('companies.order.priceNeeded', { name: cls.name }) });
        missingPrice = true;
      }
    });
    if (missingPrice) return;

    create.mutate(
      { id: company.id, data: toOrderRequest(v) },
      {
        onSuccess: onDone,
        onError: (error: unknown) => setFormError(applyApiErrors(error, setError, t('common.saveError'))),
      },
    );
  });

  // "Add another vehicle" copies the last one (same trip is the usual case), then the class is picked.
  const addVehicle = () => {
    const last = getValues(`rides.${rides.fields.length - 1}`);
    rides.append({ ...last, categoryId: '', manualPriceMinor: '' });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <header>
        <PageTitle>{t('companies.order.title', { name: company.name })}</PageTitle>
        <p className="mt-1 text-sm text-text-muted">
          {t('companies.order.intro', { discount: formatDiscount(company.discountBps), currency: company.currency })}
        </p>
      </header>

      {!company.isActive && <FormAlert message={t('companies.order.inactive')} />}
      <FormAlert message={formError} />

      <Card title={t('companies.order.booker')}>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label={t('companies.order.bookerName')} htmlFor="bookerName" error={errors.bookerName?.message}>
            <input id="bookerName" className={inputClass} aria-invalid={!!errors.bookerName} {...register('bookerName')} />
          </FormField>
          <FormField label={t('companies.order.bookerEmail')} htmlFor="bookerEmail" error={errors.bookerEmail?.message}>
            <input id="bookerEmail" type="email" className={inputClass} aria-invalid={!!errors.bookerEmail} {...register('bookerEmail')} />
          </FormField>
          <FormField label={t('companies.order.bookerPhone')} htmlFor="bookerPhone" error={errors.bookerPhone?.message}>
            <input id="bookerPhone" type="tel" className={inputClass} aria-invalid={!!errors.bookerPhone} {...register('bookerPhone')} />
          </FormField>
          <FormField label={t('companies.order.costCentre')} htmlFor="costCentre" error={errors.costCentre?.message} hint={t('companies.order.costCentreHint')}>
            <input id="costCentre" className={inputClass} aria-invalid={!!errors.costCentre} {...register('costCentre')} />
          </FormField>
          <FormField label={t('companies.order.language')} htmlFor="language" error={errors.language?.message}>
            <select id="language" className={inputClass} {...register('language')}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{l.toUpperCase()}</option>
              ))}
            </select>
          </FormField>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" {...register('sendEmail')} /> {t('companies.order.sendEmail')}
          </label>
        </div>
      </Card>

      {rides.fields.map((field, i) => (
        <OrderRideFields
          key={field.id}
          index={i}
          control={control}
          register={register}
          errors={errors}
          classes={classes}
          discountBps={company.discountBps}
          currency={company.currency}
          onRemove={rides.fields.length > 1 ? () => rides.remove(i) : undefined}
        />
      ))}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SecondaryButton onClick={addVehicle} disabled={rides.fields.length >= MAX_RIDES}>
          <Plus size={16} aria-hidden /> {t('companies.order.addVehicle')}
        </SecondaryButton>
        <PrimaryButton type="submit" disabled={create.isPending || !company.isActive}>
          {create.isPending ? t('common.saving') : t('companies.order.submit', { count: rides.fields.length })}
        </PrimaryButton>
      </div>
    </form>
  );
}

function OrderDone({ company, order, onAnother }: { company: CompanyDto; order: CompanyOrderCreatedDto; onAnother: () => void }) {
  const { t } = useTranslation();
  return (
    <Card title={t('companies.order.doneTitle', { reference: order.orderReference })}>
      <p role="status" className="mb-4 text-sm">
        {t('companies.order.doneText', { count: order.bookings.length, name: company.name })}
      </p>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-text-muted">
          <tr className="border-b border-border">
            <th className="py-2 pr-4 font-medium">{t('bookings.col.reference')}</th>
            <th className="py-2 pr-4 font-medium">{t('bookings.col.class')}</th>
            <th className="py-2 pr-4 font-medium">{t('bookings.col.pickup')}</th>
            <th className="py-2 text-right font-medium">{t('bookings.col.price')}</th>
          </tr>
        </thead>
        <tbody>
          {order.bookings.map((b) => (
            <tr key={b.id} className="border-b border-border">
              <td className="py-2 pr-4">
                <Link to="/bookings/$bookingId" params={{ bookingId: b.id }} className="font-medium underline-offset-2 hover:underline">
                  {b.reference}
                </Link>
              </td>
              <td className="py-2 pr-4">{b.categoryName}</td>
              <td className="py-2 pr-4 tabular-nums">{formatDateTime(b.pickupAt)}</td>
              <td className="py-2 text-right tabular-nums">{formatMoney(b.priceMinor, b.currency)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} className="py-2 pr-4 font-semibold">{t('companies.order.total')}</td>
            <td className="py-2 text-right font-semibold tabular-nums">{formatMoney(order.totalMinor, order.currency)}</td>
          </tr>
        </tfoot>
      </table>
      <div className="mt-5 flex flex-wrap gap-3">
        <SecondaryButton onClick={onAnother}>{t('companies.order.another')}</SecondaryButton>
        <Link
          to="/companies/$companyId"
          params={{ companyId: company.id }}
          className="inline-flex items-center gap-2 rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          {t('companies.order.backTo', { name: company.name })}
        </Link>
      </div>
    </Card>
  );
}
