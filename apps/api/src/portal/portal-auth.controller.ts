import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../auth/decorators';
import {
  PortalForgotPasswordDto,
  PortalLinkInfoDto,
  PortalLinkTokenDto,
  PortalLoginDto,
  PortalMeDto,
  PortalSetPasswordDto,
  PortalTokenResponseDto,
} from './dto/portal.dto';
import { CurrentPortalUser, PortalAuthGuard, type PortalUser } from './portal-auth.guard';
import { PortalAuthService, type IssuedPortalTokens } from './portal-auth.service';

/** Its own cookie and path, so the staff cookie (eul_rt, /auth) and this one never mix. */
const PORTAL_COOKIE = 'eul_prt';
const COOKIE_PATH = '/portal/auth';

function setCookie(res: Response, tokens: IssuedPortalTokens): void {
  res.cookie(PORTAL_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: true, // browsers treat http://localhost as secure, so this works locally too
    sameSite: 'lax',
    path: COOKIE_PATH,
    expires: tokens.refreshExpiresAt,
  });
}

function readCookie(req: Request): string | undefined {
  const value: unknown = req.cookies?.[PORTAL_COOKIE];
  return typeof value === 'string' ? value : undefined;
}

/**
 * Company portal sign-in, used by the website (/portal). All routes are @Public() for the staff guard;
 * /me uses the portal guard. Rate limits are per IP.
 */
@ApiTags('portal')
@Controller('portal/auth')
export class PortalAuthController {
  constructor(private readonly auth: PortalAuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  @ApiOkResponse({ type: PortalTokenResponseDto })
  async login(@Body() dto: PortalLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<PortalTokenResponseDto> {
    const tokens = await this.auth.login(dto.email, dto.password, req.get('user-agent'));
    setCookie(res, tokens);
    return tokens.body;
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  @ApiOkResponse({ type: PortalTokenResponseDto })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<PortalTokenResponseDto> {
    const tokens = await this.auth.refresh(readCookie(req), req.get('user-agent'));
    setCookie(res, tokens);
    return tokens.body;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readCookie(req));
    res.clearCookie(PORTAL_COOKIE, { path: COOKIE_PATH });
  }

  @Public()
  @UseGuards(PortalAuthGuard)
  @Get('me')
  @ApiBearerAuth()
  @ApiOkResponse({ type: PortalMeDto })
  me(@CurrentPortalUser() user: PortalUser): Promise<PortalMeDto> {
    return this.auth.me(user.id);
  }

  /** Who an invite or reset link is for, before the password is chosen. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('link')
  @HttpCode(200)
  @ApiOkResponse({ type: PortalLinkInfoDto })
  link(@Body() dto: PortalLinkTokenDto): Promise<PortalLinkInfoDto> {
    return this.auth.linkInfo(dto.token);
  }

  /** Invite or reset link + new password → signed in. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('set-password')
  @HttpCode(200)
  @ApiOkResponse({ type: PortalTokenResponseDto })
  async setPassword(@Body() dto: PortalSetPasswordDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<PortalTokenResponseDto> {
    const tokens = await this.auth.setPassword(dto.token, dto.password, req.get('user-agent'));
    setCookie(res, tokens);
    return tokens.body;
  }

  /** Always 204, whether or not the email has an account. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(204)
  @ApiNoContentResponse()
  async forgotPassword(@Body() dto: PortalForgotPasswordDto): Promise<void> {
    await this.auth.forgotPassword(dto.email);
  }
}
