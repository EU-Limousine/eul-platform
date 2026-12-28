import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { PortalUserDto } from '@eul/api-client';
import { useCan } from '@/features/auth/can';
import { formatDateTime } from '@/shared/lib/format';
import { applyApiErrors } from '@/shared/lib/form-errors';
import { Card } from '@/shared/ui/card';
import { FormAlert, FormField, inputClass, PrimaryButton, SecondaryButton } from '@/shared/ui/form';
import { Modal } from '@/shared/ui/modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useInvitePortalUser, usePortalUsers, useResendPortalInvite, useUpdatePortalUser } from './api';

const ROLES = ['CORPORATE_ADMIN', 'CORPORATE_USER'] as const;
const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'rm'] as const;

const STATUS_STYLE: Record<PortalUserDto['status'], string> = {
  ACTIVE: 'border-success/40 bg-success-bg',
  INVITED: 'border-warning/40 bg-warning-bg',
  DISABLED: 'border-border bg-canvas text-text-muted',
  NOT_INVITED: 'border-border bg-canvas text-text-muted',
};

/**
 * Who of this business client may sign in to the company portal on the website.
 * Everyone who has booked for the client is listed; admins invite them or remove access.
 */
export function PortalUsersCard({ companyId, companyActive }: { companyId: string; companyActive: boolean }) {
  const { t } = useTranslation();
  const canWrite = useCan('companies.write');
  const users = usePortalUsers(companyId);
  const [invite, setInvite] = useState<{ open: boolean; prefill?: PortalUserDto }>({ open: false });

  return (
    <Card
      title={t('companies.portal.title')}
      actions={
        canWrite && companyActive ? (
          <SecondaryButton onClick={() => setInvite({ open: true })}>
            <UserPlus size={16} aria-hidden /> {t('companies.portal.invite')}
          </SecondaryButton>
        ) : undefined
      }
    >
      <p className="mb-4 text-sm text-text-muted">{t('companies.portal.intro')}</p>
      {users.isPending ? (
        <SkeletonRows rows={3} />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => void users.refetch()} />
      ) : users.data.length === 0 ? (
        <EmptyState message={t('companies.portal.empty')} />
      ) : (
        <ul className="divide-y divide-border">
          {users.data.map((u) => (
            <PortalUserRow
              key={u.id}
              companyId={companyId}
              user={u}
              canWrite={canWrite && companyActive}
              onInvite={() => setInvite({ open: true, prefill: u })}
            />
          ))}
        </ul>
      )}
      <InviteDialog companyId={companyId} open={invite.open} prefill={invite.prefill} onOpenChange={(open) => setInvite({ open })} />
    </Card>
  );
}

function PortalUserRow({ companyId, user: u, canWrite, onInvite }: { companyId: string; user: PortalUserDto; canWrite: boolean; onInvite: () => void }) {
  const { t } = useTranslation();
  const resend = useResendPortalInvite(companyId);
  const update = useUpdatePortalUser(companyId);
  const [done, setDone] = useState<string | null>(null);
  const busy = resend.isPending || update.isPending;
  const failed = resend.isError || update.isError;

  const otherRole = u.role === 'CORPORATE_ADMIN' ? 'CORPORATE_USER' : 'CORPORATE_ADMIN';
  const hasPortalRole = u.role === 'CORPORATE_ADMIN' || u.role === 'CORPORATE_USER';

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <div className="font-medium">
          {u.name}
          {hasPortalRole && <span className="ml-2 text-xs font-normal text-text-muted">{t(`companies.portal.roles.${u.role}`)}</span>}
        </div>
        <div className="text-text-muted">{u.email}</div>
        <div className="mt-1 text-xs text-text-muted">
          {u.status === 'ACTIVE' && u.lastLoginAt && t('companies.portal.lastLogin', { date: formatDateTime(u.lastLoginAt) })}
          {u.status === 'INVITED' && u.invitedAt && t('companies.portal.invitedOn', { date: formatDateTime(u.invitedAt) })}
          {u.bookingCount > 0 && <span className="ml-2">{t('companies.portal.rides', { count: u.bookingCount })}</span>}
        </div>
        {done && <p role="status" className="mt-1 text-xs text-success">{done}</p>}
        {failed && <p role="alert" className="mt-1 text-xs text-danger">{t('common.saveError')}</p>}
      </div>
      <div className="flex flex-col items-end gap-2">
        <span className={`rounded-full border px-2 py-0.5 text-xs ${STATUS_STYLE[u.status]}`}>{t(`companies.portal.status.${u.status}`)}</span>
        {canWrite && (
          <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-xs">
            {(u.status === 'NOT_INVITED' || u.status === 'DISABLED') && (
              <button type="button" className="underline-offset-2 hover:underline" onClick={onInvite} disabled={busy}>
                {t('companies.portal.giveAccess')}
              </button>
            )}
            {u.status === 'INVITED' && (
              <button
                type="button"
                className="underline-offset-2 hover:underline"
                disabled={busy}
                onClick={() => resend.mutate({ companyId, customerId: u.id }, { onSuccess: () => setDone(t('companies.portal.resent')) })}
              >
                {t('companies.portal.resend')}
              </button>
            )}
            {(u.status === 'ACTIVE' || u.status === 'INVITED') && hasPortalRole && (
              <button
                type="button"
                className="underline-offset-2 hover:underline"
                disabled={busy}
                onClick={() => update.mutate({ companyId, customerId: u.id, data: { role: otherRole } })}
              >
                {t(`companies.portal.make.${otherRole}`)}
              </button>
            )}
            {(u.status === 'ACTIVE' || u.status === 'INVITED') && (
              <button
                type="button"
                className="text-danger underline-offset-2 hover:underline"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t('companies.portal.removeConfirm', { name: u.name }))) update.mutate({ companyId, customerId: u.id, data: { active: false } });
                }}
              >
                {t('companies.portal.remove')}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  email: z.email('Enter a valid email').max(200),
  role: z.enum(ROLES),
  language: z.enum(LANGUAGES),
});
type Values = z.infer<typeof schema>;

function InviteDialog({ companyId, open, prefill, onOpenChange }: { companyId: string; open: boolean; prefill?: PortalUserDto; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const invite = useInvitePortalUser(companyId);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    reset({ name: prefill?.name ?? '', email: prefill?.email ?? '', role: prefill?.role === 'CORPORATE_ADMIN' ? 'CORPORATE_ADMIN' : 'CORPORATE_USER', language: 'en' });
  }, [open, prefill, reset]);

  const onSubmit = handleSubmit((v) => {
    setFormError(null);
    invite.mutate(
      { companyId, data: v },
      { onSuccess: () => onOpenChange(false), onError: (error: unknown) => setFormError(applyApiErrors(error, setError, t('common.saveError'))) },
    );
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('companies.portal.inviteTitle')}
      description={t('companies.portal.inviteHint')}
      footer={
        <>
          <SecondaryButton onClick={() => onOpenChange(false)}>{t('common.cancel')}</SecondaryButton>
          <PrimaryButton type="submit" form="portal-invite-form" disabled={invite.isPending}>
            {invite.isPending ? t('common.saving') : t('companies.portal.send')}
          </PrimaryButton>
        </>
      }
    >
      <form id="portal-invite-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert message={formError} />
        <FormField label={t('companies.portal.name')} htmlFor="invite-name" error={errors.name?.message}>
          <input id="invite-name" maxLength={120} className={inputClass} aria-invalid={!!errors.name} readOnly={!!prefill} {...register('name')} />
        </FormField>
        <FormField label={t('companies.portal.email')} htmlFor="invite-email" error={errors.email?.message}>
          <input id="invite-email" type="email" maxLength={200} className={inputClass} aria-invalid={!!errors.email} readOnly={!!prefill} {...register('email')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('companies.portal.role')} htmlFor="invite-role" error={errors.role?.message} hint={t('companies.portal.roleHint')}>
            <select id="invite-role" className={inputClass} {...register('role')}>
              {ROLES.map((r) => (
                <option key={r} value={r}>{t(`companies.portal.roles.${r}`)}</option>
              ))}
            </select>
          </FormField>
          <FormField label={t('companies.portal.language')} htmlFor="invite-language">
            <select id="invite-language" className={inputClass} {...register('language')}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{l.toUpperCase()}</option>
              ))}
            </select>
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
