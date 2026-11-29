-- =====================================================================
-- Volunteer Hub — part 2: notices board and email
-- Run AFTER schema.sql: Supabase → SQL Editor → New query → paste → Run.
-- =====================================================================

-- Volunteers can opt out of general announcements (shift confirmations,
-- reminders and messages about events they signed up for still arrive).
alter table public.profiles add column email_announcements boolean not null default true;

-- Remember which sign-ups already got their day-before reminder.
alter table public.signups add column reminder_sent_at timestamptz;

-- ---------------------------------------------------------------------
-- Notices (announcements board)
-- ---------------------------------------------------------------------
create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null default '',
  pinned     boolean not null default false,  -- shown at the top of the Opportunities page
  public     boolean not null default false,  -- visible to signed-out visitors too
  emailed_at timestamptz,                     -- set when it was also emailed out
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;

create policy "announcements: read" on public.announcements
  for select using (public or auth.uid() is not null);
create policy "announcements: admin write" on public.announcements
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- Email history (written only by the volunteer-email function)
-- ---------------------------------------------------------------------
create table public.email_log (
  id         uuid primary key default gen_random_uuid(),
  sent_at    timestamptz not null default now(),
  sent_by    uuid references public.profiles(id) on delete set null,
  kind       text not null check (kind in ('message', 'confirmation', 'reminder')),
  audience   text not null default '',
  subject    text not null default '',
  recipients int  not null default 0,
  failed     int  not null default 0
);
alter table public.email_log enable row level security;

create policy "email_log: admin read" on public.email_log
  for select using (public.is_admin());
