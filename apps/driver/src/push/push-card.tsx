import { Bell, BellOff, BellRing } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePushTest } from '@eul/api-client';
import { Button, Card } from '@/shared/ui';
import { usePush } from './use-push';

/** Ride notifications: turn on, see if they work, and what to do when they are blocked. */
export function PushCard() {
  const { t } = useTranslation();
  const { state, enable, error } = usePush();
  const test = usePushTest();
  const [busy, setBusy] = useState(false);
  const [testSent, setTestSent] = useState(false);

  if (state === 'loading') return null;
  const on = state === 'on';
  const Icon = on ? BellRing : state === 'blocked' ? BellOff : Bell;

  return (
    <Card className={on ? '' : 'border-warning'}>
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Icon className={`h-5 w-5 ${on ? 'text-success' : 'text-warning'}`} aria-hidden />
        {on ? t('push.onTitle') : t('push.offTitle')}
      </h2>
      <p className="mt-1 text-on-dark-muted">{t(`push.${state}`)}</p>

      {state === 'off' && (
        <Button
          className="mt-4"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void enable().finally(() => setBusy(false));
          }}
        >
          {busy ? t('push.turningOn') : t('push.turnOn')}
        </Button>
      )}
      {on && (
        <Button
          className="mt-4"
          variant="ghost"
          disabled={test.isPending}
          onClick={() => test.mutate(undefined, { onSuccess: () => setTestSent(true) })}
        >
          {t('push.test')}
        </Button>
      )}
      <p className="mt-3 text-sm text-on-dark-muted" aria-live="polite">
        {testSent && t('push.testSent')}
        {test.isError && t('push.testFailed')}
        {error && t('push.failed')}
      </p>
    </Card>
  );
}
