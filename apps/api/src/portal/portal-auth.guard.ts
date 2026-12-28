import { createParamDecorator, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { CustomerRole } from '@eul/db';
import type { Env } from '../config/env';

/** Portal tokens carry this audience; staff tokens carry "staff". Neither strategy accepts the other. */
export const PORTAL_AUDIENCE = 'portal';

export interface PortalUser {
  id: string; // customer id
  companyId: string;
  role: CustomerRole;
}

interface PortalTokenPayload {
  sub: string;
  companyId: string;
  role: CustomerRole;
}

@Injectable()
export class PortalJwtStrategy extends PassportStrategy(Strategy, 'portal-jwt') {
  constructor(config: ConfigService<Env, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get('JWT_ACCESS_SECRET', { infer: true }),
      audience: PORTAL_AUDIENCE,
      ignoreExpiration: false,
    });
  }

  validate(payload: PortalTokenPayload): PortalUser {
    return { id: payload.sub, companyId: payload.companyId, role: payload.role };
  }
}

/**
 * For portal routes. They are @Public() for the global staff guard and use this guard instead:
 * only a portal token (audience "portal") gets through.
 */
@Injectable()
export class PortalAuthGuard extends AuthGuard('portal-jwt') {}

export const CurrentPortalUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): PortalUser => {
  return ctx.switchToHttp().getRequest<{ user: PortalUser }>().user;
});
