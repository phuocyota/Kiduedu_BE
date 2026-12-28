import { BadRequestException, Logger } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Setting } from 'src/settings/entities/setting-email.entity';

/**
 * system_settings key. Giá trị JSON: {"city":"TP Hồ Chí Minh","districts":["Quận 1", ...]}.
 * Không có dòng này / để trống = giao toàn quốc; bỏ districts = giao cả tỉnh/thành đó.
 */
export const DELIVERY_LIMIT_KEY = 'delivery.limit';

interface DeliveryLimit {
  city: string;
  districts?: string[];
}

const CITY_ALIASES: Record<string, string> = {
  hcm: 'ho chi minh',
  tphcm: 'ho chi minh',
  'sai gon': 'ho chi minh',
};

/** "TP. Hồ Chí Minh" = "Thành phố Hồ Chí Minh" = "TPHCM"; "Q.1" = "Quận 01" (địa chỉ có thể là chữ gõ tay). */
function areaName(value: string) {
  const name = value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:thanh pho|tp|tinh|quan|q|huyen|thi xa)(?: |(?=\d))/, '')
    .replace(/^0+(?=\d)/, '');
  return CITY_ALIASES[name] ?? name;
}

function parseLimit(value: string | undefined): DeliveryLimit | null {
  if (!value?.trim()) return null;
  try {
    const limit = JSON.parse(value) as DeliveryLimit;
    const { city, districts } = limit;
    if (
      typeof city === 'string' &&
      city.trim() &&
      (districts === undefined ||
        (Array.isArray(districts) && districts.every((d) => typeof d === 'string')))
    ) {
      return limit;
    }
  } catch {
    // báo lỗi chung bên dưới
  }
  // Admin gõ sai cấu hình thì không được làm ngừng bán hàng.
  new Logger('DeliveryLimit').error(`${DELIVERY_LIMIT_KEY} không hợp lệ, tạm bỏ qua giới hạn`);
  return null;
}

/** Chặn tạo đơn khi địa chỉ giao nằm ngoài khu vực cấu hình ở system_settings. */
export async function assertDeliverable(
  m: EntityManager,
  address: { district: string; city: string },
) {
  const setting = await m.getRepository(Setting).findOneBy({ key: DELIVERY_LIMIT_KEY });
  const limit = parseLimit(setting?.value);
  if (!limit) return;

  const inCity = areaName(address.city) === areaName(limit.city);
  const inDistrict =
    !limit.districts?.length ||
    limit.districts.some((d) => areaName(d) === areaName(address.district));
  if (inCity && inDistrict) return;

  const area = limit.districts?.length
    ? `${limit.city} (${limit.districts.join(', ')})`
    : limit.city;
  throw new BadRequestException(`Hiện shop chỉ giao hàng tại ${area}. Vui lòng chọn địa chỉ khác.`);
}
