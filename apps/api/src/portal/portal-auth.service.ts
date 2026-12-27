import { randomBytes, randomUUID } from 'node:crypto';
import { GoneException, Injectable, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { CustomerRole, PortalTokenPurpose, type Company, type Customer } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import type { Env } from '../config/env';
import { EmailQueue } from '../notifications/email-queue';
import { renderPortalInvite, renderPortalReset } from '../notifications/templates/portal-emails';
import { PrismaService } from '../prisma/prisma.service';
import type { PortalLinkInfoDto, PortalMeDto, PortalTokenResponseDto } from './dto/portal.dto';
import { PORTAL_AUDIENCE } from './portal-auth.guard';
import { hashToken, INVITE_TTL_MS, newLinkToken, passwordProblem, portalLink, RESET_TTL_MS } from './portal-rules';

const INVALID_LOGIN = { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' };
const INVALID_SESSION = { code: 'SESSION_EXPIRED', message: 'Your session has expired. Please log in again.' };
const LINK_INVALID = { code: 'LINK_INVALID', message: 'This link has expired or was already used. Ask for a new one.' };
const PORTAL_ROLES: CustomerRole[] = [CustomerRole.CORPORATE_ADMIN, CustomerRole.CORPORATE_USER];

export interface IssuedPortalTokens {
  body: PortalTokenResponseDto;
  refreshToken: string;
  refreshExpiresAt: Date;
}

type PortalCustomer = Customer & { company: Company | null };

/** May this person use the portal right now? Same answer for every reason, so nothing is revealed. */
function canUsePortal(c: PortalCustomer | null): c is PortalCustomer & { company: Company; passwordHash: string } {
  return !!c && !!c.passwordHash && !c.portalDisabledAt && !c.anonymisedAt && PORTAL_ROLES.includes(c.role) && !!c.company?.isActive;
}

/**
 * Company portal sign-in (docs/business-accounts.md, slice 4). Separate from staff logins:
 * its own audience, cookie (path /portal/auth) and refresh-token table.
 */
@Injectable()
export class PortalAuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
    private readonly emails: EmailQueue,
  ) {}

  async login(email: string, password: string, userAgent?: string): Promise<IssuedPortalTokens> {
    const customer = await this.prisma.db.customer.findUnique({ where: { email: email.toLowerCase().trim() }, include: { company: true } });
    // Verify against a dummy hash when there is no usable account, so timing does not reveal emails.
    this.dummyHash ??= argon2.hash(randomUUID());
    const ok = await argon2.verify(customer?.passwordHash ?? (await this.dummyHash), password);
    if (!ok || !canUsePortal(customer)) throw new UnauthorizedException(INVALID_LOGIN);

    await this.prisma.db.customer.update({ where: { id: customer.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({ actorLabel: 'portal', action: 'portal.login', entityType: 'customer', entityId: customer.id });
    return this.issue(customer, randomUUID(), userAgent);
  }

  /** Rotates the refresh token; reusing an old one signs that login out everywhere. */
  async refresh(rawToken: string | undefined, userAgent?: string): Promise<IssuedPortalTokens> {
    if (!rawToken) throw new UnauthorizedException(INVALID_SESSION);
    const stored = await this.prisma.db.portalRefreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!stored) throw new UnauthorizedException(INVALID_SESSION);
    const marked = await this.prisma.db.portalRefreshToken.updateMany({
      where: { id: stored.id, usedAt: null, revokedAt: null },
      data: { usedAt: new Date() },
    });
    if (marked.count === 0) {
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException(INVALID_SESSION);
    }
    if (stored.expiresAt < new Date()) throw new UnauthorizedException(INVALID_SESSION);

    const customer = await this.prisma.db.customer.findUnique({ where: { id: stored.customerId }, include: { company: true } });
    if (!canUsePortal(customer)) throw new UnauthorizedException(INVALID_SESSION);
    return this.issue(customer, stored.familyId, userAgent);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const stored = await this.prisma.db.portalRefreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (stored) await this.revokeFamily(stored.familyId);
  }

  async me(customerId: string): Promise<PortalMeDto> {
    const customer = await this.prisma.db.customer.findUnique({ where: { id: customerId }, include: { company: true } });
    if (!canUsePortal(customer)) throw new UnauthorizedException(INVALID_SESSION);
    return toMe(customer);
  }

  /** Who a link is for (shown on the "choose your password" page). */
  async linkInfo(rawToken: string): Promise<PortalLinkInfoDto> {
    const { token, customer } = await this.findLink(rawToken);
    return { purpose: token.purpose, name: customer.name, email: customer.email, companyName: customer.company?.name ?? '' };
  }

  /** Invite or reset link → new password → signed in. The link can be used once. */
  async setPassword(rawToken: string, password: string, userAgent?: string): Promise<IssuedPortalTokens> {
    const { token, customer } = await this.findLink(rawToken);
    const problem = passwordProblem(password, customer.email);
    if (problem) {
      throw new UnprocessableEntityException({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fieldErrors: { password: [problem] } });
    }
    const passwordHash = await argon2.hash(password);
    const now = new Date();
    const updated = await this.prisma.db.$transaction(async (tx) => {
      const used = await tx.portalToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: now } });
      if (used.count === 0) throw new GoneException(LINK_INVALID); // used at the same moment in another tab
      // Other open links of this person stop working, and every existing login is signed out.
      await tx.portalToken.updateMany({ where: { customerId: customer.id, usedAt: null }, data: { usedAt: now } });
      await tx.portalRefreshToken.updateMany({ where: { customerId: customer.id, revokedAt: null }, data: { revokedAt: now } });
      const result = await tx.customer.update({
        where: { id: customer.id },
        data: { passwordHash, portalActivatedAt: customer.portalActivatedAt ?? now, lastLoginAt: now },
        include: { company: true },
      });
      await this.audit.log(
        {
          actorLabel: 'portal',
          action: token.purpose === PortalTokenPurpose.INVITE ? 'portal.invite.accepted' : 'portal.password.reset',
          entityType: 'customer',
          entityId: customer.id,
        },
        tx,
      );
      return result;
    });
    if (!canUsePortal(updated)) throw new GoneException(LINK_INVALID);
    return this.issue(updated, randomUUID(), userAgent);
  }

  /**
   * "Forgot password": always answers the same, whether or not the email has an account.
   * Active users get a reset link (1 hour); invited users who never set a password get a fresh invite.
   */
  async forgotPassword(email: string): Promise<void> {
    const customer = await this.prisma.db.customer.findUnique({ where: { email: email.toLowerCase().trim() }, include: { company: true } });
    if (!customer || customer.portalDisabledAt || customer.anonymisedAt || !customer.company?.isActive || !PORTAL_ROLES.includes(customer.role)) return;
    if (customer.passwordHash) {
      const link = await this.createLink(customer.id, PortalTokenPurpose.RESET, customer.preferredLanguage);
      await this.send(customer.email, renderPortalReset({ name: customer.name, link }), 'portal-reset');
    } else if (customer.portalInvitedAt) {
      const link = await this.createLink(customer.id, PortalTokenPurpose.INVITE, customer.preferredLanguage);
      await this.send(customer.email, renderPortalInvite({ name: customer.name, companyName: customer.company.name, invitedBy: 'EU Limousine', link }), 'portal-invite');
    }
  }

  /** New one-time link; older unused links of the same kind stop working. Returns the URL for the email. */
  async createLink(customerId: string, purpose: PortalTokenPurpose, language: string): Promise<string> {
    const { token, hash } = newLinkToken();
    const ttl = purpose === PortalTokenPurpose.INVITE ? INVITE_TTL_MS : RESET_TTL_MS;
    await this.prisma.db.$transaction([
      this.prisma.db.portalToken.updateMany({ where: { customerId, purpose, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.db.portalToken.create({ data: { customerId, purpose, tokenHash: hash, expiresAt: new Date(Date.now() + ttl) } }),
    ]);
    return portalLink(this.config.get('WEBSITE_URL', { infer: true }), language, purpose === PortalTokenPurpose.INVITE ? 'invite' : 'reset', token);
  }

  async send(to: string, mail: { subject: string; text: string; html: string }, template: string): Promise<void> {
    // No job id: every link email is new (an idempotency key would swallow a re-sent invite).
    await this.emails.add({ to, ...mail, template }, `${template}-${randomUUID()}`);
  }

  private async findLink(rawToken: string) {
    const token = await this.prisma.db.portalToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: { customer: { include: { company: true } } },
    });
    const c = token?.customer;
    if (!token || token.usedAt || token.expiresAt < new Date() || !c || c.portalDisabledAt || c.anonymisedAt || !c.company?.isActive) {
      throw new GoneException(LINK_INVALID);
    }
    return { token, customer: c };
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.db.portalRefreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async issue(customer: PortalCustomer & { company: Company }, familyId: string, userAgent?: string): Promise<IssuedPortalTokens> {
    const expiresIn = this.config.get('JWT_ACCESS_TTL', { infer: true });
    const accessToken = await this.jwt.signAsync(
      { sub: customer.id, companyId: customer.company.id, role: customer.role },
      { audience: PORTAL_AUDIENCE, expiresIn },
    );
    const refreshToken = randomBytes(32).toString('base64url');
    const ttlDays = this.config.get('REFRESH_TTL_DAYS', { infer: true });
    const refreshExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    await this.prisma.db.portalRefreshToken.create({
      data: { customerId: customer.id, tokenHash: hashToken(refreshToken), familyId, expiresAt: refreshExpiresAt, userAgent: userAgent?.slice(0, 300) },
    });
    return { body: { accessToken, expiresIn, user: toMe(customer) }, refreshToken, refreshExpiresAt };
  }
}

function toMe(c: PortalCustomer & { company: Company }): PortalMeDto {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    role: c.role === CustomerRole.CORPORATE_ADMIN ? CustomerRole.CORPORATE_ADMIN : CustomerRole.CORPORATE_USER,
    language: c.preferredLanguage,
    company: { id: c.company.id, name: c.company.name, billingMode: c.company.billingMode, currency: c.company.currency, discountBps: c.company.discountBps },
  };
}
