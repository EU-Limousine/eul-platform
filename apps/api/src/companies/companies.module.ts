import { Module } from '@nestjs/common';
import { RouteService } from '../quotes/route.service';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { CompanyOrdersService } from './company-orders.service';

@Module({
  controllers: [CompaniesController],
  providers: [CompaniesService, CompanyOrdersService, RouteService],
  exports: [CompanyOrdersService],
})
export class CompaniesModule {}
