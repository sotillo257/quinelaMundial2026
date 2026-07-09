import { useState, useEffect, useMemo, useCallback } from "react";

/* ================================================================
   QUINIELA MUNDIAL 2026 · Octavos de final en adelante
   ----------------------------------------------------------------
   CONFIGURACIÓN — rellena estos 2 valores con tu proyecto Supabase.
   Si los dejas vacíos, la app funciona en MODO DEMO (en memoria).
   ================================================================ */
const SUPABASE_URL = "https://odsodejlnhqdkyxzpulo.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_qrGPa8BXRcefAMJfLmVsqw_UEaA2gk6";
const ADMIN_PIN = "2026"; // cámbialo antes de compartir
const ENTRY_FEE = 5; // € por participante
const SPLIT = { first: 0.8, second: 0.2 };
const BIZUM_NAME = "Yaina";
const BIZUM_PHONE = "605701277";

/* ---------------- utilidades ---------------- */
const FLAGS = {
  Paraguay: "🇵🇾", Francia: "🇫🇷", Canadá: "🇨🇦", Marruecos: "🇲🇦",
  Brasil: "🇧🇷", Noruega: "🇳🇴", México: "🇲🇽", Inglaterra: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  Bélgica: "🇧🇪", "Estados Unidos": "🇺🇸", España: "🇪🇸", Austria: "🇦🇹",
  Portugal: "🇵🇹", Croacia: "🇭🇷", Suiza: "🇨🇭", Argelia: "🇩🇿",
  Colombia: "🇨🇴", Ghana: "🇬🇭", Australia: "🇦🇺", Egipto: "🇪🇬",
  Argentina: "🇦🇷", "Cabo Verde": "🇨🇻", Alemania: "🇩🇪", Japón: "🇯🇵",
  "Países Bajos": "🇳🇱", Uruguay: "🇺🇾", Italia: "🇮🇹", Senegal: "🇸🇳",
};
const flag = (team) => {
  if (!team) return "🏳️";
  if (/^(Ganador|Perdedor)\s/.test(team)) return "❓";
  if (team.includes("/")) return team.split("/").map((t) => FLAGS[t.trim()] || "").join("");
  return FLAGS[team.trim()] || "⚽";
};
const ROUNDS = [
  ["octavos", "Octavos de final"],
  ["cuartos", "Cuartos de final"],
  ["semifinal", "Semifinales"],
  ["tercer_puesto", "Tercer puesto"],
  ["final", "Final"],
];
const roundLabel = (r) => (ROUNDS.find(([k]) => k === r) || [r, r])[1];
const fmtDate = (iso) =>
  new Date(iso).toLocaleString("es-ES", {
    weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid",
  }) + " (Madrid)";
const isLocked = (m) => Date.now() >= new Date(m.kickoff).getTime();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

/* ---------------- estructura del cuadro ----------------
   Cada cruce a partir de cuartos se alimenta del ganador (W)
   o perdedor (L) de otro slot. Los octavos son O1..O8 en
   orden cronológico de kickoff.                            */
const BRACKET = {
  C1: { round: "cuartos", home: ["W", "O1"], away: ["W", "O2"] },
  C2: { round: "cuartos", home: ["W", "O3"], away: ["W", "O4"] },
  C3: { round: "cuartos", home: ["W", "O5"], away: ["W", "O6"] },
  C4: { round: "cuartos", home: ["W", "O7"], away: ["W", "O8"] },
  S1: { round: "semifinal", home: ["W", "C1"], away: ["W", "C2"] },
  S2: { round: "semifinal", home: ["W", "C3"], away: ["W", "C4"] },
  TP: { round: "tercer_puesto", home: ["L", "S1"], away: ["L", "S2"] },
  F: { round: "final", home: ["W", "S1"], away: ["W", "S2"] },
};
const SLOT_ORDER = ["C1", "C2", "C3", "C4", "S1", "S2", "TP", "F"];
const placeholderFor = ([type, slot]) => `${type === "W" ? "Ganador" : "Perdedor"} ${slot}`;
const isPlaceholder = (t) => /^(Ganador|Perdedor)\s[A-Z]+\d*$/.test(t || "");

const matchWinner = (m) => {
  if (!m || m.status !== "finished" || m.home_score == null) return null;
  if (m.home_score > m.away_score) return m.home_team;
  if (m.away_score > m.home_score) return m.away_team;
  return m.advances === "home" ? m.home_team : m.advances === "away" ? m.away_team : null;
};
const matchLoser = (m) => {
  const w = matchWinner(m);
  return w ? (w === m.home_team ? m.away_team : m.home_team) : null;
};
const predWinner = (pr, home, away) => {
  if (!pr || pr.home_score == null || pr.away_score == null) return null;
  if (pr.home_score > pr.away_score) return home;
  if (pr.away_score > pr.home_score) return away;
  return pr.advances === "home" ? home : pr.advances === "away" ? away : null;
};

/* Cuadro personal: a partir de los pronósticos de un participante
   deduce quién juega cada cruce de su quiniela.               */
function buildMyBracket(userId, data) {
  const bySlot = Object.fromEntries(data.matches.filter((m) => m.slot).map((m) => [m.slot, m]));
  const myPred = (matchId) =>
    data.predictions.find((x) => x.participant_id === userId && x.match_id === matchId);
  const res = {};
  for (const m of data.matches.filter((x) => x.round === "octavos" && x.slot)) {
    const winner = predWinner(myPred(m.id), m.home_team, m.away_team);
    res[m.slot] = {
      home: m.home_team, away: m.away_team, winner,
      loser: winner ? (winner === m.home_team ? m.away_team : m.home_team) : null,
    };
  }
  for (const slot of SLOT_ORDER) {
    const def = BRACKET[slot];
    const m = bySlot[slot];
    if (!m) continue;
    const src = ([type, ref]) => (res[ref] ? (type === "W" ? res[ref].winner : res[ref].loser) : null);
    const derivedHome = src(def.home);
    const derivedAway = src(def.away);
    const pr = myPred(m.id);
    // los equipos guardados en el pronóstico mandan: el participante puede
    // editarlos a mano; si no hay pronóstico, se deducen de sus picks previos
    const home = pr?.home_team || derivedHome;
    const away = pr?.away_team || derivedAway;
    const stale = !!(pr && pr.home_team && derivedHome && derivedAway &&
      (pr.home_team !== derivedHome || pr.away_team !== derivedAway));
    const winner = pr && home && away ? predWinner(pr, home, away) : null;
    res[slot] = {
      home, away, winner, stale,
      loser: winner ? (winner === home ? away : home) : null,
    };
  }
  return res;
}

/* ---------------- puntuación ----------------
   5 pts → resultado exacto (y clasificado correcto si hubo empate)
   3 pts → aciertas quién pasa (o el marcador exacto fallando penales)
   0 pts → el resto                                            */
function pointsFor(pred, m) {
  if (!m || m.status !== "finished" || m.home_score == null) return null;
  // Rondas del cuadro (cuartos en adelante): el pronóstico guarda los
  // equipos que el participante puso en SU cruce; se compara contra el real.
  if (pred.home_team && pred.away_team && m.round !== "octavos") {
    const realW = matchWinner(m);
    const predW = predWinner(pred, pred.home_team, pred.away_team);
    const advOk = !!(realW && predW && realW === predW);
    const exact =
      (pred.home_team === m.home_team && pred.away_team === m.away_team &&
        pred.home_score === m.home_score && pred.away_score === m.away_score) ||
      (pred.home_team === m.away_team && pred.away_team === m.home_team &&
        pred.home_score === m.away_score && pred.away_score === m.home_score);
    if (exact && advOk) return 5;
    if (exact || advOk) return 3;
    return 0;
  }
  const exact = pred.home_score === m.home_score && pred.away_score === m.away_score;
  const realAdv = m.home_score > m.away_score ? "home" : m.away_score > m.home_score ? "away" : m.advances;
  const predAdv = pred.home_score > pred.away_score ? "home" : pred.away_score > pred.home_score ? "away" : pred.advances;
  const advOk = realAdv && predAdv && realAdv === predAdv;
  if (exact && advOk) return 5;
  if (exact || advOk) return 3;
  return 0;
}

/* ---------------- capa de datos ---------------- */
const seedMatches = [
  ["O1", "Canadá", "Marruecos", "2026-07-04T16:00:00Z"],
  ["O2", "Paraguay", "Francia", "2026-07-04T20:00:00Z"],
  ["O3", "Brasil", "Noruega", "2026-07-05T19:00:00Z"],
  ["O4", "México", "Inglaterra", "2026-07-05T23:00:00Z"],
  ["O5", "España/Austria", "Portugal/Croacia", "2026-07-06T16:00:00Z"],
  ["O6", "Bélgica", "Estados Unidos", "2026-07-06T20:00:00Z"],
  ["O7", "Suiza/Argelia", "Colombia/Ghana", "2026-07-07T19:00:00Z"],
  ["O8", "Australia/Egipto", "Argentina/Cabo Verde", "2026-07-07T22:00:00Z"],
].map(([s, h, a, k]) => ({
  id: uid(), round: "octavos", slot: s, home_team: h, away_team: a,
  kickoff: k, home_score: null, away_score: null, advances: null, status: "scheduled",
}));

const BRACKET_KICKOFFS = {
  C1: "2026-07-09T20:00:00Z", C2: "2026-07-10T20:00:00Z",
  C3: "2026-07-11T16:00:00Z", C4: "2026-07-11T20:00:00Z",
  S1: "2026-07-14T20:00:00Z", S2: "2026-07-15T20:00:00Z",
  TP: "2026-07-18T17:00:00Z", F: "2026-07-19T19:00:00Z",
};
const seedBracket = SLOT_ORDER.map((slot) => ({
  id: uid(), round: BRACKET[slot].round, slot,
  home_team: placeholderFor(BRACKET[slot].home), away_team: placeholderFor(BRACKET[slot].away),
  kickoff: BRACKET_KICKOFFS[slot], home_score: null, away_score: null, advances: null, status: "scheduled",
}));

function makeDemoApi() {
  const db = { participants: [], matches: [...seedMatches, ...seedBracket], predictions: [] };
  const d1 = { id: uid(), name: "Jesús", pin: "1111", paid: true };
  const d2 = { id: uid(), name: "Adriana", pin: "2222", paid: true };
  const d3 = { id: uid(), name: "Carlos", pin: "3333", paid: false };
  db.participants.push(d1, d2, d3);
  db.predictions.push(
    { id: uid(), participant_id: d1.id, match_id: db.matches[0].id, home_score: 0, away_score: 2, advances: null },
    { id: uid(), participant_id: d2.id, match_id: db.matches[0].id, home_score: 1, away_score: 1, advances: "away" },
  );
  return {
    demo: true,
    async load() {
      return JSON.parse(JSON.stringify(db));
    },
    async addParticipant(name, pin) {
      if (db.participants.some((p) => p.name.toLowerCase() === name.toLowerCase()))
        throw new Error("Ese nombre ya existe");
      const p = { id: uid(), name, pin, paid: false };
      db.participants.push(p);
      return p;
    },
    async updateParticipant(id, fields) {
      Object.assign(db.participants.find((p) => p.id === id) || {}, fields);
    },
    async deleteParticipant(id) {
      db.participants = db.participants.filter((p) => p.id !== id);
      db.predictions = db.predictions.filter((x) => x.participant_id !== id);
    },
    async upsertPrediction(pr) {
      const ex = db.predictions.find(
        (x) => x.participant_id === pr.participant_id && x.match_id === pr.match_id
      );
      if (ex) Object.assign(ex, pr);
      else db.predictions.push({ id: uid(), ...pr });
    },
    async addMatch(m) {
      db.matches.push({ id: uid(), status: "scheduled", home_score: null, away_score: null, advances: null, ...m });
    },
    async updateMatch(id, fields) {
      Object.assign(db.matches.find((m) => m.id === id) || {}, fields);
    },
    async deleteMatch(id) {
      db.matches = db.matches.filter((m) => m.id !== id);
      db.predictions = db.predictions.filter((x) => x.match_id !== id);
    },
  };
}

function makeSupabaseApi() {
  const req = async (path, opts = {}) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...opts,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...(opts.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  };
  return {
    demo: false,
    async load() {
      const [participants, matches, predictions] = await Promise.all([
        req("quiniela_participants?select=*&order=created_at"),
        req("quiniela_matches?select=*&order=kickoff"),
        req("quiniela_predictions?select=*"),
      ]);
      return { participants, matches, predictions };
    },
    addParticipant: (name, pin) =>
      req("quiniela_participants", { method: "POST", body: JSON.stringify({ name, pin, paid: false }) }).then((r) => r[0]),
    updateParticipant: (id, fields) =>
      req(`quiniela_participants?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(fields) }),
    deleteParticipant: (id) => req(`quiniela_participants?id=eq.${id}`, { method: "DELETE" }),
    upsertPrediction: (pr) =>
      req("quiniela_predictions?on_conflict=participant_id,match_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(pr),
      }),
    addMatch: (m) => req("quiniela_matches", { method: "POST", body: JSON.stringify(m) }),
    updateMatch: (id, fields) =>
      req(`quiniela_matches?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(fields) }),
    deleteMatch: (id) => req(`quiniela_matches?id=eq.${id}`, { method: "DELETE" }),
  };
}

const api = SUPABASE_URL && SUPABASE_ANON_KEY ? makeSupabaseApi() : makeDemoApi();

/* Cuadro real: cuando terminan los partidos que alimentan un cruce,
   rellena automáticamente sus equipos con los ganadores/perdedores. */
async function propagateBracket() {
  const d = await api.load();
  const bySlot = Object.fromEntries(d.matches.filter((m) => m.slot).map((m) => [m.slot, m]));
  for (const slot of SLOT_ORDER) {
    const m = bySlot[slot];
    if (!m || m.status === "finished") continue;
    const teamFor = ([type, ref], current) => {
      const feeder = bySlot[ref];
      const real = feeder ? (type === "W" ? matchWinner(feeder) : matchLoser(feeder)) : null;
      if (real) return real;
      // sin ganador aún: vuelve al placeholder solo si el nombre actual
      // era un placeholder o venía del propio partido alimentador (reabierto)
      if (isPlaceholder(current) || !current || (feeder && (current === feeder.home_team || current === feeder.away_team)))
        return placeholderFor([type, ref]);
      return current;
    };
    const home = teamFor(BRACKET[slot].home, m.home_team);
    const away = teamFor(BRACKET[slot].away, m.away_team);
    if (home !== m.home_team || away !== m.away_team) {
      await api.updateMatch(m.id, { home_team: home, away_team: away });
      bySlot[slot] = { ...m, home_team: home, away_team: away };
    }
  }
}

/* ---------------- tokens de estilo ---------------- */
const C = {
  bg: "#081F15",
  panel: "#0E2E1F",
  panel2: "#123826",
  chalk: "rgba(237,243,236,0.14)",
  text: "#EDF3EC",
  dim: "#9DB3A4",
  gold: "#F2B32B",
  silver: "#B8C8BE",
  red: "#E5484D",
  green: "#35D07F",
};
const display = { fontFamily: "'Anton', sans-serif", letterSpacing: "0.02em" };
const cond = { fontFamily: "'Barlow Condensed', sans-serif" };
const body = { fontFamily: "'Barlow', sans-serif" };

/* ================================================================ */
export default function QuinielaMundial() {
  const [data, setData] = useState({ participants: [], matches: [], predictions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("partidos");
  const [user, setUser] = useState(null); // {id, name}
  const [toast, setToast] = useState("");

  const reload = useCallback(async () => {
    try {
      setError("");
      const d = await api.load();
      setData(d);
    } catch (e) {
      setError(String(e.message || e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  const pot = data.participants.length * ENTRY_FEE;
  const paidCount = data.participants.filter((p) => p.paid).length;

  const board = useMemo(() => {
    const byId = Object.fromEntries(data.matches.map((m) => [m.id, m]));
    return data.participants
      .map((p) => {
        let pts = 0, exact = 0, winners = 0;
        for (const pr of data.predictions.filter((x) => x.participant_id === p.id)) {
          const got = pointsFor(pr, byId[pr.match_id]);
          if (got === 5) { pts += 5; exact++; }
          else if (got === 3) { pts += 3; winners++; }
        }
        return { ...p, pts, exact, winners };
      })
      .sort((a, b) => b.pts - a.pts || b.exact - a.exact || a.name.localeCompare(b.name));
  }, [data]);

  return (
    <div style={{ ...body, background: C.bg, color: C.text, minHeight: "100vh" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&display=swap');
        input, select, button { font-family: 'Barlow', sans-serif; }
        input:focus, select:focus, button:focus-visible { outline: 2px solid ${C.gold}; outline-offset: 1px; }
        input[type=number]::-webkit-inner-spin-button { opacity: 1; }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
      `}</style>

      {/* ---------- cabecera con círculo central ---------- */}
      <header className="relative overflow-hidden" style={{ borderBottom: `2px solid ${C.chalk}` }}>
        <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
          <circle cx="50%" cy="120%" r="180" fill="none" stroke={C.chalk} strokeWidth="2" />
          <line x1="0" y1="99%" x2="100%" y2="99%" stroke={C.chalk} strokeWidth="2" />
        </svg>
        <div className="relative max-w-4xl mx-auto px-4 pt-6 pb-5 text-center">
          <div style={{ ...cond, color: C.gold, fontWeight: 600, letterSpacing: "0.25em" }} className="text-sm uppercase">
            Mundial 2026 · desde octavos
          </div>
          <h1 style={{ ...display, fontSize: "clamp(2.4rem,7vw,4rem)", lineHeight: 1 }}>QUINIELA</h1>

          {/* marcador del bote */}
          <div className="inline-flex items-end gap-4 mt-3 px-5 py-3 rounded-xl"
               style={{ background: "#05130C", border: `1px solid ${C.chalk}` }}>
            <div>
              <div style={{ ...cond, color: C.dim, letterSpacing: "0.15em" }} className="text-xs uppercase">El bote</div>
              <div style={{ ...display, color: C.gold, fontSize: "2.2rem", lineHeight: 1 }}>
                {pot}<span className="text-xl">€</span>
              </div>
            </div>
            <div className="text-left pb-1" style={cond}>
              <div style={{ color: C.gold }} className="text-sm font-semibold">🥇 1º · {Math.round(pot * SPLIT.first)}€</div>
              <div style={{ color: C.silver }} className="text-sm font-semibold">🥈 2º · {Math.round(pot * SPLIT.second)}€</div>
            </div>
          </div>
          <div className="mt-2 text-xs" style={{ color: C.dim }}>
            {data.participants.length} participantes · {ENTRY_FEE}€ cada uno · {paidCount} pagados
          </div>
          <div className="mt-1 text-xs font-semibold" style={{ color: C.gold }}>
            💸 Bizum al {BIZUM_PHONE} ({BIZUM_NAME})
          </div>
        </div>
      </header>

      {api.demo && (
        <div className="text-center text-xs py-2 px-4" style={{ background: "#3A2E08", color: C.gold }}>
          Modo demo: los datos no se guardan. Configura SUPABASE_URL y SUPABASE_ANON_KEY al inicio del código.
        </div>
      )}
      {error && (
        <div className="text-center text-xs py-2 px-4" style={{ background: "#3A0F12", color: "#F5A3A6" }}>
          {error} <button className="underline ml-2" onClick={reload}>Reintentar</button>
        </div>
      )}

      {/* ---------- barra de usuario + pestañas ---------- */}
      <div className="max-w-4xl mx-auto px-4">
        <UserBar user={user} setUser={setUser} participants={data.participants} onRegister={async (name, pin) => {
          const p = await api.addParticipant(name, pin);
          await reload();
          setUser({ id: p.id, name: p.name });
          notify(`¡Dentro, ${p.name}! Recuerda pasar tus ${ENTRY_FEE}€ al bote por Bizum al ${BIZUM_PHONE} (${BIZUM_NAME}).`);
        }} notify={notify} />

        <nav className="flex gap-1 mt-4" role="tablist" style={{ borderBottom: `2px solid ${C.chalk}` }}>
          {[["partidos", "Partidos"], ["clasificacion", "Clasificación"], ["admin", "Admin"]].map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className="px-4 py-2 rounded-t-lg text-sm font-semibold uppercase"
              style={{
                ...cond, letterSpacing: "0.1em",
                background: tab === k ? C.panel2 : "transparent",
                color: tab === k ? C.gold : C.dim,
                borderBottom: tab === k ? `2px solid ${C.gold}` : "2px solid transparent",
                marginBottom: "-2px",
              }}>
              {label}
            </button>
          ))}
        </nav>

        <main className="py-5 pb-16">
          {loading ? (
            <p style={{ color: C.dim }}>Cargando…</p>
          ) : tab === "partidos" ? (
            <Matches data={data} user={user} reload={reload} notify={notify} />
          ) : tab === "clasificacion" ? (
            <Leaderboard board={board} pot={pot} />
          ) : (
            <Admin data={data} reload={reload} notify={notify} />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg text-sm font-semibold z-50"
             style={{ background: C.green, color: "#05130C" }}>
          {toast}
        </div>
      )}
    </div>
  );
}

/* ---------------- barra de usuario ---------------- */
function UserBar({ user, setUser, participants, onRegister, notify }) {
  const [mode, setMode] = useState(null); // 'login' | 'register'
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [sel, setSel] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => { setMode(null); setName(""); setPin(""); setSel(""); };

  if (user)
    return (
      <div className="flex items-center justify-between mt-4 px-4 py-2 rounded-lg"
           style={{ background: C.panel, border: `1px solid ${C.chalk}` }}>
        <span className="text-sm">Juegas como <strong style={{ color: C.gold }}>{user.name}</strong></span>
        <button className="text-xs underline" style={{ color: C.dim }} onClick={() => setUser(null)}>Salir</button>
      </div>
    );

  return (
    <div className="mt-4 p-4 rounded-lg" style={{ background: C.panel, border: `1px solid ${C.chalk}` }}>
      {!mode ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm" style={{ color: C.dim }}>Identifícate para hacer tus pronósticos:</span>
          <button onClick={() => setMode("login")} className="px-3 py-1.5 rounded-md text-sm font-semibold"
                  style={{ background: C.panel2, border: `1px solid ${C.chalk}` }}>Ya participo</button>
          <button onClick={() => setMode("register")} className="px-3 py-1.5 rounded-md text-sm font-bold"
                  style={{ background: C.gold, color: "#05130C" }}>Apuntarme (+{ENTRY_FEE}€ al bote)</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          {mode === "login" ? (
            <label className="text-xs" style={{ color: C.dim }}>
              Participante
              <select value={sel} onChange={(e) => setSel(e.target.value)}
                      className="block mt-1 px-2 py-1.5 rounded-md text-sm"
                      style={{ background: C.bg, color: C.text, border: `1px solid ${C.chalk}` }}>
                <option value="">Elige tu nombre…</option>
                {participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          ) : (
            <label className="text-xs" style={{ color: C.dim }}>
              Tu nombre
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20}
                     className="block mt-1 px-2 py-1.5 rounded-md text-sm w-36"
                     style={{ background: C.bg, color: C.text, border: `1px solid ${C.chalk}` }} />
            </label>
          )}
          <label className="text-xs" style={{ color: C.dim }}>
            PIN (4 dígitos)
            <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                   inputMode="numeric" className="block mt-1 px-2 py-1.5 rounded-md text-sm w-24"
                   style={{ background: C.bg, color: C.text, border: `1px solid ${C.chalk}` }} />
          </label>
          <button disabled={busy} onClick={async () => {
            try {
              setBusy(true);
              if (mode === "login") {
                const p = participants.find((x) => x.id === sel);
                if (!p) throw new Error("Elige tu nombre");
                if (p.pin !== pin) throw new Error("PIN incorrecto");
                setUser({ id: p.id, name: p.name });
              } else {
                if (name.trim().length < 2) throw new Error("Nombre demasiado corto");
                if (pin.length !== 4) throw new Error("El PIN debe tener 4 dígitos");
                await onRegister(name.trim(), pin);
              }
              close();
            } catch (e) { notify(String(e.message || e)); }
            finally { setBusy(false); }
          }} className="px-3 py-1.5 rounded-md text-sm font-bold"
             style={{ background: C.gold, color: "#05130C" }}>
            {mode === "login" ? "Entrar" : "Crear"}
          </button>
          <button onClick={close} className="text-xs underline" style={{ color: C.dim }}>Cancelar</button>
        </div>
      )}
    </div>
  );
}

/* ---------------- partidos + pronósticos ---------------- */
function Matches({ data, user, reload, notify }) {
  const rounds = ROUNDS.filter(([k]) => data.matches.some((m) => m.round === k));
  const myBracket = useMemo(
    () => (user ? buildMyBracket(user.id, data) : null),
    [user, data]
  );
  if (!data.matches.length)
    return <p style={{ color: C.dim }}>Aún no hay partidos. Añádelos desde la pestaña Admin.</p>;
  return (
    <div className="space-y-8">
      {user && (
        <p className="text-xs -mb-4" style={{ color: C.dim }}>
          Pronostica los octavos y tu cuadro se irá armando solo: tus ganadores pasan a cuartos,
          semifinales y final. Además, en esas rondas puedes editar los equipos de tu cruce
          cuando quieras, hasta el inicio de cada partido.
        </p>
      )}
      {rounds.map(([key]) => (
        <section key={key}>
          <h2 className="flex items-center gap-3 mb-3 uppercase text-lg font-bold"
              style={{ ...cond, letterSpacing: "0.15em", color: C.gold }}>
            <span className="flex-1 h-px" style={{ background: C.chalk }} />
            {roundLabel(key)}
            <span className="flex-1 h-px" style={{ background: C.chalk }} />
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {data.matches.filter((m) => m.round === key).map((m) => (
              <MatchCard key={m.id} m={m} data={data} user={user} reload={reload} notify={notify}
                         entry={m.slot ? myBracket?.[m.slot] : null} />
            ))}
          </div>
        </section>
      ))}
      <p className="text-xs" style={{ color: C.dim }}>
        Puntos: <strong style={{ color: C.text }}>5</strong> por resultado exacto ·{" "}
        <strong style={{ color: C.text }}>3</strong> por acertar quién pasa. En cuartos, semis y final
        puntúas con el equipo que tú metiste en cada cruce: si tu equipo pasa de ronda, sumas.
        Puedes cambiar los equipos y el marcador de esos cruces hasta el pitido inicial;
        los pronósticos de los demás solo se ven una vez empezado el partido.
      </p>
    </div>
  );
}

function MatchCard({ m, data, user, reload, notify, entry }) {
  const locked = isLocked(m);
  const isBracket = !!m.slot && m.round !== "octavos";
  const stale = isBracket && entry?.stale;
  const mine = user ? data.predictions.find((x) => x.participant_id === user.id && x.match_id === m.id) : null;
  // en rondas del cuadro cada uno pronostica SU cruce: por defecto sale de sus
  // picks previos, pero los equipos son editables hasta el inicio del partido
  const [th, setTh] = useState(mine?.home_team || entry?.home || "");
  const [ta, setTa] = useState(mine?.away_team || entry?.away || "");
  const myHome = isBracket ? th : m.home_team;
  const myAway = isBracket ? ta : m.away_team;
  const [h, setH] = useState(mine ? String(mine.home_score) : "");
  const [a, setA] = useState(mine ? String(mine.away_score) : "");
  const [adv, setAdv] = useState(mine?.advances || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setH(mine ? String(mine.home_score) : "");
    setA(mine ? String(mine.away_score) : "");
    setAdv(mine?.advances || "");
    setTh(mine?.home_team || entry?.home || "");
    setTa(mine?.away_team || entry?.away || "");
  }, [mine?.id, mine?.home_score, mine?.away_score, mine?.advances,
      mine?.home_team, mine?.away_team, entry?.home, entry?.away]);

  const teamOptions = useMemo(() => {
    const s = new Set();
    for (const x of data.matches)
      for (const t of [x.home_team, x.away_team]) {
        if (!t || isPlaceholder(t)) continue;
        t.split("/").forEach((p) => p.trim() && s.add(p.trim()));
      }
    return [...s].sort((x, y) => x.localeCompare(y));
  }, [data.matches]);

  const draw = h !== "" && a !== "" && Number(h) === Number(a);
  const dirty = mine
    ? Number(h) !== mine.home_score || Number(a) !== mine.away_score ||
      (draw ? adv !== (mine.advances || "") : false) ||
      (isBracket && (th !== (mine.home_team || "") || ta !== (mine.away_team || "")))
    : h !== "" && a !== "";

  const save = async () => {
    try {
      if (isBracket && (!myHome || !myAway)) throw new Error("Elige los dos equipos de tu cruce");
      if (isBracket && myHome === myAway) throw new Error("Los equipos deben ser distintos");
      if (h === "" || a === "") throw new Error("Pon los dos goles");
      if (draw && !adv) throw new Error("En empate, elige quién pasa (penales)");
      setBusy(true);
      await api.upsertPrediction({
        participant_id: user.id, match_id: m.id,
        home_score: Number(h), away_score: Number(a),
        advances: draw ? adv : null,
        ...(isBracket ? { home_team: myHome, away_team: myAway } : {}),
      });
      await reload();
      notify("Pronóstico guardado ✔");
    } catch (e) { notify(String(e.message || e)); }
    finally { setBusy(false); }
  };

  const finished = m.status === "finished";
  const others = data.predictions.filter((x) => x.match_id === m.id);
  const nameOf = (id) => data.participants.find((p) => p.id === id)?.name || "?";

  return (
    <article className="rounded-xl p-4" style={{ background: C.panel, border: `1px solid ${C.chalk}` }}>
      <div className="flex items-center justify-between text-xs mb-2" style={{ color: C.dim }}>
        <span>
          {m.slot && (
            <span className="mr-2 px-1.5 py-0.5 rounded font-bold"
                  style={{ ...cond, background: "#05130C", color: C.gold, letterSpacing: "0.08em" }}>
              {m.slot}
            </span>
          )}
          {fmtDate(m.kickoff)}
        </span>
        {finished ? (
          <span className="font-bold px-2 py-0.5 rounded" style={{ background: "#05130C", color: C.green }}>FINAL</span>
        ) : locked ? (
          <span className="font-bold px-2 py-0.5 rounded" style={{ background: "#05130C", color: C.red }}>EN JUEGO / CERRADO</span>
        ) : (
          <span className="px-2 py-0.5 rounded" style={{ background: "#05130C" }}>Abierto</span>
        )}
      </div>

      {/* marcador */}
      <div className="grid items-center gap-2" style={{ gridTemplateColumns: "1fr auto 1fr" }}>
        <TeamSide team={m.home_team} align="right" />
        <div style={{ ...display, fontSize: "1.6rem", color: finished ? C.gold : C.text }}
             className="px-3 py-1 rounded-lg text-center"
             aria-label="marcador">
          {finished ? `${m.home_score} – ${m.away_score}` : "VS"}
        </div>
        <TeamSide team={m.away_team} align="left" />
      </div>
      {finished && m.home_score === m.away_score && m.advances && (
        <div className="text-center text-xs mt-1" style={{ color: C.gold }}>
          Pasa {m.advances === "home" ? m.home_team : m.away_team} en penales
        </div>
      )}

      {/* mi pronóstico */}
      {!locked && user && (
        <div className="mt-3 pt-3 flex flex-wrap items-center gap-2" style={{ borderTop: `1px dashed ${C.chalk}` }}>
          {isBracket && (
            <div className="w-full flex flex-wrap items-center gap-2 text-xs" style={{ color: C.dim }}>
              <span>Tu cruce:</span>
              <TeamSelect value={th} onChange={setTh} options={teamOptions} label={`equipo 1 de tu ${m.slot}`} />
              <span>vs</span>
              <TeamSelect value={ta} onChange={setTa} options={teamOptions} label={`equipo 2 de tu ${m.slot}`} />
              {m.slot === "F" && entry?.winner && !dirty && (
                <span>· 🏆 Tu campeón: <strong style={{ color: C.gold }}>{entry.winner}</strong></span>
              )}
              {stale && !dirty && (
                <span style={{ color: C.gold }}>· ya no coincide con tus picks de rondas anteriores</span>
              )}
            </div>
          )}
          <span className="text-xs" style={{ color: C.dim }}>Mi pronóstico:</span>
          <ScoreInput value={h} onChange={setH} label={`goles ${myHome || "equipo 1"}`} />
          <span style={{ color: C.dim }}>–</span>
          <ScoreInput value={a} onChange={setA} label={`goles ${myAway || "equipo 2"}`} />
          {draw && (
            <select value={adv} onChange={(e) => setAdv(e.target.value)} aria-label="quién pasa en penales"
                    className="px-2 py-1 rounded-md text-xs"
                    style={{ background: C.bg, color: C.text, border: `1px solid ${C.chalk}` }}>
              <option value="">¿Quién pasa?</option>
              <option value="home">{myHome || "Equipo 1"}</option>
              <option value="away">{myAway || "Equipo 2"}</option>
            </select>
          )}
          <button onClick={save} disabled={!dirty || busy}
                  className="px-3 py-1 rounded-md text-xs font-bold ml-auto"
                  style={{ background: dirty ? C.green : C.panel2, color: dirty ? "#05130C" : C.dim }}>
            {mine ? "Actualizar" : "Guardar"}
          </button>
        </div>
      )}
      {!locked && !user && (
        <p className="mt-3 pt-3 text-xs" style={{ borderTop: `1px dashed ${C.chalk}`, color: C.dim }}>
          Identifícate arriba para pronosticar.
        </p>
      )}

      {/* pronósticos visibles tras el cierre */}
      {locked && others.length > 0 && (
        <div className="mt-3 pt-3 flex flex-wrap gap-1.5" style={{ borderTop: `1px dashed ${C.chalk}` }}>
          {others.map((pr) => {
            const got = pointsFor(pr, m);
            const color = got === 5 ? C.gold : got === 3 ? C.green : got === 0 ? C.dim : C.text;
            const withTeams = isBracket && pr.home_team && pr.away_team;
            return (
              <span key={pr.id} className="text-xs px-2 py-1 rounded-md"
                    style={{ background: "#05130C", color, border: `1px solid ${C.chalk}` }}>
                {nameOf(pr.participant_id)}{" "}
                {withTeams
                  ? `${flag(pr.home_team)} ${pr.home_score}-${pr.away_score} ${flag(pr.away_team)}`
                  : `${pr.home_score}-${pr.away_score}`}
                {pr.home_score === pr.away_score && pr.advances
                  ? withTeams
                    ? ` →${flag(pr.advances === "home" ? pr.home_team : pr.away_team)}`
                    : pr.advances === "home" ? " →🏠" : " →✈️"
                  : ""}
                {got != null && <strong> +{got}</strong>}
              </span>
            );
          })}
        </div>
      )}
    </article>
  );
}

const TeamSide = ({ team, align }) => (
  <div className={align === "right" ? "text-right" : "text-left"}>
    <div className="text-2xl leading-none">{flag(team)}</div>
    <div style={{ ...cond, fontWeight: 600 }} className="text-sm mt-1">{team}</div>
  </div>
);

const TeamSelect = ({ value, onChange, options, label }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}
          className="px-2 py-1 rounded-md text-xs font-semibold"
          style={{ background: C.bg, color: C.text, border: `1px solid ${C.chalk}` }}>
    <option value="">Elige equipo…</option>
    {value && !options.includes(value) && <option value={value}>{flag(value)} {value}</option>}
    {options.map((t) => <option key={t} value={t}>{flag(t)} {t}</option>)}
  </select>
);

const ScoreInput = ({ value, onChange, label }) => (
  <input type="number" min="0" max="15" value={value} aria-label={label}
         onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2))}
         className="w-12 px-1 py-1 rounded-md text-center font-bold"
         style={{ background: C.bg, color: C.text, border: `1px solid ${C.chalk}`, fontSize: "1rem" }} />
);

/* ---------------- clasificación ---------------- */
function Leaderboard({ board, pot }) {
  if (!board.length) return <p style={{ color: C.dim }}>Todavía no hay participantes. ¡Sé el primero!</p>;
  const medal = (i) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`);
  return (
    <div>
      <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.chalk}` }}>
        <table className="w-full text-sm" style={cond}>
          <thead>
            <tr style={{ background: C.panel2, color: C.dim }} className="uppercase text-xs">
              <th className="text-left px-3 py-2">#</th>
              <th className="text-left px-3 py-2">Participante</th>
              <th className="text-center px-2 py-2" title="Resultados exactos">Exactos</th>
              <th className="text-center px-2 py-2" title="Ganador acertado">Ganador</th>
              <th className="text-right px-3 py-2">Pts</th>
            </tr>
          </thead>
          <tbody>
            {board.map((p, i) => (
              <tr key={p.id} style={{
                background: i % 2 ? "transparent" : C.panel,
                borderTop: `1px solid ${C.chalk}`,
              }}>
                <td className="px-3 py-2">{medal(i)}</td>
                <td className="px-3 py-2 font-semibold">
                  {p.name}
                  {!p.paid && <span className="ml-2 text-xs" style={{ color: C.red }} title="Pendiente de pagar">●&nbsp;debe {ENTRY_FEE}€</span>}
                  {i === 0 && p.pts > 0 && <span className="ml-2 text-xs" style={{ color: C.gold }}>+{Math.round(pot * SPLIT.first)}€</span>}
                  {i === 1 && p.pts > 0 && <span className="ml-2 text-xs" style={{ color: C.silver }}>+{Math.round(pot * SPLIT.second)}€</span>}
                </td>
                <td className="text-center px-2 py-2" style={{ color: C.gold }}>{p.exact}</td>
                <td className="text-center px-2 py-2" style={{ color: C.green }}>{p.winners}</td>
                <td className="text-right px-3 py-2 font-bold" style={{ ...display, fontSize: "1.1rem" }}>{p.pts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 p-4 rounded-xl text-sm space-y-1" style={{ background: C.panel, border: `1px solid ${C.chalk}`, color: C.dim }}>
        <p style={{ ...cond, color: C.gold, letterSpacing: "0.1em" }} className="uppercase text-xs font-bold">Reglas</p>
        <p>• Entrada: {ENTRY_FEE}€ por persona, todo al bote. Premios: 80% para el 1º y 20% para el 2º.</p>
        <p>• Pago por Bizum al <strong style={{ color: C.text }}>{BIZUM_PHONE}</strong> (a nombre de {BIZUM_NAME}).</p>
        <p>• 5 puntos por resultado exacto (90' + prórroga) · 3 puntos por acertar quién pasa.</p>
        <p>• Si pronosticas empate, eliges quién pasa en los penales.</p>
        <p>• Desempate final: más resultados exactos; si persiste, se reparte el premio.</p>
        <p>• Los pronósticos se pueden cambiar hasta el inicio de cada partido.</p>
      </div>
    </div>
  );
}

/* ---------------- panel admin ---------------- */
function Admin({ data, reload, notify }) {
  const [ok, setOk] = useState(false);
  const [pin, setPin] = useState("");
  if (!ok)
    return (
      <div className="max-w-xs">
        <label className="text-sm" style={{ color: C.dim }}>PIN de administrador</label>
        <div className="flex gap-2 mt-1">
          <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric"
                 className="flex-1 px-3 py-2 rounded-md"
                 style={{ background: C.panel, color: C.text, border: `1px solid ${C.chalk}` }} />
          <button onClick={() => (pin === ADMIN_PIN ? setOk(true) : notify("PIN incorrecto"))}
                  className="px-4 py-2 rounded-md font-bold" style={{ background: C.gold, color: "#05130C" }}>
            Entrar
          </button>
        </div>
      </div>
    );
  return (
    <div className="space-y-8">
      <AdminMatches data={data} reload={reload} notify={notify} />
      <AdminParticipants data={data} reload={reload} notify={notify} />
    </div>
  );
}

function AdminMatches({ data, reload, notify }) {
  const [form, setForm] = useState({ round: "octavos", home_team: "", away_team: "", kickoff: "" });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const inputStyle = { background: C.bg, color: C.text, border: `1px solid ${C.chalk}` };

  return (
    <section>
      <h3 className="uppercase text-sm font-bold mb-3" style={{ ...cond, letterSpacing: "0.15em", color: C.gold }}>
        Partidos · editar equipos, fechas y resultados
      </h3>
      <div className="space-y-2">
        {data.matches.map((m) => <AdminMatchRow key={m.id} m={m} reload={reload} notify={notify} />)}
      </div>

      <div className="mt-4 p-3 rounded-xl flex flex-wrap items-end gap-2"
           style={{ background: C.panel, border: `1px dashed ${C.chalk}` }}>
        <select value={form.round} onChange={set("round")} className="px-2 py-1.5 rounded-md text-sm" style={inputStyle}>
          {ROUNDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input placeholder="Local" value={form.home_team} onChange={set("home_team")}
               className="px-2 py-1.5 rounded-md text-sm w-36" style={inputStyle} />
        <input placeholder="Visitante" value={form.away_team} onChange={set("away_team")}
               className="px-2 py-1.5 rounded-md text-sm w-36" style={inputStyle} />
        <input type="datetime-local" value={form.kickoff} onChange={set("kickoff")}
               className="px-2 py-1.5 rounded-md text-sm" style={inputStyle} />
        <button onClick={async () => {
          try {
            if (!form.home_team || !form.away_team || !form.kickoff) throw new Error("Completa equipos y fecha");
            await api.addMatch({ ...form, kickoff: new Date(form.kickoff).toISOString() });
            setForm({ round: form.round, home_team: "", away_team: "", kickoff: "" });
            await reload(); notify("Partido añadido");
          } catch (e) { notify(String(e.message || e)); }
        }} className="px-3 py-1.5 rounded-md text-sm font-bold" style={{ background: C.gold, color: "#05130C" }}>
          + Añadir partido
        </button>
      </div>
    </section>
  );
}

function AdminMatchRow({ m, reload, notify }) {
  const toLocal = (iso) => {
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const [f, setF] = useState({
    home_team: m.home_team, away_team: m.away_team, kickoff: toLocal(m.kickoff),
    home_score: m.home_score ?? "", away_score: m.away_score ?? "", advances: m.advances || "",
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const inputStyle = { background: C.bg, color: C.text, border: `1px solid ${C.chalk}` };
  const draw = f.home_score !== "" && f.home_score === f.away_score;

  const saveInfo = async () => {
    try {
      await api.updateMatch(m.id, {
        home_team: f.home_team, away_team: f.away_team,
        kickoff: new Date(f.kickoff).toISOString(),
      });
      await reload(); notify("Partido actualizado");
    } catch (e) { notify(String(e.message || e)); }
  };
  const saveResult = async () => {
    try {
      if (f.home_score === "" || f.away_score === "") throw new Error("Pon el marcador");
      if (draw && !f.advances) throw new Error("En empate indica quién pasó");
      await api.updateMatch(m.id, {
        home_score: Number(f.home_score), away_score: Number(f.away_score),
        advances: draw ? f.advances : null, status: "finished",
      });
      await propagateBracket();
      await reload(); notify("Resultado guardado — cuadro y puntos actualizados");
    } catch (e) { notify(String(e.message || e)); }
  };
  const reopen = async () => {
    await api.updateMatch(m.id, { home_score: null, away_score: null, advances: null, status: "scheduled" });
    await propagateBracket();
    await reload(); notify("Partido reabierto");
  };
  const remove = async () => {
    if (!window.confirm(`¿Borrar ${m.home_team} vs ${m.away_team} y sus pronósticos?`)) return;
    await api.deleteMatch(m.id); await reload(); notify("Partido borrado");
  };

  return (
    <div className="p-3 rounded-xl" style={{ background: C.panel, border: `1px solid ${C.chalk}` }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs px-2 py-0.5 rounded uppercase" style={{ ...cond, background: "#05130C", color: C.dim }}>
          {roundLabel(m.round)}
        </span>
        <input value={f.home_team} onChange={set("home_team")} className="px-2 py-1 rounded-md text-sm w-36" style={inputStyle} />
        <span style={{ color: C.dim }}>vs</span>
        <input value={f.away_team} onChange={set("away_team")} className="px-2 py-1 rounded-md text-sm w-36" style={inputStyle} />
        <input type="datetime-local" value={f.kickoff} onChange={set("kickoff")} className="px-2 py-1 rounded-md text-sm" style={inputStyle} />
        <button onClick={saveInfo} className="px-2 py-1 rounded-md text-xs font-bold"
                style={{ background: C.panel2, border: `1px solid ${C.chalk}`, color: C.text }}>Guardar datos</button>
        <button onClick={remove} className="px-2 py-1 rounded-md text-xs" style={{ color: C.red }}>Borrar</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2 pt-2" style={{ borderTop: `1px dashed ${C.chalk}` }}>
        <span className="text-xs" style={{ color: C.dim }}>Resultado:</span>
        <input type="number" min="0" value={f.home_score} onChange={set("home_score")}
               className="w-12 px-1 py-1 rounded-md text-center" style={inputStyle} aria-label="goles local" />
        <span style={{ color: C.dim }}>–</span>
        <input type="number" min="0" value={f.away_score} onChange={set("away_score")}
               className="w-12 px-1 py-1 rounded-md text-center" style={inputStyle} aria-label="goles visitante" />
        {draw && (
          <select value={f.advances} onChange={set("advances")} className="px-2 py-1 rounded-md text-xs" style={inputStyle}>
            <option value="">¿Quién pasó?</option>
            <option value="home">{f.home_team}</option>
            <option value="away">{f.away_team}</option>
          </select>
        )}
        <button onClick={saveResult} className="px-2 py-1 rounded-md text-xs font-bold"
                style={{ background: C.green, color: "#05130C" }}>
          {m.status === "finished" ? "Actualizar resultado" : "Finalizar partido"}
        </button>
        {m.status === "finished" && (
          <button onClick={reopen} className="px-2 py-1 rounded-md text-xs underline" style={{ color: C.dim }}>Reabrir</button>
        )}
      </div>
    </div>
  );
}

function AdminParticipants({ data, reload, notify }) {
  return (
    <section>
      <h3 className="uppercase text-sm font-bold mb-3" style={{ ...cond, letterSpacing: "0.15em", color: C.gold }}>
        Participantes · pagos
      </h3>
      <div className="space-y-1">
        {data.participants.map((p) => (
          <div key={p.id} className="flex items-center gap-3 px-3 py-2 rounded-lg"
               style={{ background: C.panel, border: `1px solid ${C.chalk}` }}>
            <span className="flex-1 text-sm font-semibold">{p.name}</span>
            <button onClick={async () => { await api.updateParticipant(p.id, { paid: !p.paid }); await reload(); }}
                    className="px-2 py-1 rounded-md text-xs font-bold"
                    style={p.paid
                      ? { background: C.green, color: "#05130C" }
                      : { background: "#05130C", color: C.red, border: `1px solid ${C.chalk}` }}>
              {p.paid ? `Pagado ${ENTRY_FEE}€` : "Marcar pagado"}
            </button>
            <button onClick={async () => {
              if (!window.confirm(`¿Eliminar a ${p.name} y sus pronósticos?`)) return;
              await api.deleteParticipant(p.id); await reload(); notify("Participante eliminado");
            }} className="text-xs" style={{ color: C.red }}>✕</button>
          </div>
        ))}
        {!data.participants.length && <p className="text-sm" style={{ color: C.dim }}>Nadie apuntado todavía.</p>}
      </div>
    </section>
  );
}
