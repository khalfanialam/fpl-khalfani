// Mengambil data FPL terbaru untuk manajer 517434 dan menyimpannya ke data.json.
// Dijalankan manual lewat GitHub Actions (workflow "Update data FPL") atau: node scripts/update-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const ID = 517434;
const BASE = 'https://fantasy.premierleague.com/api';

async function get(path) {
  const r = await fetch(`${BASE}${path}`, { headers: { 'User-Agent': 'Mozilla/5.0 (fpl-welcome-page)' } });
  if (!r.ok) throw new Error(`FPL ${path} ${r.status}`);
  return r.json();
}

const [entry, hist, boot] = await Promise.all([
  get(`/entry/${ID}/`),
  get(`/entry/${ID}/history/`),
  get('/bootstrap-static/'),
]);
const avg = new Map(boot.events.map(e => [e.id, e.average_entry_score]));
const done = new Map(boot.events.map(e => [e.id, Boolean(e.finished && e.data_checked)]));

let squad = null;
const gw = entry.current_event;
if (gw) {
  const [picks, live, fixtures] = await Promise.all([
    get(`/entry/${ID}/event/${gw}/picks/`), get(`/event/${gw}/live/`), get(`/fixtures/?event=${gw}`),
  ]);
  const el = new Map(boot.elements.map(e => [e.id, e]));
  const tm = new Map(boot.teams.map(t => [t.id, t.short_name]));
  const lp = new Map(live.elements.map(e => [e.id, e.stats.total_points]));
  // Jadwal lawan per tim, misalnya "EVE (H)"; tim dengan double gameweek punya dua laga
  const fx = new Map();
  for (const f of fixtures) {
    for (const [me, opp, ha] of [[f.team_h, f.team_a, 'H'], [f.team_a, f.team_h, 'A']]) {
      fx.set(me, [...(fx.get(me) || []), `${tm.get(opp)} (${ha})`]);
    }
  }
  squad = {
    gw,
    chip: picks.active_chip,
    players: picks.picks.map(p => {
      const e = el.get(p.element) || {};
      return {
        name: e.web_name || '?', team: tm.get(e.team) || '', pos: e.element_type,
        slot: p.position, bench: p.position > 11, mult: p.multiplier,
        cap: p.is_captain, vc: p.is_vice_captain, pts: lp.get(p.element) ?? 0,
        fix: (fx.get(e.team) || []).join(', '),
      };
    }),
  };
}

// Skuad yang diisi manual untuk gameweek yang belum dibuka FPL tetap dipakai sampai deadline-nya lewat
try {
  const old = JSON.parse(readFileSync('data.json', 'utf8'));
  if (old.squad && old.squad.manual && (!squad || old.squad.gw > squad.gw)) squad = old.squad;
} catch {}

const gws = (hist.current || []).map(g => ({
  gw: g.event, pts: g.points, total: g.total_points, rank: g.overall_rank,
  hit: g.event_transfers_cost, bench: g.points_on_bench, avg: avg.get(g.event) ?? null,
  done: done.get(g.event) ?? true,
}));
// Riwayat FPL kadang tertinggal saat gameweek berjalan: pakai angka langsung dari profil manajer
const cur = gws.find(g => g.gw === gw);
if (cur) {
  cur.pts = entry.summary_event_points ?? cur.pts;
  cur.total = entry.summary_overall_points ?? cur.total;
  cur.rank = entry.summary_overall_rank ?? cur.rank;
  if (squad && squad.gw === gw && !squad.manual) cur.bench = squad.players.filter(p => p.bench).reduce((t, p) => t + (p.pts || 0), 0);
}

const data = {
  team: entry.name,
  overallPoints: entry.summary_overall_points,
  overallRank: entry.summary_overall_rank,
  gwPoints: entry.summary_event_points,
  currentEvent: gw,
  totalPlayers: boot.total_players,
  gws,
  chips: (hist.chips || []).map(c => ({ name: c.name, gw: c.event })),
  past: (hist.past || []).map(p => ({ season: p.season_name, pts: p.total_points, rank: p.rank })),
  squad,
  updated: new Date().toISOString(),
};
writeFileSync('data.json', JSON.stringify(data, null, 1) + '\n');
console.log(`data.json diperbarui: GW${gw}, rank ${data.overallRank}, ${data.overallPoints} poin`);
