import { BadRequestException } from '@nestjs/common';
import {
  CLICK_MAX_PER_IP_MINUTE,
  PerMinuteLimiter,
  clampActiveSeconds,
  dbClickRejectReason,
  isBotUserAgent,
  parseDateRange,
  parseProductKey,
  preClickRejectReason,
  productKeyFromPath,
  roundAvg,
} from './tracking.rules';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

describe('isBotUserAgent', () => {
  it('thiếu hoặc rỗng User-Agent là bot', () => {
    expect(isBotUserAgent(undefined)).toBe(true);
    expect(isBotUserAgent('')).toBe(true);
    expect(isBotUserAgent('   ')).toBe(true);
  });

  it.each([
    'Googlebot/2.1 (+http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; bingbot/2.0)',
    'Baiduspider',
    'SomeCrawler/1.0',
    'Mozilla/5.0 HeadlessChrome/120.0',
    'curl/8.4.0',
    'Wget/1.21',
    'python-requests/2.31',
    'Python-urllib/3.11',
  ])('nhận diện bot: %s', (ua) => {
    expect(isBotUserAgent(ua)).toBe(true);
  });

  it('trình duyệt thật không phải bot', () => {
    expect(isBotUserAgent(CHROME)).toBe(false);
    expect(
      isBotUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1',
      ),
    ).toBe(false);
  });
});

describe('luật loại click', () => {
  it('bot được xét trước quá nhanh', () => {
    expect(preClickRejectReason('curl/8', true)).toBe('bot');
    expect(preClickRejectReason(undefined, false)).toBe('bot');
  });

  it('quá 60 click/phút/IP → rate', () => {
    expect(preClickRejectReason(CHROME, true)).toBe('rate');
    expect(preClickRejectReason(CHROME, false)).toBeNull();
  });

  it('trùng khách + sản phẩm xét trước 5 click cùng IP', () => {
    expect(dbClickRejectReason(true, 10)).toBe('duplicate');
    expect(dbClickRejectReason(true, 0)).toBe('duplicate');
  });

  it('đủ 5 click hợp lệ cùng IP + sản phẩm → rate, dưới 5 → hợp lệ', () => {
    expect(dbClickRejectReason(false, 5)).toBe('rate');
    expect(dbClickRejectReason(false, 6)).toBe('rate');
    expect(dbClickRejectReason(false, 4)).toBeNull();
    expect(dbClickRejectReason(false, 0)).toBeNull();
  });
});

describe('PerMinuteLimiter', () => {
  it('cho 60 lượt/phút, lượt thứ 61 bị chặn, sang phút mới được lại', () => {
    const limiter = new PerMinuteLimiter(CLICK_MAX_PER_IP_MINUTE);
    const t0 = 1_000_000;
    for (let i = 0; i < 60; i++) expect(limiter.hit('1.1.1.1', t0 + i)).toBe(false);
    expect(limiter.hit('1.1.1.1', t0 + 100)).toBe(true);
    expect(limiter.hit('2.2.2.2', t0 + 100)).toBe(false);
    expect(limiter.hit('1.1.1.1', t0 + 60_000)).toBe(false);
  });

  it('dọn khoá hết hạn khi đầy', () => {
    const limiter = new PerMinuteLimiter(1, 60_000, 2);
    limiter.hit('a', 0);
    limiter.hit('b', 0);
    expect(limiter.hit('c', 70_000)).toBe(false);
    expect(limiter.hit('a', 70_000)).toBe(false);
  });
});

describe('clampActiveSeconds', () => {
  it('lần đầu tối đa 30 giây', () => {
    expect(clampActiveSeconds(0, 0, null)).toBe(0);
    expect(clampActiveSeconds(12, 0, null)).toBe(12);
    expect(clampActiveSeconds(500, 0, null)).toBe(30);
  });

  it('không vượt giây trôi qua từ started_at + 30', () => {
    expect(clampActiveSeconds(100, 40, 15)).toBe(70);
    expect(clampActiveSeconds(60, 40, 15)).toBe(60);
    expect(clampActiveSeconds(100, 40.9, 15)).toBe(70);
  });

  it('không vượt 14400 giây', () => {
    expect(clampActiveSeconds(14400, 100_000, 100)).toBe(14400);
    expect(clampActiveSeconds(99_999, 100_000, 100)).toBe(14400);
  });

  it('không giảm khi gửi số nhỏ hơn (gửi trễ / sai thứ tự)', () => {
    expect(clampActiveSeconds(10, 300, 45)).toBe(45);
  });
});

describe('tách sản phẩm', () => {
  it('productKeyFromPath lấy phần sau /productdetail/ và decode', () => {
    expect(productKeyFromPath('/productdetail/bo-xep-hinh')).toBe('bo-xep-hinh');
    expect(productKeyFromPath('/productdetail/123/')).toBe('123');
    expect(productKeyFromPath('/productdetail/b%E1%BB%99-x%E1%BA%BFp')).toBe('bộ-xếp');
    expect(productKeyFromPath('/productdetail/%E0%A4%A')).toBeNull();
    expect(productKeyFromPath('/productdetail/')).toBeNull();
    expect(productKeyFromPath('/productdetail/a/b')).toBeNull();
    expect(productKeyFromPath('/products')).toBeNull();
    expect(productKeyFromPath('/')).toBeNull();
  });

  it('parseProductKey: luôn thử slug, id chỉ khi là số nguyên dương hợp lệ', () => {
    expect(parseProductKey('bo-xep-hinh')).toEqual({ slug: 'bo-xep-hinh', id: null });
    expect(parseProductKey('42')).toEqual({ slug: '42', id: 42 });
    expect(parseProductKey('0')).toEqual({ slug: '0', id: null });
    expect(parseProductKey('4.2')).toEqual({ slug: '4.2', id: null });
    expect(parseProductKey('99999999999')).toEqual({ slug: '99999999999', id: null });
  });
});

describe('parseDateRange', () => {
  const bad = (from: unknown, to: unknown) => {
    expect(() => parseDateRange(from, to)).toThrow(BadRequestException);
  };

  it('hợp lệ, gồm cả hai ngày', () => {
    expect(parseDateRange('2026-12-01', '2026-12-28')).toEqual({
      from: '2026-12-01',
      to: '2026-12-28',
      days: 28,
    });
    expect(parseDateRange('2026-12-28', '2026-12-28').days).toBe(1);
  });

  it('bắt buộc from và to', () => {
    bad(undefined, '2026-12-28');
    bad('2026-12-01', undefined);
    bad('', '');
  });

  it('sai định dạng hoặc ngày không tồn tại', () => {
    bad('2026-12-1', '2026-12-28');
    bad('2026/12/01', '2026-12-28');
    bad('2026-12-01T00:00:00Z', '2026-12-28');
    bad('2026-02-30', '2026-03-01');
    bad('2026-13-01', '2026-12-28');
    bad(['2026-12-01'], '2026-12-28');
  });

  it('from phải <= to', () => {
    bad('2026-12-28', '2026-12-27');
  });

  it('tối đa 366 ngày', () => {
    expect(parseDateRange('2024-01-01', '2024-12-31').days).toBe(366);
    bad('2025-01-01', '2026-01-02');
  });
});

describe('roundAvg', () => {
  it('làm tròn số nguyên, mẫu 0 → 0', () => {
    expect(roundAvg(10, 3)).toBe(3);
    expect(roundAvg(11, 2)).toBe(6);
    expect(roundAvg(5, 0)).toBe(0);
  });
});
