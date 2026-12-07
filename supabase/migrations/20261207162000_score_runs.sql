create table if not exists public.score_runs (
  id uuid primary key,
  token_hash text not null,
  player_id uuid not null,
  pilot_name text not null check (char_length(pilot_name) between 1 and 14),
  difficulty text not null check (difficulty in ('cadet', 'standard', 'nightmare')),
  score bigint not null default 0 check (score >= 0),
  kills integer not null default 0 check (kills >= 0),
  level integer not null default 1 check (level between 1 and 10000),
  time_seconds double precision not null default 0 check (time_seconds >= 0),
  wave integer not null default 0 check (wave between 0 and 100000),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists score_runs_leaderboard_idx
  on public.score_runs (difficulty, score desc, wave desc, updated_at asc);
create index if not exists score_runs_player_idx
  on public.score_runs (player_id, updated_at desc);

create table if not exists public.score_api_requests (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  action text not null check (action in ('start', 'checkpoint', 'leaderboard')),
  created_at timestamptz not null default now()
);
create index if not exists score_api_requests_window_idx
  on public.score_api_requests (ip_hash, created_at desc);

alter table public.score_runs enable row level security;
alter table public.score_api_requests enable row level security;
revoke all on public.score_runs from anon, authenticated;
revoke all on public.score_api_requests from anon, authenticated;
