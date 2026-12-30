import { BadRequestException } from '@nestjs/common';

/** Hàm thuần cho click sản phẩm / thời gian ở lại trang (không đụng DB, để test được). */

export type ClickRejectReason = 'bot' | 'rate' | 'duplicate';

export const TRACKING_TZ = 'Asia/Ho_Chi_Minh';
/** Cùng khách + cùng sản phẩm trong khoảng này chỉ tính 1 click; cũng là cửa sổ đếm click cùng IP. */
export const CLICK_WINDOW_MINUTES = 30;
/** Tối đa click hợp lệ cùng IP + cùng sản phẩm trong CLICK_WINDOW_MINUTES (chống đổi mã khách liên tục). */
export const CLICK_MAX_PER_IP_PRODUCT = 5;
export const CLICK_MAX_PER_IP_MINUTE = 60;
/** Trường học dùng chung IP nên giới hạn lượt ở lại cao hơn nhiều. */
export const VISIT_MAX_PER_IP_MINUTE = 600;
/** Lần gửi đầu (insert) tối đa bấy nhiêu giây. Cũng là độ trễ cho phép so với giây trôi qua thật. */
export const VISIT_FIRST_MAX_SECONDS = 30;
export const VISIT_MAX_SECONDS = 14400;
export const MAX_RANGE_DAYS = 366;

const BOT_UA =
  /bot|crawl|spider|slurp|headless|curl|wget|python|scrapy|httpclient|libwww|java\/|go-http|okhttp|axios|node-fetch|undici|postman|insomnia|phantomjs|puppeteer|playwright|selenium|lighthouse|facebookexternalhit|bingpreview/i;

/** Thiếu User-Agent hoặc UA của bot/crawler/công cụ dòng lệnh. */
export function isBotUserAgent(ua: unknown): boolean {
  if (typeof ua !== 'string' || !ua.trim()) return true;
  return BOT_UA.test(ua);
}

/** Lý do loại xét trước khi đụng DB (theo thứ tự: bot, quá 60 click/phút/IP). */
export function preClickRejectReason(
  userAgent: unknown,
  overIpRate: boolean,
): ClickRejectReason | null {
  if (isBotUserAgent(userAgent)) return 'bot';
  if (overIpRate) return 'rate';
  return null;
}

/** Lý do loại theo dữ liệu DB: trùng lặp (cùng khách) xét trước, rồi 5 click hợp lệ cùng IP + sản phẩm. */
export function dbClickRejectReason(
  duplicate: boolean,
  sameIpProductClicks: number,
): ClickRejectReason | null {
  if (duplicate) return 'duplicate';
  if (sameIpProductClicks >= CLICK_MAX_PER_IP_PRODUCT) return 'rate';
  return null;
}

/** Khoá sản phẩm gửi lên (slug hoặc id): luôn thử slug, id chỉ khi là số nguyên dương trong phạm vi int. */
export function parseProductKey(raw: string): { slug: string; id: number | null } {
  const slug = raw.trim();
  const id = /^\d{1,10}$/.test(slug) ? Number(slug) : NaN;
  return { slug, id: Number.isInteger(id) && id >= 1 && id <= 2147483647 ? id : null };
}

/** Phần sau /productdetail/ trong path (đã decodeURIComponent), không phải trang chi tiết → null. */
export function productKeyFromPath(path: string): string | null {
  const m = /^\/productdetail\/([^/?#]+)\/?$/i.exec(path);
  if (!m) return null;
  try {
    const key = decodeURIComponent(m[1]).trim();
    return key || null;
  } catch {
    return null;
  }
}

/**
 * Giây ở lại sau một lần gửi (cùng công thức với SQL trong TrackingService.recordVisit):
 * - lần đầu (previous = null): min(gửi lên, 30)
 * - các lần sau: max(cũ, min(gửi lên, giây trôi qua từ started_at + 30, 14400))
 */
export function clampActiveSeconds(
  sent: number,
  elapsedSeconds: number,
  previous: number | null,
): number {
  if (previous === null) return Math.min(sent, VISIT_FIRST_MAX_SECONDS);
  const cap = Math.min(
    sent,
    Math.floor(elapsedSeconds) + VISIT_FIRST_MAX_SECONDS,
    VISIT_MAX_SECONDS,
  );
  return Math.max(previous, cap);
}

/** POST tracking của trang bán hàng không ghi page_views (mỗi 15 giây một request, làm loãng thống kê). */
const UNTRACKED_POST_PATHS = new Set(['/tracking/clicks', '/tracking/visits']);

export function skipPageView(method: string, url: string): boolean {
  if ((method || '').toUpperCase() !== 'POST') return false;
  const path = (url || '').split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
  return UNTRACKED_POST_PATHS.has(path);
}

const DAY_MS = 86_400_000;

function parseDay(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const date = new Date(t);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d)
    return null;
  return t;
}

/** from/to dạng YYYY-MM-DD (gồm cả hai ngày), bắt buộc, from <= to, tối đa 366 ngày. */
export function parseDateRange(
  from: unknown,
  to: unknown,
): { from: string; to: string; days: number } {
  if (typeof from !== 'string' || !from || typeof to !== 'string' || !to)
    throw new BadRequestException('Vui lòng chọn từ ngày và đến ngày (from, to)');
  const a = parseDay(from);
  if (a === null) throw new BadRequestException('Từ ngày không hợp lệ (định dạng YYYY-MM-DD)');
  const b = parseDay(to);
  if (b === null) throw new BadRequestException('Đến ngày không hợp lệ (định dạng YYYY-MM-DD)');
  if (a > b) throw new BadRequestException('Từ ngày phải trước hoặc bằng đến ngày');
  const days = Math.round((b - a) / DAY_MS) + 1;
  if (days > MAX_RANGE_DAYS)
    throw new BadRequestException(`Khoảng ngày tối đa ${MAX_RANGE_DAYS} ngày`);
  return { from, to, days };
}

/** Đếm request theo khoá trong cửa sổ cố định (bộ nhớ; BE chạy 1 process). */
export class PerMinuteLimiter {
  private readonly hits = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
    private readonly maxKeys = 50_000,
  ) {}

  /** Ghi một lượt; true nếu đã vượt giới hạn trong cửa sổ hiện tại. */
  hit(key: string, now = Date.now()): boolean {
    let entry = this.hits.get(key);
    if (!entry || now - entry.start >= this.windowMs) {
      if (!entry && this.hits.size >= this.maxKeys) this.sweep(now);
      entry = { start: now, count: 0 };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    return entry.count > this.limit;
  }

  private sweep(now: number) {
    for (const [k, e] of this.hits) if (now - e.start >= this.windowMs) this.hits.delete(k);
    if (this.hits.size >= this.maxKeys) this.hits.clear();
  }
}

/** Trung bình làm tròn số nguyên, mẫu 0 → 0. */
export function roundAvg(total: number, count: number): number {
  return count > 0 ? Math.round(total / count) : 0;
}
