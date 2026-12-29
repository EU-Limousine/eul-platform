import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { SettlementPeriod } from '@eul/db';
import { PageQueryDto } from '../common/page-query.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const PHONE = /^\+?[0-9 ()-]{6,20}$/;

export class PartnerDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) cvr!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) contactName!: string | null;
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) phone!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) address!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'Where payouts go' }) bankAccount!: string | null;
  @ApiProperty({ description: 'EU Limousine commission in basis points (2000 = 20 %)' }) commissionBps!: number;
  @ApiProperty({ enum: SettlementPeriod, enumName: 'SettlementPeriod' }) settlementPeriod!: SettlementPeriod;
  @ApiProperty() isActive!: boolean;
  @ApiPropertyOptional({ nullable: true, type: String }) notes!: string | null;
  @ApiProperty() driverCount!: number;
  @ApiProperty() vehicleCount!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class PartnerPageDto {
  @ApiProperty({ type: [PartnerDto] }) items!: PartnerDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class PartnerQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ description: 'Search name, CVR, email or contact' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  search?: string;
}

export class CreatePartnerDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @Matches(/^[0-9A-Z -]{4,20}$/i) cvr?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(120) contactName?: string;
  @ApiProperty() @Transform(trim) @IsEmail() @MaxLength(254) email!: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @Matches(PHONE) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(300) address?: string;
  @ApiPropertyOptional({ description: 'Bank name, reg. and account number or IBAN' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  bankAccount?: string;
  @ApiProperty({ description: 'EU Limousine commission, basis points 0–10000 (2000 = 20 %)' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10_000)
  commissionBps!: number;
  @ApiPropertyOptional({ enum: SettlementPeriod, enumName: 'SettlementPeriod', default: SettlementPeriod.WEEKLY })
  @IsOptional()
  @IsEnum(SettlementPeriod)
  settlementPeriod?: SettlementPeriod;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) notes?: string;
}

export class UpdatePartnerDto extends PartialType(CreatePartnerDto) {}
