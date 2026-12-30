import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PageView } from './entities/page-view.entity';
import {
  TrackingProductsQueryDto,
  TrackingReportQueryDto,
  TrackingVisitorsQueryDto,
} from './dto/tracking.dto';
import {
  CLICK_MAX_PER_IP_MINUTE,
  CLICK_WINDOW_MINUTES,
  ClickRejectReason,
  PerMinuteLimiter,
  TRACKING_TZ,
  VISIT_FIRST_MAX_SECONDS,
  VISIT_MAX_PER_IP_MINUTE,
  VISIT_MAX_SECONDS,
  dbClickRejectReason,
  isBotUserAgent,
  parseDateRange,
  parseProductKey,
  preClickRejectReason,
  productKeyFromPath,
  roundAvg,
} from './tracking.rules';

export interface VisitorsPerDayRow {
  date: string;
  count: string;
}

/** Bit Hiển thị trong products.status (cùng quy ước ProductService). */
const VISIBLE = 4;

/** Thông tin request dùng cho click / lượt ở lại (controller lấy từ req). */
export interface TrackingClient {
  userId: number | null;
  ip: string | null;
  userAgent: string | undefined;
}

/** Điều kiện thời điểm `col` nằm trong [from 00:00, to + 1 ngày) giờ VN; from = $1, to = $2. */
const inRange = (col: string) =>
  `${col} >= (($1::date)::timestamp AT TIME ZONE '${TRACKING_TZ}') AND ${col} < (($2::date + 1)::timestamp AT TIME ZONE '${TRACKING_TZ}')`;
const localDay = (col: string) => `(${col} AT TIME ZONE '${TRACKING_TZ}')::date`;

const PRODUCT_SORT: Record<'clicks' | 'avgSeconds', string> = {
  clicks: 't.clicks',
  avgSeconds: 't.avg_seconds',
};

@Injectable()
export class TrackingService {
  private readonly clickLimiter = new PerMinuteLimiter(CLICK_MAX_PER_IP_MINUTE);
  private readonly visitLimiter = new PerMinuteLimiter(VISIT_MAX_PER_IP_MINUTE);

  constructor(
    @InjectRepository(PageView)
    private readonly pageViewRepo: Repository<PageView>,
    private readonly ds: DataSource,
  ) {}

  async getVisitorsStats() {
    const today = new Date();

    const thisWeekStart = new Date(today);
    thisWeekStart.setDate(today.getDate() - 6);

    const lastWeekStart = new Date(today);
    lastWeekStart.setDate(today.getDate() - 13);

    const lastWeekEnd = new Date(today);
    lastWeekEnd.setDate(today.getDate() - 7);

    const thisWeek = await this.pageViewRepo
      .createQueryBuilder('p')
      .select('DATE(p.createdAt)', 'date')
      .addSelect('COUNT(DISTINCT p.ip)', 'count')
      .where('p.createdAt >= :start', { start: thisWeekStart })
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany<VisitorsPerDayRow>();

    const lastWeek = await this.pageViewRepo
      .createQueryBuilder('p')
      .select('DATE(p.createdAt)', 'date')
      .addSelect('COUNT(DISTINCT p.ip)', 'count')
      .where('p.createdAt BETWEEN :start AND :end', {
        start: lastWeekStart,
        end: lastWeekEnd,
      })
      .groupBy('date')
      .orderBy('date', 'ASC')
      .getRawMany<VisitorsPerDayRow>();

    return { thisWeek, lastWeek };
  }

  /** Slug trước, không có thì theo id (nếu là số nguyên). onlyVisible: chỉ sản phẩm đang hiển thị. */
  private async findProductId(raw: string, onlyVisible: boolean): Promise<number | null> {
    const { slug, id } = parseProductKey(raw);
    if (!slug) return null;
    const [row]: { product_id: number }[] = await this.ds.query(
      `SELECT product_id FROM products
        WHERE (slug = $1 OR product_id = $2::int) AND (NOT $3::boolean OR (status & $4) <> 0)
        ORDER BY CASE WHEN slug = $1 THEN 0 ELSE 1 END, product_id
        LIMIT 1`,
      [slug, id, onlyVisible, VISIBLE],
    );
    return row ? Number(row.product_id) : null;
  }

  private addRejection(
    m: EntityManager | DataSource,
    productId: number,
    reason: ClickRejectReason,
  ) {
    return m.query(
      `INSERT INTO product_click_rejections (day, product_id, reason, count)
       VALUES ((now() AT TIME ZONE '${TRACKING_TZ}')::date, $1, $2, 1)
       ON CONFLICT (day, product_id, reason) DO UPDATE
         SET count = product_click_rejections.count + 1`,
      [productId, reason],
    );
  }

  /** Click sản phẩm: chỉ lưu click hợp lệ, click ảo cộng dồn theo lý do. Lỗi không ném ra (luôn 204). */
  async recordClick(visitorId: string, product: string, client: TrackingClient) {
    try {
      const bot = isBotUserAgent(client.userAgent);
      const pre = preClickRejectReason(
        client.userAgent,
        !bot && this.clickLimiter.hit(client.ip ?? 'unknown'),
      );
      const productId = await this.findProductId(product, true);
      if (!productId) return;
      if (pre) {
        await this.addRejection(this.ds, productId, pre);
        return;
      }
      await this.ds.transaction(async (m) => {
        // Hai request song song cùng (sản phẩm, IP) không cùng lọt qua kiểm tra.
        await m.query('SELECT pg_advisory_xact_lock($1::int, hashtext($2::text))', [
          productId,
          client.ip ?? '',
        ]);
        const [row]: { duplicate: boolean | null; same_ip: string | number }[] = await m.query(
          `SELECT bool_or(visitor_id = $2::uuid) AS duplicate,
                  count(*) FILTER (WHERE ip = $3::text) AS same_ip
             FROM product_clicks
            WHERE product_id = $1 AND created_at > now() - make_interval(mins => $4)
              AND (visitor_id = $2::uuid OR ip = $3::text)`,
          [productId, visitorId, client.ip, CLICK_WINDOW_MINUTES],
        );
        const reason = dbClickRejectReason(row?.duplicate === true, Number(row?.same_ip ?? 0));
        if (reason) {
          await this.addRejection(m, productId, reason);
          return;
        }
        await m.query(
          `INSERT INTO product_clicks (product_id, visitor_id, user_id, ip, user_agent)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            productId,
            visitorId,
            client.userId,
            client.ip,
            client.userAgent?.slice(0, 1000) ?? null,
          ],
        );
      });
    } catch (err) {
      console.error('Tracking click error:', err);
    }
  }

  /** Lượt ở lại: cùng visitId gửi lặp lại với activeSeconds cộng dồn. Lỗi không ném ra (luôn 204). */
  async recordVisit(
    body: { visitId: string; visitorId: string; path: string; activeSeconds: number },
    client: TrackingClient,
  ) {
    try {
      if (isBotUserAgent(client.userAgent)) return;
      if (this.visitLimiter.hit(client.ip ?? 'unknown')) return;
      const key = productKeyFromPath(body.path);
      const productId = key ? await this.findProductId(key, false) : null;
      // Cùng công thức với clampActiveSeconds (tracking.rules.ts).
      await this.ds.query(
        `INSERT INTO page_visits (id, visitor_id, user_id, path, product_id, active_seconds)
         VALUES ($1, $2, $3, $4, $5, LEAST($6::int, $7::int))
         ON CONFLICT (id) DO UPDATE SET
           active_seconds = GREATEST(
             page_visits.active_seconds,
             LEAST($6::int, floor(extract(epoch FROM now() - page_visits.started_at))::int + $7::int, $8::int)
           ),
           last_seen_at = now(),
           user_id = COALESCE(EXCLUDED.user_id, page_visits.user_id)
         WHERE page_visits.visitor_id = EXCLUDED.visitor_id`,
        [
          body.visitId,
          body.visitorId,
          client.userId,
          body.path,
          productId,
          body.activeSeconds,
          VISIT_FIRST_MAX_SECONDS,
          VISIT_MAX_SECONDS,
        ],
      );
    } catch (err) {
      console.error('Tracking visit error:', err);
    }
  }

  private paging(q: TrackingReportQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    return { page, limit, offset: (page - 1) * limit };
  }

  /** Tổng quan + từng ngày (đủ mọi ngày trong kỳ, ngày trống = 0). */
  async overview(q: TrackingReportQueryDto) {
    const { from, to } = parseDateRange(q.from, q.to);
    const params = [from, to];
    const [totalsRows, dailyRows] = await Promise.all([
      this.ds.query<
        {
          clicks: string;
          bot: string;
          rate: string;
          duplicate: string;
          visits: string;
          visitors: string;
          seconds: string;
        }[]
      >(
        `SELECT c.clicks, r.bot, r.rate, r.duplicate, v.visits, v.visitors, v.seconds
           FROM (SELECT count(*) AS clicks FROM product_clicks WHERE ${inRange('created_at')}) c,
                (SELECT COALESCE(sum(count) FILTER (WHERE reason = 'bot'), 0) AS bot,
                        COALESCE(sum(count) FILTER (WHERE reason = 'rate'), 0) AS rate,
                        COALESCE(sum(count) FILTER (WHERE reason = 'duplicate'), 0) AS duplicate
                   FROM product_click_rejections WHERE day BETWEEN $1::date AND $2::date) r,
                (SELECT count(*) AS visits, count(DISTINCT visitor_id) AS visitors,
                        COALESCE(sum(active_seconds), 0) AS seconds
                   FROM page_visits WHERE ${inRange('started_at')}) v`,
        params,
      ),
      this.ds.query<
        {
          date: string;
          clicks: string;
          rejected: string;
          visits: string;
          visitors: string;
          seconds: string;
        }[]
      >(
        `WITH days AS (
           SELECT d::date AS day
             FROM generate_series(($1::date)::timestamp, ($2::date)::timestamp, interval '1 day') d
         ),
         c AS (
           SELECT ${localDay('created_at')} AS day, count(*) AS clicks
             FROM product_clicks WHERE ${inRange('created_at')} GROUP BY 1
         ),
         r AS (
           SELECT day, sum(count) AS rejected
             FROM product_click_rejections WHERE day BETWEEN $1::date AND $2::date GROUP BY day
         ),
         v AS (
           SELECT ${localDay('started_at')} AS day, count(*) AS visits,
                  count(DISTINCT visitor_id) AS visitors, sum(active_seconds) AS seconds
             FROM page_visits WHERE ${inRange('started_at')} GROUP BY 1
         )
         SELECT to_char(days.day, 'YYYY-MM-DD') AS date,
                COALESCE(c.clicks, 0) AS clicks, COALESCE(r.rejected, 0) AS rejected,
                COALESCE(v.visits, 0) AS visits, COALESCE(v.visitors, 0) AS visitors,
                COALESCE(v.seconds, 0) AS seconds
           FROM days
           LEFT JOIN c ON c.day = days.day
           LEFT JOIN r ON r.day = days.day
           LEFT JOIN v ON v.day = days.day
          ORDER BY days.day`,
        params,
      ),
    ]);
    const t = totalsRows[0];
    const bot = Number(t?.bot ?? 0);
    const rate = Number(t?.rate ?? 0);
    const duplicate = Number(t?.duplicate ?? 0);
    const visits = Number(t?.visits ?? 0);
    const visitors = Number(t?.visitors ?? 0);
    const seconds = Number(t?.seconds ?? 0);
    return {
      totals: {
        clicks: Number(t?.clicks ?? 0),
        rejected: { total: bot + rate + duplicate, bot, rate, duplicate },
        visitors,
        visits,
        avgSecondsPerVisit: roundAvg(seconds, visits),
        avgSecondsPerVisitor: roundAvg(seconds, visitors),
      },
      daily: dailyRows.map((r) => ({
        date: r.date,
        clicks: Number(r.clicks),
        rejected: Number(r.rejected),
        visitors: Number(r.visitors),
        visits: Number(r.visits),
        avgSecondsPerVisit: roundAvg(Number(r.seconds), Number(r.visits)),
      })),
    };
  }

  /** Sản phẩm có click, click bị loại hoặc lượt xem trong kỳ. */
  async products(q: TrackingProductsQueryDto) {
    const { from, to } = parseDateRange(q.from, q.to);
    const { page, limit, offset } = this.paging(q);
    const sort = PRODUCT_SORT[q.sort] ?? PRODUCT_SORT.clicks;
    const cte = `
      WITH c AS (
        SELECT product_id, count(*) AS clicks, count(DISTINCT visitor_id) AS visitors
          FROM product_clicks WHERE ${inRange('created_at')} GROUP BY product_id
      ),
      r AS (
        SELECT product_id, sum(count) AS rejected
          FROM product_click_rejections WHERE day BETWEEN $1::date AND $2::date GROUP BY product_id
      ),
      v AS (
        SELECT product_id, count(*) AS visits, sum(active_seconds) AS seconds
          FROM page_visits WHERE ${inRange('started_at')} AND product_id IS NOT NULL GROUP BY product_id
      ),
      ids AS (SELECT product_id FROM c UNION SELECT product_id FROM r UNION SELECT product_id FROM v),
      t AS (
        SELECT ids.product_id,
               COALESCE(c.clicks, 0) AS clicks, COALESCE(c.visitors, 0) AS visitors,
               COALESCE(r.rejected, 0) AS rejected, COALESCE(v.visits, 0) AS visits,
               CASE WHEN COALESCE(v.visits, 0) > 0 THEN round(v.seconds::numeric / v.visits) ELSE 0 END AS avg_seconds
          FROM ids
          LEFT JOIN c ON c.product_id = ids.product_id
          LEFT JOIN r ON r.product_id = ids.product_id
          LEFT JOIN v ON v.product_id = ids.product_id
      )`;
    const [rows, countRows] = await Promise.all([
      this.ds.query<
        {
          product_id: number;
          product_name: string;
          slug: string | null;
          image: string | null;
          clicks: string;
          visitors: string;
          rejected: string;
          visits: string;
          avg_seconds: string;
        }[]
      >(
        `${cte}
         SELECT t.*, p.product_name, p.slug, p.image
           FROM t JOIN products p ON p.product_id = t.product_id
          ORDER BY ${sort} DESC, t.product_id ASC
          LIMIT $3 OFFSET $4`,
        [from, to, limit, offset],
      ),
      this.ds.query<{ total: string }[]>(
        `${cte} SELECT count(*) AS total FROM t JOIN products p ON p.product_id = t.product_id`,
        [from, to],
      ),
    ]);
    return {
      items: rows.map((r) => ({
        productId: Number(r.product_id),
        productName: r.product_name,
        slug: r.slug,
        imageUrl: r.image,
        clicks: Number(r.clicks),
        visitors: Number(r.visitors),
        rejected: Number(r.rejected),
        visits: Number(r.visits),
        avgSeconds: Number(r.avg_seconds),
      })),
      total: Number(countRows[0]?.total ?? 0),
      page,
      limit,
    };
  }

  /** Trang được xem nhiều nhất trong kỳ. */
  async pages(q: TrackingReportQueryDto) {
    const { from, to } = parseDateRange(q.from, q.to);
    const { page, limit, offset } = this.paging(q);
    const [rows, countRows] = await Promise.all([
      this.ds.query<{ path: string; visits: string; visitors: string; avg_seconds: string }[]>(
        `SELECT path, count(*) AS visits, count(DISTINCT visitor_id) AS visitors,
                round(avg(active_seconds)) AS avg_seconds
           FROM page_visits WHERE ${inRange('started_at')}
          GROUP BY path
          ORDER BY visits DESC, path ASC
          LIMIT $3 OFFSET $4`,
        [from, to, limit, offset],
      ),
      this.ds.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM (
           SELECT 1 FROM page_visits WHERE ${inRange('started_at')} GROUP BY path
         ) x`,
        [from, to],
      ),
    ]);
    return {
      items: rows.map((r) => ({
        path: r.path,
        visits: Number(r.visits),
        visitors: Number(r.visitors),
        avgSeconds: Number(r.avg_seconds ?? 0),
      })),
      total: Number(countRows[0]?.total ?? 0),
      page,
      limit,
    };
  }

  /** Khách (theo mã ẩn danh) trong kỳ, mới nhất trước. customer = có user_id trong kỳ. */
  async visitors(q: TrackingVisitorsQueryDto) {
    const { from, to } = parseDateRange(q.from, q.to);
    const { page, limit, offset } = this.paging(q);
    const type = q.type ?? 'all';
    const cte = `
      WITH v AS (
        SELECT visitor_id, count(*) AS visits, sum(active_seconds) AS seconds, max(last_seen_at) AS last_seen,
               (array_agg(user_id ORDER BY last_seen_at DESC) FILTER (WHERE user_id IS NOT NULL))[1] AS user_id
          FROM page_visits WHERE ${inRange('started_at')} GROUP BY visitor_id
      ),
      c AS (
        SELECT visitor_id, count(*) AS clicks, max(created_at) AS last_click,
               (array_agg(user_id ORDER BY created_at DESC) FILTER (WHERE user_id IS NOT NULL))[1] AS user_id
          FROM product_clicks WHERE ${inRange('created_at')} GROUP BY visitor_id
      ),
      t AS (
        SELECT COALESCE(v.visitor_id, c.visitor_id) AS visitor_id,
               COALESCE(v.user_id, c.user_id) AS user_id,
               COALESCE(v.visits, 0) AS visits, COALESCE(c.clicks, 0) AS clicks,
               COALESCE(v.seconds, 0) AS seconds,
               GREATEST(v.last_seen, c.last_click) AS last_seen_at
          FROM v FULL JOIN c ON c.visitor_id = v.visitor_id
      ),
      f AS (
        SELECT * FROM t
         WHERE $3::text = 'all' OR ($3::text = 'customer') = (t.user_id IS NOT NULL)
      )`;
    const [rows, countRows] = await Promise.all([
      this.ds.query<
        {
          visitor_id: string;
          customer_id: number | null;
          customer_name: string | null;
          visits: string;
          clicks: string;
          seconds: string;
          last_seen_at: Date;
        }[]
      >(
        `${cte}
         SELECT f.*, cu.id AS customer_id, cu.full_name AS customer_name
           FROM f
           LEFT JOIN LATERAL (
             SELECT id, full_name FROM customers WHERE user_id = f.user_id ORDER BY id LIMIT 1
           ) cu ON true
          ORDER BY f.last_seen_at DESC, f.visitor_id
          LIMIT $4 OFFSET $5`,
        [from, to, type, limit, offset],
      ),
      this.ds.query<{ total: string }[]>(`${cte} SELECT count(*) AS total FROM f`, [
        from,
        to,
        type,
      ]),
    ]);
    return {
      items: rows.map((r) => ({
        visitorId: r.visitor_id,
        customerId: r.customer_id == null ? null : Number(r.customer_id),
        customerName: r.customer_name ?? null,
        visits: Number(r.visits),
        clicks: Number(r.clicks),
        activeSeconds: Number(r.seconds),
        lastSeenAt: r.last_seen_at,
      })),
      total: Number(countRows[0]?.total ?? 0),
      page,
      limit,
    };
  }

  /** Từng lượt xem trang của một khách trong kỳ, mới nhất trước. */
  async visitorVisits(visitorId: string, q: TrackingReportQueryDto) {
    const { from, to } = parseDateRange(q.from, q.to);
    const { page, limit, offset } = this.paging(q);
    const where = `pv.visitor_id = $3::uuid AND ${inRange('pv.started_at')}`;
    const [rows, countRows] = await Promise.all([
      this.ds.query<
        {
          id: string;
          path: string;
          product_id: number | null;
          product_name: string | null;
          started_at: Date;
          active_seconds: number;
        }[]
      >(
        `SELECT pv.id, pv.path, pv.product_id, p.product_name, pv.started_at, pv.active_seconds
           FROM page_visits pv LEFT JOIN products p ON p.product_id = pv.product_id
          WHERE ${where}
          ORDER BY pv.started_at DESC, pv.id
          LIMIT $4 OFFSET $5`,
        [from, to, visitorId, limit, offset],
      ),
      this.ds.query<{ total: string }[]>(
        `SELECT count(*) AS total FROM page_visits pv WHERE ${where}`,
        [from, to, visitorId],
      ),
    ]);
    return {
      items: rows.map((r) => ({
        visitId: r.id,
        path: r.path,
        productId: r.product_id == null ? null : Number(r.product_id),
        productName: r.product_name ?? null,
        startedAt: r.started_at,
        activeSeconds: Number(r.active_seconds),
      })),
      total: Number(countRows[0]?.total ?? 0),
      page,
      limit,
    };
  }
}
