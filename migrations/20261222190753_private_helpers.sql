-- Keeps "updatedAt" current on every update. Lives in private, which the Data API does not serve.
create schema if not exists private;

create function private.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new."updatedAt" := now();
  return new;
end;
$$;

grant usage on schema private to authenticated, service_role;
grant execute on function private.touch_updated_at() to authenticated, service_role;
