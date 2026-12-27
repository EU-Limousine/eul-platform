import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { CompaniesModule } from '../companies/companies.module';
import type { Env } from '../config/env';
import { PortalAuthController } from './portal-auth.controller';
import { PortalBookingsController, PortalRidesService } from './portal-bookings';
import { PortalTeamController, PortalTeamService } from './portal-team';
import { PortalJwtStrategy } from './portal-auth.guard';
import { PortalAuthService } from './portal-auth.service';
import { PortalUsersController, PortalUsersService } from './portal-users';

/** Company portal: sign-in for business clients' people, and staff management of their access. */
@Module({
  imports: [
    CompaniesModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({ secret: config.get('JWT_ACCESS_SECRET', { infer: true }) }),
    }),
  ],
  controllers: [PortalAuthController, PortalUsersController, PortalBookingsController, PortalTeamController],
  providers: [PortalAuthService, PortalJwtStrategy, PortalUsersService, PortalRidesService, PortalTeamService],
})
export class PortalModule {}
