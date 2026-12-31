import { PickType } from '@nestjs/mapped-types';
import type { Customer } from 'src/customers/entities/customer.entity';
import type { Promotion } from 'src/promotions/entities/promotion.entity';
import type { ProductVariant } from 'src/products/entities/product-variant.entity';
import type { User } from 'src/users/entities/user.entity';
import { Order } from '../entities/order.entity';
import { CheckoutOrderDto, CheckoutOrderItemDto } from './checkout-response.dto';

/* Postgres trả SUM / AVG / COUNT dạng chuỗi: các trường string bên dưới là số ở dạng chuỗi. */

// ====== Báo cáo ======

export class OrderOverviewDto {
  totalRevenue: number;
  totalOrders: number;
  completedOrders: number;
  /** Phần trăm đơn hoàn thành, 0–100. */
  successRate: number;
  totalDiscount: number;
}

export class RevenueByDateDto {
  /** YYYY-MM-DD, giờ Việt Nam. */
  date: string;
  revenue: string;
  orders: string;
}

export class PriceChartPointDto {
  date: Date;
  avgSellPrice: string | null;
  avgCostPrice: string | null;
}

export class PriceChartResponseDto {
  success: boolean;
  data: PriceChartPointDto[];
}

export class ProfitByProductDto {
  productId: number;
  product: string;
  sold: string;
  revenue: string;
  cost: string;
  profit: string;
}

export class OrderStatusCountDto {
  status: string;
  count: string;
}

export class PaymentMethodCountDto {
  method: Order['paymentMethod'];
  count: string;
}

/** SKU còn thiếu hàng cho các đơn đang mở. */
export class ShortageDto {
  variantId: number;
  productId: number;
  productName: string;
  variantName: string | null;
  image: string | null;
  onHand: number;
  needed: number;
  missing: number;
  orderCount: number;
  oldestOrderAt: Date;
  orderIds: number[];
}

// ====== Danh sách đơn (Admin) ======

export class OrderInvoiceViewDto {
  taxInformationId: number | null;
  buyerType: Order['invoiceBuyerType'];
  name: string;
  taxCode: string | null;
  address: string | null;
  email: string | null;
  buyerName: string | null;
}

export class OrderListItemLineDto {
  id: number;
  /** Trùng id, giữ cho FE/Admin cũ. */
  orderItemId: number;
  variantId?: number;
  productId?: number;
  productName?: string;
  variantName?: string | null;
  imageUrl: string | null;
  quantity: number;
  pricePerUnit: number;
  discountAmount: number;
  totalAmount: number;
}

// prettier-ignore
export class OrderListItemDto extends PickType(Order, [
  'id', 'subtotal', 'discountAmount', 'totalAmount', 'status', 'paymentMethod', 'paymentStatus', 'orderDate',
  'recipientName', 'recipientPhone', 'fullAddress', 'ward', 'district', 'city',
] as const) {
  /** Trùng id, giữ cho FE/Admin cũ. */
  orderId: number;
  customer: Pick<Customer, 'id' | 'fullName' | 'phone' | 'email' | 'customerType'> | null;
  /** Giữ cho Admin/FE cũ: lấy từ hồ sơ khách. */
  user: {
    userId: number | null;
    username?: string;
    email?: string | null;
    customerType?: Customer['customerType'];
    business: { companyName: string | null; taxId: string | null; businessEmail: string | null } | null;
  };
  /** null = khách không lấy hoá đơn VAT. */
  invoice: OrderInvoiceViewDto | null;
  /** @deprecated dùng recipientName / recipientPhone / fullAddress. */
  shippingAddress: Order['shippingAddress'];
  items: OrderListItemLineDto[];
}

export class OrderListResponseDto {
  success: boolean;
  data: OrderListItemDto[];
  meta: { totalItems: number; totalPages: number; page: number; limit: number };
}

// ====== Chi tiết đơn ======

export class OrderDetailItemDto extends CheckoutOrderItemDto {
  variant: ProductVariant | null;
}

/** user / customer / promotion chỉ có ở GET /orders/:id, không có khi đổi trạng thái. */
export class OrderDetailDto extends CheckoutOrderDto {
  /** @deprecated dùng recipientName / recipientPhone / fullAddress. */
  shippingAddress?: Order['shippingAddress'];
  items: OrderDetailItemDto[];
  user?: User | null;
  customer?: Customer | null;
  promotion?: Promotion | null;
}

/** Đơn của máy bán hàng tự động (GET /orders/:id với token của máy). */
export class VendingOrderDto {
  id: number;
  orderId: number;
  source: string;
  paymentMethod: string;
  paymentStatus: string;
  totalAmount: number;
  bankTransId: string | null;
}

export class PublicOrderItemDto {
  id: number;
  orderItemId: number;
  quantity: number;
  pricePerUnit: number;
  discountAmount: number;
  totalAmount: number;
  variant: {
    variantName: string;
    product: { productId: number; productName: string; image: string | null };
  } | null;
}

/** Đơn cho trang công khai: tên và SĐT đã che, fullAddress chỉ có khu vực. */
// prettier-ignore
export class PublicOrderDto extends PickType(Order, [
  'id', 'subtotal', 'discountAmount', 'totalAmount', 'status', 'paymentMethod', 'paymentStatus',
  'orderDate', 'createdAt', 'backorderDays', 'expectedDeliveryAt',
  'recipientName', 'recipientPhone', 'fullAddress',
] as const) {
  orderId: number;
  items: PublicOrderItemDto[];
}

export class OrderPaymentStatusDto {
  id: number;
  orderId: number;
  paymentStatus: string;
}

// ====== Thao tác ======

export class MessageDto {
  message: string;
}

export class ConfirmOrderResponseDto extends MessageDto {
  /** Phiếu xuất kho; không có khi dùng Inventory Platform (kho trừ lúc giao hàng). */
  receiptId?: number | null;
}

/** Lô còn tồn của một SKU. */
export class AvailableBatchDto {
  batch_id: number;
  unit_cost: string | number | null;
  remaining_quantity: number;
  warehouse_id: number | null;
  warehouse_name: string | null;
  /** Ba trường dưới chỉ có khi dùng Inventory Platform. */
  platform_batch_id?: string | null;
  batch_number?: string | null;
  expires_on?: string | null;
}
