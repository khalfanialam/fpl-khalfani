// Mengambil data FPL terbaru untuk manajer 517434 dan menyimpannya ke data.json.
// Dijalankan manual lewat GitHub Actions (workflow "Update data FPL") atau: node scripts/update-data.mjs
import { writeFileSync } from 'node:fs';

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

let squad = null;
const gw = entry.current_event;
if (gw) {
  const [picks, live] = await Promise.all([get(`/entry/${ID}/event/${gw}/picks/`), get(`/event/${gw}/live/`)]);
  const el = new Map(boot.elements.map(e => [e.id, e]));
  const tm = new Map(boot.teams.map(t => [t.id, t.short_name]));
  const lp = new Map(live.elements.map(e => [e.id, e.stats.total_points]));
  squad = {
    gw,
    chip: picks.active_chip,
    players: picks.picks.map(p => {
      const e = el.get(p.element) || {};
      return {
        name: e.web_name || '?', team: tm.get(e.team) || '', pos: e.element_type,
        slot: p.position, bench: p.position > 11, mult: p.multiplier,
        cap: p.is_captain, vc: p.is_vice_captain, pts: lp.get(p.element) ?? 0,
      };
    }),
  };
}

const data = {
  team: entry.name,
  overallPoints: entry.summary_overall_points,
  overallRank: entry.summary_overall_rank,
  gwPoints: entry.summary_event_points,
  currentEvent: gw,
  totalPlayers: boot.total_players,
  gws: (hist.current || []).map(g => ({
    gw: g.event, pts: g.points, total: g.total_points, rank: g.overall_rank,
    hit: g.event_transfers_cost, bench: g.points_on_bench, avg: avg.get(g.event) ?? null,
  })),
  chips: (hist.chips || []).map(c => ({ name: c.name, gw: c.event })),
  past: (hist.past || []).map(p => ({ season: p.season_name, pts: p.total_points, rank: p.rank })),
  squad,
  updated: new Date().toISOString(),
};
writeFileSync('data.json', JSON.stringify(data, null, 1) + '\n');
console.log(`data.json diperbarui: GW${gw}, rank ${data.overallRank}, ${data.overallPoints} poin`);
