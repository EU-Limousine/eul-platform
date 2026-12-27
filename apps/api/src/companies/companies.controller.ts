import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { CompaniesService } from './companies.service';
import { CompanyOrdersService } from './company-orders.service';
import {
  CompanyDto,
  CompanyOrderCreatedDto,
  CompanyPageDto,
  CompanyQueryDto,
  CreateCompanyDto,
  CreateCompanyOrderDto,
  UpdateCompanyDto,
} from './dto/companies.dto';

/** Business clients: hotels, companies, agencies (docs/business-accounts.md). */
@ApiTags('companies')
@ApiBearerAuth()
@Controller('companies')
export class CompaniesController {
  constructor(
    private readonly companies: CompaniesService,
    private readonly orders: CompanyOrdersService,
  ) {}

  @Get()
  @RequirePermission('companies.read')
  @ApiOkResponse({ type: CompanyPageDto })
  list(@Query() query: CompanyQueryDto): Promise<CompanyPageDto> {
    return this.companies.list(query);
  }

  @Get(':id')
  @RequirePermission('companies.read')
  @ApiOkResponse({ type: CompanyDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<CompanyDto> {
    return this.companies.get(id);
  }

  @Post()
  @RequirePermission('companies.write')
  @ApiCreatedResponse({ type: CompanyDto })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCompanyDto, @RequestId() requestId: string): Promise<CompanyDto> {
    return this.companies.create(user, dto, requestId);
  }

  @Patch(':id')
  @RequirePermission('companies.write')
  @ApiOkResponse({ type: CompanyDto })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyDto,
    @RequestId() requestId: string,
  ): Promise<CompanyDto> {
    return this.companies.update(user, id, dto, requestId);
  }

  /** Book one or more vehicles on the company's account (phone or email booking). */
  @Post(':id/orders')
  @HttpCode(201)
  @RequirePermission('companies.read', 'bookings.write')
  @ApiCreatedResponse({ type: CompanyOrderCreatedDto })
  createOrder(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCompanyOrderDto,
    @RequestId() requestId: string,
  ): Promise<CompanyOrderCreatedDto> {
    return this.orders.create(user, id, dto, requestId);
  }
}
