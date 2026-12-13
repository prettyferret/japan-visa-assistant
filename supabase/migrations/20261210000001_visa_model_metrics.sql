begin;
create table public.visa_model_metrics (
  model_id text primary key,
  weights_bytes bigint check (weights_bytes > 0),
  parameters_billions numeric check (parameters_billions > 0),
  mmlu_pro_score numeric check (mmlu_pro_score between 0 and 100),
  weights_source text,
  parameters_source text,
  benchmark_source text,
  check ((weights_bytes is null) = (weights_source is null)),
  check ((parameters_billions is null) = (parameters_source is null)),
  check ((mmlu_pro_score is null) = (benchmark_source is null))
);
alter table public.visa_model_metrics enable row level security;
revoke all on public.visa_model_metrics from public, anon, authenticated;
grant select on public.visa_model_metrics to authenticated;
create policy admin_model_metrics_read on public.visa_model_metrics for select to authenticated
  using (exists (select 1 from public.visa_ai_config_admins where user_id = (select auth.uid())));

insert into public.visa_model_metrics values
  ('Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 868547584, 1.54, 32.4,
   'https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC/tree/9bd564b064631febf14deadcac492efb761d60c3',
   'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct',
   'https://qwenlm.github.io/blog/qwen2.5-llm/#qwen25-05b15b-instruct-performance'),
  ('Qwen2.5-3B-Instruct-q4f16_1-MLC', 1736187904, 3.09, 43.7,
   'https://huggingface.co/mlc-ai/Qwen2.5-3B-Instruct-q4f16_1-MLC/tree/7690aaaa46df36b1be0fe93b9c9abac0497eff6c',
   'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct',
   'https://qwenlm.github.io/blog/qwen2.5-llm/#qwen25-3b-instruct-performance');
commit;
