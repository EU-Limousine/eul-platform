import { randomUUID } from 'node:crypto';
import { Body, Controller, HttpCode, Injectable, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { StaffRole } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { EmailQueue } from '../notifications/email-queue';
import { renderDriverLoginCode } from '../notifications/templates/driver-emails';
import { PrismaService } from '../prisma/prisma.service';
import { setRefreshCookie } from './auth.controller';
import { AuthService, type IssuedTokens } from './auth.service';
import { Public } from './decorators';
import { TokenResponseDto } from './dto/auth.dto';
import { CODE_TTL_MS, codeMatches, codeUsable, hashLoginCode, newLoginCode, RESEND_AFTER_MS } from './driver-code-rules';

const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const WRONG_CODE = { code: 'INVALID_CODE', message: 'The code is wrong or has expired. Ask for a new code.' };

export class DriverCodeRequestDto {
  @ApiProperty({ example: 'driver@example.com' }) @Transform(lower) @IsEmail() @MaxLength(254) email!: string;
}

export class DriverCodeVerifyDto {
  @ApiProperty({ example: 'driver@example.com' }) @Transform(lower) @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ example: '042913', description: '6 digits from the email' }) @IsString() @Matches(/^[\d ]{6,8}$/) code!: string;
}

/**
 * Driver app login (docs/driver-app.md): the driver types their email, gets a 6-digit code by email,
 * types it, and is signed in with the same tokens as a password login (app = driver).
 * The answer to "send a code" is the same for every email, so it never reveals who is a driver.
 */
@Injectable()
export class DriverLoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly emails: EmailQueue,
    private readonly audit: AuditService,
  ) {}

  private findDriverUser(email: string) {
    return this.prisma.db.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, isActive: true, roles: { some: { role: StaffRole.DRIVER } }, driver: { is: { isActive: true } } },
      include: { roles: true },
    });
  }

  async sendCode(email: string): Promise<void> {
    const user = await this.findDriverUser(email);
    if (!user) return; // same answer for unknown emails
    const last = await this.prisma.db.driverLoginCode.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_AFTER_MS) return; // one code per minute
    const code = newLoginCode();
    await this.prisma.db.$transaction([
      // A new code replaces the older ones.
      this.prisma.db.driverLoginCode.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.db.driverLoginCode.create({
        data: { userId: user.id, codeHash: hashLoginCode(user.id, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
      }),
    ]);
    await this.emails.add({ to: user.email, ...renderDriverLoginCode({ name: user.name, code }), template: 'driver-login-code' }, `driver-login-code-${randomUUID()}`);
  }

  async verify(email: string, typed: string, userAgent?: string): Promise<IssuedTokens> {
    const user = await this.findDriverUser(email);
    if (!user) throw new UnauthorizedException(WRONG_CODE);
    const code = await this.prisma.db.driverLoginCode.findFirst({ where: { userId: user.id, usedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!code || !codeUsable(code)) throw new UnauthorizedException(WRONG_CODE);
    if (!codeMatches(code.codeHash, user.id, typed)) {
      await this.prisma.db.driverLoginCode.update({ where: { id: code.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException(WRONG_CODE);
    }
    // Use the code exactly once, even if two requests race.
    const used = await this.prisma.db.driverLoginCode.updateMany({ where: { id: code.id, usedAt: null }, data: { usedAt: new Date() } });
    if (used.count === 0) throw new UnauthorizedException(WRONG_CODE);

    await this.prisma.db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.audit.log({ actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, after: { app: 'driver', method: 'email-code' } });
    const roles = user.roles.map((r) => r.role);
    return this.auth.issue({ id: user.id, email: user.email, name: user.name, roles }, randomUUID(), userAgent);
  }
}

@ApiTags('auth')
@Controller('auth/driver')
export class DriverLoginController {
  constructor(private readonly login: DriverLoginService) {}

  /** Always 204, whether or not the email belongs to a driver. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('code')
  @HttpCode(204)
  @ApiNoContentResponse()
  sendCode(@Body() dto: DriverCodeRequestDto): Promise<void> {
    return this.login.sendCode(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('verify')
  @HttpCode(200)
  @ApiOkResponse({ type: TokenResponseDto })
  async verify(@Body() dto: DriverCodeVerifyDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<TokenResponseDto> {
    const tokens = await this.login.verify(dto.email, dto.code, req.get('user-agent'));
    setRefreshCookie(res, tokens);
    return tokens.body;
  }
}
