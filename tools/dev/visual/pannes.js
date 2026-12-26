/* Téléchargements perdus (packFetch, src/01-core.js ; sfxLoad, src/05a-sfx.js ; mapLacks, src/09a-loading.js) : node pannes.js   (PAGE sans effet :
   le dossier dist/ de cet arbre est servi en http, les nouveaux essais n'existent pas en file://)
   - HOQUET : toutes les surfaces et tous les sons échouent pendant 2,5 s (503), puis reviennent : la carte est complète, les sons aussi, rien n'est dit ;
   - PANNE : les surfaces et les sons échouent pendant tout un chargement : la partie part quand même, le joueur est prévenu une fois ; « Rejouer » avec
     la connexion toujours coupée garde la carte telle quelle (pas de reconstruction pour rien) ; la connexion revenue, « Rejouer » refait la carte
     avec toutes ses surfaces et charge les sons, sans rien redire ;
   Sort avec un code d'erreur au premier échec. */
const { openGame, REPO } = require('./common');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(REPO, 'dist'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp' };
let down = false, hits = [], refused = 0;
const srv = http.createServer((req, res) => {
  // (three.js et les socles sont aussi dans tex/ : sans eux le jeu ne démarre pas et le dit, src/00b-preflight.js)
  const u = decodeURIComponent(req.url.split('?')[0]), pack = /^\/(tex|sfx)\/(?!three|socle)/.test(u); if (pack) hits.push(u);
  if (down && pack) { refused++; res.writeHead(503, { 'Cache-Control': 'no-store' }); return res.end(); }
  const f = path.join(DIST, u === '/' ? 'breachline.html' : u);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
});
const fails = [], ok = (c, m) => { console.log((c ? 'ok    ' : 'ÉCHEC ') + m); if (!c) fails.push(m); };
const cut = () => { down = true; refused = 0; hits = []; }, back = () => { down = false; hits = []; };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/breachline.html`;
  const start = async () => {
    const g = await openGame({ w: 480, h: 270, noHdri: true, noMap: true, url, settings: { quality: 'low', lang: 'fr', map: 'sable', mode: 'tdm', difficulty: 1 } });
    await g.page.evaluate(() => {
      LOCK.fallback = true; window.__builds = []; const B = buildTextures; buildTextures = (T) => { window.__builds.push(Object.keys(T).filter((k) => T[k] && T[k].asset).length); return B(T); };
      window.__msgs = []; const hm = hudMsg; hudMsg = (t, ...a) => { window.__msgs.push(String(t)); return hm(t, ...a); };
    });
    return g;
  };
  const launch = (page) => page.evaluate(async () => { if (MATCH.state !== 'menu') toMenu('solo'); await mapEnsure('sable'); startMatch({}); });
  const state = (page) => page.evaluate(() => ({ builds: window.__builds, voulues: MAP_DEFS.sable.textures.length, manque: [...PACKS.miss], sons: ['ui', 'armes', 'foley', 'impacts', 'series'].filter((k) => sfxReady(k)).length, dit: window.__msgs.filter((m) => /Connexion instable/.test(m)).length }));
  const until = (page, f, ms) => page.waitForFunction(f, null, { timeout: ms, polling: 500 }).then(() => true, () => false);
  // ---------- HOQUET ----------
  {
    cut(); const g = await start(), { page, logs } = g; await page.mouse.click(4, 4);
    setTimeout(back, 2500); await launch(page);
    const son = await until(page, () => ['ui', 'armes', 'foley', 'impacts', 'series'].every((k) => sfxReady(k)), 180000), s = await state(page);
    ok(refused > 5, `hoquet : ${refused} téléchargements refusés pendant 2,5 s`);
    ok(s.builds.length === 1 && s.builds[0] === s.voulues && !s.manque.length, `hoquet : la carte a ses ${s.voulues} surfaces ` + JSON.stringify(s));
    ok(son && s.sons === 5 && !s.dit, 'hoquet : tous les sons, et rien à dire');
    const er = logs.filter((l) => l.includes('pageerror')); ok(!er.length, 'hoquet : aucune erreur de page' + (er[0] ? ' ' + er[0] : ''));
    await g.browser.close();
  }
  // ---------- PANNE ----------
  {
    back(); const g = await start(), { page, logs } = g; cut(); await page.mouse.click(4, 4);
    await launch(page); await until(page, () => window.__msgs.some((m) => /Connexion instable/.test(m)), 60000);
    let s = await state(page);
    ok(s.builds.length === 1 && s.builds[0] === 0 && s.manque.length > 5, `panne : la partie part sans surfaces (${s.manque.length} paquets manquent)`);
    ok(s.dit === 1 && (await page.evaluate(() => MATCH.state)) === 'playing', 'panne : le joueur est prévenu, une fois');
    await until(page, () => SFX.game === false, 120000);
    await launch(page); s = await state(page);
    ok(s.builds.length === 1, 'toujours coupée : la carte ressert telle quelle, sans reconstruction');
    ok(s.dit === 1, 'toujours coupée : le message ne revient pas');
    await until(page, () => SFX.game === false, 120000); // (la tentative des sons de cette partie-là est finie)
    back(); await launch(page); const son = await until(page, () => ['ui', 'armes', 'foley', 'impacts', 'series'].every((k) => sfxReady(k)), 180000); s = await state(page);
    ok(s.builds.length === 2 && s.builds[1] === s.voulues && !s.manque.length, 'revenue : la carte est refaite avec toutes ses surfaces ' + JSON.stringify(s));
    ok(son && s.sons === 5, 'revenue : les sons sont là');
    const n = hits.length; await launch(page); s = await state(page);
    ok(s.builds.length === 2 && hits.length === n, 'ensuite : plus rien n’est redemandé');
    const er = logs.filter((l) => l.includes('pageerror')); ok(!er.length, 'panne : aucune erreur de page' + (er[0] ? ' ' + er[0] : ''));
    await g.browser.close();
  }
  srv.close(); console.log(fails.length ? 'ÉCHEC (' + fails.length + ')\n  ' + fails.join('\n  ') : 'pannes : rien à signaler'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
