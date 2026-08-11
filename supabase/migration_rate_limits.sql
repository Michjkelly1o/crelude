-- ─────────────────────────────────────────────────────────────────────────────
-- Cross-instance rate limiter (fixed-window counter).
--
-- WHY: the in-memory limiters in lib/ip-rate-limit.ts + lib/secondary-llm-quota.ts
-- count per Vercel FUNCTION INSTANCE, so a user could exceed a limit by spreading
-- requests across instances. This moves the counter into Postgres — the ONE
-- shared source of truth every instance talks to — so the limit holds globally.
-- (No new service: this reuses the Supabase you already run.)
--
-- Run this once in the Supabase SQL editor (or psql) against your project.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.rate_limits (
  key          text        primary key,
  window_start timestamptz not null default now(),
  count        integer     not null default 0
);

-- Server-only table: no anon/authenticated access. The service role (used by
-- the server) bypasses RLS, so enabling it with no policies locks it down.
alter table public.rate_limits enable row level security;

-- Atomically consume one token for `p_key` within a `p_window_seconds` fixed
-- window, resetting the window when it expires. The `FOR UPDATE` row lock makes
-- it race-safe across concurrent serverless instances.
--
-- Returns: allowed (did this request fit under the limit), remaining (tokens
-- left in the window), reset_at (when the window rolls over).
create or replace function public.consume_rate_limit(
  p_key            text,
  p_limit          integer,
  p_window_seconds integer
)
returns table(allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
as $$
declare
  v_now          timestamptz := now();
  v_window_start timestamptz;
  v_count        integer;
begin
  -- Ensure a row exists, then lock it.
  insert into public.rate_limits(key, window_start, count)
  values (p_key, v_now, 0)
  on conflict (key) do nothing;

  select rl.window_start, rl.count
    into v_window_start, v_count
    from public.rate_limits rl
    where rl.key = p_key
    for update;

  -- Roll the window over if it has expired.
  if v_now - v_window_start >= make_interval(secs => p_window_seconds) then
    v_window_start := v_now;
    v_count := 0;
  end if;

  -- Over the limit → block (don't increment).
  if v_count >= p_limit then
    update public.rate_limits
      set window_start = v_window_start, count = v_count
      where key = p_key;
    return query
      select false, 0, v_window_start + make_interval(secs => p_window_seconds);
    return;
  end if;

  -- Under the limit → consume one token.
  v_count := v_count + 1;
  update public.rate_limits
    set window_start = v_window_start, count = v_count
    where key = p_key;
  return query
    select true, greatest(0, p_limit - v_count),
           v_window_start + make_interval(secs => p_window_seconds);
end;
$$;
