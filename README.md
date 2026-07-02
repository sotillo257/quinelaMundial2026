# ⚽ Quiniela Mundial 2026

Quiniela entre amigos desde los octavos de final. **5€ por participante al bote** — 🥇 80% para el 1º, 🥈 20% para el 2º.

💸 Pago por Bizum al **605701277** (Yaina).

## Puntuación
| Acierto | Puntos |
|---|---|
| Resultado exacto (90' + prórroga) | **5** |
| Acertar quién pasa | **3** |

- Si pronosticas empate, eliges quién pasa en los penales.
- Los pronósticos se cierran al pitido inicial y los de los demás se ocultan hasta entonces.
- Desempate: más resultados exactos; si persiste, se reparte el premio.

## Stack
- React 18 + Vite + Tailwind CSS 4
- Supabase (PostgREST directo, sin SDK) — tablas `quiniela_*`
- Deploy pensado para Vercel

## Desarrollo
```bash
npm install
npm run dev
```

## Configuración
En `src/App.jsx` (parte superior):
- `SUPABASE_URL` y `SUPABASE_ANON_KEY` — proyecto Supabase
- `ADMIN_PIN` — PIN del panel de administración (¡cámbialo!)
- `ENTRY_FEE` y `SPLIT` — cuota y reparto de premios

El esquema SQL está en [`supabase/schema.sql`](supabase/schema.sql).

## Panel Admin
Pestaña **Admin** → editar cruces pendientes, añadir cuartos/semis/final, meter resultados (recalcula puntos al instante) y controlar quién ha pagado.
