-- A parent shares one child read-only with a therapist's email for at most 90 days.
-- The Bol API's /shared route serves the therapist (verified email only); therapists get no grant here.
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  owner text not null default auth.uid() references auth."user"(id) on delete cascade,
  "childId" uuid not null references public.children(id) on delete cascade,
  "therapistEmail" text not null check ("therapistEmail" = lower("therapistEmail") and "therapistEmail" like '%_@_%'),
  "expiresAt" timestamptz not null,
  active boolean not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index shares_owner_idx on public.shares (owner);
create index shares_email_idx on public.shares ("therapistEmail");
create trigger shares_touch before update on public.shares
  for each row execute function private.touch_updated_at();

alter table public.shares enable row level security;
-- Only "active" may change (revoke): a share can never move to another child or owner.
grant select, delete on public.shares to authenticated;
grant insert ("childId", "therapistEmail", "expiresAt", active) on public.shares to authenticated;
grant update (active) on public.shares to authenticated;

create policy shares_select on public.shares for select to authenticated
  using (owner = (select auth.uid()));
create policy shares_insert on public.shares for insert to authenticated
  with check (owner = (select auth.uid())
    and active
    and "expiresAt" <= now() + interval '90 days 1 minute'
    and exists (select 1 from public.children c where c.id = "childId"));
create policy shares_update on public.shares for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy shares_delete on public.shares for delete to authenticated
  using (owner = (select auth.uid()));
