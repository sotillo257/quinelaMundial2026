-- ============================================
-- QUINIELA MUNDIAL 2026 · Esquema Supabase
-- Ejecutar en SQL Editor del proyecto nuevo
-- ============================================

create table public.quiniela_participants (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  pin text not null,
  paid boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.quiniela_matches (
  id uuid primary key default gen_random_uuid(),
  round text not null check (round in ('octavos','cuartos','semifinal','tercer_puesto','final')),
  home_team text not null,
  away_team text not null,
  kickoff timestamptz not null,
  home_score int,
  away_score int,
  advances text check (advances in ('home','away')),
  status text not null default 'scheduled' check (status in ('scheduled','finished')),
  created_at timestamptz not null default now()
);

create table public.quiniela_predictions (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.quiniela_participants(id) on delete cascade,
  match_id uuid not null references public.quiniela_matches(id) on delete cascade,
  home_score int not null check (home_score >= 0),
  away_score int not null check (away_score >= 0),
  advances text check (advances in ('home','away')),
  updated_at timestamptz not null default now(),
  unique (participant_id, match_id)
);

-- RLS: pool entre amigos → políticas permisivas para anon.
-- (La "seguridad" real es el PIN validado en cliente; suficiente para este uso.)
alter table public.quiniela_participants enable row level security;
alter table public.quiniela_matches enable row level security;
alter table public.quiniela_predictions enable row level security;

create policy "anon all quiniela participants" on public.quiniela_participants for all using (true) with check (true);
create policy "anon all quiniela matches" on public.quiniela_matches for all using (true) with check (true);
create policy "anon all quiniela predictions" on public.quiniela_predictions for all using (true) with check (true);

-- ============================================
-- Seed: octavos de final (horarios en UTC, aprox — edítalos desde el panel Admin)
-- 5 cruces confirmados + 3 por definir
-- ============================================
insert into public.quiniela_matches (round, home_team, away_team, kickoff) values
('octavos', 'Paraguay', 'Francia', '2026-07-04T20:00:00Z'),
('octavos', 'Canadá', 'Marruecos', '2026-07-04T16:00:00Z'),
('octavos', 'Brasil', 'Noruega', '2026-07-05T19:00:00Z'),
('octavos', 'México', 'Inglaterra', '2026-07-05T23:00:00Z'),
('octavos', 'Bélgica', 'Estados Unidos', '2026-07-06T20:00:00Z'),
('octavos', 'España/Austria', 'Portugal/Croacia', '2026-07-06T16:00:00Z'),
('octavos', 'Suiza/Argelia', 'Colombia/Ghana', '2026-07-07T19:00:00Z'),
('octavos', 'Australia/Egipto', 'Argentina/Cabo Verde', '2026-07-07T22:00:00Z');
