import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { BillingMode, Currency } from '@eul/db';
import { IsPublicEmail } from '../../common/safe-email';
import { PageQueryDto } from '../../common/page-query.dto';
import { PlaceDto } from '../../quotes/dto/quotes.dto';

const LANGUAGES = ['en', 'da', 'de', 'fr', 'es', 'it', 'rm'] as const;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Empty text → null, so a field can be cleared on edit. */
const emptyToNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);
const emptyToUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

// ───────── Company account ─────────

export class CompanyDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'CVR or VAT number' }) vatNumber!: string | null;
  @ApiProperty() billingEmail!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) billingAddress!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) contactName!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) contactPhone!: string | null;
  @ApiProperty({ enum: BillingMode, enumName: 'BillingMode' }) billingMode!: BillingMode;
  @ApiProperty({ description: 'Days to pay an invoice' }) paymentTermsDays!: number;
  @ApiProperty({ description: 'Discount on online prices in basis points (1000 = 10 %)' }) discountBps!: number;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'Internal note for the team' }) notes!: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ description: 'Rides booked on this account (all time)' }) bookingCount!: number;
  @ApiProperty({ description: 'Requests still NEW from this company' }) openEnquiryCount!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class CompanyPageDto {
  @ApiProperty({ type: [CompanyDto] }) items!: CompanyDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class CompanyQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Name, CVR/VAT number or billing email' })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(80)
  search?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'true = active only, false = inactive only' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCompanyDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) name!: string;

  @ApiPropertyOptional({ example: '12345678', nullable: true, type: String })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(/^[A-Z]{0,2}[0-9A-Z ]{6,14}$/i, { message: 'Enter a CVR number (8 digits) or a VAT number' })
  vatNumber?: string | null;

  @ApiProperty() @Transform(trim) @IsPublicEmail() @MaxLength(200) billingEmail!: string;

  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(400) billingAddress?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(120) contactName?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @Matches(PHONE) contactPhone?: string | null;

  @ApiProperty({ enum: BillingMode, enumName: 'BillingMode' }) @IsEnum(BillingMode) billingMode!: BillingMode;

  @ApiProperty({ minimum: 0, maximum: 120, example: 14 }) @Type(() => Number) @IsInt() @Min(0) @Max(120) paymentTermsDays!: number;

  @ApiProperty({ minimum: 0, maximum: 10000, example: 1000, description: '1000 = 10 %' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10_000)
  discountBps!: number;

  @ApiProperty({ enum: Currency, enumName: 'Currency' }) @IsEnum(Currency) currency!: Currency;

  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

/** Every field optional: send only what changed. */
export class UpdateCompanyDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(2) @MaxLength(160) name?: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(/^[A-Z]{0,2}[0-9A-Z ]{6,14}$/i, { message: 'Enter a CVR number (8 digits) or a VAT number' })
  vatNumber?: string | null;

  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsPublicEmail() @MaxLength(200) billingEmail?: string;
  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(400) billingAddress?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(120) contactName?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @Matches(PHONE) contactPhone?: string | null;
  @ApiPropertyOptional({ enum: BillingMode, enumName: 'BillingMode' }) @IsOptional() @IsEnum(BillingMode) billingMode?: BillingMode;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(120) paymentTermsDays?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000) discountBps?: number;
  @ApiPropertyOptional({ enum: Currency, enumName: 'Currency' }) @IsOptional() @IsEnum(Currency) currency?: Currency;
  @ApiPropertyOptional({ nullable: true, type: String }) @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

// ───────── Order: several vehicles booked on account in one go ─────────

export class CompanyOrderRideDto {
  @ApiProperty({ format: 'uuid', description: 'Vehicle class' }) @IsUUID() categoryId!: string;
  @ApiProperty({ type: PlaceDto }) @ValidateNested() @Type(() => PlaceDto) pickup!: PlaceDto;
  @ApiProperty({ type: PlaceDto }) @ValidateNested() @Type(() => PlaceDto) dropoff!: PlaceDto;

  @ApiProperty({ example: '2027-01-15T07:00:00Z', description: 'ISO 8601 with time zone (UTC preferred)' })
  @IsISO8601({ strict: true })
  pickupAt!: string;

  @ApiProperty({ example: 2 }) @Type(() => Number) @IsInt() @Min(1) @Max(60) passengers!: number;

  @ApiPropertyOptional({ description: 'Guest travelling (if not the booker)' })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  passengerName?: string;

  @ApiPropertyOptional() @Transform(emptyToUndefined) @IsOptional() @Matches(PHONE) passengerPhone?: string;
  @ApiPropertyOptional({ example: 'SK1234' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, '') || undefined : value))
  @IsOptional()
  @Matches(/^[A-Z0-9]{2,3}[0-9]{1,4}[A-Z]?$/, { message: 'Flight number looks invalid (e.g. SK1234).' })
  flightNumber?: string;
  @ApiPropertyOptional({ description: 'For the chauffeur' }) @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(1000) notes?: string;

  @ApiPropertyOptional({
    description: 'Price agreed by phone, in minor units. Required for quote-only classes (Group Coach, Luxury Bus); replaces the calculated price otherwise.',
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  manualPriceMinor?: number;
}

export class CreateCompanyOrderDto {
  @ApiProperty({ description: 'Person who booked (hotel concierge, assistant…)' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  bookerName!: string;

  @ApiProperty() @Transform(trim) @IsPublicEmail() @MaxLength(200) bookerEmail!: string;
  @ApiPropertyOptional() @Transform(emptyToUndefined) @IsOptional() @Matches(PHONE) bookerPhone?: string;

  @ApiPropertyOptional({ description: 'Cost centre or purchase order number, shown on the invoice' })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  costCentre?: string;

  @ApiPropertyOptional({ enum: LANGUAGES, default: 'en', description: 'Language for emails to the booker' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: string;

  @ApiPropertyOptional({ default: true, description: 'Email the order to the booker' })
  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;

  @ApiProperty({ type: [CompanyOrderRideDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CompanyOrderRideDto)
  rides!: CompanyOrderRideDto[];
}

export class CompanyOrderBookingDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty() categoryName!: string;
  @ApiProperty({ format: 'date-time' }) pickupAt!: string;
  @ApiProperty() priceMinor!: number;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
}

export class CompanyOrderCreatedDto {
  @ApiProperty({ example: 'ORD-7KQ2MX' }) orderReference!: string;
  @ApiProperty({ type: [CompanyOrderBookingDto] }) bookings!: CompanyOrderBookingDto[];
  @ApiProperty() totalMinor!: number;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
}

// ───────── Company portal (slice 5a): prices and booking by the company's own people ─────────

/** One trip, to see what each class costs the company. */
export class PortalPriceRequestDto {
  @ApiProperty({ type: PlaceDto }) @ValidateNested() @Type(() => PlaceDto) pickup!: PlaceDto;
  @ApiProperty({ type: PlaceDto }) @ValidateNested() @Type(() => PlaceDto) dropoff!: PlaceDto;
  @ApiProperty({ example: '2027-01-15T07:00:00Z' }) @IsISO8601({ strict: true }) pickupAt!: string;
  @ApiProperty({ example: 2 }) @Type(() => Number) @IsInt() @Min(1) @Max(60) passengers!: number;
}

export class PortalClassPriceDto {
  @ApiProperty({ format: 'uuid' }) categoryId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() maxPassengers!: number;
  @ApiProperty({ description: 'false = too many passengers for this class' }) fits!: boolean;
  @ApiProperty({ description: 'No online price: send a quote request' }) quoteOnly!: boolean;
  @ApiPropertyOptional({ nullable: true, type: Number, description: 'What the company pays (discount applied)' }) priceMinor!: number | null;
  @ApiPropertyOptional({ nullable: true, type: Number, description: 'Website price before the discount' }) listPriceMinor!: number | null;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
}

/** A vehicle booked in the portal: like the dashboard's, but never with a typed price. */
export class PortalOrderRideDto extends OmitType(CompanyOrderRideDto, ['manualPriceMinor'] as const) {}

export class PortalOrderDto {
  @ApiPropertyOptional({ description: 'Cost centre or purchase order number, shown on the invoice' })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(60)
  costCentre?: string;

  @ApiProperty({ type: [PortalOrderRideDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PortalOrderRideDto)
  rides!: PortalOrderRideDto[];
}
