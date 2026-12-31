import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from 'src/common/dto/page.dto';
import { CustomerType } from '../entities/customer.entity';

export class CustomersQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  keyword?: string;

  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsEnum(CustomerType)
  customerType?: CustomerType;

  /** true: có tài khoản; false: khách vãng lai. */
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' || value === '1' || value === true
      ? true
      : value === 'false' || value === '0' || value === false
        ? false
        : undefined,
  )
  @IsOptional()
  @IsBoolean()
  hasAccount?: boolean;
}
