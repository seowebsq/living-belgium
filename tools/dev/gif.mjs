// Records the scenes of a short promo GIF from a running site, in real time, as numbered pictures per scene.
//   node tools/dev/gif.mjs <url> <folder>      then tools/dev/gif.sh cuts them into a GIF with captions
// ponytail: made for Vilvoorde's features (train, building card, loop, old maps); a scene whose feature a city lacks is skipped.
import { chromium } from 'playwright'; import { mkdirSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
const [url, out] = process.argv.slice(2), W = 960, H = 540; mkdirSync(out, { recursive: true });
// PW_CHROME: a Chromium already on this machine, when Playwright's own has not been downloaded
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined, headless: false, args: ['--use-angle=gl', '--ignore-gpu-blocklist', `--window-size=${W},${H + 90}`] });
const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('PAGE', e.message));
await p.addInitScript(() => { localStorage.setItem('lb.met', 'true'); localStorage.setItem('lb.quality', '"high"'); });
await p.goto(url, { waitUntil: 'commit' }); await p.waitForFunction(() => window.lb?.app && !document.querySelector('.boot'), null, { timeout: 90000 }); await p.waitForTimeout(9000);
const shoot = async (name, secs) => { const end = Date.now() + secs * 1000; let n = 0; while (Date.now() < end) { const t = Date.now(); await p.screenshot({ path: join(out, `${name}_${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 88 }); await p.waitForTimeout(Math.max(0, 125 - (Date.now() - t))); } console.log(name, n, 'frames'); };
const settle = () => p.waitForFunction(() => lb.e.city.pending === 0 && lb.e.city.stats().queue === 0, null, { timeout: 30000 }).catch(() => {});
const drawerClick = async (key, text) => { await p.keyboard.press(key); await p.waitForTimeout(700); const ok = await p.evaluate((t) => { const e = [...document.querySelectorAll('.drawer button')].find((x) => x.innerText.includes(t)); e?.click(); return !!e; }, text); return ok; };

// light of an early afternoon and summer's look: both are the site's own previews (Time panel)
await p.keyboard.press('t'); await p.waitForTimeout(700);
await p.evaluate(() => { const r = document.querySelector('.drawer input[type=range]'); r.value = '14'; r.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('.drawer button')].find((x) => /Zomer|Summer|Été/.test(x.innerText))?.click(); });
await p.keyboard.press('Escape'); await p.waitForTimeout(500);

// 1 the city from above, coming down to its centre
await p.evaluate(() => { lb.e.rig.snap({ x: 0, z: 900, dist: 6500, az: 25, tilt: 28 }); }); await settle(); await p.waitForTimeout(2500);
await p.evaluate(() => lb.e.rig.flyTo({ x: 0, z: 0, dist: 1500, az: -15, tilt: 48 }, 5)); await shoot('1open', 5.5);

// 2 riding along with a train (or, without one, a bus)
const ride = await p.evaluate(() => { const T = [...lb.fleet.tracks.values()], far = (t) => Math.hypot(t.x1 - t.x0, t.z1 - t.z0), t = T.filter((t) => t.kind === 'commuter' && !t.u).sort((a, b) => far(b) - far(a))[0] ?? T.filter((t) => t.kind === 'bus').sort((a, b) => far(b) - far(a))[0]; if (!t) return null; lb.app.select({ t: 'entity', id: t.e.id }); lb.app.follow(); return t.kind + ' ' + t.e.label; });
console.log('ride', ride); if (ride) { await p.waitForTimeout(3500); await settle(); await shoot('2ride', 5); }
await p.evaluate(() => { lb.e.rig.follow = null; lb.app.select(null); });

// 3 a building's card: click around the centre until one answers with facts from the registers
await p.evaluate(() => lb.e.rig.snap({ x: 0, z: 0, dist: 380, az: 30, tilt: 55 })); await settle(); await p.waitForTimeout(2000); let card = false;
for (const [x, y] of [[480, 270], [430, 300], [520, 240], [400, 250], [560, 300], [480, 330], [350, 300], [600, 250]]) { await p.mouse.click(x, y); await p.waitForTimeout(3500); card = await p.evaluate(() => !!document.querySelector('.panel:not([hidden]) .async dl')); if (card) break; await p.keyboard.press('Escape'); }
console.log('card', card); if (card) { await p.evaluate(() => { lb.e.rig.drift = 0.6; }); await shoot('3card', 4); } await p.evaluate(() => { lb.e.rig.drift = 0; lb.app.select(null); });

// 4 a suggested running loop, drawn and run along
if (await drawerClick('p', 'Drie Fonteinen')) { await p.waitForTimeout(2500); await settle(); await shoot('4loop', 5); await drawerClick('p', 'Verberg'); await p.keyboard.press('Escape'); } else await p.keyboard.press('Escape');

// 5 the ground in earlier years: the oldest maps the place has, one after the other
await p.evaluate(() => lb.e.rig.snap({ x: 0, z: 0, dist: 2600, az: 0, tilt: 35 })); await settle(); await p.keyboard.press('t'); await p.waitForTimeout(900);
const maps = await p.evaluate(() => [...(document.querySelector('.drawer .past select')?.options ?? [])].map((o) => [o.value, o.text]).filter((o) => o[0])); console.log('maps', JSON.stringify(maps));
const pick = [maps[0], maps[Math.floor(maps.length / 2)], maps[maps.length - 1]].filter((m, i, a) => m && a.indexOf(m) === i);
for (const [k, m] of pick.entries()) { await p.selectOption('.drawer .past select', m[0]); await p.waitForTimeout(4500); await shoot(`5past${k}`, 1.6); }
if (pick.length) await p.selectOption('.drawer .past select', ''); await p.keyboard.press('Escape');

// 6 back above the city for the last title
await p.evaluate(() => { lb.e.rig.snap({ x: 0, z: 200, dist: 3200, az: 10, tilt: 40 }); lb.e.rig.drift = 0.8; }); await settle(); await p.waitForTimeout(2500); await shoot('6end', 3.5);
console.log(readdirSync(out).length, 'pictures in', out); await b.close();
