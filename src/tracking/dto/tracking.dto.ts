import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** POST /tracking/clicks — product: slug hoặc id (phần sau /productdetail/, đã decode). */
export class TrackClickDto {
  @IsUUID('all', { message: 'visitorId không hợp lệ' })
  visitorId: string;

  @IsString({ message: 'product không hợp lệ' })
  @IsNotEmpty({ message: 'product không hợp lệ' })
  @MaxLength(300, { message: 'product không hợp lệ' })
  product: string;
}

/** POST /tracking/visits — gọi lặp lại cùng visitId, activeSeconds cộng dồn. */
export class TrackVisitDto {
  @IsUUID('all', { message: 'visitId không hợp lệ' })
  visitId: string;

  @IsUUID('all', { message: 'visitorId không hợp lệ' })
  visitorId: string;

  @IsString({ message: 'path không hợp lệ' })
  @MaxLength(300, { message: 'path tối đa 300 ký tự' })
  @Matches(/^\/[^?#]*$/, { message: 'path phải bắt đầu bằng "/" và không có query string' })
  path: string;

  @IsInt({ message: 'activeSeconds không hợp lệ' })
  @Min(0, { message: 'activeSeconds không hợp lệ' })
  @Max(14400, { message: 'activeSeconds không hợp lệ' })
  activeSeconds: number;
}

/** from/to kiểm tra trong parseDateRange (bắt buộc, YYYY-MM-DD, tối đa 366 ngày). */
export class TrackingReportQueryDto {
  @IsOptional() @IsString({ message: 'from không hợp lệ' }) from?: string;
  @IsOptional() @IsString({ message: 'to không hợp lệ' }) to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page không hợp lệ' })
  @Min(1, { message: 'page không hợp lệ' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit không hợp lệ' })
  @Min(1, { message: 'limit không hợp lệ' })
  @Max(100, { message: 'limit tối đa 100' })
  limit: number = 20;
}

export class TrackingProductsQueryDto extends TrackingReportQueryDto {
  @IsOptional()
  @IsIn(['clicks', 'avgSeconds'], { message: 'sort không hợp lệ' })
  sort: 'clicks' | 'avgSeconds' = 'clicks';
}

export class TrackingVisitorsQueryDto extends TrackingReportQueryDto {
  @IsOptional()
  @IsIn(['all', 'customer', 'guest'], { message: 'type không hợp lệ' })
  type: 'all' | 'customer' | 'guest' = 'all';
}
