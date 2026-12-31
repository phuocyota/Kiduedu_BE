import { PickType } from '@nestjs/mapped-types';
import type { CustomerType } from 'src/customers/entities/customer.entity';
import { OrderItem } from '../entities/order-item.entity';
import { Order } from '../entities/order.entity';

const AUDIT = ['createdAt', 'updatedAt', 'createdBy', 'updatedBy'] as const;

export class CheckoutCustomerDto {
  id: number;
  /** Đã che (vd. "Ng***n A") khi người đặt không đăng nhập. */
  fullName: string | null;
  phone: string | null;
  customerType: CustomerType;
  hasAccount: boolean;
}

// prettier-ignore
export class CheckoutOrderDto extends PickType(Order, [
  'id', 'status', 'orderDate', 'userId', 'customerId', 'saleId', 'promotionId',
  'subtotal', 'discountAmount', 'totalAmount', 'paymentMethod', 'paymentStatus', 'transId', 'bankTransId',
  'recipientName', 'recipientPhone', 'fullAddress', 'ward', 'district', 'city',
  'shippingFeeEstimate', 'expectedDeliveryAt', 'backorderDays',
  'taxInformationId', 'invoiceBuyerType', 'invoiceName', 'invoiceTaxCode', 'invoiceAddress', 'invoiceEmail', 'invoiceBuyerName',
  ...AUDIT,
] as const) {
  /** Trùng id, giữ cho FE/Admin cũ. */
  orderId: number;
}

// prettier-ignore
export class CheckoutOrderItemDto extends PickType(OrderItem, [
  'id', 'orderId', 'variantId', 'quantity', 'pricePerUnit', 'discountAmount', 'totalAmount',
  ...AUDIT,
] as const) {
  /** Trùng id, giữ cho FE/Admin cũ. */
  orderItemId: number;
}

/** Kết quả đặt hàng: POST /orders, POST /users/register*, sale tạo đơn cho khách. */
export class CheckoutResponseDto {
  customer: CheckoutCustomerDto;
  order: CheckoutOrderDto;
  items: CheckoutOrderItemDto[];
}
