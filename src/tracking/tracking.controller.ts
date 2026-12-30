import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { OptionalJwtAuthGuard, checkoutCustomerId } from 'src/auth/optional-jwt-auth.guard';
import type { CheckoutPrincipal } from 'src/auth/optional-jwt-auth.guard';
import { PermissionGuard } from 'src/auth/permission.guard';
import { Permissions } from 'src/auth/permissions.decorator';
import {
  TrackClickDto,
  TrackVisitDto,
  TrackingProductsQueryDto,
  TrackingReportQueryDto,
  TrackingVisitorsQueryDto,
} from './dto/tracking.dto';
import { TrackingClient, TrackingService } from './tracking.service';

type TrackingRequest = {
  user?: CheckoutPrincipal;
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
};

function clientOf(req: TrackingRequest): TrackingClient {
  const userId = checkoutCustomerId(req.user);
  const ua = req.headers['user-agent'];
  return {
    userId: userId ? Number(userId) : null,
    ip: req.ip || null,
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  };
}

@Controller('tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('visitors')
  getVisitors() {
    return this.trackingService.getVisitorsStats();
  }

  /** Trang bán hàng gọi khi khách click vào sản phẩm. Luôn 204, không cho biết click có bị loại. */
  @Post('clicks')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OptionalJwtAuthGuard)
  async click(@Body() body: TrackClickDto, @Req() req: TrackingRequest): Promise<void> {
    await this.trackingService.recordClick(body.visitorId, body.product, clientOf(req));
  }

  /** Trang bán hàng gửi lặp lại thời gian ở lại của một lượt xem trang. Luôn 204. */
  @Post('visits')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(OptionalJwtAuthGuard)
  async visit(@Body() body: TrackVisitDto, @Req() req: TrackingRequest): Promise<void> {
    await this.trackingService.recordVisit(body, clientOf(req));
  }

  /** Báo cáo hành vi khách: tổng quan + theo ngày. */
  @Get('report/overview')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('report.read')
  overview(@Query() query: TrackingReportQueryDto) {
    return this.trackingService.overview(query);
  }

  @Get('report/products')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('report.read')
  products(@Query() query: TrackingProductsQueryDto) {
    return this.trackingService.products(query);
  }

  @Get('report/pages')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('report.read')
  pages(@Query() query: TrackingReportQueryDto) {
    return this.trackingService.pages(query);
  }

  @Get('report/visitors')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('report.read')
  visitors(@Query() query: TrackingVisitorsQueryDto) {
    return this.trackingService.visitors(query);
  }

  @Get('report/visitors/:visitorId')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permissions('report.read')
  visitorVisits(
    @Param('visitorId', ParseUUIDPipe) visitorId: string,
    @Query() query: TrackingReportQueryDto,
  ) {
    return this.trackingService.visitorVisits(visitorId, query);
  }
}
