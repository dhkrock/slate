import { chromium } from "playwright";
import fs from "fs";
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8")
  .replace(/const ESPORTS_API = "[^"]*";/, 'const ESPORTS_API = "https://esports.test";');
const noon = new Date(); noon.setHours(12, 0, 0, 0);
const now = +noon; // fixtures sit around local noon so day boundaries never split them
const iso = (m) => new Date(now + m * 60e3).toISOString();
const team = (h, a, s, w) => ({ homeAway: h, score: s, winner: w, curatedRank: { current: 99 }, team: { abbreviation: a, location: a + "ville", shortDisplayName: a + "s", displayName: a + "ville " + a + "s" } });
const ev = (id, mins, state, detail, away, home, gb, x = {}) => ({ id, date: iso(mins), status: { type: { state, shortDetail: detail, name: x.name } },
  links: [{ rel: ["summary"], href: "https://www.espn.com/x/" + id }],
  competitions: [{ timeValid: x.timeValid, neutralSite: x.neutral, competitors: [team("home", ...home), team("away", ...away)], geoBroadcasts: gb.map(([t, n]) => ({ market: { type: t }, media: { shortName: n } })) }] });
const espn = {
  nfl: { events: [ev("1", 60, "pre", "", ["PIT", "0"], ["JAX", "0"], [["National", "ESPN"]]), ev("2", -120, "post", "Final", ["KC", "17", false], ["CIN", "24", true], [["National", "Fox"]])] },
  nba: { events: [ev("3", -30, "in", "Q2 4:12", ["MIL", "40"], ["DAL", "38"], [["Home", "KFAA-TV"], ["Away", "Bucks App"]]), ev("4", 30, "pre", "", ["PHI", "0"], ["ORL", "0"], [["National", "NBCSN"]])] },
  nhl: { events: [ev("5", 90, "pre", "", ["EDM", "0"], ["MTL", "0"], [["National", "ESPN+"]])] },
  "college-football": { events: [
    ev("20", 240, "pre", "TBD", ["OSU", "0"], ["TEX", "0"], [["National", "ESPN"]], { timeValid: false, neutral: true }),
  ] },
  "eng.1": { events: [
    ev("21", -180, "post", "FT", ["Málaga", "1", false], ["CHE", "1", false], [["National", "Peacock"]]),
    ev("22", -60, "post", "Postponed", ["LIV", "0", false], ["EVE", "0", false], [["National", "USA Net"]], { name: "STATUS_POSTPONED" }),
  ] },
};
const lolSched = { data: { schedule: { events: [
  { startTime: iso(-20), state: "inProgress", type: "match", league: { name: "LCK", slug: "lck" }, match: { id: "m1", teams: [{ code: "T1", name: "T1", result: { gameWins: 1 } }, { code: "GEN", name: "Gen.G", result: { gameWins: 0 } }], strategy: { count: 3 } } },
  { startTime: iso(60 * 24 * 3), state: "unstarted", type: "match", league: { name: "LEC", slug: "lec" }, match: { id: "m2", teams: [{ code: "G2", name: "G2" }, { code: "FNC", name: "Fnatic" }], strategy: { count: 3 } } },
] } } };
const lolLive = { data: { schedule: { events: [{ id: "e1", match: { id: "m1" }, streams: [{ provider: "twitch", parameter: "lck", locale: "en-US" }, { provider: "youtube", parameter: "abc", locale: "en-US" }, { provider: "twitch", parameter: "lck_ko", locale: "ko-KR" }] }] } } };

const summary = {
  header: { links: [{ rel: ["summary"], href: "https://www.espn.com/nba/game/_/gameId/3" }], competitions: [{ date: iso(-30), status: { type: { state: "in", detail: "4:12 - 2nd Quarter", shortDetail: "Q2 4:12" } },
    competitors: [
      { homeAway: "home", team: { id: "6", abbreviation: "DAL", location: "Dallas", displayName: "Dallas Mavericks" }, score: "38", linescores: [{ displayValue: "20" }, { displayValue: "18" }], record: [{ summary: "10-14" }] },
      { homeAway: "away", team: { id: "15", abbreviation: "MIL", location: "Milwaukee", displayName: "Milwaukee Bucks" }, score: "40", linescores: [{ displayValue: "22" }, { displayValue: "18" }], record: [{ summary: "12-12" }] },
    ] }] },
  gameInfo: { venue: { fullName: "American Airlines Center", address: { city: "Dallas" } }, attendance: 19200 },
  broadcasts: [{ media: { shortName: "KFAA-TV" } }],
  boxscore: {
    teams: [
      { team: { id: "15" }, statistics: [{ name: "fg", label: "FG", displayValue: "16-30" }, { name: "reb", label: "Rebounds", displayValue: "14" }] },
      { team: { id: "6" }, statistics: [{ name: "fg", label: "FG", displayValue: "15-33" }, { name: "reb", label: "Rebounds", displayValue: "17" }] },
    ],
    players: [15, 6].map((tid) => ({ team: { id: String(tid), abbreviation: tid === 15 ? "MIL" : "DAL", displayName: tid === 15 ? "Milwaukee Bucks" : "Dallas Mavericks" },
      statistics: [{ labels: ["MIN", "PTS", "REB", "AST"], totals: ["", "40", "14", "9"], athletes: [
        { active: true, starter: true, athlete: { id: tid + "1", shortName: "G. Starter" + tid, position: { abbreviation: "F" } }, stats: ["18", "14", "5", "2"] },
        { active: false, starter: false, athlete: { id: tid + "2", shortName: "B. Bench" + tid, position: { abbreviation: "G" } }, stats: ["6", "2", "1", "0"] },
        { active: false, starter: false, didNotPlay: true, reason: "COACH'S DECISION", athlete: { id: tid + "3", shortName: "D. Sitter" + tid }, stats: [] },
      ] }] })),
  },
  plays: Array.from({ length: 60 }, (_, i) => ({ period: { displayValue: i < 30 ? "1st Quarter" : "2nd Quarter" }, clock: { displayValue: "5:" + String(i).padStart(2, "0") },
    team: { id: i % 2 ? "15" : "6" }, text: (i % 5 ? "Someone misses a jumper " : "Someone makes a layup ") + i, scoringPlay: i % 5 === 0, awayScore: i, homeScore: i })),
};
const mlbTeam = (h, id, ab, r, hits, e) => ({ homeAway: h, score: r, hits, errors: e, team: { id, abbreviation: ab, location: ab + "town", displayName: ab + "town " + ab },
  linescores: Array.from({ length: 9 }, (_, i) => ({ displayValue: i === 2 ? r : "0" })) });
const mlb = {
  header: { competitions: [{ date: iso(-200), status: { type: { state: "post", detail: "Final", shortDetail: "Final" } }, broadcasts: [{ market: { type: "National" }, media: { shortName: "FOX" } }, { market: { type: "Home" }, media: { shortName: "YES" } }], competitors: [mlbTeam("home", "1", "NYY", "3", 7, 1), mlbTeam("away", "2", "BOS", "2", 5, 0)] }] },
  boxscore: { teams: [], players: ["1", "2"].map((tid) => ({ team: { id: tid, abbreviation: tid === "1" ? "NYY" : "BOS", displayName: "T" + tid },
    statistics: [{ type: "batting", labels: ["H-AB", "R"], athletes: [{ starter: true, athlete: { id: tid + "b", shortName: "B. Atter" }, stats: ["1-4", "1"] }], totals: ["7-33", "3"] },
                 { type: "pitching", labels: ["IP", "ER"], athletes: [{ starter: true, athlete: { id: tid + "p", shortName: "P. Itcher" }, stats: ["9.0", "2"] }], totals: ["9.0", "2"] }] })) },
  plays: [
    { period: { type: "Top", number: 1, displayValue: "1st Inning" }, text: "Pitch 1 : Ball 1", summaryType: "P", team: { id: "2" } },
    { period: { type: "Top", number: 1, displayValue: "1st Inning" }, text: "", type: { text: "End Batter/Pitcher" } },
    { period: { type: "Top", number: 1, displayValue: "1st Inning" }, text: "Devers grounded out to second.", team: { id: "2" } },
    { period: { type: "Bottom", number: 1, displayValue: "1st Inning" }, text: "Judge homered to left (410 feet).", scoringPlay: true, awayScore: 0, homeScore: 1, team: { id: "1" } },
  ],
};
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const p = await b.newPage({ viewport: { width: 900, height: 900 } });
await p.clock.install({ time: now }); await p.clock.resume();
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && !m.text().includes("net::ERR_FAILED") && errs.push(m.text()));
let nhlFailed = false;
const handler = (r) => {
  const u = r.request().url();
  if (u.startsWith("https://slate.test/")) return r.fulfill({ contentType: "text/html", body: html });
  const json = (o) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
  if (u.startsWith("https://esports.test/links")) return json({ links: [
    { game: "Counter-Strike 2", when: iso(-35), teams: [["Team Vitality", "VIT"], ["Team Spirit", "Spirit"]], hltv: "https://www.hltv.org/matches/2399999/vitality-vs-spirit", vlr: "", page: "https://liquipedia.net/counterstrike/Match:ID_x" },
  ] });
  if (u.startsWith("https://esports.test/matches")) return json({ matches: [
    { id: 1, game: "Counter-Strike 2", when: iso(-30), state: "in", bo: 3, event: "BLAST World Final 2026", tier: "s",
      away: { name: "Vitality", abbr: "VIT", score: "1", win: false }, home: { name: "Team Spirit", abbr: "SPI", score: "0", win: false },
      streams: [{ n: "Twitch", url: "https://twitch.tv/blastpremier" }, { n: "Kick", url: "https://kick.com/blast" }] },
    { id: 2, game: "Valorant", when: iso(120), state: "pre", bo: 3, event: "VCT Americas", tier: "a",
      away: { name: "Sentinels", abbr: "SEN", score: "", win: false }, home: { name: "TBD", abbr: "TBD", score: "", win: false }, streams: [] },
    { id: 3, game: "Dota 2", when: iso(60), state: "pre", bo: 2, event: "Amateur Cup", tier: "d",
      away: { name: "Nobody", abbr: "NB", score: "", win: false }, home: { name: "Else", abbr: "EL", score: "", win: false }, streams: [] },
  ] });
  if (u.includes("/summary?event=9")) return json(mlb);
  if (u.includes("/summary?event=")) return json(summary);
  if (u.includes("getSchedule")) return json(lolSched);
  if (u.includes("getLive")) return json(lolLive);
  if (u.includes("/nhl/scoreboard") && !nhlFailed) { nhlFailed = true; return r.abort(); }
  for (const k of Object.keys(espn)) if (u.includes("/" + k + "/scoreboard")) return json(espn[k]);
  if (u.includes("scoreboard")) return json({ events: [] });
  return r.abort();
};
await p.route("**/*", handler);
await p.goto("https://slate.test/");
await p.waitForTimeout(800);
await p.screenshot({ path: "test/a.png", fullPage: true });
{ // odd game states
  const lines = await p.locator(".ln").allInnerTexts();
  const find = (t) => lines.find((l) => l.includes(t)) || "";
  if (!/^TBA/.test(find("OSUville"))) errs.push("TBD game shows a time: " + find("OSUville"));
  if (!find("OSUville").includes("OSUville vs. TEXville")) errs.push("neutral site game not 'vs.': " + find("OSUville"));
  if (!/Postponed/.test(find("LIVville")) || /\d/.test(find("LIVville").replace(/^\S+/, ""))) errs.push("postponed game shows a score: " + find("LIVville"));
  if (!find("Málagaville").includes("Málagaville 1, CHEville 1")) errs.push("draw reads wrong: " + find("Málagaville"));
}
if (!(await p.locator('[data-act="retry"]').count())) errs.push("no retry button after a failed feed");
else { await p.click('[data-act="retry"]'); await p.waitForTimeout(500); if (await p.locator('[data-act="retry"]').count()) errs.push("retry didn't reload the feed"); }
console.log((await p.innerText("main")).slice(0, 1500));
// pick providers + only mine
await p.click("#opts summary"); await p.click('[data-p="ESPN+"]');
if (!(await p.innerText("#optsum")).includes("1 channel marked")) errs.push("singular channel label: " + await p.innerText("#optsum")); await p.click('[data-p="Twitch"]'); await p.keyboard.press("m");
await p.waitForTimeout(200);
console.log("--- only mine ---\n" + await p.innerText("main"));
await p.keyboard.press("m");
await p.keyboard.press("/"); await p.keyboard.type("malaga");
if (!(await p.innerText("main")).includes("Málagaville")) errs.push("accent-free search missed Málaga");
await p.fill("#q", ""); await p.keyboard.type("dal");
console.log("--- find dal ---\n" + await p.innerText("main"));
await p.keyboard.press("Escape"); await p.keyboard.press("l"); await p.waitForTimeout(400);
console.log("--- next day ---\n" + await p.innerText("main"));
await p.keyboard.press("t"); await p.waitForTimeout(400);
// keys that land on the document itself (no focused element) must still work
const d0 = await p.innerText("#dateline");
await p.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "l", bubbles: true })));
await p.waitForTimeout(300);
if ((await p.innerText("#dateline")) === d0) errs.push("keydown on document did nothing");
await p.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "t", bubbles: true })));
await p.waitForTimeout(300);
await p.setViewportSize({ width: 360, height: 780 });
if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push("listing scrolls sideways at 360px");
const esLink = await p.locator('.ln a.gl', { hasText: "Vitality" }).getAttribute("href");
if (esLink !== "https://www.hltv.org/matches/2399999/vitality-vs-spirit") errs.push("CS2 link " + esLink);
const valLink = await p.locator('.ln a.gl', { hasText: "Sentinels" }).getAttribute("href");
if (!valLink.startsWith("https://www.vlr.gg/search/")) errs.push("Valorant fallback link " + valLink);
await p.screenshot({ path: "test/m.png", fullPage: true });
await p.emulateMedia({ colorScheme: "dark" }); await p.setViewportSize({ width: 900, height: 900 });
await p.screenshot({ path: "test/d.png", fullPage: true });
// the day buttons must not move when the date changes
const navBox = async () => { const b = await p.locator(".folio").boundingBox(); const t = await p.locator("#today").boundingBox(); const th = await p.locator("#theme").boundingBox(); return [t.x, t.y, b.height, th.x].map(Math.round).join(","); };
for (const w of [700, 900, 1000, 1070, 1100, 1300]) {
  await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(50);
  const seen = new Set([await navBox()]);
  for (const k of ["l", "l", "h", "h", "h", "t"]) { await p.keyboard.press(k); await p.waitForTimeout(120); seen.add(await navBox()); }
  if (seen.size > 1) errs.push(`top bar moved at ${w}px: ${[...seen].join(" | ")}`);
}
await p.setViewportSize({ width: 1100, height: 900 });
await p.screenshot({ path: "test/folio.png", clip: { x: 0, y: 0, width: 1100, height: 180 } });
// game page
await p.setViewportSize({ width: 900, height: 900 }); await p.emulateMedia({ colorScheme: "light" });
await p.click('a.gl[href*="/nba/3"]'); await p.waitForTimeout(500);
for (const d of await p.locator("details summary.tmh").all()) await d.click();
const gtext = await p.innerText("main");
console.log("--- game ---\n" + gtext.slice(0, 900));
for (const want of ["Milwaukee 40, Dallas 38", "On the floor", "G. Starter15", "Play-by-play", "show all 60", "Box score", "Did not play", "Team stats", "Line score"]) if (!gtext.toLowerCase().includes(want.toLowerCase())) errs.push("game page missing: " + want);
await p.screenshot({ path: "test/g.png", fullPage: true });
await p.click('[data-act="scoring"]'); await p.waitForTimeout(100);
if ((await p.locator(".pl").count()) !== 12) errs.push("scoring filter count " + await p.locator(".pl").count());
await p.click('[data-act="scoring"]'); await p.click('[data-act="more"]'); await p.waitForTimeout(100);
if ((await p.locator(".pl").count()) !== 40) errs.push("show more count " + await p.locator(".pl").count());
await p.setViewportSize({ width: 360, height: 780 });
for (const d of await p.locator("details summary.tmh").all()) await d.click();
await p.waitForTimeout(100);
await p.screenshot({ path: "test/gm.png", fullPage: true });
if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) errs.push("game page scrolls sideways at 360px");
await p.setViewportSize({ width: 900, height: 900 });
await p.click('.sz [data-sz="1.32"]'); await p.waitForTimeout(100);
await p.screenshot({ path: "test/g2.png" });
await p.click("#home"); await p.waitForTimeout(300);
if (!(await p.innerText("main")).toLowerCase().includes("pro football")) errs.push("home link didn't return to listings");
const before = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
await p.click("#theme"); await p.waitForTimeout(100);
const after = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
if (before === after) errs.push("theme switch did nothing");
await p.screenshot({ path: "test/big.png", fullPage: true });
await p.click("#theme");
await p.click('.sz [data-sz="1"]');
if (!(await p.innerText("main")).includes("PRO FOOTBALL")) errs.push("back to listings failed");
// postponed and TBD game pages
await p.evaluate(() => { location.hash = "#/g/epl/22"; }); await p.waitForTimeout(400);
await p.evaluate(() => { location.hash = "#/g/cfb/20"; }); await p.waitForTimeout(400);
// baseball game page
await p.evaluate(() => { location.hash = "#/g/mlb/9"; }); await p.waitForTimeout(500);
for (const d of await p.locator("details summary.tmh").all()) await d.click();
const mt = await p.innerText("main");
console.log("--- mlb ---\n" + mt.slice(0, 900));
for (const want of ["Batting", "Pitching", "Top 1st Inning", "Bottom 1st Inning", "Judge homered"]) if (!mt.toLowerCase().includes(want.toLowerCase())) errs.push("mlb page missing: " + want);
if (!mt.includes("TV: FOX, YES home")) errs.push("mlb page channels missing");
if ((await p.title()) !== "BOS at NYY · slate.") errs.push("game title " + await p.title());
for (const bad of ["Pitch 1", "End Batter"]) if (mt.includes(bad)) errs.push("mlb page shows: " + bad);
const head = await p.locator("table.ls tr").first().innerText();
if (!/R\s+H\s+E/.test(head)) errs.push("mlb line score head: " + head);
await p.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
await p.waitForTimeout(300);
if (await p.evaluate(() => document.body.classList.contains("game"))) errs.push("Escape on document didn't leave game page");
// "only what I get" with no channels marked explains itself
await p.evaluate(() => { location.hash = ""; }); await p.waitForTimeout(300);
await p.evaluate(() => { let b; while ((b = document.querySelector(".pv[aria-pressed=true]"))) b.click(); });
await p.keyboard.press("m"); await p.waitForTimeout(200);
if (!(await p.innerText("main")).includes("no channels are marked")) errs.push("only-mine with no channels has no hint: " + (await p.innerText("main")).slice(0, 120));
await p.keyboard.press("m");
// storage switched off entirely (some privacy settings throw on any access)
const p2 = await b.newPage();
await p2.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } }); });
p2.on("pageerror", (e) => errs.push("no-storage: " + e.message));
await p2.clock.install({ time: now }); await p2.clock.resume();
await p2.route("**/*", handler);
await p2.goto("https://slate.test/"); await p2.waitForTimeout(800);
if (!(await p2.innerText("main")).toLowerCase().includes("pro football")) errs.push("no-storage: listings didn't load");
await p2.click("#theme"); await p2.click("#next"); await p2.waitForTimeout(300);
// left open past midnight on "today": moves to the new day
await p2.evaluate(() => { for (const id of ["nba", "lol", "cs2"]) document.querySelector(`[data-l="${id}"]`).click(); }); // nothing live
await p2.click("#today"); await p2.waitForTimeout(300);
const before2 = await p2.innerText("#dateline");
await p2.clock.fastForward("24:00:00"); await p2.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p2.waitForTimeout(500);
if ((await p2.innerText("#dateline")) === before2) errs.push("page left open didn't move to the new day");
await p2.close();
console.log("errors:", errs);
await b.close();
