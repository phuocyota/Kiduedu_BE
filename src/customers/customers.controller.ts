import { Controller, Get, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { PermissionGuard } from 'src/auth/permission.guard';
import { Permissions } from 'src/auth/permissions.decorator';
import type { PageDto } from 'src/common/dto/page.dto';
import type { CustomerDetailDto, CustomerSummaryDto } from './dto/customer-response.dto';
import { CustomersQueryDto } from './dto/customers-query.dto';
import { CustomersService } from './customers.service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @Permissions('user.read')
  list(@Query() query: CustomersQueryDto): Promise<PageDto<CustomerSummaryDto>> {
    return this.customers.list(query);
  }

  @Get(':id')
  @Permissions('user.read')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<CustomerDetailDto> {
    return this.customers.findOne(id);
  }
}
