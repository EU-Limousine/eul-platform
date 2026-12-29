import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/shared/errors';
import { Brand, Button, Field } from '@/shared/ui';
import { requestCode, verifyCode } from './session';

/** Login in two steps: email → 6-digit code from the email. No passwords for drivers. */
export function LoginScreen() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestCode(email.trim());
      setStep('code');
      setCode('');
    } catch (err) {
      setError(errorMessage(err, t('login.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyCode(email.trim(), code);
    } catch (err) {
      setError(errorMessage(err, t('login.verifyFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-8 px-6 py-10">
      <Brand />
      {step === 'email' ? (
        <form onSubmit={sendCode} className="space-y-5" noValidate>
          <div>
            <h1 className="text-xl font-semibold">{t('login.title')}</h1>
            <p className="mt-1 text-on-dark-muted">{t('login.intro')}</p>
          </div>
          <Field id="email" type="email" label={t('login.email')} autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
          <Button type="submit" disabled={busy || !email.includes('@')}>
            {busy ? t('login.sending') : t('login.sendCode')}
          </Button>
        </form>
      ) : (
        <form onSubmit={signIn} className="space-y-5" noValidate>
          <div>
            <h1 className="text-xl font-semibold">{t('login.codeTitle')}</h1>
            <p className="mt-1 text-on-dark-muted">{t('login.codeIntro', { email: email.trim() })}</p>
          </div>
          <Field
            id="code"
            label={t('login.code')}
            hint={t('login.codeHint')}
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
            error={error}
            className="tabular"
          />
          <Button type="submit" disabled={busy || code.replace(/\s/g, '').length !== 6}>
            {busy ? t('login.signingIn') : t('login.signIn')}
          </Button>
          <div className="flex gap-3">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void sendCode()}>
              {t('login.resend')}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setStep('email'); setError(null); }}>
              {t('login.changeEmail')}
            </Button>
          </div>
        </form>
      )}
    </main>
  );
}
