/* La souris prise, rendue et reprise (LOCK, src/09-game.js) : node souris.js   (PAGE=autre version)
   Une partie solo, la vraie capture du navigateur, et les refus que les navigateurs opposent, reproduits (sans carte graphique, un vrai clic arrive trop tard
   pour tomber dans la seconde qui suit Échap). Vérifie :
   - ÉCHAP, REPRISE RAPIDE : Chrome refuse toute capture pendant 1,25 s après Échap, même à un geste. Une touche gardée enfoncée ne compte pas deux refus
     (jusqu'à la 6.5.1, la souris restait libre jusqu'au rechargement de la page) ; la souris revient, à la touche ou d'elle-même ;
   - REFUS SANS FIN (un cadre isolé l'interdit) : deux gestes refusés, et la partie se joue au curseur, avec sa note ;
   - SANS GESTE : Firefox ne voit pas de geste dans une flèche, Maj ou Ctrl. Après une pause ouverte à la manette, leurs refus ne comptent pas, et une lettre
     redonne la souris ;
   - P juste après une reprise : la pause s'ouvre, la souris est rendue ;
   - REPRISE À LA MANETTE : la gâchette pressée aussitôt tire ; à la souris, le second clic d'un double clic reste ignoré. */
const { openGame } = require('./common');
let fails = 0; const ok = (c, m, d) => { if (!c) fails++; console.log(`${c ? 'ok    :' : 'ECHEC :'} ${m}${d === undefined ? '' : ' ' + JSON.stringify(d)}`); };
(async () => {
  const { browser, page, logs } = await openGame({ page: process.env.PAGE, w: 640, h: 360, noHdri: true, settings: { quality: 'low', lang: 'fr', map: 'sable', mode: 'tdm', difficulty: 0 } });
  await page.waitForFunction(() => VTHUMB.ready && !VTHUMB.busy, null, { timeout: 300000, polling: 500 }).catch(() => console.log('vignettes encore en cours'));
  await page.evaluate(() => { startMatch({}); PL.ent.protT = 1e9; }); await page.waitForFunction(() => MATCH.state === 'playing', null, { timeout: 60000, polling: 100 });
  // l'image coupée, les minuteurs du jeu et la capture gardent leur vrai rythme
  await page.evaluate(() => { GPUX.halt = true; }); await page.waitForTimeout(1500);
  for (let i = 0; i < 12 && !(await page.evaluate(() => !!document.pointerLockElement)); i++) { await page.mouse.click(320, 180); await page.waitForTimeout(400); }
  ok(await page.evaluate(() => !!document.pointerLockElement), 'un clic prend la souris');
  await page.evaluate(() => {
    const vraie = canvas.requestPointerLock.bind(canvas), N = window.__nav = { refuse: () => false, n: 0, refus: 0 };
    canvas.requestPointerLock = (o) => { N.n++; if (!N.refuse()) return vraie(o); N.refus++; document.dispatchEvent(new Event('pointerlockerror')); return Promise.reject(new DOMException('capture refusée', 'SecurityError')); };
    window.__geste = true; userGesture = () => window.__geste;
    window.nap = (ms) => new Promise((r) => setTimeout(r, ms)); window.prise = () => !!document.pointerLockElement;
    window.tape = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true })); };
    window.quand = async (f, ms) => { const t = performance.now(); while (performance.now() - t < ms) { if (f()) return true; await nap(10); } return false; };
    window.echap = async () => { const t = performance.now(); N.refuse = () => performance.now() - t < 1250; N.refus = 0; LOCK.scriptExit = false; document.exitPointerLock(); await quand(() => MATCH.state === 'paused', 1000); return t; }; // Échap : c'est le navigateur qui défait la capture
    window.dit = (t) => ({ etat: MATCH.state, prise: prise(), curseur: LOCK.fallback, comptes: LOCK.fails, refus: N.refus, note: $('lockNote').classList.contains('show'), invite: $('lockPrompt').classList.contains('show'), ms: Math.round(performance.now() - t) });
    window.neuf = async () => { N.refuse = () => false; window.__geste = true; PAD.drive = false; clearTimeout(LOCK.again); LOCK.again = 0; LOCK.fallback = false; LOCK.fails = 0; LOCK.quiet = false; LOCK.lostT = -1e9; $('lockNote').classList.remove('show'); if (MATCH.state === 'paused') resumeGame(); await nap(700); if (!prise()) { requestLock(true); await quand(prise, 3000); } await nap(100); return prise() && MATCH.state === 'playing'; };
  });
  // ---------- ÉCHAP, REPRISE RAPIDE ----------
  const a = await page.evaluate(async () => { const t = await echap(), p = MATCH.state; await nap(150); resumeGame(); await nap(120); tape('KeyW'); for (let i = 0; i < 6; i++) { await nap(60); tape('KeyW'); } const pendant = dit(t); for (let i = 0; i < 40 && !prise(); i++) { await nap(60); tape('KeyW'); } return { pause: p, pendant, apres: dit(t) }; });
  ok(a.pause === 'paused' && a.pendant.refus >= 3 && !a.pendant.curseur && !a.pendant.comptes && !a.pendant.invite && a.apres.prise && !a.apres.curseur && !a.apres.note && a.apres.ms < 2000, 'Échap, reprise aussitôt, une touche gardée enfoncée : la souris revient dès que le navigateur l\'accorde', a);
  ok(await page.evaluate(() => neuf()), 'la partie continue, souris prise');
  const b = await page.evaluate(async () => { const t = await echap(); await nap(150); resumeGame(); await nap(120); tape('KeyW'); await nap(60); tape('ShiftLeft'); await quand(prise, 4000); return dit(t); });
  ok(b.prise && !b.curseur && !b.comptes && b.refus >= 2 && b.ms < 3000, 'deux touches, puis plus rien : la souris revient d\'elle-même', b); await page.evaluate(() => neuf());
  // ---------- REFUS SANS FIN ----------
  const c = await page.evaluate(async () => { const t = await echap(); __nav.refuse = () => true; await nap(1600); resumeGame(); await nap(200); const l = [dit(t)]; tape('KeyW'); await nap(50); l.push(dit(t)); tape('KeyD'); await nap(50); l.push(dit(t)); return l; });
  ok(!c[0].curseur && c[1].comptes === 1 && c[1].invite && !c[1].curseur && c[2].curseur && c[2].note && !c[2].invite, 'la capture est refusée à chaque geste : au second, la partie se joue au curseur, avec sa note', c); ok(await page.evaluate(() => neuf()), 'le navigateur l\'accorde de nouveau : souris prise');
  // ---------- SANS GESTE ----------
  const d = await page.evaluate(async () => { const t = performance.now(); PAD.drive = true; pauseGame(); await quand(() => !prise(), 2000); const p = [MATCH.state, prise()].join(); window.__geste = false; __nav.refus = 0; __nav.refuse = () => !window.__geste; resumeGame(); await nap(150); PAD.drive = false; for (const k of ['ArrowLeft', 'ArrowLeft', 'ShiftLeft', 'ControlLeft', 'ArrowUp']) { tape(k); await nap(40); } const sans = dit(t); window.__geste = true; tape('KeyW'); await quand(prise, 2000); return { pause: p, sans, avec: dit(t) }; });
  ok(d.pause === 'paused,false' && !d.sans.curseur && !d.sans.comptes && !d.sans.prise && d.avec.prise && !d.avec.curseur, 'des touches qui ne sont pas des gestes : aucun refus compté, et une lettre redonne la souris', d); await page.evaluate(() => neuf());
  // ---------- P JUSTE APRÈS UNE REPRISE ----------
  const e = await page.evaluate(async () => { const t = performance.now(); pauseGame(); await quand(() => !prise(), 2000); await nap(200); resumeGame(); const r = await quand(prise, 400); tape('KeyP'); await nap(400); const x = dit(t); resumeGame(); const y = await quand(prise, 2000); return { reprise: r, p: x, apres: y }; });
  ok(e.reprise && e.p.etat === 'paused' && !e.p.prise && e.apres, 'P juste après une reprise : la pause s\'ouvre et rend la souris, la reprise la reprend', e); await page.evaluate(() => neuf());
  // ---------- LA GÂCHETTE À LA REPRISE ----------
  const f = await page.evaluate(async () => { const r = []; for (const m of [true, false]) { PAD.drive = m; pauseGame(); await quand(() => !prise(), 2000); await nap(150); PL.noFireT = 0; resumeGame(); const p = await quand(prise, 2000); r.push([p, PL.noFireT > performance.now()].join()); await nap(600); } PAD.drive = false; return r; });
  ok(f.join(' ') === 'true,false true,true', 'reprise à la manette : la gâchette pressée aussitôt tire ; à la souris, le second clic reste ignoré', f);
  const errs = logs.filter((l) => l.includes('pageerror')); ok(!errs.length, 'aucune erreur de page', errs.slice(0, 3));
  await browser.close(); console.log(fails ? fails + ' échec(s)' : 'tout est bon'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ERREUR', e); process.exit(2); });
