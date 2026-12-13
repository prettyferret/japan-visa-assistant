# 052 — Локальный Supabase в Docker

Согласовано: Supabase CLI поднимает локальные Postgres, Auth, REST и Studio; Vite и WebLLM остаются на хосте. Используются общие миграции из `supabase/migrations`. HTTP loopback и локальный клиентский ключ доступны только в dev-сборке; hosted URL/ключ проверяются как раньше. Локальный Auth-пользователь и запись прав настраиваются в Studio, без ручного SQL. Hosted окружения и CI не меняются.
