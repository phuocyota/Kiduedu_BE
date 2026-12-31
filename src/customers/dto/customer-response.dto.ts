import { OmitType, PickType } from '@nestjs/mapped-types';
import { CustomerAddress } from 'src/customer-address/entities/customer-address.entity';
import type { Order } from 'src/orders/entities/order.entity';
import { TaxInformation } from 'src/tax-information/entities/tax-information.entity';
import type { CustomerType } from '../entities/customer.entity';

export class CustomerSummaryDto {
  customerId: number;
  userId: number | null;
  hasAccount: boolean;
  username: string | null;
  fullName: string;
  email: string | null;
  phoneNumber: string | null;
  customerType: CustomerType;
  /** Từ thông tin xuất hoá đơn mặc định (tax_information). */
  companyName: string | null;
  taxId: string | null;
  emailVerified: boolean;
  createdAt: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
}

// prettier-ignore
export class AddressViewDto extends PickType(CustomerAddress, [
  'id', 'label', 'fullName', 'phoneNumber', 'street', 'ward', 'district', 'city', 'isDefault',
] as const) {}

// prettier-ignore
export class TaxInformationViewDto extends PickType(TaxInformation, [
  'id', 'buyerType', 'name', 'taxCode', 'address', 'email', 'buyerName', 'isDefault',
] as const) {}

export class CustomerAddressViewDto extends OmitType(AddressViewDto, ['id'] as const) {
  addressId: number;
}

export class CustomerRecentOrderDto {
  id: number;
  /** Trùng id, giữ cho Admin cũ. */
  orderId: number;
  /** Mã hiển thị, vd. DH0012. */
  code: string;
  status: string;
  paymentStatus: Order['paymentStatus'];
  totalAmount: number;
  createdAt: string;
}

export class CustomerDetailDto extends CustomerSummaryDto {
  /** Chỉ một trong hai có giá trị, theo customerType. */
  profileIndividual: { fullName: string; dateOfBirth: string | null } | null;
  profileBusiness: {
    companyName: string | null;
    taxId: string | null;
    email: string | null;
  } | null;
  taxInformation: TaxInformationViewDto[];
  addresses: CustomerAddressViewDto[];
  /** 10 đơn gần nhất. */
  recentOrders: CustomerRecentOrderDto[];
}
