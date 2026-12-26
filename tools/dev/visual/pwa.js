/* Contrôle de l'installation (PWA) : node tools/dev/visual/pwa.js [dossier de captures]
   Sert dist/ en local (localhost est un contexte sécurisé : le service worker s'y enregistre) et vérifie :
   - le manifeste et ses icônes, le service worker (actif, met en cache les fichiers à empreinte, laisse la page au réseau) ;
   - à la première visite sur écran tactile, dans un navigateur : la fenêtre s'affiche tout de suite (portrait compris, avant « Tournez votre
     téléphone »), le jeu ne démarre pas derrière, deux boutons de même taille, « Jouer maintenant » et « Installer ». Jouer démarre d'un seul toucher et la
     question ne revient plus jamais ; Installer ouvre l'invite du navigateur (Android), sinon montre les gestes à la main (iPhone, navigateur sans
     annonce) ; application installée ou lancée depuis l'icône : le jeu démarre sans fenêtre ; lien de vérification de compte ou invitation à un
     salon : aucune fenêtre, le code du salon est retenu pour l'application ;
   - rien sur ordinateur.
   Sort avec un code d'erreur au premier échec. WebKit (iPhone) n'est pas disponible ici : l'iPhone est simulé par son agent
   utilisateur, ce qui vérifie notre logique, pas le comportement réel de Safari. */
const { openGame, REPO } = require('./common');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(REPO, 'dist');
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
// Safari sur iPad se présente comme un Mac : seuls la plateforme MacIntel et l'écran tactile le trahissent
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const IPAD_INIT = "Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' }); Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });";
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('ECHEC :', msg); } else console.log('ok    :', msg); };
const hits = {};
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]); hits[u] = (hits[u] || 0) + 1;
  const f = path.join(DIST, u === '/' ? 'breachline.html' : u);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(res);
});
const MENU = "typeof MATCH!=='undefined' && MATCH.state==='menu'";
const shown = (page, id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id);
const announce = (page) => page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); return e.defaultPrevented; });
const wait = (page, cond, ms) => page.waitForFunction(cond, null, { timeout: ms || 15000, polling: 100 }).then(() => true, () => false);
let base = '';
const open = async (o) => {
  const g = await openGame(Object.assign({ mobile: true, pwa: !!(o && o.gate), dpr: 1, url: `${base}/breachline.html`, settings: { quality: 'low', lang: 'fr', touch: 'on' }, noHdri: true, noMap: true }, o || {})); // sans o.gate : « Jouer maintenant » déjà choisi (le jeu démarre) ; o.gate : le jeu attend derrière la fenêtre d'installation
  return g;
};
const shot = async (g, name) => { if (out) { await g.page.waitForTimeout(400); await g.page.screenshot({ path: path.join(out, `pwa-${name}.png`), timeout: 180000 }); } };

const STANDALONE = "const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: (fullscreen|standalone)/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q));";
const gateOpen = (page) => page.evaluate(() => !document.getElementById('pwaOffer').classList.contains('hidden'));
const started = (page) => page.evaluate(() => typeof MATCH !== 'undefined' && MATCH.state === 'menu');
const txt = (page, id) => page.evaluate((i) => document.getElementById(i).textContent, id);

(async () => {
  await new Promise((r) => srv.listen(0, r));
  base = `http://localhost:${srv.address().port}`;

  // 1. manifeste et service worker (« Jouer maintenant » déjà choisi : le jeu démarre normalement)
  {
    const g = await open(), { page } = g;
    const href = await page.evaluate(() => document.querySelector('link[rel=manifest]').href);
    const m = await (await fetch(href)).json();
    ok(m.display === 'fullscreen' && m.orientation === 'landscape', `manifeste : plein écran, paysage (${m.display}, ${m.orientation})`);
    ok(m.start_url && m.scope && m.id && m.name && m.short_name, 'manifeste : id, start_url, scope, noms');
    const purposes = new Set((m.icons || []).map((i) => i.purpose || 'any')); ok(purposes.has('any') && purposes.has('maskable'), 'manifeste : icônes any et maskable');
    const sizes = new Set((m.icons || []).map((i) => i.sizes)); ok(sizes.has('192x192') && sizes.has('512x512'), 'manifeste : icônes 192 et 512');
    let allIcons = true; for (const i of m.icons) { const r = await fetch(new URL(i.src, href)); if (r.status !== 200 || !/png/.test(r.headers.get('content-type') || '')) allIcons = false; }
    ok(allIcons, `manifeste : ${m.icons.length} icônes servies`);
    const sw = await page.evaluate(async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((x) => setTimeout(() => x(null), 15000))]); return r ? { scope: r.scope, active: !!r.active } : null; });
    ok(sw && sw.active, `service worker actif (${sw && sw.scope})`);
    const icon = new URL(m.icons[0].src, href).pathname;
    const fetchTwice = () => page.evaluate(async (u) => { const a = await fetch(u); await a.arrayBuffer(); const b = await fetch(u); await b.arrayBuffer(); }, icon);
    await page.reload(); await page.waitForFunction(MENU, null, { timeout: 120000 });
    ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker maître de la page après rechargement');
    await fetchTwice(); await page.waitForTimeout(400);
    const cached = await page.evaluate(async (u) => { const keys = await caches.keys(); const c = await caches.open('cod-fichiers-v1'); return { keys, has: !!(await c.match(u)), others: (await c.keys()).map((r) => new URL(r.url).pathname).filter((p) => !/^\/(tex|maps|icons)\//.test(p)) }; }, icon);
    ok(cached.keys.length === 1 && cached.has, `fichier à empreinte en cache (${icon})`);
    ok(cached.others.length === 0, "rien d'autre en cache : ni page, ni API, ni version.json");
    const before = hits[icon] || 0; await fetchTwice(); ok((hits[icon] || 0) === before, 'le second chargement du fichier à empreinte ne passe pas par le réseau');
    const pageHits = hits['/breachline.html'] || 0; await page.reload(); await page.waitForFunction(MENU, null, { timeout: 120000 });
    ok((hits['/breachline.html'] || 0) > pageHits, 'la page, elle, est toujours demandée au réseau (mise à jour automatique intacte)');
    await g.browser.close();
  }

  // les deux boutons : même hauteur (au moins 44 px), même largeur à peu près, à l'écran
  const pair = (page) => page.evaluate(() => { const r = ['poNo', 'poGo'].map((i) => document.getElementById(i).getBoundingClientRect()), scr = document.getElementById('pwaOffer').scrollHeight > innerHeight + 1; return { h: r.map((x) => Math.round(x.height)), w: r.map((x) => Math.round(x.width)), vue: scr || r.every((x) => x.bottom <= innerHeight + 1 && x.top >= -1) }; });
  const pairOk = (p) => p.h[0] >= 44 && p.h[0] === p.h[1] && Math.abs(p.w[0] - p.w[1]) <= Math.max(...p.w) * 0.25 && p.vue;

  // 2. Android, navigateur avec annonce : fenêtre tout de suite, jeu bloqué derrière, « Installer » ouvre l'invite, puis « installé » ; jouer reste possible
  {
    const g = await open({ gate: true }), { page } = g;
    ok(await wait(page, "!document.getElementById('pwaOffer').classList.contains('hidden')", 8000), "la fenêtre est là dès l'ouverture, sans attendre le menu");
    ok(!(await started(page)), 'le jeu ne démarre pas derrière la fenêtre');
    const t0 = await page.evaluate(() => ({ no: document.getElementById('poNo').textContent, go: document.getElementById('poGo').textContent, first: document.getElementById('poNo').classList.contains('primary'), steps: document.getElementById('poSteps').classList.contains('hidden') }));
    ok(t0.no === 'Jouer maintenant' && t0.go === 'Installer' && t0.first && t0.steps, 'deux choix clairs : jouer (en jaune) ou installer, pas de gestes');
    const p0 = await pair(page); ok(pairOk(p0), `deux boutons de même taille, au moins 44 px de haut, à l'écran (${JSON.stringify(p0)})`);
    ok(await announce(page), 'beforeinstallprompt : invite du navigateur retenue');
    ok((await txt(page, 'poSame')) === 'Le même jeu et la même progression', 'Android : même progression dans le jeu installé');
    await shot(g, 'android');
    await page.click('#poGo');
    ok(await wait(page, '(window.__prompted || 0) === 1'), 'bouton Installer : invite du navigateur ouverte');
    ok(await wait(page, "document.getElementById('poTitle').textContent === \"C'est installé !\""), "« C'est installé ! » : on dit d'ouvrir l'icône");
    ok(await page.evaluate(() => document.getElementById('poGo').classList.contains('hidden') && !!(+localStorage.getItem('dc_pwa_in'))), "plus de bouton d'installation, installation mémorisée");
    await shot(g, 'installe');
    await page.click('#poNo');
    ok(await wait(page, MENU, 120000), 'jouer ici quand même : un seul toucher, le jeu démarre');
    ok(!(await gateOpen(page)), 'fenêtre refermée');
    ok(await page.evaluate(() => +localStorage.getItem('dc_pwa_ok') > 0), 'choix mémorisé');
    await page.evaluate(() => { localStorage.removeItem('dc_pwa_in'); localStorage.setItem('dc_pwa_ok', String(Date.now() - 400 * 24 * 3600 * 1000)); });
    await page.reload(); ok(await wait(page, MENU, 120000) && !(await gateOpen(page)), "un an plus tard, la question n'est toujours pas revenue");
    await g.browser.close();
  }

  // 3. navigateur sans annonce : jouer d'un seul toucher ; « Installer » montre les gestes à la main ; la carte du menu rouvre la fenêtre
  {
    const g = await open({ w: 667, h: 375, gate: true }), { page } = g;
    ok(await gateOpen(page), 'sans annonce : la fenêtre est ouverte tout de suite');
    const p0 = await pair(page); ok(pairOk(p0), `petit téléphone en paysage : les deux boutons à l'écran (${JSON.stringify(p0)})`);
    ok(await page.evaluate(() => !document.querySelector('#poSteps li')), "aucun geste à la main tant qu'on ne le demande pas");
    await page.click('#poGo');
    ok(await page.evaluate(() => document.querySelectorAll('#poSteps li').length === 3 && !document.getElementById('poSteps').classList.contains('hidden') && document.getElementById('poGo').classList.contains('hidden')), '« Installer » : trois gestes à la main, le bouton laisse la place');
    ok(await page.evaluate(() => { const b = document.getElementById('poNo').getBoundingClientRect(); return b.bottom <= innerHeight + 1 || document.getElementById('pwaOffer').scrollHeight > innerHeight; }), 'gestes affichés : « Jouer maintenant » reste atteignable');
    await shot(g, 'manuel');
    ok(await announce(page) && (await page.evaluate(() => !document.getElementById('poGo').disabled)), "annonce tardive : l'invite du navigateur est retenue");
    await page.evaluate(() => { PWA.prompt = null; PWA.how = false; pwaRender(); });
    await page.click('#poNo');
    ok(await wait(page, MENU, 120000), 'jouer maintenant : le jeu démarre');
    ok(await shown(page, 'pwaCard'), "la carte du menu reste, pour qui voudrait l'installer");
    ok(!(await page.evaluate(() => !document.getElementById('ecoAsk').classList.contains('hidden'))), "aucune question d'économie d'énergie à la première visite");
    await page.evaluate(() => { const b = document.getElementById('wnOk'); if (b) b.click(); });
    await page.click('#pwaGo');
    ok(await gateOpen(page), 'la carte du menu rouvre la fenêtre');
    const c = await page.evaluate(() => ({ no: document.getElementById('poNo').textContent, steps: document.querySelectorAll('#poSteps li').length }));
    ok(c.no === 'Plus tard' && c.steps === 3, 'rouverte depuis le menu : les gestes tout de suite, « Plus tard » ferme');
    ok((await txt(page, 'poTitle')) === 'Installer le jeu' && /Trois gestes/.test(await txt(page, 'poLead')), 'rouverte depuis le menu : elle parle d\'installer (« ' + (await txt(page, 'poTitle')) + ' »)');
    await page.click('#poNo'); ok(!(await gateOpen(page)), '« Plus tard » ferme la fenêtre');
    await g.browser.close();
  }

  // 4. iPhone en portrait : pas d'invite chez Apple ; « Installer » montre les gestes de Safari ; la fenêtre passe devant « Tournez votre appareil »
  {
    const g = await open({ ua: IPHONE, w: 390, h: 844, gate: true }), { page } = g;
    ok(await wait(page, "!document.getElementById('pwaOffer').classList.contains('hidden')", 8000), "iPhone : la fenêtre s'ouvre aussitôt");
    const p0 = await pair(page); ok(pairOk(p0), `iPhone en portrait : les deux boutons (${JSON.stringify(p0)})`);
    ok(/à part de celle de Safari/.test(await txt(page, 'poSame')), 'iPhone : la progression du jeu installé est à part, et c\'est dit avant');
    await shot(g, 'iphone-portrait');
    await page.click('#poGo');
    const t = await page.evaluate(() => ({ go: document.getElementById('poGo').classList.contains('hidden'), steps: [...document.querySelectorAll('#poSteps li span')].map((e) => e.textContent), note: !document.getElementById('poNote').classList.contains('hidden') }));
    ok(t.steps.length === 3 && /Partager/.test(t.steps[0]) && /accueil/.test(t.steps[1]) && t.go && t.note, "« Installer » : Partager, « Sur l'écran d'accueil », Ajouter, la note sur l'orientation");
    const r = await page.evaluate(() => { const o = document.getElementById('pwaOffer'), rot = document.getElementById('rotate'), b = document.getElementById('poNo').getBoundingClientRect(); return { z: +getComputedStyle(o).zIndex > +getComputedStyle(rot).zIndex, rot: getComputedStyle(rot).display !== 'none', no: b.bottom <= innerHeight + 1 }; });
    ok(r.rot && r.z, 'portrait : « Tournez votre appareil » existe mais la fenêtre passe devant');
    ok(r.no, 'portrait : « Jouer maintenant » reste atteignable sous les gestes');
    ok(/à part de celle de Safari/.test(await txt(page, 'poLead')), 'iPhone : les gestes le redisent (« ' + (await txt(page, 'poLead')) + ' »)');
    await shot(g, 'iphone-gestes');
    await page.setViewportSize({ width: 844, height: 390 }); await shot(g, 'iphone');
    ok(await page.evaluate(() => { const b = document.getElementById('poNo').getBoundingClientRect(); return b.bottom <= innerHeight + 1 || document.getElementById('pwaOffer').scrollHeight > innerHeight; }), 'paysage : tout est atteignable (défilement au besoin)');
    await g.browser.close();
  }

  // 4 bis. iPad en paysage (4:3) : reconnu malgré son agent de Mac
  {
    const g = await open({ ua: IPAD, init: IPAD_INIT, w: 1024, h: 768, gate: true }), { page } = g;
    ok(await wait(page, "!document.getElementById('pwaOffer').classList.contains('hidden')", 8000), 'iPad : la fenêtre s\'ouvre');
    await page.click('#poGo');
    const t = await page.evaluate(() => ({ steps: [...document.querySelectorAll('#poSteps li span')].map((e) => e.textContent), note: document.getElementById('poNote').textContent, no: document.getElementById('poNo').getBoundingClientRect().bottom <= innerHeight + 1 }));
    ok(t.steps.length === 3 && /Partager/.test(t.steps[0]) && /iPad/.test(t.note) && t.no, `iPad : reconnu comme iOS, les gestes de Safari, la note sur l'orientation (${t.note}), tout à l'écran`);
    await shot(g, 'ipad');
    await g.browser.close();
  }

  // 5. jeu lancé depuis l'icône (mode application) : pas de fenêtre, le jeu démarre, et on s'en souvient pour le navigateur
  {
    const g = await open({ init: STANDALONE, gate: true, pwa: true }), { page } = g;
    ok(await wait(page, MENU, 120000), 'application installée : le jeu démarre sans fenêtre');
    await page.waitForTimeout(1500);
    ok(!(await gateOpen(page)) && !(await shown(page, 'pwaCard')), 'application installée : ni fenêtre ni carte');
    ok(await page.evaluate(() => +localStorage.getItem('dc_pwa_in') > 0), "lancé depuis l'icône : mémorisé pour le navigateur du même téléphone");
    await g.browser.close();
  }

  // 6. déjà installé (vu depuis l'icône), mais ouvert dans le navigateur : on dit d'ouvrir l'icône, jouer ici reste offert
  {
    const g = await open({ gate: true, init: "try{localStorage.setItem('dc_pwa_in', String(Date.now()))}catch(e){}" }), { page } = g;
    ok(await gateOpen(page), 'installé mais ouvert dans le navigateur : fenêtre');
    const t = await page.evaluate(() => ({ title: document.getElementById('poTitle').textContent, no: document.getElementById('poNo').getClientRects().length > 0, go: document.getElementById('poGo').classList.contains('hidden') }));
    ok(t.title === 'Le jeu est déjà installé' && t.no && t.go, `« ${t.title} » : « Jouer maintenant » offert, pas de bouton Installer`);
    await g.browser.close();
  }

  // 7. liens : vérification de compte et invitation à un salon, aucune fenêtre ; le code du salon est retenu pour l'application
  {
    const g = await open({ gate: true, url: `${base}/breachline.html?verif=abc123` }), { page } = g;
    ok(await wait(page, MENU, 120000) && !(await gateOpen(page)), 'lien de vérification de compte : pas de fenêtre, le jeu démarre');
    await g.browser.close();
    const g2 = await open({ gate: true, url: `${base}/breachline.html?salon=ABCDE` });
    const kept = await g2.page.evaluate(() => JSON.parse(localStorage.getItem('dc_salon') || 'null'));
    ok(await wait(g2.page, MENU, 120000) && !(await gateOpen(g2.page)), "invitation à un salon : aucune fenêtre, un ami attend");
    ok(kept && kept.c === 'ABCDE', `le code du salon est retenu pour l'application (${kept && kept.c})`);
    const code = await g2.page.evaluate(() => { localStorage.setItem('dc_salon', JSON.stringify({ c: 'ABCDE', t: Date.now() })); PWA.standalone = true; return pwaSalon(); });
    ok(code === 'ABCDE', "l'application retrouve le code du salon");
    ok(await g2.page.evaluate(() => { PWA.standalone = true; return pwaSalon(); }) === null, 'et ne le rejoue pas');
    await g2.browser.close();
  }

  // 8. ordinateur : jamais
  {
    const g = await openGame({ url: `${base}/breachline.html`, w: 960, h: 540, settings: { quality: 'low', lang: 'fr' }, noHdri: true, noMap: true }), { page } = g;
    await announce(page); await page.waitForTimeout(3000);
    ok(!(await gateOpen(page)) && !(await shown(page, 'pwaCard')), "ordinateur : ni fenêtre ni carte, même si le navigateur annonce l'installation");
    await g.browser.close();
  }
  srv.close();
  console.log(fails ? `${fails} échec(s)` : 'tout est bon');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
