import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { DriverDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { applyApiErrors } from '@/shared/lib/form-errors';
import { bpsToInput, parsePercent } from '@/shared/lib/percent';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { Modal } from '@/shared/ui/modal';
import { useActivePartners, useActiveVehicles, useCreateDriver, useUpdateDriver } from './api';

const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const DRIVER_TYPES = ['EMPLOYEE', 'CONTRACTOR'] as const;
const PERIODS = ['WEEKLY', 'BIWEEKLY', 'MONTHLY'] as const;

// Same rules as the API (the API checks again). Password only when creating.
const schema = z.object({
  name: z.string().trim().min(1, 'Required').max(120),
  email: z.string().trim(),
  password: z.string(),
  workPhone: z.string().trim().regex(PHONE, 'Use digits, spaces and an optional +'),
  driverType: z.enum(DRIVER_TYPES),
  vehicleId: z.string(),
  isActive: z.boolean(),
  // Pay terms (admins only): partner company, or the contract driver's own commission % and settlement period
  partnerId: z.string(),
  commission: z.string().refine((v): boolean => v.trim() === '' || parsePercent(v) !== null, 'A percentage from 0 to 100, e.g. 20'),
  settlementPeriod: z.enum(PERIODS),
  bankAccount: z.string().trim().max(120),
});
type Values = z.infer<typeof schema>;

const createSchema = schema.extend({
  email: z.email('Enter a valid email'),
  password: z.string().min(12, 'At least 12 characters'),
});

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  driver?: DriverDto; // undefined = add new
}

export function DriverFormDialog({ open, onOpenChange, driver }: Props) {
  const { t } = useTranslation();
  const vehicles = useActiveVehicles();
  const canPay = useCan('payouts.write');
  const partners = useActivePartners(canPay);
  const create = useCreateDriver();
  const update = useUpdateDriver();
  const [formError, setFormError] = useState<string | null>(null);
  const isNew = !driver;

  const { register, handleSubmit, reset, setError, watch, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(isNew ? createSchema : schema),
  });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset({
      name: driver?.name ?? '',
      email: driver?.email ?? '',
      password: '',
      workPhone: driver?.workPhone ?? '',
      driverType: driver?.driverType ?? 'EMPLOYEE',
      vehicleId: driver?.vehicle?.id ?? '',
      isActive: driver?.isActive ?? true,
      partnerId: driver?.partnerId ?? '',
      commission: typeof driver?.commissionBps === 'number' ? bpsToInput(driver.commissionBps) : '',
      settlementPeriod: driver?.settlementPeriod ?? 'WEEKLY',
      bankAccount: driver?.bankAccount ?? '',
    });
  }, [open, driver, reset]);

  const saving = create.isPending || update.isPending;
  const partnerChosen = watch('partnerId') !== '';
  const isContractor = watch('driverType') === 'CONTRACTOR';

  const onSubmit = handleSubmit((v) => {
    setFormError(null);
    // Pay terms are sent only by admins (the API refuses them from others).
    const pay = canPay
      ? {
          partnerId: v.partnerId || null,
          commissionBps: v.commission.trim() === '' ? null : parsePercent(v.commission),
          settlementPeriod: v.settlementPeriod,
          bankAccount: v.bankAccount.trim() || null,
        }
      : {};
    const options = {
      onSuccess: () => onOpenChange(false),
      onError: (error: unknown) => setFormError(applyApiErrors(error, setError, t('common.saveError'))),
    };
    if (driver) {
      update.mutate(
        {
          id: driver.id,
          data: { name: v.name, workPhone: v.workPhone, driverType: v.driverType, vehicleId: v.vehicleId || null, isActive: v.isActive, ...pay },
        },
        options,
      );
    } else {
      create.mutate(
        {
          data: {
            name: v.name,
            email: v.email,
            password: v.password,
            workPhone: v.workPhone,
            driverType: v.driverType,
            vehicleId: v.vehicleId || undefined,
            ...(canPay
              ? {
                  partnerId: v.partnerId || undefined,
                  commissionBps: v.commission.trim() === '' ? undefined : (parsePercent(v.commission) ?? undefined),
                  settlementPeriod: v.settlementPeriod,
                  bankAccount: v.bankAccount.trim() || undefined,
                }
              : {}),
          },
        },
        options,
      );
    }
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isNew ? t('drivers.add') : t('drivers.edit')}
      description={isNew ? t('drivers.addHint') : undefined}
      footer={
        <>
          <SecondaryButton onClick={() => onOpenChange(false)}>{t('common.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" form="driver-form" disabled={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </PrimaryButton>
        </>
      }
    >
      <form id="driver-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert message={formError} />
        <FormField label={t('drivers.fields.name')} htmlFor="name" error={errors.name?.message}>
          <input id="name" className={inputClass} aria-invalid={!!errors.name} {...register('name')} />
        </FormField>
        {isNew && (
          <div className="grid grid-cols-2 gap-4">
            <FormField label={t('drivers.fields.email')} htmlFor="email" error={errors.email?.message}>
              <input id="email" type="email" autoComplete="off" className={inputClass} aria-invalid={!!errors.email} {...register('email')} />
            </FormField>
            <FormField label={t('drivers.fields.password')} htmlFor="password" error={errors.password?.message} hint={t('drivers.passwordHint')}>
              <input id="password" type="password" autoComplete="new-password" className={inputClass} aria-invalid={!!errors.password} {...register('password')} />
            </FormField>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <FormField label={t('drivers.fields.workPhone')} htmlFor="workPhone" error={errors.workPhone?.message} hint={t('drivers.phoneHint')}>
            <input id="workPhone" type="tel" className={inputClass} aria-invalid={!!errors.workPhone} {...register('workPhone')} />
          </FormField>
          <FormField label={t('drivers.fields.type')} htmlFor="driverType" error={errors.driverType?.message}>
            <select id="driverType" className={inputClass} {...register('driverType')}>
              {DRIVER_TYPES.map((type) => (
                <option key={type} value={type}>{t(`drivers.types.${type}`)}</option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField label={t('drivers.fields.vehicle')} htmlFor="vehicleId" error={errors.vehicleId?.message}>
          <select id="vehicleId" className={inputClass} {...register('vehicleId')}>
            <option value="">{t('drivers.noVehicle')}</option>
            {vehicles.data?.items.map((veh) => (
              <option key={veh.id} value={veh.id}>
                {veh.plate} · {veh.make} {veh.model} ({veh.categoryName})
              </option>
            ))}
          </select>
        </FormField>
        {canPay && (
          <fieldset className="space-y-3 rounded-control border border-border p-3">
            <legend className="px-1 text-sm font-medium">{t('drivers.payTitle')}</legend>
            <FormField label={t('drivers.fields.partner')} htmlFor="partnerId" error={errors.partnerId?.message} hint={t('drivers.partnerHint')}>
              <select id="partnerId" className={inputClass} {...register('partnerId')}>
                <option value="">{t('drivers.noPartner')}</option>
                {partners.data?.items.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </FormField>
            {!partnerChosen && isContractor && (
              <div className="grid grid-cols-2 gap-4">
                <FormField label={t('drivers.fields.commission')} htmlFor="commission" error={errors.commission?.message} hint={t('drivers.commissionHint')}>
                  <input id="commission" inputMode="decimal" className={inputClass} aria-invalid={!!errors.commission} {...register('commission')} />
                </FormField>
                <FormField label={t('drivers.fields.settlementPeriod')} htmlFor="settlementPeriod">
                  <select id="settlementPeriod" className={inputClass} {...register('settlementPeriod')}>
                    {PERIODS.map((p) => (
                      <option key={p} value={p}>{t(`payouts.periods.${p}`)}</option>
                    ))}
                  </select>
                </FormField>
                <div className="col-span-2">
                  <FormField label={t('drivers.fields.bankAccount')} htmlFor="bankAccount" error={errors.bankAccount?.message}>
                    <input id="bankAccount" autoComplete="off" className={inputClass} {...register('bankAccount')} />
                  </FormField>
                </div>
              </div>
            )}
            {!partnerChosen && !isContractor && <p className="text-xs text-text-muted">{t('drivers.employeeNoShare')}</p>}
          </fieldset>
        )}
        {!isNew && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register('isActive')} /> {t('drivers.fields.active')}
          </label>
        )}
      </form>
    </Modal>
  );
}
