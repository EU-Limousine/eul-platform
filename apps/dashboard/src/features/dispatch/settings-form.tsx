import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { DispatchSettingsDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { applyApiErrors } from '@/shared/lib/form-errors';
import { Card } from '@/shared/ui/card';
import { FormAlert, FormField, inputClass, PrimaryButton } from '@/shared/ui/form';
import { useSaveDispatchSettings } from './api';
import { describeMinutes, describeSeconds } from './durations';

/** Typed as text (like the other forms), checked as a whole number in the API's range. */
const int = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, `A whole number from ${min} to ${max}`);

const schema = z.object({
  regularStrategy: z.enum(['BROADCAST', 'SEQUENTIAL']),
  offerTimeoutSeconds: int(30, 86400),
  sameDayOfferTimeoutSeconds: int(30, 86400),
  leadTimeMinutes: int(0, 20160),
  sameDayThresholdHours: int(1, 48),
  sameDayEscalationMinutes: int(1, 1440),
  spareChunkSize: int(1, 50),
  busyWindowMinutes: int(0, 1440),
});
type Values = z.infer<typeof schema>;
type NumberField = Exclude<keyof Values, 'regularStrategy'>;

const NUMBER_FIELDS: { name: NumberField; unit: 'seconds' | 'minutes' | 'hours' | 'drivers' }[] = [
  { name: 'offerTimeoutSeconds', unit: 'seconds' },
  { name: 'sameDayOfferTimeoutSeconds', unit: 'seconds' },
  { name: 'leadTimeMinutes', unit: 'minutes' },
  { name: 'sameDayThresholdHours', unit: 'hours' },
  { name: 'sameDayEscalationMinutes', unit: 'minutes' },
  { name: 'spareChunkSize', unit: 'drivers' },
  { name: 'busyWindowMinutes', unit: 'minutes' },
];

/** How offers go out (D-03 / D-04). Values are settings, so management can change them without a release. */
export function DispatchSettingsForm({ settings }: { settings: DispatchSettingsDto }) {
  const { t } = useTranslation();
  const canWrite = useCan('dispatch.settings.write');
  const save = useSaveDispatchSettings();
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, reset, watch, setError, formState: { errors, isDirty } } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    reset({
      regularStrategy: settings.regularStrategy,
      offerTimeoutSeconds: String(settings.offerTimeoutSeconds),
      sameDayOfferTimeoutSeconds: String(settings.sameDayOfferTimeoutSeconds),
      leadTimeMinutes: String(settings.leadTimeMinutes),
      sameDayThresholdHours: String(settings.sameDayThresholdHours),
      sameDayEscalationMinutes: String(settings.sameDayEscalationMinutes),
      spareChunkSize: String(settings.spareChunkSize),
      busyWindowMinutes: String(settings.busyWindowMinutes),
    });
  }, [settings, reset]);

  const onSubmit = handleSubmit((v) => {
    setFormError(null);
    setSaved(false);
    save.mutate(
      {
        data: {
          autoDispatch: settings.autoDispatch,
          regularStrategy: v.regularStrategy,
          offerTimeoutSeconds: Number(v.offerTimeoutSeconds),
          sameDayOfferTimeoutSeconds: Number(v.sameDayOfferTimeoutSeconds),
          leadTimeMinutes: Number(v.leadTimeMinutes),
          sameDayThresholdHours: Number(v.sameDayThresholdHours),
          sameDayEscalationMinutes: Number(v.sameDayEscalationMinutes),
          spareChunkSize: Number(v.spareChunkSize),
          busyWindowMinutes: Number(v.busyWindowMinutes),
        },
      },
      {
        onSuccess: () => setSaved(true),
        onError: (e) => setFormError(applyApiErrors(e, setError, t('common.saveError'))),
      },
    );
  });

  const hint = (name: NumberField, unit: string): string => {
    const raw = Number(watch(name));
    if (!Number.isFinite(raw)) return t(`dispatch.hint.${name}`);
    const human = unit === 'seconds' ? describeSeconds(raw) : unit === 'minutes' ? describeMinutes(raw) : '';
    return human ? `${t(`dispatch.hint.${name}`)} (${human})` : t(`dispatch.hint.${name}`);
  };

  return (
    <Card title={t('dispatch.settingsTitle')}>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <fieldset disabled={!canWrite || save.isPending} className="space-y-5">
          <FormField label={t('dispatch.field.regularStrategy')} htmlFor="regularStrategy" hint={t('dispatch.hint.regularStrategy')}>
            <select id="regularStrategy" className={inputClass} {...register('regularStrategy')}>
              <option value="BROADCAST">{t('dispatch.strategy.BROADCAST')}</option>
              <option value="SEQUENTIAL">{t('dispatch.strategy.SEQUENTIAL')}</option>
            </select>
          </FormField>
          <div className="grid gap-5 md:grid-cols-2">
            {NUMBER_FIELDS.map(({ name, unit }) => (
              <FormField key={name} label={`${t(`dispatch.field.${name}`)} (${t(`dispatch.unit.${unit}`)})`} htmlFor={name} hint={hint(name, unit)} error={errors[name]?.message}>
                <input
                  id={name}
                  inputMode="numeric"
                  className={`${inputClass} tabular-nums`}
                  aria-invalid={errors[name] ? true : undefined}
                  aria-describedby={errors[name] ? `${name}-error` : undefined}
                  {...register(name)}
                />
              </FormField>
            ))}
          </div>
        </fieldset>
        <FormAlert message={formError} />
        {canWrite && (
          <div className="flex items-center gap-3">
            <PrimaryButton type="submit" disabled={save.isPending || !isDirty}>
              {save.isPending ? t('common.saving') : t('common.save')}
            </PrimaryButton>
            {saved && !isDirty && (
              <span role="status" className="text-sm text-text-muted">
                {t('dispatch.saved')}
              </span>
            )}
          </div>
        )}
      </form>
    </Card>
  );
}
