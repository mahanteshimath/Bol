-- Weekly reports are written by the Bol API (service_role); parents read and delete their own.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  owner text not null references auth."user"(id) on delete cascade,
  "childId" uuid not null references public.children(id) on delete cascade,
  "weekStart" date not null,
  stats jsonb,
  "coachNote" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique ("childId", "weekStart")
);
create index reports_owner_idx on public.reports (owner);
create trigger reports_touch before update on public.reports
  for each row execute function private.touch_updated_at();

alter table public.reports enable row level security;
grant select, delete on public.reports to authenticated;

create policy reports_select on public.reports for select to authenticated
  using (owner = (select auth.uid()));
create policy reports_delete on public.reports for delete to authenticated
  using (owner = (select auth.uid()));
