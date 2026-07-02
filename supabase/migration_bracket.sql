-- ============================================
-- Migración: cuadro automático desde octavos
-- Para bases de datos creadas con el schema.sql original.
-- Idempotente: se puede ejecutar varias veces sin problema.
-- ============================================

alter table public.quiniela_matches add column if not exists slot text unique;
alter table public.quiniela_predictions add column if not exists home_team text;
alter table public.quiniela_predictions add column if not exists away_team text;

-- Asigna posiciones O1..O8 a los octavos ya existentes (orden cronológico)
update public.quiniela_matches set slot = 'O1' where slot is null and round = 'octavos' and home_team = 'Canadá';
update public.quiniela_matches set slot = 'O2' where slot is null and round = 'octavos' and home_team = 'Paraguay';
update public.quiniela_matches set slot = 'O3' where slot is null and round = 'octavos' and home_team = 'Brasil';
update public.quiniela_matches set slot = 'O4' where slot is null and round = 'octavos' and home_team = 'México';
update public.quiniela_matches set slot = 'O5' where slot is null and round = 'octavos' and home_team = 'España/Austria';
update public.quiniela_matches set slot = 'O6' where slot is null and round = 'octavos' and home_team = 'Bélgica';
update public.quiniela_matches set slot = 'O7' where slot is null and round = 'octavos' and home_team = 'Suiza/Argelia';
update public.quiniela_matches set slot = 'O8' where slot is null and round = 'octavos' and home_team = 'Australia/Egipto';

-- Crea los cruces del cuadro (cuartos → final) con placeholders
insert into public.quiniela_matches (round, slot, home_team, away_team, kickoff) values
('cuartos', 'C1', 'Ganador O1', 'Ganador O2', '2026-07-09T20:00:00Z'),
('cuartos', 'C2', 'Ganador O3', 'Ganador O4', '2026-07-10T20:00:00Z'),
('cuartos', 'C3', 'Ganador O5', 'Ganador O6', '2026-07-11T16:00:00Z'),
('cuartos', 'C4', 'Ganador O7', 'Ganador O8', '2026-07-11T20:00:00Z'),
('semifinal', 'S1', 'Ganador C1', 'Ganador C2', '2026-07-14T20:00:00Z'),
('semifinal', 'S2', 'Ganador C3', 'Ganador C4', '2026-07-15T20:00:00Z'),
('tercer_puesto', 'TP', 'Perdedor S1', 'Perdedor S2', '2026-07-18T17:00:00Z'),
('final', 'F', 'Ganador S1', 'Ganador S2', '2026-07-19T19:00:00Z')
on conflict (slot) do nothing;
