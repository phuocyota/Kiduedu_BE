import { BadRequestException, Logger } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { EntityManager } from 'typeorm';
import { assertDeliverable } from './delivery-limit';

const check = (value: string | null, district: string, city: string) =>
  assertDeliverable(
    {
      getRepository: () => ({ findOneBy: async () => (value === null ? null : { value }) }),
    } as unknown as EntityManager,
    { district, city },
  );

const limit = JSON.stringify({
  city: 'TP Hồ Chí Minh',
  districts: ['Quận 1', 'Bình Thạnh', 'Thủ Đức'],
});

describe('assertDeliverable', () => {
  it.each([
    ['Quận 1', 'Thành phố Hồ Chí Minh'],
    ['Q.1', 'TP.HCM'],
    ['q1', 'TPHCM'],
    ['Quận 01', 'Hồ Chí Minh'],
    ['Quận Bình Thạnh', 'tp hcm'],
    ['Thành phố Thủ Đức', 'TP. Hồ Chí Minh'],
  ])('accepts %s, %s', async (district, city) => {
    await expect(check(limit, district, city)).resolves.toBeUndefined();
  });

  it.each([
    ['Quận 10', 'TP HCM'],
    ['Huyện Củ Chi', 'TP HCM'],
    ['Quận 1', 'Hà Nội'],
    ['', 'TP HCM'],
  ])('rejects %s, %s', async (district, city) => {
    await expect(check(limit, district, city)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('delivers to the whole city without districts', async () => {
    await expect(check('{"city":"TP HCM"}', 'Củ Chi', 'TP HCM')).resolves.toBeUndefined();
    await expect(check('{"city":"TP HCM"}', 'Ba Đình', 'Hà Nội')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('has no limit when the setting is missing, empty or invalid', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    for (const value of [null, '', '{sai', 'null', '{"districts":["Quận 1"]}']) {
      await expect(check(value, 'Ba Đình', 'Hà Nội')).resolves.toBeUndefined();
    }
    expect(error).toHaveBeenCalledTimes(3);
    error.mockRestore();
  });
});
