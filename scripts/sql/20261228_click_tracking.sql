-- Chạy bằng role kidoedu_owner (deploy.sh). Click sản phẩm, click ảo bị loại, thời gian ở lại trang.
--  product_clicks: CHỈ click hợp lệ.
--  product_click_rejections: click ảo chỉ cộng dồn theo (ngày giờ VN, sản phẩm, lý do) để bảng không phình khi bị spam.
--  page_visits: mỗi lượt xem trang (id do trình duyệt sinh), giây ở lại cộng dồn. Không lưu IP.
BEGIN;

CREATE TABLE IF NOT EXISTS public.product_clicks (
  id bigserial PRIMARY KEY,
  product_id int NOT NULL REFERENCES public.products(product_id) ON DELETE CASCADE,
  visitor_id uuid NOT NULL,
  user_id int NULL,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.product_clicks IS 'Click hợp lệ vào sản phẩm';
COMMENT ON COLUMN public.product_clicks.visitor_id IS 'Mã khách ẩn danh ở trình duyệt (localStorage kidoedu_vid)';
COMMENT ON COLUMN public.product_clicks.user_id IS 'Tài khoản khách (users.user_id) nếu đang đăng nhập';

CREATE INDEX IF NOT EXISTS product_clicks_product_created_idx ON public.product_clicks (product_id, created_at);
CREATE INDEX IF NOT EXISTS product_clicks_visitor_created_idx ON public.product_clicks (visitor_id, created_at);
CREATE INDEX IF NOT EXISTS product_clicks_created_idx ON public.product_clicks (created_at);

CREATE TABLE IF NOT EXISTS public.product_click_rejections (
  day date NOT NULL,
  product_id int NOT NULL REFERENCES public.products(product_id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('bot', 'rate', 'duplicate')),
  count int NOT NULL DEFAULT 1,
  PRIMARY KEY (day, product_id, reason)
);
COMMENT ON TABLE public.product_click_rejections IS 'Số click ảo bị loại, cộng dồn theo ngày (giờ Asia/Ho_Chi_Minh)';
COMMENT ON COLUMN public.product_click_rejections.reason IS 'bot: bot/crawler; rate: quá nhanh; duplicate: trùng lặp';

CREATE TABLE IF NOT EXISTS public.page_visits (
  id uuid PRIMARY KEY,
  visitor_id uuid NOT NULL,
  user_id int NULL,
  path varchar(300),
  product_id int NULL REFERENCES public.products(product_id) ON DELETE SET NULL,
  active_seconds int NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.page_visits IS 'Lượt xem trang và thời gian ở lại (giây có thao tác khi tab đang hiện)';
COMMENT ON COLUMN public.page_visits.id IS 'Mã lượt xem do trình duyệt sinh, gửi lặp lại để cộng dồn giây';

CREATE INDEX IF NOT EXISTS page_visits_started_idx ON public.page_visits (started_at);
CREATE INDEX IF NOT EXISTS page_visits_visitor_started_idx ON public.page_visits (visitor_id, started_at);
CREATE INDEX IF NOT EXISTS page_visits_product_started_idx ON public.page_visits (product_id, started_at);

COMMIT;
