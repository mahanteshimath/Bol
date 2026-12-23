create table public.cards (
  id uuid primary key default gen_random_uuid(),
  owner text not null default auth.uid() references auth."user"(id) on delete cascade,
  "childId" uuid not null references public.children(id) on delete cascade,
  "boardId" uuid not null references public.boards(id) on delete cascade,
  label text not null,
  "labelLocal" text,
  language text not null check (language in ('kn', 'hi', 'en', 'ta', 'te', 'mr')),
  category text not null check (category in ('people', 'actions', 'things', 'describing', 'social', 'places')),
  -- "builtin:<id>" for core-word icons, otherwise an S3 key under media/{owner}/
  "imageKey" text not null,
  "audioKey" text,
  "audioSource" text not null check ("audioSource" in ('parent', 'polly', 'none')),
  "gridRow" integer not null,
  "gridCol" integer not null,
  "isCore" boolean not null,
  hidden boolean default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index cards_owner_idx on public.cards (owner);
create index cards_child_idx on public.cards ("childId");
create trigger cards_touch before update on public.cards
  for each row execute function private.touch_updated_at();

alter table public.cards enable row level security;
grant select, insert, update, delete on public.cards to authenticated;

create policy cards_select on public.cards for select to authenticated
  using (owner = (select auth.uid()));
create policy cards_insert on public.cards for insert to authenticated
  with check (owner = (select auth.uid())
    and exists (select 1 from public.children c where c.id = "childId")
    and exists (select 1 from public.boards b where b.id = "boardId" and b."childId" = cards."childId"));
create policy cards_update on public.cards for update to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid())
    and exists (select 1 from public.children c where c.id = "childId")
    and exists (select 1 from public.boards b where b.id = "boardId" and b."childId" = cards."childId"));
create policy cards_delete on public.cards for delete to authenticated
  using (owner = (select auth.uid()));
