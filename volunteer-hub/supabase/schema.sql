-- =====================================================================
-- Volunteer Hub — database schema for Supabase
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a fresh project.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Volunteer profiles (one per login). Created automatically on first sign-in.
-- ---------------------------------------------------------------------
create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  email                  text not null,
  full_name              text not null default '',
  phone                  text not null default '',
  pronouns               text not null default '',
  age_group              text not null default '' check (age_group in ('', '18+', '16-17', 'under 16')),
  city                   text not null default '',
  interests              text[] not null default '{}',
  availability           text[] not null default '{}',
  skills                 text not null default '',
  languages              text not null default '',
  how_heard              text not null default '',
  emergency_name         text not null default '',
  emergency_phone        text not null default '',
  emergency_relation     text not null default '',
  agreed_code_of_conduct boolean not null default false,
  photo_consent          boolean not null default false,
  waiver_signed_name     text not null default '',
  waiver_signed_at       timestamptz,
  onboarding_completed_at timestamptz,
  -- Fields only admins can change (enforced by trigger below)
  orientation_completed  boolean not null default false,
  background_check       text not null default 'pending'
                           check (background_check in ('not required', 'pending', 'cleared')),
  status                 text not null default 'new' check (status in ('new', 'active', 'inactive')),
  admin_notes            text not null default '',
  is_admin               boolean not null default false,
  created_at             timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Events and their shifts
-- ---------------------------------------------------------------------
create table public.events (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text not null default '',
  location     text not null default '',
  category     text not null default '',
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  is_published boolean not null default true,
  created_at   timestamptz not null default now(),
  check (ends_at >= starts_at)
);

create table public.shifts (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  role       text not null default 'General volunteer',
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  capacity   int  not null check (capacity > 0),
  notes      text not null default '',
  check (ends_at > starts_at)
);
create index shifts_event_idx on public.shifts(event_id);

create table public.signups (
  id           uuid primary key default gen_random_uuid(),
  shift_id     uuid not null references public.shifts(id) on delete cascade,
  -- Empty for people a coordinator signs up by phone (no account); the guest_ fields hold their details.
  volunteer_id uuid references public.profiles(id) on delete cascade,
  guest_name   text not null default '',
  guest_phone  text not null default '',
  guest_email  text not null default '',
  checked_in   boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (shift_id, volunteer_id),
  check (volunteer_id is not null or guest_name <> '')
);
create index signups_volunteer_idx on public.signups(volunteer_id);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- Create a profile row whenever someone signs in for the first time.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Volunteers can edit their own profile, but not the admin-only fields.
-- (Runs as the caller, so current_user is 'authenticated' for app users and
-- 'postgres' in the SQL editor, where you bootstrap the first admin.)
create or replace function public.protect_profile_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    new.id                    := old.id;
    new.email                 := old.email;
    new.orientation_completed := old.orientation_completed;
    new.background_check      := old.background_check;
    new.status                := old.status;
    new.admin_notes           := old.admin_notes;
    new.is_admin              := old.is_admin;
    new.created_at            := old.created_at;
  end if;
  return new;
end $$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- How many spots are taken in each shift (visible to everyone, no names).
create or replace function public.shift_fill()
returns table (shift_id uuid, filled int)
language sql stable security definer set search_path = public as $$
  select s.shift_id, count(*)::int from public.signups s group by s.shift_id;
$$;

-- Sign the current volunteer up for a shift, enforcing capacity safely.
create or replace function public.sign_up_for_shift(p_shift uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_cap   int;
  v_start timestamptz;
  v_pub   boolean;
  v_taken int;
begin
  if v_uid is null then
    raise exception 'Please sign in first.';
  end if;
  if not exists (select 1 from public.profiles
                 where id = v_uid and onboarding_completed_at is not null) then
    raise exception 'Please finish your volunteer profile before signing up.';
  end if;

  select s.capacity, s.starts_at, e.is_published
    into v_cap, v_start, v_pub
    from public.shifts s join public.events e on e.id = s.event_id
   where s.id = p_shift
   for update of s;              -- lock the shift so two people can't take the last spot

  if not found or not v_pub then
    raise exception 'That shift is no longer available.';
  end if;
  if v_start < now() then
    raise exception 'That shift has already started.';
  end if;
  if exists (select 1 from public.signups where shift_id = p_shift and volunteer_id = v_uid) then
    return;                      -- already signed up
  end if;

  select count(*) into v_taken from public.signups where shift_id = p_shift;
  if v_taken >= v_cap then
    raise exception 'Sorry, that shift just filled up.';
  end if;

  insert into public.signups (shift_id, volunteer_id) values (p_shift, v_uid);
end $$;

revoke execute on function public.sign_up_for_shift(uuid) from public, anon;
grant  execute on function public.sign_up_for_shift(uuid) to authenticated;
grant  execute on function public.shift_fill() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.events   enable row level security;
alter table public.shifts   enable row level security;
alter table public.signups  enable row level security;

-- Profiles: you see and edit your own; admins see and edit everyone's.
create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles: update own or admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy "profiles: admin delete" on public.profiles
  for delete using (public.is_admin());

-- Events & shifts: anyone (even signed out) sees published ones; admins manage all.
create policy "events: public read" on public.events
  for select using (is_published or public.is_admin());
create policy "events: admin write" on public.events
  for all using (public.is_admin()) with check (public.is_admin());

create policy "shifts: public read" on public.shifts
  for select using (
    public.is_admin() or exists (
      select 1 from public.events e where e.id = event_id and e.is_published));
create policy "shifts: admin write" on public.shifts
  for all using (public.is_admin()) with check (public.is_admin());

-- Sign-ups: volunteers see and cancel their own (sign-ups go through
-- sign_up_for_shift); admins see and manage all.
create policy "signups: read own or admin" on public.signups
  for select using (volunteer_id = auth.uid() or public.is_admin());
create policy "signups: cancel own or admin" on public.signups
  for delete using (volunteer_id = auth.uid() or public.is_admin());
create policy "signups: admin insert" on public.signups
  for insert with check (public.is_admin());
create policy "signups: admin update" on public.signups
  for update using (public.is_admin()) with check (public.is_admin());
