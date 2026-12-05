// Mengambil data FPL terbaru untuk manajer 517434 dari API resmi FPL.
// Browser tidak bisa memanggil API FPL langsung (CORS), jadi halaman memanggil /api/fpl.
const ID = 517434;
const BASE = 'https://fantasy.premierleague.com/api';

async function get(path) {
  const r = await fetch(`${BASE}${path}`, { headers: { 'User-Agent': 'Mozilla/5.0 (fpl-welcome-page)' } });
  if (!r.ok) throw new Error(`FPL ${path} ${r.status}`);
  return r.json();
}

export default async function handler(req, res) {
  try {
    const [entry, hist, boot] = await Promise.all([
      get(`/entry/${ID}/`),
      get(`/entry/${ID}/history/`),
      get('/bootstrap-static/').catch(() => null),
    ]);
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    res.status(200).json({
      team: entry.name,
      overallPoints: entry.summary_overall_points,
      overallRank: entry.summary_overall_rank,
      gwPoints: entry.summary_event_points,
      currentEvent: entry.current_event,
      totalPlayers: boot ? boot.total_players : null,
      gws: (hist.current || []).map(g => ({
        gw: g.event, pts: g.points, total: g.total_points, rank: g.overall_rank,
        hit: g.event_transfers_cost, bench: g.points_on_bench,
      })),
      chips: (hist.chips || []).map(c => ({ name: c.name, gw: c.event })),
      past: (hist.past || []).map(p => ({ season: p.season_name, pts: p.total_points, rank: p.rank })),
    });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
