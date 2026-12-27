import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { BillingMode, CustomerRole, Currency } from '@eul/db';
import { IsPublicEmail } from '../../common/safe-email';
import { PASSWORD_MAX, type PortalStatus } from '../portal-rules';

const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'rm'] as const;
const PORTAL_ROLES = [CustomerRole.CORPORATE_ADMIN, CustomerRole.CORPORATE_USER] as const;
const STATUSES: PortalStatus[] = ['NOT_INVITED', 'INVITED', 'ACTIVE', 'DISABLED'];
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Link tokens are 43 base64url characters. */
const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

// ───────── Portal sign-in (the company's people, on the website) ─────────

export class PortalLoginDto {
  @ApiProperty() @Transform(trim) @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(PASSWORD_MAX) password!: string;
}

export class PortalCompanyDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: BillingMode, enumName: 'BillingMode' }) billingMode!: BillingMode;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiProperty({ description: '1000 = 10 %' }) discountBps!: number;
}

export class PortalMeDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: PORTAL_ROLES, enumName: 'PortalRole' }) role!: (typeof PORTAL_ROLES)[number];
  @ApiProperty() language!: string;
  @ApiProperty({ type: PortalCompanyDto }) company!: PortalCompanyDto;
}

export class PortalTokenResponseDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty({ description: 'Seconds until the access token expires' }) expiresIn!: number;
  @ApiProperty({ type: PortalMeDto }) user!: PortalMeDto;
}

export class PortalLinkTokenDto {
  @ApiProperty({ description: 'Token from the invite or reset link' }) @IsString() @Matches(TOKEN) token!: string;
}

export class PortalLinkInfoDto {
  @ApiProperty({ enum: ['INVITE', 'RESET'] }) purpose!: 'INVITE' | 'RESET';
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty() companyName!: string;
}

export class PortalSetPasswordDto extends PortalLinkTokenDto {
  @ApiProperty({ minLength: 12, maxLength: PASSWORD_MAX }) @IsString() @MaxLength(PASSWORD_MAX) password!: string;
}

export class PortalForgotPasswordDto {
  @ApiProperty() @Transform(trim) @IsEmail() @MaxLength(254) email!: string;
}

// ───────── Portal users of a business client (staff, in the dashboard) ─────────

export class PortalUserDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) phone!: string | null;
  @ApiProperty({ enum: CustomerRole, enumName: 'CustomerRole' }) role!: CustomerRole;
  @ApiProperty({ enum: STATUSES, enumName: 'PortalStatus' }) status!: PortalStatus;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) invitedAt!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) activatedAt!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) lastLoginAt!: string | null;
  @ApiProperty({ description: 'Rides this person booked on the account' }) bookingCount!: number;
}

export class InvitePortalUserDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @ApiProperty() @Transform(trim) @IsPublicEmail() @MaxLength(200) email!: string;
  @ApiProperty({ enum: PORTAL_ROLES, enumName: 'PortalRole' }) @IsIn(PORTAL_ROLES) role!: (typeof PORTAL_ROLES)[number];
  @ApiPropertyOptional({ enum: LANGUAGES, default: 'en', description: 'Language of the invite email and portal' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: string;
}

export class UpdatePortalUserDto {
  @ApiPropertyOptional({ enum: PORTAL_ROLES, enumName: 'PortalRole' }) @IsOptional() @IsIn(PORTAL_ROLES) role?: (typeof PORTAL_ROLES)[number];
  @ApiPropertyOptional({ description: 'false = remove portal access (signs them out everywhere)' }) @IsOptional() @IsBoolean() active?: boolean;
}
