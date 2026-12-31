import { PageDto } from 'src/common/dto/page.dto';
import type {
  AddressViewDto,
  TaxInformationViewDto,
} from 'src/customers/dto/customer-response.dto';
import type { CustomerType } from 'src/customers/entities/customer.entity';
import { CheckoutOrderDto, CheckoutResponseDto } from 'src/orders/dto/checkout-response.dto';
import type { Order } from 'src/orders/entities/order.entity';

class KpiNumbersDto {
  /** Khách được ghi nhận giới thiệu trong tháng. */
  newCustomers: number;
  /** Tổng khách sale đang giới thiệu (mọi thời điểm). */
  totalCustomers: number;
  /** Đơn trong tháng, không tính đơn huỷ. */
  orders: number;
  completedOrders: number;
  /** Doanh thu đơn hoàn thành trong tháng. */
  revenue: number;
  /** Giá trị đơn chưa hoàn thành (chưa huỷ) trong tháng. */
  pendingRevenue: number;
}

export class SaleKpiDto extends KpiNumbersDto {
  /** YYYY-MM */
  month: string;
}

export class SaleRowDto extends KpiNumbersDto {
  saleId: number;
  username: string;
  email: string;
  phone: string | null;
}

export class SaleListDto {
  month: string;
  data: SaleRowDto[];
}

export class SaleCustomerDto {
  customerId: number;
  fullName: string;
  phone: string | null;
  email: string | null;
  referredAt: string | Date;
}

export class SaleCustomerRowDto extends SaleCustomerDto {
  orderCount: number;
  /** Doanh thu đơn hoàn thành, mọi thời điểm. */
  revenue: number;
  lastOrderAt: string | null;
}

export class SaleRecentOrderDto {
  id: number;
  /** Mã hiển thị, vd. DH0012. */
  code: string;
  orderDate: string;
  status: string;
  paymentStatus: Order['paymentStatus'];
  totalAmount: number;
}

export class SaleCustomerDetailDto extends SaleCustomerDto {
  customerType: CustomerType;
  addresses: AddressViewDto[];
  taxInformation: TaxInformationViewDto[];
  /** 10 đơn gần nhất do sale này phụ trách. */
  recentOrders: SaleRecentOrderDto[];
}

export class SaleOrderDto extends SaleRecentOrderDto {
  paymentMethod: Order['paymentMethod'];
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
}

export class SaleOrderPageDto extends PageDto<SaleOrderDto> {
  month: string;
}

class SaleCreatedOrderDto extends CheckoutOrderDto {
  code: string;
}

export class SaleCheckoutResponseDto extends CheckoutResponseDto {
  declare order: SaleCreatedOrderDto;
}

export class SaleProductDto {
  variantId: number;
  variantName: string | null;
  barcode: string | null;
  productId: number;
  productName: string;
  image: string | null;
  /** Giá đang bán (ưu tiên khuyến mãi); null = chưa có giá. */
  price: number | null;
  basePrice: number | null;
  stock: number;
}

export class SaleAssignmentDto {
  customerId: number;
  saleId: number | null;
}
