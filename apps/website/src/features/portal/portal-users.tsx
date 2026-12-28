'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { InvitePortalUserDtoLanguage, PortalUserDto } from '@eul/api-client';
import { Field, fieldClass, PrimaryButton } from '@/features/booking/ui';
import { cleanEmail, cleanLine, MAX } from '@/lib/input-rules';
import { PortalApiError, inviteUser, listUsers, resendInvite, updateUser } from './portal-api';
import { usePortalMe } from './portal-shell';

const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'rm'] as const satisfies readonly InvitePortalUserDtoLanguage[];
type Language = (typeof LANGUAGES)[number];
/** The page language when it is one of ours, otherwise English. */
const asLanguage = (value: string): Language => (LANGUAGES as readonly string[]).includes(value) ? (value as Language) : 'en';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Role = 'CORPORATE_ADMIN' | 'CORPORATE_USER';
/** People our team booked for have the plain customer role until they are invited: invite them as bookers. */
const portalRole = (role: string): Role => (role === 'CORPORATE_ADMIN' ? 'CORPORATE_ADMIN' : 'CORPORATE_USER');

/** Company admins: who of the company may use the portal; invite, resend, change role, remove or restore. */
export function PortalUsers() {
  const t = useTranslations('portal.users');
  const tp = useTranslations('portal');
  const me = usePortalMe();
  const locale = useLocale();
  const [users, setUsers] = useState<PortalUserDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const problem = useCallback(
    (err: unknown): string => {
      if (err instanceof PortalApiError) {
        if (err.code === 'PORTAL_ADMIN_ONLY') return t('adminOnly');
        if (err.code === 'PORTAL_ALREADY_ACTIVE') return t('errors.alreadyActive');
        if (err.code === 'BOOKER_OTHER_COMPANY') return t('errors.otherCompany');
        if (err.code === 'PORTAL_SELF') return t('errors.self');
        if (err.status === 429) return tp('errors.rateLimited');
      }
      return tp('errors.generic');
    },
    [t, tp],
  );

  const load = useCallback(() => {
    listUsers()
      .then(setUsers)
      .catch((err: unknown) => setError(problem(err)));
  }, [problem]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(id: string, run: () => Promise<unknown>, done: string) {
    setBusy(id);
    setError(null);
    setNotice(null);
    try {
      await run();
      setNotice(done);
      load();
    } catch (err) {
      setError(problem(err));
    } finally {
      setBusy(null);
    }
  }

  if (me.role !== 'CORPORATE_ADMIN') {
    return <p className="rounded-card border border-border bg-surface px-5 py-8 text-text-muted">{t('adminOnly')}</p>;
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="font-display text-3xl text-text">{t('title')}</h1>
        <p className="mt-2 max-w-2xl text-text-muted">{t('intro', { company: me.company.name })}</p>
      </div>

      <InviteForm
        onInvited={(name) => {
          setError(null);
          setNotice(t('invited', { name }));
          load();
        }}
        problem={problem}
        defaultLanguage={asLanguage(locale)}
      />

      <div aria-live="polite">
        {notice && <p role="status" className="text-sm text-text">{notice}</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>

      {!users ? (
        !error && <p role="status" className="text-text-muted">{t('loading')}</p>
      ) : (
        <ul className="divide-y divide-border rounded-card border border-border bg-surface">
          {users.map((u) => {
            const self = u.id === me.id;
            return (
              <li key={u.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="font-medium text-text">
                    {u.name}
                    {self && <span className="text-text-muted"> · {t('you')}</span>}
                  </p>
                  <p className="truncate text-sm text-text-muted">{u.email}</p>
                  <p className="mt-1 text-xs text-text-muted">
                    {tp(`home.roles.${portalRole(u.role)}`)} · {t(`status.${u.status}`)} · {t('rides', { count: u.bookingCount })}
                  </p>
                </div>
                {!self && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {(u.status === 'ACTIVE' || u.status === 'INVITED') && (
                      <label className="sr-only" htmlFor={`role-${u.id}`}>
                        {t('roleFor', { name: u.name })}
                      </label>
                    )}
                    {(u.status === 'ACTIVE' || u.status === 'INVITED') && (
                      <select
                        id={`role-${u.id}`}
                        value={portalRole(u.role)}
                        disabled={busy === u.id}
                        onChange={(e) => void act(u.id, () => updateUser(u.id, { role: e.target.value as Role }), t('roleChanged', { name: u.name }))}
                        className="rounded-control border border-border bg-surface px-2 py-1.5"
                      >
                        <option value="CORPORATE_USER">{tp('home.roles.CORPORATE_USER')}</option>
                        <option value="CORPORATE_ADMIN">{tp('home.roles.CORPORATE_ADMIN')}</option>
                      </select>
                    )}
                    {u.status === 'INVITED' && (
                      <button type="button" disabled={busy === u.id} onClick={() => void act(u.id, () => resendInvite(u.id), t('resent', { name: u.name }))} className="rounded-control border border-border px-3 py-1.5">
                        {t('resend')}
                      </button>
                    )}
                    {u.status === 'NOT_INVITED' && (
                      <button
                        type="button"
                        disabled={busy === u.id}
                        onClick={() => void act(u.id, () => inviteUser({ name: u.name, email: u.email, role: portalRole(u.role), language: asLanguage(locale) }), t('invited', { name: u.name }))}
                        className="rounded-control border border-border px-3 py-1.5"
                      >
                        {t('invite')}
                      </button>
                    )}
                    {(u.status === 'ACTIVE' || u.status === 'INVITED') && (
                      <button type="button" disabled={busy === u.id} onClick={() => void act(u.id, () => updateUser(u.id, { active: false }), t('removed', { name: u.name }))} className="rounded-control border border-border px-3 py-1.5 text-danger">
                        {t('remove')}
                      </button>
                    )}
                    {u.status === 'DISABLED' && (
                      <button
                        type="button"
                        disabled={busy === u.id}
                        onClick={() => void act(u.id, () => inviteUser({ name: u.name, email: u.email, role: portalRole(u.role), language: asLanguage(locale) }), t('invited', { name: u.name }))}
                        className="rounded-control border border-border px-3 py-1.5"
                      >
                        {t('reinvite')}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function InviteForm({ onInvited, problem, defaultLanguage }: { onInvited: (name: string) => void; problem: (err: unknown) => string; defaultLanguage: Language }) {
  const t = useTranslations('portal.users');
  const tp = useTranslations('portal');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('CORPORATE_USER');
  const [language, setLanguage] = useState<Language>(defaultLanguage);
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [sending, setSending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = t('errors.name');
    if (!EMAIL.test(email)) next.email = t('errors.email');
    setErrors(next);
    if (next.name || next.email) return;
    setSending(true);
    try {
      await inviteUser({ name: name.trim(), email, role, language });
      onInvited(name.trim());
      setName('');
      setEmail('');
      setRole('CORPORATE_USER');
    } catch (err) {
      setErrors({ form: problem(err) });
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4 rounded-card border border-border bg-surface p-5 sm:p-6">
      <h2 className="font-display text-xl text-text">{t('inviteTitle')}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="invite-name" label={t('name')} error={errors.name}>
          <input id="invite-name" value={name} maxLength={MAX.name} autoComplete="off" onChange={(e) => setName(cleanLine(e.target.value, MAX.name))} aria-invalid={!!errors.name} className={fieldClass} />
        </Field>
        <Field id="invite-email" label={t('email')} error={errors.email}>
          <input id="invite-email" type="email" value={email} maxLength={MAX.email} autoComplete="off" onChange={(e) => setEmail(cleanEmail(e.target.value))} aria-invalid={!!errors.email} className={fieldClass} />
        </Field>
        <Field id="invite-role" label={t('role')} hint={t('roleHint')}>
          <select id="invite-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={fieldClass}>
            <option value="CORPORATE_USER">{tp('home.roles.CORPORATE_USER')}</option>
            <option value="CORPORATE_ADMIN">{tp('home.roles.CORPORATE_ADMIN')}</option>
          </select>
        </Field>
        <Field id="invite-language" label={t('language')}>
          <select id="invite-language" value={language} onChange={(e) => setLanguage(asLanguage(e.target.value))} className={fieldClass}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {t(`languages.${l}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
      <PrimaryButton type="submit" disabled={sending}>
        {sending ? t('sending') : t('send')}
      </PrimaryButton>
    </form>
  );
}
