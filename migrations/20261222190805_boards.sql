create table public.boards (
  id uuid primary key default gen_random_uuid(),
  owner text not null default auth.uid() references auth."user"(id) on delete cascade,
  "childId" uuid not null references public.children(id) on delete cascade,
  name text not null,
  columns integer default 4,
  rows integer default 5,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index boards_owner_idx on public.boards (owner);
create index boards_child_idx on public.boards ("childId");
create trigger boards_touch before update on public.boards
  for each row execute function private.touch_updated_at();

alter table public.boards enable row level security;
grant select, insert, update, delete on public.boards to authenticated;

-- A board may only hang off a child the caller owns (children's own RLS hides the rest).
create policy boards_select on public.boards for select to authenticated
  using (owner = (select auth.uid()));
create policy boards_insert on public.boards for insert to authenticated
  with check (owner = (select auth.uid())
    and exists (select 1 from public.children c where c.id = "childId"));
create policy boards_update on public.boards for update to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid())
    and exists (select 1 from public.children c where c.id = "childId"));
create policy boards_delete on public.boards for delete to authenticated
  using (owner = (select auth.uid()));
