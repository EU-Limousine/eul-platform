import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';
import { Currency, PayeeType, SettlementPeriod, StatementStatus } from '@eul/db';
import { PageQueryDto } from '../common/page-query.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** A period of Copenhagen days, both inclusive. */
export class PeriodQueryDto {
  @ApiProperty({ example: '2027-01-04', description: 'First day (Copenhagen), inclusive' }) @Matches(DATE) from!: string;
  @ApiProperty({ example: '2027-01-10', description: 'Last day (Copenhagen), inclusive' }) @Matches(DATE) to!: string;
}

export class PayoutPreviewQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({ enum: SettlementPeriod, enumName: 'SettlementPeriod', description: 'Only payees settled this often' })
  @IsOptional()
  @IsEnum(SettlementPeriod)
  settlementPeriod?: SettlementPeriod;
}

export class PayeeRefDto {
  @ApiProperty({ enum: PayeeType, enumName: 'PayeeType' }) @IsEnum(PayeeType) payeeType!: PayeeType;
  @ApiProperty({ format: 'uuid' }) @IsUUID() payeeId!: string;
}

/** Unsettled completed rides of one payee in one currency, priced with the payee's current commission. */
export class PayeePreviewDto {
  @ApiProperty({ enum: PayeeType, enumName: 'PayeeType' }) payeeType!: PayeeType;
  @ApiProperty({ format: 'uuid' }) payeeId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ enum: SettlementPeriod, enumName: 'SettlementPeriod' }) settlementPeriod!: SettlementPeriod;
  @ApiPropertyOptional({ nullable: true, type: Number, description: 'null = no commission set yet: no statement can be made' })
  commissionBps!: number | null;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiProperty() rideCount!: number;
  @ApiProperty() grossMinor!: number;
  @ApiPropertyOptional({ nullable: true, type: Number }) commissionMinor!: number | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) payoutMinor!: number | null;
}

export class CreateStatementsDto extends PeriodQueryDto {
  @ApiPropertyOptional({ enum: SettlementPeriod, enumName: 'SettlementPeriod' })
  @IsOptional()
  @IsEnum(SettlementPeriod)
  settlementPeriod?: SettlementPeriod;

  @ApiPropertyOptional({ type: [PayeeRefDto], description: 'Only these payees; empty = everyone in the preview' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PayeeRefDto)
  payees?: PayeeRefDto[];
}

export class StatementDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ enum: PayeeType, enumName: 'PayeeType' }) payeeType!: PayeeType;
  @ApiProperty({ format: 'uuid' }) payeeId!: string;
  @ApiProperty() payeeName!: string;
  @ApiProperty({ format: 'date' }) periodStart!: string;
  @ApiProperty({ format: 'date' }) periodEnd!: string;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiProperty() commissionBps!: number;
  @ApiProperty() rideCount!: number;
  @ApiProperty() grossMinor!: number;
  @ApiProperty() commissionMinor!: number;
  @ApiProperty() payoutMinor!: number;
  @ApiProperty({ enum: StatementStatus, enumName: 'StatementStatus' }) status!: StatementStatus;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) paidAt!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) paymentReference!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class StatementPageDto {
  @ApiProperty({ type: [StatementDto] }) items!: StatementDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class StatementQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: StatementStatus, enumName: 'StatementStatus' }) @IsOptional() @IsEnum(StatementStatus) status?: StatementStatus;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() driverId?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() partnerId?: string;
}

export class StatementLineDto {
  @ApiProperty({ format: 'uuid' }) bookingId!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ format: 'date-time' }) pickupAt!: string;
  @ApiProperty({ format: 'date-time' }) completedAt!: string;
  @ApiProperty() pickupAddress!: string;
  @ApiProperty() dropoffAddress!: string;
  @ApiProperty() driverName!: string;
  @ApiProperty() rideAmountMinor!: number;
  @ApiProperty() commissionMinor!: number;
  @ApiProperty() payoutMinor!: number;
}

export class StatementDetailDto extends StatementDto {
  @ApiPropertyOptional({ nullable: true, type: String, description: 'Where to pay' }) bankAccount!: string | null;
  @ApiProperty({ type: [StatementLineDto] }) lines!: StatementLineDto[];
}

export class MarkPaidDto {
  @ApiPropertyOptional({ description: 'Bank transfer reference' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  paymentReference?: string;
  @ApiPropertyOptional({ example: '2027-01-12', description: 'Day paid (Copenhagen); default today' })
  @IsOptional()
  @Matches(DATE)
  paidOn?: string;
}

export class EarningsQueryDto extends PeriodQueryDto {}

/** One completed ride with what it earned (frozen statement amounts once settled; current % otherwise). */
export class EarningRideDto {
  @ApiProperty({ format: 'uuid' }) bookingId!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ format: 'date-time' }) pickupAt!: string;
  @ApiProperty({ format: 'date-time' }) completedAt!: string;
  @ApiProperty() pickupAddress!: string;
  @ApiProperty() dropoffAddress!: string;
  @ApiProperty() driverName!: string;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiProperty() rideAmountMinor!: number;
  @ApiPropertyOptional({ nullable: true, type: Number, description: 'null = employee ride or no commission set' }) commissionMinor!: number | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) payoutMinor!: number | null;
  @ApiPropertyOptional({ nullable: true, type: String }) statementReference!: string | null;
  @ApiPropertyOptional({ enum: StatementStatus, enumName: 'StatementStatus', nullable: true }) statementStatus!: StatementStatus | null;
}

export class EarningTotalDto {
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiProperty() rideCount!: number;
  @ApiProperty() grossMinor!: number;
  @ApiProperty() commissionMinor!: number;
  @ApiProperty() payoutMinor!: number;
  @ApiProperty({ description: 'Of payoutMinor: on statements marked paid' }) paidMinor!: number;
}

export class EarningsDto {
  @ApiProperty({ type: [EarningTotalDto] }) totals!: EarningTotalDto[];
  @ApiProperty({ type: [EarningRideDto] }) rides!: EarningRideDto[];
}
