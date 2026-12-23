create table public.usage_days (
  id uuid primary key default gen_random_uuid(),
  owner text not null default auth.uid() references auth."user"(id) on delete cascade,
  "childId" uuid not null references public.children(id) on delete cascade,
  date date not null,
  taps jsonb, -- { [cardId]: { [hour]: count } }
  sentences integer default 0,
  "maxSentenceLength" integer default 0,
  "newCardIds" text[],
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique ("childId", date)
);
create index usage_days_owner_idx on public.usage_days (owner);
create trigger usage_days_touch before update on public.usage_days
  for each row execute function private.touch_updated_at();

alter table public.usage_days enable row level security;
grant select, insert, update, delete on public.usage_days to authenticated;

create policy usage_days_select on public.usage_days for select to authenticated
  using (owner = (select auth.uid()));
create policy usage_days_insert on public.usage_days for insert to authenticated
  with check (owner = (select auth.uid())
    and exists (select 1 from public.children c where c.id = "childId"));
create policy usage_days_update on public.usage_days for update to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid())
    and exists (select 1 from public.children c where c.id = "childId"));
create policy usage_days_delete on public.usage_days for delete to authenticated
  using (owner = (select auth.uid()));
