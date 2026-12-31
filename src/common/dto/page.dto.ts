import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** ?page=&limit= cho API danh sách. */
export class PageQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class PageMetaDto {
  totalItems: number;
  totalPages: number;
  page: number;
  limit: number;
}

export class PageDto<T> {
  data: T[];
  meta: PageMetaDto;
}

/** total nhận cả chuỗi vì Postgres trả COUNT dạng chuỗi. */
export function toPage<T>(
  data: T[],
  total: number | string,
  { page, limit }: PageQueryDto,
): PageDto<T> {
  const totalItems = Number(total);
  return { data, meta: { totalItems, totalPages: Math.ceil(totalItems / limit), page, limit } };
}
