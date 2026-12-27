'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Field, PrimaryButton, fieldClass } from '@/features/booking/ui';
import { Link } from '@/i18n/navigation';
import { MAX, cleanEmail } from '@/lib/input-rules';
import { errorText } from './messages';
import { forgotPassword } from './portal-api';
import { PortalCard } from './portal-card';

/** "Forgot password": the answer is the same whether or not the email has an account. */
export function PortalForgotForm() {
  const t = useTranslations('portal');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setError(t('forgot.invalidEmail'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PortalCard eyebrow={t('eyebrow')} title={t('forgot.title')} text={sent ? undefined : t('forgot.text')}>
      {sent ? (
        <p role="status" className="text-text">{t('forgot.sent', { email })}</p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          {error && <Alert>{error}</Alert>}
          <Field id="forgot-email" label={t('login.email')}>
            <input
              id="forgot-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              maxLength={MAX.email}
              value={email}
              onChange={(e) => setEmail(cleanEmail(e.target.value))}
              className={fieldClass}
            />
          </Field>
          <PrimaryButton type="submit" disabled={busy}>{t('forgot.submit')}</PrimaryButton>
        </form>
      )}
      <p className="mt-6 border-t border-border pt-5 text-sm">
        <Link href="/portal/login" className="text-text-muted underline-offset-4 hover:text-text hover:underline">{t('forgot.back')}</Link>
      </p>
    </PortalCard>
  );
}
