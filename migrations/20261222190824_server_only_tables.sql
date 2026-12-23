-- Used only by the Bol API as service_role: RLS on, no grants to anon or authenticated.

-- Daily AI quota per user (scan, speak, report). Old days are pruned by the weekly job.
create table public.ai_quota (
  owner text not null references auth."user"(id) on delete cascade,
  kind text not null check (kind in ('scan', 'speak', 'report')),
  day date not null,
  count integer not null default 0,
  primary key (owner, kind, day)
);
alter table public.ai_quota enable row level security;

-- Alexa account linking (our own OAuth 2.0 server). Tokens are stored as SHA-256 hashes.
create table public.alexa_links (
  owner text primary key references auth."user"(id) on delete cascade,
  "accessHash" text not null unique,
  "refreshHash" text not null unique,
  "accessExpiresAt" timestamptz not null,
  "lwaRefreshToken" text, -- from Alexa's AcceptGrant: lets Bol send DoorbellPress events
  "lastPress" timestamptz, -- HELP rings at most once per 30 seconds
  "createdAt" timestamptz not null default now()
);
alter table public.alexa_links enable row level security;

create table public.oauth_codes (
  "codeHash" text primary key,
  owner text not null references auth."user"(id) on delete cascade,
  "redirectUri" text not null,
  "expiresAt" timestamptz not null
);
alter table public.oauth_codes enable row level security;

-- Atomic quota step: the limit check and the increment are one statement, so parallel calls
-- can't overshoot. Returns false when +1 would pass max; -1 gives one back (never below 0).
create function public.adjust_quota(p_owner text, p_kind text, p_by integer, p_max integer)
returns boolean
language sql
set search_path = ''
as $$
  with bumped as (
    insert into public.ai_quota as q (owner, kind, day, count)
    values (p_owner, p_kind, (now() at time zone 'utc')::date, greatest(p_by, 0))
    on conflict (owner, kind, day) do update
      set count = greatest(q.count + p_by, 0)
      where p_by < 0 or q.count < p_max
    returning 1
  )
  select exists (select 1 from bumped);
$$;
revoke execute on function public.adjust_quota(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.adjust_quota(text, text, integer, integer) to service_role;
-- The Bol API (service_role, SigV4) reads and writes every table; RLS does not apply to it, grants do.
grant select, insert, update, delete on all tables in schema public to service_role;
