create table public.children (
  id uuid primary key default gen_random_uuid(),
  owner text not null default auth.uid() references auth."user"(id) on delete cascade,
  name text not null,
  age integer,
  "primaryLanguage" text not null check ("primaryLanguage" in ('kn', 'hi', 'en', 'ta', 'te', 'mr')),
  "secondLanguage" text check ("secondLanguage" in ('kn', 'hi', 'en', 'ta', 'te', 'mr')),
  "avatarKey" text,
  glow boolean default true,
  "scanMs" integer,
  "dwellMs" integer,
  "bigTiles" boolean default false,
  "needsRow" boolean default false,
  "helpButton" boolean default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index children_owner_idx on public.children (owner);
create trigger children_touch before update on public.children
  for each row execute function private.touch_updated_at();

alter table public.children enable row level security;
grant select, insert, update, delete on public.children to authenticated;

create policy children_select on public.children for select to authenticated
  using (owner = (select auth.uid()));
create policy children_insert on public.children for insert to authenticated
  with check (owner = (select auth.uid()));
create policy children_update on public.children for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy children_delete on public.children for delete to authenticated
  using (owner = (select auth.uid()));
