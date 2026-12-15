// slate-esports
//   GET /matches?from=<ISO>&to=<ISO>  CS2, Valorant and Dota 2 matches in that window (PandaScore)
//   GET /links?from=<ISO>&to=<ISO>    each match's HLTV, VLR and Liquipedia page (LiquipediaDB)
// Secrets: PANDASCORE_TOKEN, and LPDB_KEY for /links. Without LPDB_KEY, /links answers an
// empty list and slate falls back to its broader links.

const GAMES = { "cs-go": "Counter-Strike 2", valorant: "Valorant", "dota-2": "Dota 2" };
const API = "https://api.pandascore.co/matches";
const MAX_WINDOW = 36 * 3600e3; // a local day, with room for time zones
const PAGES = 3;                // 300 matches is plenty for one day

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method === "GET" && url.pathname === "/links") return links(url, env, ctx, cors);
    if (req.method !== "GET" || url.pathname !== "/matches") return json({ error: "not found" }, 404, cors);
    if (!env.PANDASCORE_TOKEN) return json({ error: "PANDASCORE_TOKEN is not set" }, 500, cors);

    const from = new Date(url.searchParams.get("from"));
    const to = new Date(url.searchParams.get("to"));
    if (isNaN(from) || isNaN(to) || to <= from || to - from > MAX_WINDOW) {
      return json({ error: "from and to must be ISO times less than 36 hours apart" }, 400, cors);
    }
    // Snap to the minute so nearby visitors share one cache entry.
    const f = new Date(Math.floor(from / 6e4) * 6e4).toISOString();
    const t = new Date(Math.ceil(to / 6e4) * 6e4).toISOString();

    const cache = caches.default;
    const key = new Request(`https://cache.slate/matches?from=${f}&to=${t}`);
    const hit = await cache.match(key);
    if (hit) return withHeaders(hit, cors, { "x-cache": "hit" });

    let matches;
    try {
      matches = await fetchMatches(f, t, env.PANDASCORE_TOKEN);
    } catch (e) {
      return json({ error: "upstream", detail: String(e.message || e) }, 502, cors);
    }

    // Short cache while anything in the window is live or about to start, longer otherwise.
    const now = Date.now();
    const busy = matches.some((m) => m.state === "in" || (m.state === "pre" && Math.abs(new Date(m.when) - now) < 2 * 3600e3));
    const ttl = busy ? 60 : new Date(t) < now ? 3600 : 600;
    const res = json({ matches, fetched: new Date().toISOString() }, 200, { "cache-control": `public, max-age=${ttl}` });
    ctx.waitUntil(cache.put(key, res.clone()));
    return withHeaders(res, cors, { "x-cache": "miss" });
  },
};

async function fetchMatches(from, to, token) {
  const out = [];
  for (let page = 1; page <= PAGES; page++) {
    const q = new URLSearchParams({
      "filter[videogame]": Object.keys(GAMES).join(","),
      "range[scheduled_at]": `${from},${to}`,
      sort: "scheduled_at",
      per_page: "100",
      page: String(page),
    });
    const r = await fetch(`${API}?${q}`, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } });
    if (!r.ok) throw new Error(`PandaScore ${r.status}`);
    const batch = await r.json();
    out.push(...batch.map(trim).filter(Boolean));
    if (batch.length < 100) break;
  }
  return out;
}

function trim(m) {
  if (m.status === "canceled") return null;
  const teams = (m.opponents || []).map((o) => o.opponent).filter(Boolean);
  const score = (id) => (m.results || []).find((r) => r.team_id === id || r.player_id === id)?.score ?? 0;
  const side = (o) => o
    ? { name: o.name, abbr: o.acronym || o.name, score: m.status === "not_started" ? "" : String(score(o.id)), win: m.winner_id === o.id }
    : { name: "TBD", abbr: "TBD", score: "", win: false };
  const seen = new Set();
  const streams = (m.streams_list || [])
    .filter((s) => s.raw_url && (s.language === "en" || s.main))
    .sort((a, b) => (b.language === "en") - (a.language === "en") || b.official - a.official || b.main - a.main)
    .map((s) => ({ n: provider(s.raw_url), url: s.raw_url }))
    .filter((s) => !seen.has(s.n) && seen.add(s.n))
    .slice(0, 3);
  return {
    id: m.id,
    game: GAMES[m.videogame?.slug] || m.videogame?.name || "",
    when: m.begin_at || m.scheduled_at,
    state: m.status === "running" ? "in" : m.status === "finished" ? "post" : "pre",
    postponed: m.status === "postponed",
    bo: m.number_of_games && m.match_type === "best_of" ? m.number_of_games : 0,
    event: [m.league?.name, m.serie?.full_name].filter(Boolean).join(" "),
    tier: m.tournament?.tier || "",
    stage: m.tournament?.name || "",
    away: side(teams[0]),
    home: side(teams[1]),
    streams,
  };
}

// ---- /links ---------------------------------------------------------------
// LiquipediaDB keeps, for each match, the page it lives on plus links such as the HLTV and
// VLR match pages. Its free tier is small and counted per hour, so ask for whole UTC days
// and keep each answer for 30 minutes: a handful of requests an hour however busy slate is.
const LPDB = "https://api.liquipedia.net/api/v3/match";
const WIKIS = { counterstrike: "Counter-Strike 2", valorant: "Valorant", dota2: "Dota 2" };

async function links(url, env, ctx, cors) {
  if (!env.LPDB_KEY) return json({ links: [], note: "LPDB_KEY is not set" }, 200, cors);
  const from = new Date(url.searchParams.get("from"));
  const to = new Date(url.searchParams.get("to"));
  if (isNaN(from) || isNaN(to) || to <= from || to - from > MAX_WINDOW + 6 * 3600e3) {
    return json({ error: "from and to must be ISO times less than 42 hours apart" }, 400, cors);
  }
  const day = (d) => d.toISOString().slice(0, 10);
  const f = day(from);
  const t = day(new Date(+to + 864e5)); // through the end of to's UTC day

  const cache = caches.default;
  const key = new Request(`https://cache.slate/links?from=${f}&to=${t}`);
  const hit = await cache.match(key);
  if (hit) return withHeaders(hit, cors, { "x-cache": "hit" });

  const q = new URLSearchParams({
    wiki: Object.keys(WIKIS).join("|"),
    conditions: `[[date::>${f} 00:00:00]] AND [[date::<${t} 00:00:00]]`,
    query: "wiki, pagename, match2id, date, links, match2opponents",
    limit: "500",
  });
  let rows;
  try {
    const r = await fetch(`${LPDB}?${q}`, {
      headers: { authorization: `Apikey ${env.LPDB_KEY}`, accept: "application/json", "user-agent": "slate (https://github.com/dhkrock/slate)" },
    });
    // A 429 body repeats the key, so never pass upstream text along.
    if (!r.ok) return json({ error: "upstream", status: r.status }, 502, cors);
    const body = await r.json();
    rows = Array.isArray(body.result) ? body.result : Object.values(body.result || {});
  } catch (e) {
    return json({ error: "upstream" }, 502, cors);
  }

  const seen = new Set();
  const out = [];
  for (const m of rows) {
    const id = `${m.wiki}:${m.pagename}:${m.match2id}`;
    if (seen.has(id) || !WIKIS[m.wiki]) continue;
    seen.add(id);
    out.push({
      game: WIKIS[m.wiki],
      when: m.date ? m.date.replace(" ", "T") + "Z" : "",
      teams: (m.match2opponents || []).map((o) => [o.name, o.teamtemplate?.shortname, o.teamtemplate?.page].filter(Boolean)),
      hltv: firstUrl(m.links?.hltv),
      vlr: firstUrl(m.links?.vlr),
      page: m.match2id ? `https://liquipedia.net/${m.wiki}/Match:ID_${m.match2id}` : "",
    });
  }
  const res = json({ links: out }, 200, { "cache-control": "public, max-age=1800" });
  ctx.waitUntil(cache.put(key, res.clone()));
  return withHeaders(res, cors, { "x-cache": "miss" });
}

// links.hltv can be a URL, or a URL nested a level or two down ({"1": {"1": url}}).
function firstUrl(v) {
  if (!v) return "";
  if (typeof v === "string") return /^https?:\/\//.test(v) ? v : "";
  for (const x of Object.values(v)) { const u = firstUrl(x); if (u) return u; }
  return "";
}

function provider(u) {
  try {
    const h = new URL(u).hostname.replace(/^www\./, "");
    if (h.endsWith("twitch.tv")) return "Twitch";
    if (h.endsWith("youtube.com") || h === "youtu.be") return "YouTube";
    if (h.endsWith("kick.com")) return "Kick";
    if (h.endsWith("afreecatv.com") || h.endsWith("sooplive.co.kr")) return "SOOP";
    return h;
  } catch {
    return "stream";
  }
}

function corsHeaders(req, env) {
  const origin = req.headers.get("origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes(origin) || allowed.includes("*");
  return {
    "access-control-allow-origin": ok ? origin : allowed[0] || "*",
    "access-control-allow-methods": "GET, OPTIONS",
    vary: "origin",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
}

function withHeaders(res, ...extra) {
  const r = new Response(res.body, res);
  for (const h of extra) for (const [k, v] of Object.entries(h)) r.headers.set(k, v);
  return r;
}
