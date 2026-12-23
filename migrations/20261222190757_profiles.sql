-- One row per user: their role. Replaces the Cognito parents/therapists groups and the
-- post-confirmation trigger (the app upserts its own row after the first sign-in).
create table public.profiles (
  owner text primary key default auth.uid() references auth."user"(id) on delete cascade,
  role text not null default 'parent' check (role in ('parent', 'therapist')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

alter table public.profiles enable row level security;
-- The role is not writable from the app: a new row always gets 'parent'.
grant select, delete on public.profiles to authenticated;
grant insert (owner) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (owner = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (owner = (select auth.uid()));
create policy profiles_delete on public.profiles for delete to authenticated
  using (owner = (select auth.uid()));
