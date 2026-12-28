-- A child finds a word by where it is, so a placed card never moves. The app never tries to;
-- this makes the database refuse it too, whoever asks (the app, the Data API or the Bol API).
create function private.cards_keep_place() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new."gridRow" is distinct from old."gridRow"
     or new."gridCol" is distinct from old."gridCol"
     or new."boardId" is distinct from old."boardId"
     or new."isCore" is distinct from old."isCore" then
    raise exception 'Bol: a card never moves once it is placed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
grant execute on function private.cards_keep_place() to authenticated, service_role;

create trigger cards_keep_place before update on public.cards
  for each row execute function private.cards_keep_place();
