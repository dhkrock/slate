// Runs the Worker against a fake PandaScore. No network, no Cloudflare account.
import worker from "../worker/index.js";
import assert from "node:assert/strict";

const stored = new Map();
globalThis.caches = { default: { match: async (r) => stored.get(r.url)?.clone(), put: async (r, res) => stored.set(r.url, res) } };
const calls = [];
const now = Date.now();
const iso = (m) => new Date(now + m * 60e3).toISOString();
globalThis.fetch = async (u, init) => {
  calls.push({ u: String(u), auth: init?.headers?.authorization });
  if (String(u).startsWith("https://api.liquipedia.net/")) return new Response(JSON.stringify({ result: [
    { wiki: "counterstrike", pagename: "BLAST/World_Final", match2id: "abc123_R01-M001", date: "2026-12-14 20:00:00",
      links: { hltv: { "1": { "1": "https://www.hltv.org/matches/2399999/vitality-vs-spirit" } } },
      match2opponents: [{ name: "Team Vitality", teamtemplate: { shortname: "VIT", page: "Team Vitality" }, match2players: [{ name: "x" }] }, { name: "Team Spirit", teamtemplate: { shortname: "Spirit" } }] },
    { wiki: "counterstrike", pagename: "BLAST/World_Final", match2id: "abc123_R01-M001", date: "2026-12-14 20:00:00", links: [], match2opponents: [] },
    { wiki: "dota2", pagename: "X", match2id: "d1_R01-M002", date: "2026-12-14 21:00:00", links: [], match2opponents: [{ name: "A" }, { name: "B" }] },
  ] }), { headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify([
    { id: 1, status: "running", begin_at: iso(-30), scheduled_at: iso(-30), number_of_games: 3, match_type: "best_of", winner_id: null,
      videogame: { slug: "cs-go" }, league: { name: "BLAST" }, serie: { full_name: "World Final 2026" }, tournament: { tier: "s", name: "Playoffs" },
      opponents: [{ opponent: { id: 10, name: "Vitality", acronym: "VIT" } }, { opponent: { id: 11, name: "Spirit", acronym: "SPI" } }],
      results: [{ team_id: 10, score: 1 }, { team_id: 11, score: 0 }],
      streams_list: [{ raw_url: "https://www.twitch.tv/blastpremier", language: "en", main: true, official: true }, { raw_url: "https://www.twitch.tv/blastpremier_ru", language: "ru", main: false, official: true }, { raw_url: "https://kick.com/blast", language: "en", main: false, official: true }] },
    { id: 2, status: "not_started", begin_at: null, scheduled_at: iso(120), number_of_games: 1, match_type: "best_of", videogame: { slug: "valorant" },
      league: { name: "VCT" }, serie: { full_name: "Americas 2027" }, tournament: { tier: "a" }, opponents: [{ opponent: { id: 20, name: "Sentinels", acronym: "SEN" } }], results: [], streams_list: [] },
    { id: 3, status: "canceled", scheduled_at: iso(10), videogame: { slug: "dota-2" }, opponents: [], results: [] },
  ]), { headers: { "content-type": "application/json" } });
};
const env = { PANDASCORE_TOKEN: "test-token", ALLOWED_ORIGINS: "https://dhkrock.github.io" };
const ctx = { waitUntil: (p) => p };
const req = (q, origin = "https://dhkrock.github.io") => new Request("https://w.example/matches?" + q, { headers: { origin } });
const day = new Date(); day.setHours(0, 0, 0, 0);
const q = `from=${day.toISOString()}&to=${new Date(+day + 864e5).toISOString()}`;

let r = await worker.fetch(req(q), env, ctx);
assert.equal(r.status, 200);
assert.equal(r.headers.get("access-control-allow-origin"), "https://dhkrock.github.io");
assert.equal(r.headers.get("x-cache"), "miss");
const body = await r.json();
assert.equal(body.matches.length, 2, "canceled match dropped");
const [cs, val] = body.matches;
assert.deepEqual([cs.game, cs.state, cs.bo, cs.away.score, cs.home.score, cs.event, cs.tier], ["Counter-Strike 2", "in", 3, "1", "0", "BLAST World Final 2026", "s"]);
assert.deepEqual(cs.streams.map((s) => s.n), ["Twitch", "Kick"], "English streams, one per provider");
assert.equal(calls[0].auth, "Bearer test-token");
assert.match(calls[0].u, /filter%5Bvideogame%5D=cs-go%2Cvalorant%2Cdota-2/);
assert.match(calls[0].u, /range%5Bscheduled_at%5D=/);
assert.deepEqual([val.state, val.when, val.home.name, val.away.score], ["pre", body.matches[1].when, "TBD", ""]);

await new Promise((res) => setTimeout(res, 10));
r = await worker.fetch(req(q), env, ctx);
assert.equal(r.headers.get("x-cache"), "hit");
assert.equal(calls.length, 1, "second call served from cache");

assert.equal((await worker.fetch(req("from=x&to=y"), env, ctx)).status, 400);
assert.equal((await worker.fetch(req(`from=${day.toISOString()}&to=${new Date(+day + 3 * 864e5).toISOString()}`), env, ctx)).status, 400);
assert.equal((await worker.fetch(req(q), { ...env, PANDASCORE_TOKEN: "" }, ctx)).status, 500);
assert.equal((await worker.fetch(new Request("https://w.example/matches", { method: "OPTIONS", headers: { origin: "https://dhkrock.github.io" } }), env, ctx)).status, 204);
// /links
const lq = `from=${day.toISOString()}&to=${new Date(+day + 864e5).toISOString()}`;
const linksReq = () => new Request("https://w.example/links?" + lq, { headers: { origin: "https://dhkrock.github.io" } });
let lr = await worker.fetch(linksReq(), env, ctx);
assert.deepEqual(await lr.json(), { links: [], note: "LPDB_KEY is not set" }, "no key: empty list, not an error");
const env2 = { ...env, LPDB_KEY: "lp-key" };
const before = calls.length;
lr = await worker.fetch(linksReq(), env2, ctx);
assert.equal(lr.status, 200);
const lb = await lr.json();
const lpCall = calls[before];
assert.equal(lpCall.auth, "Apikey lp-key");
assert.match(lpCall.u, /wiki=counterstrike%7Cvalorant%7Cdota2/);
assert.equal(lb.links.length, 2, "duplicates dropped");
assert.deepEqual(lb.links[0], { game: "Counter-Strike 2", when: "2026-12-14T20:00:00Z", teams: [["Team Vitality", "VIT", "Team Vitality"], ["Team Spirit", "Spirit"]],
  hltv: "https://www.hltv.org/matches/2399999/vitality-vs-spirit", vlr: "", page: "https://liquipedia.net/counterstrike/Match:ID_abc123_R01-M001" });
await new Promise((res) => setTimeout(res, 10));
await worker.fetch(linksReq(), env2, ctx);
assert.equal(calls.length, before + 1, "/links cached");
console.log("worker: all checks passed");
