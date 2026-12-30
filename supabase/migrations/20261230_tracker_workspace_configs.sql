-- DRAFT FOR REVIEW ONLY — DO NOT AUTO-EXECUTE WITHOUT EXPLICIT APPROVAL.
-- Lexi Tracker P3 Stage 3.1b: Cloud-synced workspace configuration table.
--
-- Design goals:
--   1. All tiers (free / pro / max) sync their workspaceConfig across devices.
--   2. No version history table (keeps database storage lean and predictable).
--   3. Clients cannot self-upgrade `tier`: INSERT enforces 'free' and UPDATE
--      preserves the existing server-managed `tier` value.
--   4. RLS uses `(select auth.uid()) = user_id` (cached per statement).
--   5. Payload size is capped at 16 KB to prevent abuse.

create table if not exists public.tracker_workspace_configs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'pro', 'max')),
  schema_version integer not null default 1 check (schema_version = 1),
  config_json jsonb not null default '{}'::jsonb check (
    jsonb_typeof(config_json) = 'object'
    and pg_column_size(config_json) <= 16384
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tracker_workspace_configs enable row level security;

-- Revoke broad defaults and grant only what authenticated clients need.
-- Note: DELETE is intentionally omitted (auth.users deletion cascades).
revoke all on table public.tracker_workspace_configs from public, anon;
grant select, insert, update on table public.tracker_workspace_configs to authenticated;

drop policy if exists tracker_workspace_configs_select_own on public.tracker_workspace_configs;
create policy tracker_workspace_configs_select_own
  on public.tracker_workspace_configs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists tracker_workspace_configs_insert_own on public.tracker_workspace_configs;
create policy tracker_workspace_configs_insert_own
  on public.tracker_workspace_configs
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and tier = 'free'
  );

drop policy if exists tracker_workspace_configs_update_own on public.tracker_workspace_configs;
create policy tracker_workspace_configs_update_own
  on public.tracker_workspace_configs
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and tier = (
      select existing.tier
      from public.tracker_workspace_configs as existing
      where existing.user_id = (select auth.uid())
    )
  );

-- Trigger to keep `updated_at` monotonic on writes.
create or replace function public.set_tracker_workspace_configs_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.set_tracker_workspace_configs_updated_at() from public, anon, authenticated;

drop trigger if exists trg_tracker_workspace_configs_updated_at on public.tracker_workspace_configs;
create trigger trg_tracker_workspace_configs_updated_at
  before update on public.tracker_workspace_configs
  for each row
  execute function public.set_tracker_workspace_configs_updated_at();
