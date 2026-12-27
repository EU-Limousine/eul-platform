import { Controller, useWatch, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { VehicleCategoryDto } from '@eul/api-client';
import { FormField, inputClass } from '@/shared/ui/form';
import { AddressInput } from './address-input';
import { formatDiscount } from './company-format';
import type { OrderValues } from './order-form';
import { openPicker } from '@/shared/lib/open-picker';

interface Props {
  index: number;
  control: Control<OrderValues>;
  register: UseFormRegister<OrderValues>;
  errors: FieldErrors<OrderValues>;
  classes: VehicleCategoryDto[];
  discountBps: number;
  currency: string;
  onRemove?: () => void;
}

/** One vehicle of the order: class, route, time, passengers, price. */
export function OrderRideFields({ index: i, control, register, errors, classes, discountBps, currency, onRemove }: Props) {
  const { t } = useTranslation();
  const e = errors.rides?.[i];
  const categoryId = useWatch({ control, name: `rides.${i}.categoryId` });
  const chosen = classes.find((c) => c.id === categoryId);
  const id = (name: string) => `ride-${i}-${name}`;

  return (
    <fieldset className="space-y-4 rounded-card border border-border bg-surface p-4">
      <legend className="sr-only">{t('companies.order.vehicle', { n: i + 1 })}</legend>
      <div className="flex items-center justify-between gap-4">
        <h2 aria-hidden className="text-sm font-semibold">{t('companies.order.vehicle', { n: i + 1 })}</h2>
        {onRemove && (
          <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-danger">
            <Trash2 size={14} aria-hidden /> {t('companies.order.removeVehicle', { n: i + 1 })}
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <FormField label={t('companies.order.class')} htmlFor={id('categoryId')} error={e?.categoryId?.message}>
          <select id={id('categoryId')} className={inputClass} aria-invalid={!!e?.categoryId} {...register(`rides.${i}.categoryId`)}>
            <option value="">{t('common.choose')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {t('companies.order.seats', { count: c.maxPassengers })}
                {c.quoteOnly ? ` · ${t('vehicles.quoteOnly')}` : ''}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t('companies.order.passengers')} htmlFor={id('passengers')} error={e?.passengers?.message}>
          <input id={id('passengers')} inputMode="numeric" className={inputClass} aria-invalid={!!e?.passengers} {...register(`rides.${i}.passengers`)} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name={`rides.${i}.pickup`}
          render={({ field }) => (
            <AddressInput id={id('pickup')} label={t('companies.order.from')} value={field.value} onChange={field.onChange} error={e?.pickup?.message} />
          )}
        />
        <Controller
          control={control}
          name={`rides.${i}.dropoff`}
          render={({ field }) => (
            <AddressInput id={id('dropoff')} label={t('companies.order.to')} value={field.value} onChange={field.onChange} error={e?.dropoff?.message} />
          )}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={t('companies.order.date')} htmlFor={id('pickupAt')} error={e?.pickupAt?.message}>
          <input id={id('pickupAt')} type="date" onClick={openPicker} className={inputClass} aria-invalid={!!e?.pickupAt} {...register(`rides.${i}.pickupAt`)} />
        </FormField>
        <FormField label={t('companies.order.time')} htmlFor={id('time')} error={e?.time?.message} hint={t('companies.order.timeHint')}>
          <input id={id('time')} type="time" onClick={openPicker} className={inputClass} aria-invalid={!!e?.time} {...register(`rides.${i}.time`)} />
        </FormField>
        <FormField label={t('companies.order.flight')} htmlFor={id('flightNumber')} error={e?.flightNumber?.message}>
          <input id={id('flightNumber')} className={inputClass} aria-invalid={!!e?.flightNumber} {...register(`rides.${i}.flightNumber`)} />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={t('companies.order.passengerName')} htmlFor={id('passengerName')} error={e?.passengerName?.message}>
          <input id={id('passengerName')} className={inputClass} aria-invalid={!!e?.passengerName} {...register(`rides.${i}.passengerName`)} />
        </FormField>
        <FormField label={t('companies.order.passengerPhone')} htmlFor={id('passengerPhone')} error={e?.passengerPhone?.message}>
          <input id={id('passengerPhone')} type="tel" className={inputClass} aria-invalid={!!e?.passengerPhone} {...register(`rides.${i}.passengerPhone`)} />
        </FormField>
        <FormField
          label={chosen?.quoteOnly ? t('companies.order.priceRequired', { currency }) : t('companies.order.priceOptional', { currency })}
          htmlFor={id('manualPriceMinor')}
          error={e?.manualPriceMinor?.message}
          hint={chosen?.quoteOnly ? t('companies.order.priceQuoteHint') : t('companies.order.priceListHint', { discount: formatDiscount(discountBps) })}
        >
          <input
            id={id('manualPriceMinor')}
            inputMode="decimal"
            className={`${inputClass} tabular-nums`}
            aria-invalid={!!e?.manualPriceMinor}
            {...register(`rides.${i}.manualPriceMinor`)}
          />
        </FormField>
      </div>

      <FormField label={t('companies.order.notes')} htmlFor={id('notes')} error={e?.notes?.message}>
        <textarea id={id('notes')} rows={2} className={inputClass} aria-invalid={!!e?.notes} {...register(`rides.${i}.notes`)} />
      </FormField>
    </fieldset>
  );
}
