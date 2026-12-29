import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DispatchSettingsDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { Card } from '@/shared/ui/card';
import { FormAlert } from '@/shared/ui/form';
import { errorMessage } from '@/shared/ui/states';
import { useSaveDispatchSettings } from './api';
import { Switch } from './switch';

/** The main switch: automatic offers to drivers, or dispatchers assign every ride by hand. */
export function AutoDispatchCard({ settings }: { settings: DispatchSettingsDto }) {
  const { t } = useTranslation();
  const canWrite = useCan('dispatch.settings.write');
  const save = useSaveDispatchSettings();
  const [error, setError] = useState<string | null>(null);
  const on = settings.autoDispatch;

  const toggle = (next: boolean) => {
    setError(null);
    save.mutate({ data: { ...settings, autoDispatch: next } }, { onError: (e) => setError(errorMessage(e, t('common.saveError'))) });
  };

  return (
    <Card className={on ? 'border-success/50' : 'border-warning/50'}>
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 className="text-base font-semibold text-text" aria-live="polite">
            {on ? t('dispatch.autoOn') : t('dispatch.autoOff')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">{on ? t('dispatch.autoOnHelp') : t('dispatch.autoOffHelp')}</p>
        </div>
        <Switch id="auto-dispatch" checked={on} onChange={toggle} label={t('dispatch.autoLabel')} disabled={!canWrite || save.isPending} />
      </div>
      {!canWrite && <p className="mt-3 text-xs text-text-muted">{t('dispatch.noPermission')}</p>}
      <div className="mt-3">
        <FormAlert message={error} />
      </div>
    </Card>
  );
}
