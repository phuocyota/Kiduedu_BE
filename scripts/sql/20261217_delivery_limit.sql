-- Tạm thời chỉ giao nội thành TP.HCM. Sửa khu vực ở Admin > Cài đặt; để trống giá trị = giao toàn quốc.
-- Quận 2, Quận 9: địa chỉ cũ, nay thuộc TP Thủ Đức.
BEGIN;
INSERT INTO public.system_settings (key, value)
VALUES (
  'delivery.limit',
  '{"city":"TP Hồ Chí Minh","districts":["Quận 1","Quận 2","Quận 3","Quận 4","Quận 5","Quận 6","Quận 7","Quận 8","Quận 9","Quận 10","Quận 11","Quận 12","Bình Thạnh","Gò Vấp","Phú Nhuận","Tân Bình","Tân Phú","Bình Tân","Thủ Đức"]}'
)
ON CONFLICT (key) DO NOTHING;
COMMIT;
