-- =====================================================================
-- Volunteer Hub — part 3: daily shift reminders
-- Run AFTER the volunteer-email function is deployed (setup guide step 8).
--
-- Before running, replace the two placeholders below:
--   YOUR-PROJECT-REF   from your Supabase URL: https://YOUR-PROJECT-REF.supabase.co
--   YOUR-CRON-SECRET   the same CRON_SECRET value you saved in the function's secrets
--
-- It runs every day at 14:00 UTC (9 AM Eastern in winter, 10 AM in summer) and
-- emails everyone whose shift starts in the next 2 to 36 hours. Each person gets
-- one reminder per shift.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'volunteer-shift-reminders',
  '0 14 * * *',
  $$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/volunteer-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR-CRON-SECRET'),
    body    := '{"type": "reminders"}'::jsonb
  );
  $$
);

-- To check it ran:   select * from cron.job_run_details order by start_time desc limit 5;
-- To stop it:        select cron.unschedule('volunteer-shift-reminders');
