-- Giá trị trống = giao toàn quốc. Cần giới hạn thì điền ở Admin > Cài đặt, ví dụ chỉ giao vài quận:
-- {"city":"TP Hồ Chí Minh","districts":["Quận 1","Bình Thạnh","Thủ Đức"]}
BEGIN;
INSERT INTO public.system_settings (key, value)
VALUES ('delivery.limit', '')
ON CONFLICT (key) DO NOTHING;
COMMIT;
