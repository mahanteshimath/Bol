-- Word checks get their own daily counter, so one photo costs one scan however many words are doubted.
alter table public.ai_quota drop constraint ai_quota_kind_check;
alter table public.ai_quota add constraint ai_quota_kind_check
  check (kind in ('scan', 'check', 'speak', 'report'));
