BEGIN;
DELETE FROM public.system_settings WHERE key = 'delivery.limit';
COMMIT;
