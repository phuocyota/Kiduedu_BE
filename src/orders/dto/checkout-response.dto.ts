import { IntersectionType, PickType } from '@nestjs/mapped-types';
import { BaseDto } from 'src/common/dto/base.dto';
import type { CustomerType } from 'src/customers/entities/customer.entity';
import { OrderItem } from '../entities/order-item.entity';
import { Order } from '../entities/order.entity';

export class CheckoutCustomerDto {
  id: number;
  /** Đã che (vd. "Ng***n A") khi người đặt không đăng nhập. */
  fullName: string | null;
  phone: string | null;
  customerType: CustomerType;
  hasAccount: boolean;
}

// prettier-ignore
export class CheckoutOrderDto extends IntersectionType(BaseDto, PickType(Order, [
  'status', 'orderDate', 'userId', 'customerId', 'saleId', 'promotionId',
  'subtotal', 'discountAmount', 'totalAmount', 'paymentMethod', 'paymentStatus', 'transId', 'bankTransId',
  'recipientName', 'recipientPhone', 'fullAddress', 'ward', 'district', 'city',
  'shippingFeeEstimate', 'expectedDeliveryAt', 'backorderDays',
  'taxInformationId', 'invoiceBuyerType', 'invoiceName', 'invoiceTaxCode', 'invoiceAddress', 'invoiceEmail', 'invoiceBuyerName',
] as const)) {
  /** Trùng id, giữ cho FE/Admin cũ. */
  orderId: number;
}

// prettier-ignore
export class CheckoutOrderItemDto extends IntersectionType(BaseDto, PickType(OrderItem, [
  'orderId', 'variantId', 'quantity', 'pricePerUnit', 'discountAmount', 'totalAmount',
] as const)) {
  /** Trùng id, giữ cho FE/Admin cũ. */
  orderItemId: number;
}

/** Kết quả đặt hàng: POST /orders, POST /users/register*, sale tạo đơn cho khách. */
export class CheckoutResponseDto {
  customer: CheckoutCustomerDto;
  order: CheckoutOrderDto;
  items: CheckoutOrderItemDto[];
}
