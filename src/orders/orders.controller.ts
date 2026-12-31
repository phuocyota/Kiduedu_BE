// orders.controller.ts
import {
  Controller,
  Post,
  Body,
  Get,
  Headers,
  Param,
  Delete,
  Patch,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  OptionalJwtAuthGuard,
  checkoutCustomerId,
  checkoutOptions,
} from 'src/auth/optional-jwt-auth.guard';
import type { CheckoutPrincipal } from 'src/auth/optional-jwt-auth.guard';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { PermissionGuard } from 'src/auth/permission.guard';
import { Permissions } from 'src/auth/permissions.decorator';
import { OrdersService } from './orders.service';
import { Public } from '../auth/public.decorator';
import { CheckoutDto } from './dto/checkout.dto';
import { CheckoutService } from './checkout.service';
import { publicOrderView, orderDetailView } from './order-response';
import type { MaybeAuthRequest } from 'src/common/auth/auth-request';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import type { Request } from 'express';
import { GetOrdersQueryDto } from './dto/get-orders-query.dto';
import { OrderRangeQueryDto } from './dto/order-range-query.dto';
import { ConfirmOrderDto } from './dto/confirm-order.dto';
import type { MessageDto } from 'src/common/dto/message.dto';
import type { CheckoutResponseDto } from './dto/checkout-response.dto';
import type {
  AvailableBatchDto,
  ConfirmOrderResponseDto,
  OrderDetailDto,
  OrderListResponseDto,
  OrderOverviewDto,
  OrderPaymentStatusDto,
  OrderStatusCountDto,
  PaymentMethodCountDto,
  PriceChartResponseDto,
  ProfitByProductDto,
  PublicOrderDto,
  RevenueByDateDto,
  ShortageDto,
  VendingOrderDto,
} from './dto/order-response.dto';

import { TcnVendingService } from '../tcn-vending/tcn-vending.service';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly checkoutService: CheckoutService,
    private readonly vending: TcnVendingService,
  ) {}
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get('overview')
  getOverview(): Promise<OrderOverviewDto> {
    return this.ordersService.getOverview();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get('revenue')
  getRevenue(@Query() { from, to }: OrderRangeQueryDto): Promise<RevenueByDateDto[]> {
    return this.ordersService.revenueByDate(from, to);
  }
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get('price-chart')
  async getPriceChart(@Query() { from, to }: OrderRangeQueryDto): Promise<PriceChartResponseDto> {
    const data = await this.ordersService.priceChart(from, to);

    return {
      success: true,
      data,
    };
  }
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get('profit-by-product')
  getProfitByProduct(@Query() { from, to }: OrderRangeQueryDto): Promise<ProfitByProductDto[]> {
    return this.ordersService.profitByProduct(from, to);
  }
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get('status')
  getStatusStatistics(): Promise<OrderStatusCountDto[]> {
    return this.ordersService.orderByStatus();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get('payment-method')
  getPaymentMethod(): Promise<PaymentMethodCountDto[]> {
    return this.ordersService.paymentMethodStats();
  }
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  create(
    @Body() body: CheckoutDto,
    @Req() req: { user?: CheckoutPrincipal },
  ): Promise<CheckoutResponseDto> {
    return this.checkoutService.checkout(
      body,
      checkoutCustomerId(req.user),
      checkoutOptions(req.user),
    );
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.read')
  @Get()
  async getOrders(@Query() query: GetOrdersQueryDto): Promise<OrderListResponseDto> {
    const result = await this.ordersService.findAllPaginated(query.page, query.limit, {
      status: query.status,
      paymentStatus: query.payment_status,
      fromDate: query.from_date,
      toDate: query.to_date,
      minTotal: query.min_total,
      maxTotal: query.max_total,
      q: query.q,
    });

    return {
      success: result.success,
      data: result.data,
      meta: result.meta,
    };
  }

  /** Hàng còn thiếu của các đơn đang mở, gộp theo SKU (kho xem cuối ngày để nhập một lần). */
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('inventory.read')
  @Get('shortages')
  getShortages(): Promise<ShortageDto[]> {
    return this.ordersService.shortages();
  }

  // ====== LẤY ORDER THEO ID (INT THUẦN) ======
  // Đơn máy bán hàng dùng token riêng (không phải JWT) nên kiểm tra quyền trong hàm thay vì bằng guard.
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: MaybeAuthRequest,
    @Headers('authorization') auth?: string,
  ): Promise<OrderDetailDto | VendingOrderDto> {
    const vending = await this.vending.byId(id);
    if (vending) {
      this.vending.authorize(auth);
      return this.vending.details(vending);
    }
    if (!req.user) throw new UnauthorizedException();
    if (!req.user.permissions?.includes('order.read'))
      throw new ForbiddenException('Thiếu quyền thao tác');
    return orderDetailView(await this.ordersService.findOne(id));
  }

  // ====== 🔥 API CHO MOMO (orderCode dạng: 186_1766...) ======
  @Public()
  @Get('by-code/:code')
  async findByCode(@Param('code') code: string): Promise<PublicOrderDto> {
    // code = "186_1766396065561"
    const realOrderId = Number(code.split('_')[0]);

    if (!Number.isInteger(realOrderId)) {
      throw new BadRequestException('Invalid order code');
    }

    const order = await this.ordersService.findOne(realOrderId);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return publicOrderView(order);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.update')
  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateOrderStatusDto,
    @Req() req: Request,
  ): Promise<OrderDetailDto> {
    return orderDetailView(
      await this.ordersService.updateStatus(id, body.status, body.adminId, req),
    );
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.delete')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number): Promise<MessageDto> {
    await this.ordersService.remove(id);
    return { message: 'Order deleted successfully' };
  }

  @Public()
  @Get(':id/status')
  async getStatus(@Param('id', ParseIntPipe) id: number): Promise<OrderPaymentStatusDto> {
    const vending = await this.vending.byId(id);
    if (vending) return { id, orderId: id, paymentStatus: vending.payment_status };
    const order = await this.ordersService.findOne(id);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return {
      id: order.id,
      orderId: order.id,
      paymentStatus: order.paymentStatus,
    };
  }
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.update')
  @Post('confirm/:id')
  async confirmOrder(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ConfirmOrderDto,
  ): Promise<ConfirmOrderResponseDto> {
    return this.ordersService.confirmOrder(id, body.items);
  }
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('order.update')
  @Get('batches/:variantId')
  getBatches(@Param('variantId', ParseIntPipe) variantId: number): Promise<AvailableBatchDto[]> {
    return this.ordersService.getAvailableBatches(variantId);
  }
}
