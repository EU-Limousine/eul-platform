'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Field, PrimaryButton, fieldClass } from '@/features/booking/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { MAX, cleanEmail } from '@/lib/input-rules';
import { errorText } from './messages';
import { login, restore } from './portal-api';
import { PortalCard } from './portal-card';

/** Sign-in for the company portal. Already signed in → straight to the portal. */
export function PortalLoginForm() {
  const t = useTranslations('portal');
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void restore().then((me) => {
      if (me) router.replace('/portal');
    });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      setError(t('login.missing'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      router.replace('/portal');
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  }

  return (
    <PortalCard eyebrow={t('eyebrow')} title={t('login.title')} text={t('login.text')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <Field id="portal-email" label={t('login.email')}>
          <input
            id="portal-email"
            type="email"
            autoComplete="username"
            inputMode="email"
            maxLength={MAX.email}
            value={email}
            onChange={(e) => setEmail(cleanEmail(e.target.value))}
            className={fieldClass}
          />
        </Field>
        <Field id="portal-password" label={t('login.password')}>
          <input
            id="portal-password"
            type="password"
            autoComplete="current-password"
            maxLength={200}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <PrimaryButton type="submit" disabled={busy}>{busy ? t('login.submitting') : t('login.submit')}</PrimaryButton>
          <Link href="/portal/forgot-password" className="text-sm text-text-muted underline-offset-4 hover:text-text hover:underline">
            {t('login.forgot')}
          </Link>
        </div>
      </form>
      <p className="mt-6 border-t border-border pt-5 text-sm text-text-muted">
        {t('login.noAccount')}{' '}
        <Link href="/business" className="text-text underline underline-offset-4">{t('login.contactLink')}</Link>
      </p>
    </PortalCard>
  );
}
