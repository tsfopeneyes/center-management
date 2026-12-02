-- One permanent public alias per content row; existing UUID links stay valid.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
ALTER TABLE public.contents ADD COLUMN share_number bigint GENERATED ALWAYS AS IDENTITY;
ALTER TABLE public.contents ADD CONSTRAINT contents_share_number_key UNIQUE (share_number);
NOTIFY pgrst, 'reload schema';
COMMIT;
