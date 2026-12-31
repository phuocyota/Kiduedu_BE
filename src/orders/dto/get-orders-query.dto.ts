import { IsString, IsNumber, IsOptional, Min, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';
import { PageQueryDto } from 'src/common/dto/page.dto';

export class GetOrdersQueryDto extends PageQueryDto {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() payment_status?: string;
  @IsOptional() @IsDateString() from_date?: string;
  @IsOptional() @IsDateString() to_date?: string;
  @IsOptional() @IsString() q?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) min_total?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) max_total?: number;
}
