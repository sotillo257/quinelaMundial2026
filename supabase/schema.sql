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
  -- posición en el cuadro: O1..O8 (octavos), C1..C4 (cuartos), S1..S2, TP, F
  slot text unique,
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
  -- en rondas del cuadro (cuartos en adelante) guarda el cruce personal del participante
  home_team text,
  away_team text,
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
-- Seed: cuadro completo desde octavos (horarios en UTC, aprox — edítalos desde el panel Admin)
-- Octavos O1..O8 en orden cronológico; el resto se rellena solo:
-- C1 = ganador O1 vs ganador O2 … · S1 = ganador C1 vs C2 · TP = perdedores de semis · F = final
-- ============================================
insert into public.quiniela_matches (round, slot, home_team, away_team, kickoff) values
('octavos', 'O1', 'Canadá', 'Marruecos', '2026-07-04T16:00:00Z'),
('octavos', 'O2', 'Paraguay', 'Francia', '2026-07-04T20:00:00Z'),
('octavos', 'O3', 'Brasil', 'Noruega', '2026-07-05T19:00:00Z'),
('octavos', 'O4', 'México', 'Inglaterra', '2026-07-05T23:00:00Z'),
('octavos', 'O5', 'España/Austria', 'Portugal/Croacia', '2026-07-06T16:00:00Z'),
('octavos', 'O6', 'Bélgica', 'Estados Unidos', '2026-07-06T20:00:00Z'),
('octavos', 'O7', 'Suiza/Argelia', 'Colombia/Ghana', '2026-07-07T19:00:00Z'),
('octavos', 'O8', 'Australia/Egipto', 'Argentina/Cabo Verde', '2026-07-07T22:00:00Z'),
('cuartos', 'C1', 'Ganador O1', 'Ganador O2', '2026-07-09T20:00:00Z'),
('cuartos', 'C2', 'Ganador O3', 'Ganador O4', '2026-07-10T20:00:00Z'),
('cuartos', 'C3', 'Ganador O5', 'Ganador O6', '2026-07-11T16:00:00Z'),
('cuartos', 'C4', 'Ganador O7', 'Ganador O8', '2026-07-11T20:00:00Z'),
('semifinal', 'S1', 'Ganador C1', 'Ganador C2', '2026-07-14T20:00:00Z'),
('semifinal', 'S2', 'Ganador C3', 'Ganador C4', '2026-07-15T20:00:00Z'),
('tercer_puesto', 'TP', 'Perdedor S1', 'Perdedor S2', '2026-07-18T17:00:00Z'),
('final', 'F', 'Ganador S1', 'Ganador S2', '2026-07-19T19:00:00Z');
