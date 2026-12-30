-- Chạy bằng role kidoedu_owner (deploy.sh). Logo thương hiệu (/uploads/...), hiện ở hàng chọn thương hiệu của cửa hàng. Chạy lại được.
BEGIN;
ALTER TABLE public.brands ADD COLUMN IF NOT EXISTS logo_url varchar(255);
COMMIT;
