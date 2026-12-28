'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { PortalLinkInfoDto } from '@eul/api-client';
import { Alert, Field, PrimaryButton, fieldClass } from '@/features/booking/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { errorText } from './messages';
import { PortalApiError, linkInfo, setPassword } from './portal-api';
import { PortalCard } from './portal-card';

const MIN = 12;

type LinkState = { status: 'checking' } | { status: 'invalid' } | { status: 'ready'; token: string; info: PortalLinkInfoDto };

/** Reads #invite=… or #reset=… and removes it from the address bar, so the token is not left in history. */
function takeTokenFromHash(): string | null {
  const match = /^#(?:invite|reset)=([A-Za-z0-9_-]{20,100})$/.exec(window.location.hash);
  if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return match?.[1] ?? null;
}

/** Invite or reset link → choose a password → signed in. */
export function PortalSetPasswordForm() {
  const t = useTranslations('portal');
  const router = useRouter();
  const [link, setLink] = useState<LinkState>({ status: 'checking' });
  const [password, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = takeTokenFromHash();
    if (!token) {
      setLink({ status: 'invalid' });
      return;
    }
    linkInfo(token)
      .then((info) => setLink({ status: 'ready', token, info }))
      .catch(() => setLink({ status: 'invalid' }));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (link.status !== 'ready') return;
    const next: typeof errors = {};
    if (password.length < MIN) next.password = t('setPassword.tooShort');
    else if (password !== confirm) next.confirm = t('setPassword.mismatch');
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setFormError(null);
    try {
      await setPassword(link.token, password);
      router.replace('/portal');
    } catch (err) {
      const fromApi = err instanceof PortalApiError ? err.fieldErrors?.password?.[0] : undefined;
      if (fromApi) setErrors({ password: fromApi });
      else if (err instanceof PortalApiError && err.code === 'LINK_INVALID') setLink({ status: 'invalid' });
      else setFormError(errorText(err, t));
      setBusy(false);
    }
  }

  if (link.status === 'checking') {
    return (
      <PortalCard eyebrow={t('eyebrow')} title={t('setPassword.checking')}>
        <p role="status" className="text-text-muted">{t('setPassword.checking')}</p>
      </PortalCard>
    );
  }

  if (link.status === 'invalid') {
    return (
      <PortalCard eyebrow={t('eyebrow')} title={t('setPassword.linkInvalidTitle')} text={t('setPassword.linkInvalid')}>
        <div className="flex flex-wrap gap-4 text-sm">
          <Link href="/portal/forgot-password" className="text-text underline underline-offset-4">{t('setPassword.requestNew')}</Link>
          <Link href="/portal/login" className="text-text-muted underline-offset-4 hover:underline">{t('forgot.back')}</Link>
        </div>
      </PortalCard>
    );
  }

  const invite = link.info.purpose === 'INVITE';
  return (
    <PortalCard
      eyebrow={t('eyebrow')}
      title={invite ? t('setPassword.titleInvite') : t('setPassword.titleReset')}
      text={invite ? t('setPassword.textInvite', { name: link.info.name, company: link.info.companyName }) : t('setPassword.textReset', { name: link.info.name })}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
        {/* Lets password managers save the login under the right email. */}
        <input type="email" name="username" autoComplete="username" value={link.info.email} readOnly hidden />
        <Field id="new-password" label={t('setPassword.password')} error={errors.password} hint={t('setPassword.hint')}>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            maxLength={200}
            value={password}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'new-password-error' : undefined}
            onChange={(e) => setPw(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <Field id="confirm-password" label={t('setPassword.confirm')} error={errors.confirm}>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            maxLength={200}
            value={confirm}
            aria-invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? 'confirm-password-error' : undefined}
            onChange={(e) => setConfirm(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <PrimaryButton type="submit" disabled={busy}>{t('setPassword.submit')}</PrimaryButton>
      </form>
    </PortalCard>
  );
}
