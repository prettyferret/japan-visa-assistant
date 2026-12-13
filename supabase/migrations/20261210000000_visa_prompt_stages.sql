begin;
alter table public.visa_ai_config add column stage_prompts jsonb not null default '{}'::jsonb
  check (jsonb_typeof(stage_prompts) = 'object'
    and (stage_prompts - array['intent','extract','passportNames','tripDates','tripDuration','cityExtraction','cityValidation']) = '{}'::jsonb
    and not jsonb_path_exists(stage_prompts, '$.* ? (@.type() != "string")')
    and octet_length(stage_prompts::text) <= 180000);
grant update (stage_prompts) on public.visa_ai_config to authenticated;
commit;
