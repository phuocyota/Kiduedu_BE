import { ValidationPipe } from '@nestjs/common';
import { SalePageQueryDto, SaleProductQueryDto } from 'src/sales/sales.dto';
import { GetOrdersQueryDto } from 'src/orders/dto/get-orders-query.dto';
import { toPage } from './page.dto';

const pipe = new ValidationPipe({ transform: true, whitelist: true });
const parse = (metatype: new () => object, query: object) =>
  pipe.transform(query, { type: 'query', metatype }) as Promise<object>;

describe('PageQueryDto', () => {
  it.each([GetOrdersQueryDto, SalePageQueryDto, SaleProductQueryDto])(
    'gives %p default paging and rejects bad values',
    async (dto) => {
      await expect(parse(dto, {})).resolves.toMatchObject({ page: 1, limit: 20 });
      await expect(parse(dto, { page: '3', limit: '5' })).resolves.toMatchObject({
        page: 3,
        limit: 5,
      });
      await expect(parse(dto, { page: '0' })).rejects.toMatchObject({ status: 400 });
      await expect(parse(dto, { limit: '101' })).rejects.toMatchObject({ status: 400 });
    },
  );

  it('keeps the other rules of each query', async () => {
    await expect(parse(SaleProductQueryDto, { limit: '51' })).rejects.toMatchObject({
      status: 400,
    });
    await expect(parse(SalePageQueryDto, { month: '2026-13' })).rejects.toMatchObject({
      status: 400,
    });
    await expect(parse(SalePageQueryDto, { month: '2026-12', keyword: 'an' })).resolves.toEqual({
      month: '2026-12',
      keyword: 'an',
      page: 1,
      limit: 20,
    });
  });

  it('builds the page meta from a string count', () => {
    expect(toPage(['a'], '41', { page: 2, limit: 20 })).toEqual({
      data: ['a'],
      meta: { totalItems: 41, totalPages: 3, page: 2, limit: 20 },
    });
  });
});
