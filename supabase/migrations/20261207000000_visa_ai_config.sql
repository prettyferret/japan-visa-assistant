begin;

create table public.visa_ai_config_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.visa_ai_config_admins enable row level security;
revoke all on public.visa_ai_config_admins from public, anon, authenticated;
grant select on public.visa_ai_config_admins to authenticated;
create policy read_own_admin_membership on public.visa_ai_config_admins
  for select to authenticated using (user_id = (select auth.uid()));

create table public.visa_ai_config (
  id integer primary key check (id = 1),
  model_id text not null check (char_length(model_id) between 1 and 200),
  intent_prompt text not null default '' check (char_length(intent_prompt) <= 4000),
  extraction_prompt text not null default '' check (char_length(extraction_prompt) <= 4000)
);
insert into public.visa_ai_config (id, model_id) values (1, 'Qwen2.5-3B-Instruct-q4f16_1-MLC');
alter table public.visa_ai_config enable row level security;
revoke all on public.visa_ai_config from public, anon, authenticated;
grant select on public.visa_ai_config to anon, authenticated;
grant update (model_id, intent_prompt, extraction_prompt) on public.visa_ai_config to authenticated;
create policy public_config_read on public.visa_ai_config
  for select to anon, authenticated using (true);
create policy admin_config_update on public.visa_ai_config
  for update to authenticated
  using (exists (select 1 from public.visa_ai_config_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.visa_ai_config_admins where user_id = (select auth.uid())));

commit;
