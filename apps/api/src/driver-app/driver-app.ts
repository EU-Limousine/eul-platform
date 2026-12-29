import { Body, Controller, ForbiddenException, Get, HttpCode, Injectable, Module, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { DriverType } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { BookingsModule } from '../bookings/bookings.module';
import { DriverRidesController, DriverRidesService } from './driver-rides';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { PrismaService } from '../prisma/prisma.service';

export class DriverAppVehicleDto {
  @ApiProperty() make!: string;
  @ApiProperty() model!: string;
  @ApiProperty() plate!: string;
  @ApiProperty() categoryName!: string;
}

/** What the driver app shows about the signed-in driver. Only their own data. */
export class DriverAppMeDto {
  @ApiProperty({ format: 'uuid' }) driverId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: DriverType, enumName: 'DriverType' }) driverType!: DriverType;
  @ApiProperty({ description: 'On duty: receives ride offers' }) onDuty!: boolean;
  @ApiPropertyOptional({ type: DriverAppVehicleDto, nullable: true }) vehicle!: DriverAppVehicleDto | null;
  @ApiPropertyOptional({ nullable: true, type: String }) partnerName!: string | null;
}

export class SetDutyDto {
  @ApiProperty({ description: 'true = on duty (receives offers), false = off duty' }) @IsBoolean() onDuty!: boolean;
}

/**
 * The driver app's own endpoints (docs/driver-app.md). Every call works on the signed-in driver only:
 * the driver is found from the token, never from a parameter, so no driver can reach another's data.
 */
@Injectable()
export class DriverAppService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async driverOf(user: AuthUser) {
    const driver = await this.prisma.db.driver.findUnique({
      where: { userId: user.id },
      include: { user: true, vehicle: { include: { category: true } }, partner: { select: { name: true } } },
    });
    if (!driver?.isActive || !driver.user.isActive) {
      throw new ForbiddenException({ code: 'DRIVER_INACTIVE', message: 'Your driver profile is not active. Contact the dispatcher.' });
    }
    return driver;
  }

  async me(user: AuthUser): Promise<DriverAppMeDto> {
    const d = await this.driverOf(user);
    return {
      driverId: d.id,
      name: d.user.name,
      email: d.user.email,
      driverType: d.driverType,
      onDuty: d.isAvailable,
      vehicle: d.vehicle ? { make: d.vehicle.make, model: d.vehicle.model, plate: d.vehicle.plate, categoryName: d.vehicle.category.name } : null,
      partnerName: d.partner?.name ?? null,
    };
  }

  async setDuty(user: AuthUser, onDuty: boolean, requestId: string): Promise<DriverAppMeDto> {
    const d = await this.driverOf(user);
    if (d.isAvailable !== onDuty) {
      await this.prisma.db.$transaction(async (tx) => {
        await tx.driver.update({ where: { id: d.id }, data: { isAvailable: onDuty } });
        await this.audit.log(
          { actorId: user.id, action: onDuty ? 'driver.duty.on' : 'driver.duty.off', entityType: 'driver', entityId: d.id, before: { onDuty: d.isAvailable }, after: { onDuty }, requestId },
          tx,
        );
      });
    }
    return this.me(user);
  }
}

@ApiTags('driver')
@ApiBearerAuth()
@Controller('driver')
export class DriverAppController {
  constructor(private readonly app: DriverAppService) {}

  @Get('me')
  @RequirePermission('trips.read')
  @ApiOkResponse({ type: DriverAppMeDto })
  me(@CurrentUser() user: AuthUser): Promise<DriverAppMeDto> {
    return this.app.me(user);
  }

  /** On / off duty. Only on-duty drivers get ride offers (phase 3). */
  @Post('duty')
  @HttpCode(200)
  @RequirePermission('trips.update')
  @ApiOkResponse({ type: DriverAppMeDto })
  setDuty(@CurrentUser() user: AuthUser, @Body() dto: SetDutyDto, @RequestId() requestId: string): Promise<DriverAppMeDto> {
    return this.app.setDuty(user, dto.onDuty, requestId);
  }
}

@Module({
  imports: [BookingsModule],
  controllers: [DriverAppController, DriverRidesController],
  providers: [DriverAppService, DriverRidesService],
})
export class DriverAppModule {}
