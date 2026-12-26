/* Contrôle de la désignation et de l'anneau des ordres (src/09mb-pings.js) : node tools/dev/visual/designation.js [parties...]
   Parties (toutes par défaut) :
   - cibles : ce que l'on regarde (pingResolve), dans des centaines de situations tirées au hasard, toujours les mêmes. Khamsin en domination :
     un ennemi en vue, visé juste ou à côté, est toujours marqué ; derrière un mur ou un fumigène, jamais ; armes au sol, lettre et sol des points,
     panneaux fragiles. La ferme en survie : un mort derrière le maïs, ou qui dort encore, n'est jamais marqué ; réserves, objectifs, largage,
     ouvertures vides et clouées ;
   - eau : à Kervenec (la mer) et à Simoun (un bassin), un endroit visé sur l'eau se marque à la surface, sous le réticule, jamais au fond ;
   - gestes : la vraie page, au clavier, au clic du milieu et à la manette simulée : appui bref, appui tenu, choix du secteur sans que la vue
     tourne, retour au centre, annulations, dispositions de la manette, touche déjà prise, refus (match à mort, mort, pause, discussion, carte de
     frappe, drone, mecha, décompte, migration), à terre en survie, anti-spam, « Danger », remplacements, marques d'autrui, « Repérage », bots
     prévenus sans bouger, conseil des premières parties, rien qui reste à la fin ;
   - anneau : à 1280x720, 1366x768, 1920x1080 et 2560x1080, à l'interface agrandie (130 %) sur deux petits écrans et sur trois téléphones, en français et
     en anglais : il ne touche ni la mini-carte, ni le fil, ni le score, ni les munitions, ni les séries, ni la discussion, ni la santé, ni un bouton ; ce
     qu'il couvrirait se cache puis revient ; les libellés tiennent dans leur secteur et font au moins 14 px ; huit marques au bord de l'écran y restent
     entières ; en survie, rien de son propre HUD n'est recouvert non plus ;
   - cout : une image avec huit marques, un appui.
   Le bouton au doigt est contrôlé par tactile.js, la manette dans une vraie partie par manette.js, le réseau par ordres-reseau.js.
   Sort avec un code d'erreur s'il y a un échec. */
const { openGame } = require('./common');
const WANT = process.argv.slice(2), on = (p) => !WANT.length || WANT.includes(p);
let fails = 0; const T0 = Date.now();
const ok = (c, msg, x) => { if (!c) fails++; console.log((c ? 'ok    : ' : 'ECHEC : ') + msg + (x === undefined ? '' : ' ' + JSON.stringify(x))); };
/* Page sans boucle d'images (GPUX.halt) : le banc fait avancer la partie lui-même, matchTick par matchTick */
async function open(settings, o = {}) {
  const g = await openGame({ page: process.env.PAGE, w: o.w || 640, h: o.h || 360, noHdri: true, settings: Object.assign({ quality: 'low', lang: 'fr', minutes: 10, difficulty: 2 }, settings) });
  await g.page.evaluate(() => {
    GPUX.halt = true; LOCK.fallback = true; startMatch({});
    let s = 5; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    window.BD = {
      R, node: () => { for (;;) { const id = Math.floor(R() * NAV.count); if (NAV.comp[id] === NAV.mainComp) return new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]); } },
      tick: (n = 1, f) => { for (let i = 0; i < n; i++) { if (f) f(i); matchTick(1 / 30, false); } pingMarksUpdate(1 / 30); },
      foes: () => entities.filter((e) => !allied(e, PL.ent) && !e.isPlayer), mates: () => entities.filter((e) => e !== PL.ent && !e.off && allied(e, PL.ent)),
      reset: () => { PING.list.length = 0; PING.tok = 3; PING.tokT = 0; PING.at = -1e9; PING.last = null; pingCancel(); },
    };
  });
  return g;
}
const finish = async (g, n) => { const e = g.logs.filter((l) => /pageerror/.test(l)); ok(!e.length, n + ' : aucune erreur de page', e.length ? e.slice(0, 3) : undefined); await g.browser.close(); };

/* ---------- Cibles ---------- */
const cibles = (mode) => {
  const B = window.BD, E = PL.ent, out = {}, eye = new V3(), dir = new V3(), t = new V3();
  BD.tick(30, () => { E.health = 1e9; }); window.updateBot = () => {};
  const stand = (p) => { E.pos.copy(p); eye.set(p.x, p.y + 1.6, p.z); }, look = (x, y, z) => { dir.set(x - eye.x, y - eye.y, z - eye.z).normalize(); };
  const cnt = (o, k) => { o[k] = (o[k] || 0) + 1; }, res = () => pingResolve(E, eye, dir) || { k: 'rien' };
  const foes = B.foes(), f = foes[0]; for (const e of foes) if (e !== f) { e.alive = false; e.off = true; }
  f.off = false; f.zSleep = false; f.alive = true; f.inMecha = null;
  const pose = (p) => { f.pos.copy(p); f.vel.set(0, 0, 0); f.crouch = false; animSoldier(f, 1 / 30); return [entChest(f, new V3()), entHead(f, new V3())]; };
  const free = (c) => lineClear(eye, c) && !cornBlocks(eye, c) && !smokeBlocks(eye, c);
  // un ennemi en vue, visé juste puis à côté (jusqu'à 0,7 m ou 6 % de la distance) ; caché, visé juste
  const A = { enVue: {}, aCote: {}, cache: {} }; let vus = 0, caches = 0;
  for (let q = 0; q < 9000 && (vus < 150 || caches < 300); q++) {
    const a = B.node(), b = B.node(), d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 5 || d > 60) continue;
    stand(a); const [c, h] = pose(b), sees = free(c) && free(h), hid = !lineClear(eye, c) && !lineClear(eye, h);
    if (sees && vus < 150) { vus++; look(c.x, c.y, c.z); cnt(A.enVue, res().k); const k = Math.min(0.7, d * 0.06), px = -dir.z, pz = dir.x, n = Math.hypot(px, pz) || 1; look(c.x + px / n * k, c.y, c.z + pz / n * k); cnt(A.aCote, res().k); }
    else if (hid && caches < 300) { caches++; look(c.x, c.y, c.z); cnt(A.cache, res().k); }
  }
  out.ennemi = Object.assign({ vus, caches }, A);
  // un fumigène entre les deux : jamais marqué, et l'endroit rendu est de ce côté du nuage
  { const o = {}; let n = 0, au = 0; for (let q = 0; q < 6000 && n < 40; q++) { const a = B.node(), b = B.node(), d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 16 || d > 45) continue; stand(a); const [c, h] = pose(b); if (!lineClear(eye, c) || cornBlocks(eye, c)) continue; SMOKES.length = 0; SMOKES.push({ p: new V3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), t: 3, emitT: 0 }); if (!smokeBlocks(eye, c) || !smokeBlocks(eye, h)) continue; n++; look(c.x, c.y, c.z); const x = res(); cnt(o, x.k); if (x.k === 'lieu' && Math.hypot(x.x - a.x, x.z - a.z) > d / 2) au++; } SMOKES.length = 0; out.fumee = { cas: n, resultat: o, auDela: au }; }
  if (mode === 'zombie') {
    // derrière le maïs : le corps entier, son devant compris (un demi-mètre avant la poitrine) ; à la lisière, où l'on en voit le devant, rien n'est exigé
    const o = {}, dort = {}, lis = {}; let n = 0, m = 0;
    for (let q = 0; q < 20000 && n < 80; q++) {
      const a = B.node(), b = B.node(), d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 6 || d > 50) continue; stand(a); const [c, h] = pose(b); if (!cornBlocks(eye, c) || !cornBlocks(eye, h) || !lineClear(eye, c)) continue;
      look(c.x, c.y, c.z); const k = res().k; if (cornBlocks(eye, t.copy(c).addScaledVector(dir, -0.5))) { n++; cnt(o, k); } else cnt(lis, k);
    }
    out.mais = { cas: n, resultat: o, lisiere: lis };
    f.zSleep = true; for (let q = 0; q < 9000 && m < 25; q++) { const a = B.node(), b = B.node(), d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 5 || d > 40) continue; stand(a); const [c, h] = pose(b); if (!free(c) || !free(h)) continue; m++; look(c.x, c.y, c.z); cnt(dort, res().k); } f.zSleep = false;
    out.endormi = { cas: m, resultat: dort };
  }
  f.alive = false; f.off = true;
  // un objet, d'une place d'où on le voit
  const nearOf = (x, y, z, r0, r1) => { for (let q = 0; q < 4000; q++) { const p = B.node(), d = Math.hypot(p.x - x, p.z - z); if (d < r0 || d > r1 || Math.abs(p.y - y) > 1.5) continue; stand(p); if (free(t.set(x + (eye.x - x) * 0.08, y + 0.05, z + (eye.z - z) * 0.08))) return true; } return false; };
  const test = (L, r0, r1) => { const o = {}; let sans = 0; for (const q of L) { if (!nearOf(q[0], q[1], q[2], r0, r1)) { sans++; continue; } look(q[0], q[1], q[2]); const x = res(); cnt(o, x.k + (q[3] !== undefined && x.ref !== q[3] ? ' (autre)' : '')); } return { cas: L.length - sans, resultat: o }; };
  { const defs = Object.values(WEAPONS), P = []; clearDrops(); for (let i = 0; i < 14; i++) { const p = B.node(), def = defs[(i * 5 + 3) % defs.length], d = dropWeapon(def, 20, 40, new V3(p.x, p.y + 0.06, p.z), new THREE.Quaternion(), new V3()); if (!d) continue; d.landed = true; P.push([p.x, p.y + 0.16, p.z, def.id]); } out.arme = test(P, 2, 12); clearDrops(); }
  if (mode === 'dom') { // la lettre d'où qu'on soit ; le sol de la zone, huit places par point d'où on le voit
    const o = {}, w = {}, far = (p) => { const a = B.node(); if (Math.hypot(a.x - p.x, a.z - p.z) < 10) return false; stand(a); return true; };
    for (const p of DOM.pts) {
      for (let i = 0; i < 25; i++) if (far(p)) { look(p.x, p.y + 3.4, p.z); const x = res(); cnt(o, x.k + (x.ref === p.i ? '' : ' (autre)')); }
      for (let i = 0, n = 0; i < 1500 && n < 8; i++) if (far(p) && lineClear(eye, t.set(p.x, p.y + 0.25, p.z))) { n++; look(p.x, p.y + 0.1, p.z); const x = res(); cnt(w, x.k + (x.ref === p.i ? '' : ' (autre)')); }
    }
    out.lettre = o; out.solDuPoint = w;
  }
  if (BRCH.list.length) out.panneau = test(BRCH.list.map((b) => [b.c.x, b.c.y, b.c.z, b.id]), 2, 10);
  if (mode === 'zombie') {
    out.reserve = test(SURV.caches.filter((c) => c.left > 0 && c.kind !== 'drop').map((c) => [c.x, (c.y || 0) + 0.35, c.z, c.id]), 1.5, 9);
    out.objectif = test(SURV.objs.map((q, i) => [q.x, (q.y || 0) + 0.8, q.z, i]), 2, 12);
    { const o = {}; let n = 0; for (let q = 0; q < 14; q++) { const P = B.node(), g = groundHeight(P.x, P.z, 2, 0.3); SV.drop = [P.x, P.z]; if (P.y > 1 || !nearOf(P.x, g + 0.5, P.z, 3, 25)) continue; n++; look(P.x, g + 0.5, P.z); cnt(o, res().k); } out.largage = { cas: n, resultat: o }; SV.drop = null; }
    const face = (op) => { const v = survOpenFace(op, new V3()); return [v.x, v.y, v.z, op.id]; }, ops = SURV.open.filter((o) => !survOpenWalled(o));
    out.ouverture = test(ops.map(face), 1.5, 7); for (const op of ops) for (let i = 0; i < 3; i++) { SURV_RES.planks = 9; survApply('nail', op.id, E); } out.ouvertureClouee = test(ops.map(face), 1.5, 7);
    // la marque d'une ouverture est à hauteur d'homme, son ordre au plancher
    { const op = ops[0], F = face(op); nearOf(F[0], F[1], F[2], 1.5, 7); look(F[0], F[1], F[2]); const x = res(); out.plancher = [x.k, +(x.y - op.fl).toFixed(2)]; }
  }
  // une fenêtre à l'étage : la marque reste au point visé, l'ordre va au sol ; le ciel : rien
  { let n = 0, haut = 0, sol = 0; for (let q = 0; q < 6000 && n < 40; q++) { stand(B.node()); dir.set(B.R() * 2 - 1, 0.18 + B.R() * 0.3, B.R() * 2 - 1).normalize(); const w = rayWorld(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 60, 1); if (!w || Math.abs(w.ny) > 0.5 || w.t < 6 || cornBlocks(eye, t.copy(eye).addScaledVector(dir, w.t))) continue; const hy = eye.y + dir.y * w.t, x = res(); if (x.k !== 'lieu' || hy - x.y < 1.7) continue; n++; if (Math.abs(x.y + x.h - hy) < 0.05) haut++; if (Math.abs(x.y - groundHeight(x.x, x.z, x.y + 0.1, 0.2)) < 0.35) sol++; } out.mur = { cas: n, auPointVise: haut, ordreAuSol: sol }; }
  stand(B.node()); dir.set(0.01, 1, 0.01).normalize(); { let c = 0; for (let q = 0; q < 200 && !c; q++) { stand(B.node()); if (!rayWorld(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 150, 1)) { c = 1; out.ciel = res().k; } } }
  return out;
};
async function partCibles() {
  for (const [map, mode] of [['sable', 'dom'], ['ferme', 'zombie']]) {
    const g = await open({ map, mode, limitDom: 200, limitZombie: 10, survMates: 2 });
    try {
      const r = await g.page.evaluate(cibles, mode), n = (o, k) => (o && o[k]) || 0, part = (x, k) => x.cas > 0 && n(x.resultat, k) >= Math.ceil(x.cas * 0.9), nom = map + ', ';
      ok(r.ennemi.vus === 150 && n(r.ennemi.enVue, 'foe') === 150, nom + '150 ennemis en vue de 5 à 60 m, visés : tous marqués', r.ennemi.enVue);
      ok(n(r.ennemi.aCote, 'foe') >= 147, nom + 'les mêmes, visés un peu à côté : marqués', r.ennemi.aCote);
      ok(r.ennemi.caches === 300 && !n(r.ennemi.cache, 'foe'), nom + '300 ennemis derrière un mur : jamais marqués', r.ennemi.cache);
      ok(r.fumee.cas >= 20 && !n(r.fumee.resultat, 'foe') && !r.fumee.auDela, nom + 'derrière un fumigène : jamais marqués, et l\'endroit rendu reste devant le nuage', r.fumee);
      ok(part(r.arme, 'arme'), nom + 'armes au sol, la bonne arme : au moins 9 sur 10', r.arme);
      if (mode === 'dom') { ok(!Object.keys(r.lettre).some((k) => k !== 'dom'), nom + 'la lettre d\'un point, même derrière un mur : ce point', r.lettre); const S = Object.values(r.solDuPoint).reduce((x, y) => x + y, 0); ok(S >= 15 && n(r.solDuPoint, 'dom') >= S * 0.9, nom + 'le sol de sa zone : ce point (ou celui dont la lettre est au même endroit de l\'écran), au moins 9 sur 10', r.solDuPoint); }
      if (r.panneau) ok(part(r.panneau, 'breche'), nom + 'panneaux fragiles : au moins 9 sur 10', r.panneau);
      if (mode === 'zombie') {
        ok(r.mais.cas === 80 && !n(r.mais.resultat, 'foe'), nom + '80 morts derrière le maïs : jamais marqués', r.mais);
        ok(r.endormi.cas === 25 && !n(r.endormi.resultat, 'foe'), nom + '25 morts endormis, en pleine vue : jamais trahis', r.endormi);
        ok(part(r.reserve, 'caisse'), nom + 'réserves', r.reserve); ok(part(r.objectif, 'objectif'), nom + 'objectifs', r.objectif); ok(part(r.largage, 'largage'), nom + 'largages', r.largage);
        ok(part(r.ouverture, 'ouverture'), nom + 'ouvertures vides', r.ouverture); ok(part(r.ouvertureClouee, 'ouverture'), nom + 'ouvertures clouées', r.ouvertureClouee); ok(r.plancher[0] === 'ouverture' && r.plancher[1] === 0, nom + 'l\'ordre d\'une ouverture va au plancher', r.plancher);
      }
      ok(r.mur.cas >= 20 && r.mur.auPointVise === r.mur.cas && r.mur.ordreAuSol === r.mur.cas, nom + 'haut sur un mur : la marque au point visé, l\'ordre au sol', r.mur);
      ok(r.ciel === undefined || r.ciel === 'rien', nom + 'le ciel : rien', r.ciel);
    } finally { await finish(g, map); }
  }
}

/* ---------- Eau ---------- */
/* Des places tirées au hasard, le regard vers le bas, tombé sur l'eau entre 4 et 90 m : la marque, 30 cm au-dessus de l'endroit rendu, se compare au point visé */
const eau = () => {
  const B = window.BD, E = PL.ent, eye = new V3(), d = new V3(), v = new V3(), o = { cas: 0, genres: {}, surface: 0, ecartPx: 0, fond: 0 }; for (const e of B.foes()) { e.alive = false; e.off = true; }
  for (let q = 0; q < 200000 && o.cas < 80; q++) {
    const p = B.node(), a = B.R() * TAU, t = 0.03 + B.R() * 0.4; eye.set(p.x, p.y + 1.6, p.z); d.set(Math.sin(a) * Math.cos(t), -Math.sin(t), Math.cos(a) * Math.cos(t));
    const w = rayWorld(eye.x, eye.y, eye.z, d.x, d.y, d.z, 90, 1); if (!w || w.m !== 'water' || w.t < 4) continue;
    const T = w.t, y = eye.y + d.y * T, g = groundHeight(eye.x + d.x * T, eye.z + d.z * T, y + 0.2, 0.2); E.pos.copy(p); const m = pingResolve(E, eye, d); o.cas++; const k = m ? m.k : 'rien'; o.genres[k] = (o.genres[k] || 0) + 1; if (k !== 'lieu') continue;
    if (Math.abs(m.y - y) < 0.31 && !m.h) o.surface++; o.fond = Math.max(o.fond, +(y - g).toFixed(2));
    o.ecartPx = Math.max(o.ecartPx, Math.round(Math.acos(Math.min(1, v.set(m.x - eye.x, m.y + 0.3 - eye.y, m.z - eye.z).normalize().dot(d))) * 899)); // (en pixels d'un écran de 1080 lignes)
  }
  return o;
};
async function partEau() {
  for (const map of ['embruns', 'simoun']) {
    const g = await open({ map, mode: 'tdm' });
    try { const r = await g.page.evaluate(eau); ok(r.cas === 80 && r.surface === (r.genres.lieu || 0) && r.surface >= 60 && r.ecartPx <= 70, `${map}, 80 places visées sur l'eau : la marque à la surface, sous le réticule, jamais au fond`, r); } finally { await finish(g, 'eau, ' + map); }
  }
}

/* ---------- Gestes ---------- */
/* Scène : Khamsin en domination, le joueur à 20 à 38 m d'un point qu'il voit, un ennemi en vue, trois alliés autour ; les bots figés (updateBot vide) */
function scene() {
  const B = window.BD, E = PL.ent; B.tick(20, () => { E.health = 1e9; }); E.health = 100; if (!window.updateBot0) window.updateBot0 = updateBot; window.updateBot = () => {};
  const eye = new V3(), t = new V3(); let P = DOM.pts[1], at = null;
  for (const i of [1, 0, 2]) for (let q = 0; q < 4000 && !at; q++) { P = DOM.pts[i]; const n = B.node(), d = Math.hypot(n.x - P.x, n.z - P.z); if (d < 20 || d > 38) continue; eye.set(n.x, n.y + 1.6, n.z); if (lineClear(eye, t.set(P.x, P.y + 1.3, P.z)) && lineClear(eye, t.set(P.x + (n.x - P.x) * 0.55, P.y + 0.4, P.z + (n.z - P.z) * 0.55))) at = n; }
  const f = B.foes()[0], M = B.mates(); for (const e of B.foes()) if (e !== f) { e.alive = false; e.off = true; }
  let fp = null; for (let q = 0; q < 6000 && !fp; q++) { const n = B.node(), d = Math.hypot(n.x - at.x, n.z - at.z); if (d < 9 || d > 30 || Math.hypot(n.x - P.x, n.z - P.z) < 9) continue; eye.set(at.x, at.y + 1.6, at.z); if (lineClear(eye, t.set(n.x, n.y + 1.4, n.z)) && lineClear(eye, t.set(n.x, n.y + 0.6, n.z))) fp = n; }
  f.pos.copy(fp); f.vel.set(0, 0, 0);
  window.S = {
    at, f, P, M,
    tick: (n = 1) => { for (let i = 0; i < n; i++) { E.pos.copy(at); E.vel.set(0, 0, 0); E.vy = 0; E.health = 100; if (f.alive) { f.pos.copy(fp); f.vel.set(0, 0, 0); f.input.mx = f.input.mz = 0; animSoldier(f, 1 / 30); } matchTick(1 / 30, false); } camera.updateMatrixWorld(); pingMarksUpdate(1 / 30); },
    look: (x, y, z) => { PL.yaw = E.yaw = Math.atan2(-(x - at.x), -(z - at.z)); PL.pitch = Math.atan2(y - (at.y + 1.6), Math.hypot(x - at.x, z - at.z)); S.tick(2); },
    foe: () => S.look(fp.x, fp.y + 1.2, fp.z), pt: () => S.look(P.x, P.y + 0.3, P.z),
    clean: () => { B.reset(); ordreClear(); S.tick(1); }, marks: () => PING.list.map((m) => m.k), ords: () => entities.filter((e) => e.ord).map((e) => e.ord.k + (e.ord.dom >= 0 ? e.ord.dom : '')),
  };
  S.tick(2); return { point: P.name, d: +Math.hypot(P.x - at.x, P.z - at.z).toFixed(1), allies: M.length };
}
async function partGestes() {
  let g = await open({ map: 'sable', mode: 'dom', limitDom: 200 }), { page } = g;
  const ev = (f, a) => page.evaluate(f, a), wait = (ms) => page.waitForTimeout(ms);
  try {
    console.log('scène', JSON.stringify(await ev(scene)));
    // ---------- clavier et souris ----------
    await ev(() => { S.clean(); S.foe(); });
    await page.keyboard.down('KeyX'); await wait(40); await page.keyboard.up('KeyX');
    ok(await ev(() => PING.list.length === 1 && PING.list[0].k === 'foe' && PING.list[0].ref === S.f && !PING.btn), 'clavier, X bref : une marque sur l\'ennemi visé', await ev(() => S.marks()));
    ok(await ev(() => !entities.some((e) => e.ord)), 'un appui bref ne donne aucun ordre');
    // la cible est celle de l'appui, pas celle du relâchement
    await ev(() => { S.clean(); S.foe(); }); await page.keyboard.down('KeyX'); await ev(() => { PL.yaw += 1.2; S.tick(1); }); await page.keyboard.up('KeyX');
    ok(await ev(() => S.marks().join() === 'foe'), 'la vue a tourné pendant l\'appui : la marque va à ce que l\'on visait à l\'appui', await ev(() => S.marks()));
    const mouse = (dx, dy) => ev(([x, y]) => { dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y })); S.tick(1); }, [dx, dy]);
    const mdown = (b) => ev((b) => { const e = new MouseEvent('mousedown', { button: b, bubbles: true, cancelable: true }); canvas.dispatchEvent(e); return e.defaultPrevented; }, b), mup = (b) => ev((b) => { dispatchEvent(new MouseEvent('mouseup', { button: b })); }, b);
    for (const [nom, press, release] of [['clavier', () => page.keyboard.down('KeyX'), () => page.keyboard.up('KeyX')], ['clic du milieu', () => mdown(1), () => mup(1)]]) {
      await ev(() => { S.clean(); S.pt(); }); const pd = await press(); await wait(300); await ev(() => S.tick(1));
      const y0 = await ev(() => [PL.yaw, PL.pitch]);
      ok(await ev(() => PING.wheel && $('ordWheel').classList.contains('show') && $('hud').classList.contains('ordre') && PING.sec === -1), `${nom}, maintenu 0,3 s : l'anneau s'ouvre, rien n'est choisi`, await ev(() => PING.aim && PING.aim.k));
      if (nom !== 'clavier') { ok(pd === true, 'clic du milieu : le défilement automatique du navigateur est retenu'); const w0 = await ev(() => PL.cur); await ev(() => { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true })); S.tick(3); }); ok(await ev((c) => PL.cur === c && PL.switching <= 0, w0), 'la molette tournée pendant l\'appui ne change pas d\'arme'); }
      const secs = []; for (const [x, y] of [[60, 5], [-140, -4], [80, -75], [4, 150]]) { await mouse(x, y); secs.push(await ev(() => PING.sec)); }
      ok(secs.join() === '1,3,0,2', `${nom} : droite, gauche, haut, bas choisissent les secteurs 1, 3, 0, 2`, secs);
      ok(await ev((y) => Math.abs(PL.yaw - y[0]) < 1e-6 && Math.abs(PL.pitch - y[1]) < 0.02, y0), `${nom} : la vue ne tourne pas tant que l'anneau est ouvert`);
      await ev(() => { PING.vx = PING.vy = 0; }); await mouse(60, 3); await release();
      const r = await ev(() => ({ w: PING.wheel || PING.btn, o: S.ords(), m: S.marks(), hud: $('hud').classList.contains('ordre') }));
      ok(!r.w && !r.hud && r.o.length === 3 && r.o.every((x) => x === 'attack1' || x === 'attack0' || x === 'attack2') && r.m.join() === 'dom', `${nom}, relâché à droite : trois bots prennent le point, sa lettre est marquée`, r);
      // retour au centre
      await ev(() => { S.clean(); S.pt(); }); await press(); await wait(300); await ev(() => S.tick(1)); await mouse(70, 0); const s1 = await ev(() => PING.sec); await mouse(-60, 0); const s2 = await ev(() => PING.sec); await release();
      ok(s1 === 1 && s2 === -1 && await ev(() => !PING.wheel && !S.ords().length && !PING.list.length), `${nom}, revenu au centre : ni ordre ni marque`, [s1, s2]);
      // clic droit
      await press(); await wait(300); await ev(() => S.tick(1)); await mouse(0, -70); await mdown(2); const c = await ev(() => ({ w: PING.wheel, ads: PL.adsWant })); await mup(2); await release();
      ok(!c.w && !c.ads && await ev(() => !S.ords().length && !PING.list.length), `${nom}, clic droit : l'anneau se ferme sans viser ni rien donner`, c);
    }
    // geste et relâchement dans la même image : le geste compte, et la vue ne tourne pas
    const vite = await ev(async () => { S.clean(); S.pt(); const y = PL.yaw; pingButton(true); await new Promise((r) => setTimeout(r, 260)); S.tick(1); const w = PING.wheel; dispatchEvent(new MouseEvent('mousemove', { movementX: 70, movementY: 2 })); pingButton(false); const o = S.ords().length; S.tick(1); return { w, o, vue: Math.abs(PL.yaw - y) }; });
    ok(vite.w && vite.o === 3 && vite.vue < 1e-6, 'souris bougée puis relâchée entre deux images : l\'ordre part, la vue ne tourne pas', vite);
    // appui tenu sans allié : une marque ; sans cible : droite et gauche refusées
    ok(await ev(() => { S.clean(); S.foe(); for (const m of S.M) m.off = true; pingButton(true, 1000); pingTick(1400); const w = PING.wheel; pingButton(false, 1500); for (const m of S.M) m.off = false; return !w && S.marks().join() === 'foe'; }), 'sans aucun allié, un appui long ne fait que marquer');
    const ciel = await ev(() => { S.clean(); const p = PL.pitch; let sky = null; for (let k = 0; k < 40 && sky !== true; k++) { PL.pitch = 1.3; PL.yaw = k * 0.31; S.tick(1); sky = !pingResolve(PL.ent, camera.position, camFwd(new V3())); } pingButton(true, 1000); pingTick(1300); const no = PING.segs.map((g) => g.classList.contains('no')), t = PING.tgt.textContent, L = []; for (const s of [1, 3]) { PING.sec = s; if (!PING.wheel) pingWheelShow(true); PING.btn = true; PING.sec = s; pingButton(false, 1400); L.push(S.ords().length); } pingButton(true, 5000); pingButton(false, 5050); const n = PING.list.length; PL.pitch = p; return { sky, no, t, L, n }; });
    ok(ciel.sky && ciel.no.join() === 'false,true,false,true' && !ciel.L[0] && !ciel.L[1] && ciel.n === 0, 'vers le ciel : droite et gauche grisées et refusées, l\'appui bref ne marque rien', ciel);
    // ---------- libellés de l'anneau ----------
    const lab = await ev(() => { const out = {}, D = DOM.pts[2], me = PL.ent.pos, read = () => PING.segs.map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent).filter(Boolean).join(' ')).concat(PING.tgt.textContent); const N = ordreNode(me.x, me.y, me.z, null); for (const [n, a] of [['point', { k: 'dom', x: D.x, y: D.y, z: D.z, ref: 2 }], ['endroit', { k: 'lieu', x: N.x, y: N.y, z: N.z, ref: 1 }], ['toit', { k: 'lieu', x: N.x, y: N.y + 40, z: N.z, ref: 0 }]]) { PING.aim = a; pingWheelShow(true); out[n] = read(); pingWheelShow(false); } return out; });
    ok(lab.point.slice(0, 4).join() === 'Suivez-moi,Prenez C,Reprenez votre route,Tenez C' && /^Point C, \d+ m$/.test(lab.point[4]), 'anneau sur un point : Prenez C, Tenez C', lab.point);
    ok(lab.endroit.slice(0, 4).join() === 'Suivez-moi,Allez là,Reprenez votre route,Tenez ici' && /^Endroit, \d+ m$/.test(lab.endroit[4]), 'anneau sur un endroit : Allez là, Tenez ici', lab.endroit);
    ok(lab.toit[4] === 'Hors d\'atteinte', 'anneau sur un toit où personne ne peut aller : le dit', lab.toit[4]);
    // ---------- manette ----------
    await ev(() => {
      const G = window.G = { connected: true, mapping: 'standard', id: 'Banc', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [G], configurable: true });
      window.pad = { b: (i, v) => { G.buttons[i] = { value: v, pressed: !!v }; }, step: (n = 1) => { for (let i = 0; i < n; i++) { padTick(1 / 30); S.tick(1); } }, wait: (t) => new Promise((r) => setTimeout(r, t)) };
    });
    for (const lay of ['default', 'southpaw', 'bumper']) {
      const p = await ev(async (lay) => {
        Settings.padLay = lay; const o = {}, X = lay === 'southpaw' ? 0 : 2; S.clean(); S.pt(); pad.b(0, 1); pad.step(); pad.b(0, 0); pad.step(2); o.main = PAD.drive; S.pt();
        pad.b(14, 1); pad.step(); pad.b(14, 0); pad.step(); o.bref = S.marks(); S.clean();
        pad.b(14, 1); pad.step(); await pad.wait(260); pad.step(); o.ouvert = PING.wheel; const y = PL.yaw; G.axes[X] = 0.95; pad.step(3); o.droite = PING.sec; o.vue = Math.abs(PL.yaw - y) < 1e-6;
        G.axes[X] = 0; pad.step(2); o.garde = PING.sec; G.axes[X] = 0.95; pad.step(2); pad.b(14, 0); pad.step(); o.ferme = !PING.wheel; o.ordres = S.ords().length; pad.step(4); o.vueApres = Math.abs(PL.yaw - y) < 1e-6; G.axes[X] = 0; pad.step(2); G.axes[X] = 0.95; pad.step(3); o.regardRendu = Math.abs(PL.yaw - y) > 0.02; G.axes[X] = 0; pad.step(20);
        S.clean(); PL.crouchToggle = false; pad.b(14, 1); pad.step(); await pad.wait(260); pad.step(); G.axes[X + 1] = -0.9; pad.step(2); o.haut = PING.sec; const g0 = PL.ent.grap && PL.ent.grap.st; pad.b(1, 1); pad.step(); o.annule = !PING.wheel && !PING.btn; o.accroupi = !!PL.crouchToggle; pad.b(1, 0); pad.b(14, 0); G.axes[X + 1] = 0; pad.step(20); o.rien = !S.ords().length && !PING.list.length; o.grappin = (PL.ent.grap && PL.ent.grap.st) === g0; return o;
      }, lay);
      ok(p.main && p.bref.join() === 'dom' && p.ouvert && p.droite === 1 && p.vue && p.garde === 1 && p.ferme && p.ordres === 3, `manette ${lay} : croix gauche brève, une marque ; tenue, l'anneau ; le bâton du regard choisit et la vue ne tourne pas ; le secteur reste quand il revient`, p);
      ok(p.vueApres && p.regardRendu, `manette ${lay} : croix lâchée bâton encore poussé, la vue ne part pas ; une fois recentré, il regarde de nouveau`);
      ok(p.haut === 0 && p.annule && !p.accroupi && p.grappin && p.rien, `manette ${lay} : B ferme l'anneau, sans s'accroupir ni rien donner`);
    }
    // un bâton déjà poussé à l'appui (on tournait la vue) ne choisit rien ; revenu au centre, il choisit
    const pousse = await ev(async () => { Settings.padLay = 'default'; const o = {}; S.clean(); S.pt(); G.axes[2] = 0.95; pad.step(4); pad.b(14, 1); pad.step(); await pad.wait(260); pad.step(4); o.ouvert = PING.wheel; o.rien = PING.sec; pad.b(14, 0); pad.step(); o.ordres = S.ords().length; G.axes[2] = 0; pad.step(20); S.clean(); S.pt(); G.axes[2] = 0.95; pad.step(4); pad.b(14, 1); pad.step(); await pad.wait(260); pad.step(2); G.axes[2] = 0; pad.step(2); G.axes[2] = 0.95; pad.step(2); o.puis = PING.sec; pad.b(14, 0); pad.step(); o.puisOrdres = S.ords().length; G.axes[2] = 0; pad.step(20); return o; });
    ok(pousse.ouvert && pousse.rien === -1 && pousse.ordres === 0 && pousse.puis === 1 && pousse.puisOrdres === 3, 'manette, bâton déjà poussé à l\'appui : il ne choisit rien tant qu\'il n\'est pas revenu au centre', pousse);
    await ev(() => { Settings.padLay = 'default'; PAD.drive = false; Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true }); });
    // ---------- refus ----------
    const no = await ev(() => {
      const r = {}, E = PL.ent, t = (n, set, back) => { S.clean(); S.foe(); set(); const id = PING.id; pingButton(true, 1000); pingTick(1500); const w = PING.wheel; pingButton(false, 1600); r[n] = PING.id - id + (w ? 100 : 0) + S.ords().length * 1000; back(); PING.btn = false; if (PING.wheel) pingWheelShow(false); };
      const m = MATCH.mode; t('mort', () => { E.alive = false; }, () => { E.alive = true; }); t('match à mort', () => { MATCH.mode = 'ffa'; }, () => { MATCH.mode = m; }); t('pause', () => { MATCH.state = 'paused'; }, () => { MATCH.state = 'playing'; }); t('discussion', () => { CHAT.open = true; }, () => { CHAT.open = false; });
      t('carte de frappe', () => { KS.map.open = true; }, () => { KS.map.open = false; }); t('drone', () => { PILOT.d = {}; }, () => { PILOT.d = null; }); t('mecha', () => { MECHA_P.me = {}; }, () => { MECHA_P.me = null; }); t('migration', () => { MIG.on = true; }, () => { MIG.on = false; }); t('décompte', () => { CD.done = false; MATCH.cd = 3; }, () => { CD.done = true; MATCH.cd = 0; }); t('fin', () => { MATCH.state = 'finish'; }, () => { MATCH.state = 'playing'; });
      S.clean(); S.foe(); pingButton(true, 1000); pingButton(false, 1050); r.normal = PING.list.length; return r;
    });
    ok(no.normal === 1 && Object.entries(no).every(([k, v]) => k === 'normal' || v === 0), 'refusé en match à mort, mort, en pause, en discussion, sur la carte de frappe, en drone, en mecha, pendant une migration, au décompte, à la fin', no);
    const mid = await ev(() => { const r = {}, E = PL.ent, t = (n, set, back) => { S.clean(); S.pt(); pingButton(true, 1000); pingTick(1300); const w = PING.wheel; PING.sec = 0; set(); pingTick(1330); r[n] = w && !PING.wheel && !PING.btn; pingButton(false, 1400); r[n] = r[n] && !S.ords().length; back(); }; t('mort', () => { E.alive = false; }, () => { E.alive = true; }); t('discussion', () => { CHAT.open = true; }, () => { CHAT.open = false; }); S.clean(); S.pt(); pingButton(true, 1000); pingTick(1300); PING.sec = 0; pauseGame(); r.pause = !PING.wheel && !PING.btn; resumeGame(); r.repris = MATCH.state === 'playing' && !S.ords().length; S.tick(1); pingButton(true, 1000); pingTick(1300); dispatchEvent(new Event('blur')); r.focus = !PING.wheel && !PING.btn; return r; });
    ok(Object.values(mid).every(Boolean), 'anneau ouvert puis mort, discussion, pause ou perte du focus : il se ferme, aucun ordre', mid);
    // tenue à la mort, lâchée pendant la killcam : la touche ne reste pas tenue (ni le tableau des scores ouvert), et de retour en jeu le premier appui marque
    const tenue = await ev(() => { const E = PL.ent, K = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c })); S.clean(); S.foe(); K('keydown', 'KeyX'); K('keydown', 'KeyW'); E.alive = false; K('keydown', 'Tab'); const r = { tableau: [!!HUD.board] }; MATCH.state = 'killcam'; K('keyup', 'KeyX'); K('keyup', 'KeyW'); K('keyup', 'Tab'); r.tenues = [KEYS.KeyX, KEYS.KeyW].map(Boolean); r.tableau.push(!!HUD.board || $('board').classList.contains('show')); E.alive = true; MATCH.state = 'playing'; S.clean(); S.foe(); K('keydown', 'KeyX'); K('keyup', 'KeyX'); r.marques = S.marks(); for (const k in KEYS) KEYS[k] = false; return r; });
    ok(!tenue.tenues.includes(true) && tenue.tableau.join() === 'true,false' && tenue.marques.join() === 'foe', 'X, la marche et le tableau des scores tenus à la mort, lâchés pendant la killcam : plus rien de tenu ni d\'ouvert au retour, et le premier appui marque', tenue);
    // ---------- anti-spam, Danger, remplacements ----------
    const spam = await ev(() => {
      const r = {}, T0 = 1e6; S.clean(); S.foe(); let id = PING.id; const yaw0 = PL.yaw;
      for (let i = 0; i < 20; i++) { PL.yaw = yaw0 + i * 0.35; camera.rotation.y = PL.yaw; S.tick(1); pingButton(true, T0 + i * 100); pingButton(false, T0 + i * 100 + 50); } r.rafale = PING.id - id; PL.yaw = yaw0; S.tick(1);
      S.clean(); S.pt(); pingButton(true, T0 + 1e5); pingButton(false, T0 + 1e5 + 40); r.un = S.marks(); pingButton(true, T0 + 1e5 + 200); pingButton(false, T0 + 1e5 + 240); r.deux = S.marks(); pingButton(true, T0 + 1e5 + 2400); pingButton(false, T0 + 1e5 + 2440); r.encore = S.marks();
      S.clean(); const A = PL.ent, p = A.pos; for (let i = 0; i < 5; i++) pingAdd(A, 'lieu', p.x + i * 4, p.y, p.z, 1, true); r.moi = PING.list.length; r.gardees = PING.list.map((m) => Math.round((m.x - p.x) / 4)).join(); for (let i = 0; i < 7; i++) pingAdd({ name: 'Ami ' + (i >> 1), peer: 'x' }, 'lieu', p.x, p.y, p.z + 4 + i * 4, 1, true); r.total = PING.list.length;
      S.clean(); pingAdd(A, 'lieu', p.x + 9, p.y, p.z, 1, true); pingAdd(A, 'lieu', p.x + 10, p.y, p.z, 1, true); r.proche = PING.list.length; pingAdd(A, 'foe', p.x + 20, p.y, p.z, S.f, true); pingAdd(A, 'foe', p.x + 30, p.y, p.z, S.f, true); r.memeEnnemi = PING.list.filter((m) => m.k === 'foe').length; return r;
    });
    ok(spam.rafale >= 3 && spam.rafale <= 4, 'vingt appuis en 2 s : quatre marques au plus', spam.rafale);
    ok(spam.un.join() === 'dom' && spam.deux.join() === 'danger' && spam.encore.join() === 'danger', 'second appui au même endroit en 0,2 s : la marque devient Danger, et le reste', [spam.un, spam.deux, spam.encore]);
    ok(spam.moi === 3 && spam.gardees === '2,3,4' && spam.total === 8, 'trois marques par joueur, huit en tout, la plus ancienne part', [spam.moi, spam.gardees, spam.total]);
    ok(spam.proche === 1 && spam.memeEnnemi === 1, 'une marque au même endroit, ou sur le même ennemi, remplace la précédente');
    // ce que les jetons laissent partir en 5 s, chaque marque aussitôt changée en Danger, est reçu en entier par les coéquipiers ; au-delà, plus rien
    const honnete = await ev(() => {
      const r = {}, E = PL.ent, p = E.pos, L = [], ne = netEvent, sm = sfxMark, on = MATCH.online, A = { name: 'Ami', peer: 'x', net: {}, team: E.team, alive: true, pos: p }; let n = 0; S.clean(); window.netEvent = (m) => { if (m.k === 'pg') L.push(m); }; MATCH.online = true;
      for (let t = 0, i = 0; t < 5000; t += 20) { const k = L.length, a = { k: 'lieu', x: p.x + i * 3, y: p.y, z: p.z + 3, h: 0, ref: 1 }; pingAsk(a, 3e6 + t); if (L.length > k) { pingAsk(a, 3e6 + t + 10); i++; } }
      MATCH.online = on; window.netEvent = ne; r.partis = L.length; r.dangers = L.filter((m) => m.t === 'danger').length; window.sfxMark = () => { n++; }; for (const m of L) pingIn(A, m); r.recus = n; for (let i = 0; i < 30; i++) pingIn(A, L[0]); r.deTrop = n - r.recus; window.sfxMark = sm; S.clean(); return r;
    });
    ok(honnete.partis === 12 && honnete.dangers === 6 && honnete.recus === 12 && honnete.deTrop === 0, 'en 5 s, six marques changées en Danger : les douze messages arrivent, les trente suivants non', honnete);
    // ---------- marques : vie, effets ----------
    const vie = await ev(() => {
      const r = {}, E = PL.ent, A = E, later = (s) => { MATCH.time += s; for (const m of PING.list) m.visT = 0; pingMarksUpdate(1 / 30); };
      S.clean(); S.foe(); pingAdd(A, 'foe', S.f.pos.x, S.f.pos.y, S.f.pos.z, S.f, true); pingMarksUpdate(0.03); const el = PING.els[0]; r.texte = el.tx.textContent; r.forme = el.el.className; r.auteur = el.who.textContent; later(4); r.apres4 = PING.list.length; later(1.5); r.apres5 = PING.list.length; r.cachee = el.el.style.opacity;
      pingAdd(A, 'foe', S.f.pos.x, S.f.pos.y, S.f.pos.z, S.f, true); const hp = S.f.health; S.f.alive = false; later(0); r.ennemiTombe = PING.list.length; S.f.alive = true; S.f.health = hp;
      const mate = S.M[0]; pingAdd(mate, 'danger', E.pos.x, E.pos.y, E.pos.z - 9, 0, true); pingMarksUpdate(0.03); r.nom = PING.els[0].who.textContent === mate.name; Settings.pingShow = false; pingMarksUpdate(0.03); r.reglage = PING.list.length; pingAdd(A, 'danger', E.pos.x, E.pos.y, E.pos.z - 9, 0, true); pingMarksUpdate(0.03); r.lesMiennes = PING.list.length; Settings.pingShow = true;
      S.clean(); mate.peer = 'P9'; NET.muted.add('P9'); pingAdd(mate, 'danger', E.pos.x, E.pos.y, E.pos.z - 9, 0, true); pingMarksUpdate(0.03); r.masque = PING.list.length; NET.muted.delete('P9'); delete mate.peer;
      const q = B2(); S.clean(); pingAdd(A, 'arme', q.x, q.y, q.z, 'm4', true); for (const m of PING.list) m.ref = DROP.list[0].def.id; later(0); r.armeLa = PING.list.length; clearDrops(); later(0); r.armePrise = PING.list.length; return r;
      function B2() { const p = E.pos, d = dropWeapon(Object.values(WEAPONS)[2], 5, 5, new V3(p.x + 3, p.y + 0.1, p.z), new THREE.Quaternion(), new V3()); d.landed = true; return { x: p.x + 3, y: p.y + 0.1, z: p.z }; }
    });
    ok(/^Ennemi \d+ m$/.test(vie.texte) && vie.forme === 'pg foe' && vie.auteur === '' && vie.apres4 === 1 && vie.apres5 === 0 && vie.cachee === '0', 'la marque d\'un ennemi dit Ennemi et sa distance, vit 5 s puis s\'efface', vie.texte);
    ok(vie.ennemiTombe === 0 && vie.armeLa === 1 && vie.armePrise === 0, 'la marque part avec son ennemi, ou avec l\'arme ramassée');
    ok(vie.nom && vie.reglage === 0 && vie.lesMiennes === 1 && vie.masque === 0, 'la marque d\'un allié porte son nom ; réglage coupé ou joueur masqué, elle disparaît, les miennes restent', vie);
    // la lettre d'un point
    const let_ = await ev(() => { const r = {}, D = S.P; S.clean(); S.pt(); pingAdd(PL.ent, 'dom', D.x, D.y, D.z, D.i, true); pingMarksUpdate(0.03); domHud(0.03); r.lettre = D.el.className; r.marques = PING.els.filter((E) => +E.el.style.opacity > 0).length; PL.yaw += Math.PI; S.tick(2); const vues = () => PING.els.filter((E) => +E.el.style.opacity > 0).map((E) => E.tx.textContent + (E.ar.style.opacity === '1' ? ' fleche' : '')); r.dos = vues(); r.bord = ['edge', 'ping'].every((c) => D.el.classList.contains(c)); const sv = PL.ent.pos.clone(); PL.ent.pos.set(D.x, D.y, D.z); pingMarksUpdate(0.03); r.dedans = vues().length; PL.ent.pos.copy(sv); PL.yaw -= Math.PI; S.tick(2); MATCH.time += 16; pingMarksUpdate(0.03); domHud(0.03); r.apres = D.el.className; return r; });
    // (la lettre peut elle-même se ranger au bord, avec sa flèche : classe edge, domHud)
    ok(/\bping\b/.test(let_.lettre) && let_.marques === 0 && (let_.bord ? !let_.dos.length : let_.dos.length === 1 && /^Point . \d+ m fleche$/.test(let_.dos[0])) && !/ping/.test(let_.apres), 'point désigné : sa lettre s\'entoure, sans marque de plus ; dos tourné, une flèche au bord, une seule ; puis plus rien', let_);
    ok(let_.dedans === 0, 'point désigné, soi-même dans sa zone et le dos à la lettre : pas de flèche', let_.dedans);
    // les bots savent, sans bouger
    const tell = await ev(() => { S.clean(); const now = MATCH.time, M = S.M; M.forEach((b, i) => { b.pos.set(S.f.pos.x + 6 + i * 4, S.f.pos.y, S.f.pos.z); b.visible = false; b.target = null; b.warnT = 0; b.lookT = 0; }); const before = M.map((b) => [b.goal, b.path, b.tactic, b.ord]); S.foe(); SQ.intel[0] = null; pingButton(true, 9e6); pingButton(false, 9e6 + 50); return { intel: !!SQ.intel[PL.ent.team] && Math.hypot(SQ.intel[PL.ent.team].x - S.f.pos.x, SQ.intel[PL.ent.team].z - S.f.pos.z) < 0.1, prevenus: M.map((b) => b.warnT > now + 5), memes: M.every((b, i) => b.goal === before[i][0] && b.path === before[i][1] && b.tactic === before[i][2] && b.ord === before[i][3]) }; });
    ok(tell.intel && tell.prevenus.filter(Boolean).length === 2 && tell.prevenus[0] && tell.prevenus[1] && tell.memes, 'ennemi désigné : l\'équipe le sait, les deux bots les plus proches se méfient, aucun ne change de route', tell);
    // Repérage
    const bon = await ev(() => { const r = {}, E = PL.ent, f = S.f, M = S.M[0], shot = (n, prep) => { S.clean(); f.alive = true; f.health = 100; f.dmgBy.clear(); f.pgT = -99; S.foe(); prep(); const s = E.score, x = document.querySelectorAll('#xpbox *').length; killEnt(f, r.par || M, 'M4A1', false, new V3(0, 0, -1), undefined); r[n] = E.score - s; f.alive = true; f.off = false; f.respawnT = 0; r.par = null; }; const mark = () => { pingButton(true, 1e7 + MATCH.time * 1000); pingButton(false, 1e7 + MATCH.time * 1000 + 40); };
      shot('rien', () => {}); shot('repere', mark); shot('tard', () => { mark(); MATCH.time += 6.5; }); shot('aide', () => { mark(); f.dmgBy.set(E, MATCH.time - 1); }); shot('moi', () => { mark(); r.par = E; }); return r; });
    ok(bon.rien === 0 && bon.repere === 25 && bon.tard === 0 && bon.aide === 20 && bon.moi === 100, 'Repérage : +25 si un allié abat l\'ennemi désigné il y a moins de 6 s ; rien plus tard, rien en plus de l\'aide, rien pour sa propre élimination', bon);
    // ---------- conseil ----------
    const tip = await ev(() => { const r = {}, run = (o) => { Settings.ordTip = o.n; MATCH.mode = o.mode || 'dom'; HUD.msgT = 0; $('msg').className = 'msg'; PING.tip = -1; let k = 0; for (; k < 60 * 30 && !$('msg').classList.contains('k-tip'); k++) { if (o.f) o.f(k / 30); pingHintTick(1 / 30); } MATCH.mode = 'dom'; PL.ent.alive = true; const on = $('msg').classList.contains('k-tip'), t = $('msg').textContent; $('msg').className = 'msg'; HUD.msgT = 0; return { on, s: +(k / 30).toFixed(1), n: Settings.ordTip, t }; }; r.un = run({ n: 0 }); r.trois = run({ n: 3 }); r.ordre = run({ n: 9 }); r.ffa = run({ n: 0, mode: 'ffa' }); r.mort = run({ n: 1, f: (t) => { PL.ent.alive = t > 21; } }); Settings.ordTip = 9; return r; });
    ok(tip.un.on && Math.abs(tip.un.s - 10) < 0.2 && tip.un.n === 1 && tip.un.t === 'X désigne ce que vous regardez. Maintenez pour donner un ordre à votre équipe.', 'conseil : 10 s après le départ, avec la touche', tip.un);
    ok(!tip.trois.on && !tip.ordre.on && !tip.ffa.on && tip.mort.on && tip.mort.s > 21, 'conseil : trois parties au plus, jamais après un premier ordre ni en match à mort ; mort, il attend', [tip.trois.on, tip.ordre.on, tip.ffa.on, tip.mort.s]);
    // ---------- fin : rien ne reste ----------
    const fin = await ev(() => { S.clean(); S.pt(); pingAdd(PL.ent, 'dom', S.P.x, S.P.y, S.P.z, S.P.i, true); pingAdd(PL.ent, 'danger', S.at.x + 5, S.at.y, S.at.z, 0, true); ordreGive(PL.ent, 'follow', PL.ent.pos, {}); radioLine(S.M[0], 'x'); S.tick(1); pingButton(true, 1000); pingTick(1300); const vues = () => PING.els.filter((E) => +E.el.style.opacity > 0).length; pingMarksUpdate(0.03); const avant = [PING.list.length, S.ords().length, document.querySelectorAll('.rl').length, PING.wheel, vues()]; endMatch(); pingMarksUpdate(0.03); const bout = [MATCH.state !== 'playing', PING.wheel, $('hud').classList.contains('ordre'), vues()]; toMenu(); const apres = [PING.list.length, S.ords().length, document.querySelectorAll('.rl, .kf.radio').length, PING.wheel || PING.btn, $('hud').classList.contains('ordre'), PING.els.filter((E) => +E.el.style.opacity > 0).length]; return { avant, bout, apres }; });
    ok(fin.avant[0] === 2 && fin.avant[1] === 3 && fin.avant[2] >= 1 && fin.avant[3] === true && fin.avant[4] >= 1 && fin.bout.join() === 'true,false,false,0' && fin.apres.join() === '0,0,0,false,false,0', 'fin de partie : l\'anneau se ferme, les marques disparaissent ; retour au menu : plus de marque, d\'ordre, de ligne de radio ni d\'anneau', fin);
  } finally { await finish(g, 'gestes'); }
  // ---------- X déjà pris par le joueur ----------
  for (const [binds, attendu] of [[{ inspect: 'KeyX' }, 'KeyB'], [{ inspect: 'KeyX', use: 'KeyB' }, 'KeyN'], [{}, 'KeyX']]) {
    const h = await openGame({ page: process.env.PAGE, w: 480, h: 270, noHdri: true, noMap: true, settings: { quality: 'low', lang: 'fr', binds } });
    const r = await h.page.evaluate(() => ({ ping: bindOf('ping'), x: keyCanon('KeyX'), inspect: bindOf('inspect'), canon: keyCanon(bindOf('ping')) })).catch((e) => ({ erreur: String(e) }));
    ok(r.ping === attendu && r.canon === 'KeyX' && r.x === (binds.inspect ? 'KeyI' : 'KeyX'), `touches ${JSON.stringify(binds)} : Désigner sur ${attendu}, l'action du joueur garde X`, r); await h.browser.close();
  }
  // ---------- survie ----------
  g = await open({ map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 2 }); page = g.page;
  try {
    const r = await ev2(page, () => { const B = window.BD, E = PL.ent, o = {}; B.tick(20, () => { E.health = 1e9; }); window.updateBot = () => {}; o.allies = B.mates().length; const op = SURV.open.find((q) => !survOpenWalled(q)), F = survOpenFace(op, new V3()); PING.aim = { k: 'ouverture', x: F.x, y: op.fl, z: F.z, h: 0, ref: op.id }; pingWheelShow(true); o.anneau = PING.segs.map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent).filter(Boolean).join(' ')).concat(PING.tgt.textContent.replace(/\d+/, 'n')); pingWheelShow(false);
      ordreAsk(3, { k: 'ouverture', x: F.x, y: op.fl, z: F.z, h: 0, ref: op.id }); o.ordre = entities.filter((e) => e.ord).map((e) => [e.ord.k, e.ord.op === op.id]); o.marque = PING.list.map((m) => m.k); ordreClear(); B.reset();
      E.downed = true; pingButton(true, 1000); pingTick(1400); o.anneauATerre = PING.wheel; pingButton(false, 1500); o.aTerre = PING.list.map((m) => [m.k, Math.hypot(m.x - E.pos.x, m.z - E.pos.z) < 0.1]); pingMarksUpdate(0.03); o.texte = PING.els.map((x) => x.tx.textContent).filter(Boolean)[0]; E.downed = false; for (const m of PING.list) m.visT = 0; pingMarksUpdate(0.03); o.releve = PING.list.length; return o; });
    ok(r.allies === 2 && r.anneau.join() === 'Suivez-moi,Allez là,Reprenez votre route,Clouez ici,Barricade, n m', 'survie, anneau sur une ouverture : Clouez ici', r.anneau);
    ok(r.ordre.length > 0 && r.ordre.every((x) => x[0] === 'hold' && x[1]) && r.marque.join() === 'ouverture', 'survie, Clouez ici : l\'ordre porte l\'ouverture, elle est marquée', r.ordre);
    ok(!r.anneauATerre && r.aTerre.length === 1 && r.aTerre[0].join() === 'aide,true' && /^Besoin d'aide/.test(r.texte), 'survie, à terre : Besoin d\'aide là où l\'on est, sans anneau', [r.aTerre, r.texte]);
    ok(r.releve === 0, 'survie, relevé : la marque Besoin d\'aide part aussitôt', r.releve);
  } finally { await finish(g, 'gestes, survie'); }
}
const ev2 = (page, f, a) => page.evaluate(f, a);

/* ---------- Anneau : place à l'écran, libellés ---------- */
/* Recouvrement de chaque bloc du HUD avec l'anneau (le disque, moins son centre où restent le réticule et les coups reçus), les libellés dans leur
   secteur, la taille du texte. Le HUD est rempli : fil, discussion, radio, message, invites, gains, séries */
const anneau = () => {
  const row = (c, h) => `<div class="${c}">${h}</div>`, H = $('hud'), vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  $('killfeed').innerHTML = row('kf', '<b class="ally">Lieutenant Bravo</b><i>Remington 870</i><b class="enemy">Bot Cobra Royal</b>').repeat(5); $('chatLog').innerHTML = row('cm', '<b>Corbeau_7</b> On se retrouve au point B, passez par la gauche').repeat(6);
  for (const m of entities.filter((e) => e !== PL.ent && allied(e, PL.ent)).slice(0, 3)) radioLine(m, _t('Je tiens la position'));
  hudMsg('Un message assez long pour passer sur deux lignes au milieu de l\'écran', 'xp', 60); $('reloadHint').textContent = 'R Recharger'; $('reloadHint').style.opacity = 1; $('pickup').textContent = 'E Remington 870'; $('pickup').style.opacity = 1; xpPopup('+100', 'Élimination'); $('nameTag').textContent = 'Corbeau'; $('nameTag').style.opacity = 1; $('domCap').className = 'show'; $('hp').style.opacity = 1; H.classList.remove('finish');
  if (TOUCH.on) { touchTick(); for (const id of ['pick', 'ks1', 'ks2', 'ks3', 'chat', 'nade']) TC.el[id].classList.remove('gone'); }
  const D = DOM.pts[2], out = { recouvre: [], reste: [], textes: [], hors: [] }, cible = [['point', { k: 'dom', x: D.x, y: D.y, z: D.z, ref: 2 }], ['endroit', { k: 'lieu', x: D.x, y: D.y, z: D.z, ref: 1 }], ['ouverture', { k: 'ouverture', x: 0, y: 0, z: 0, ref: 0 }], ['ciel', null], ['arme', { k: 'arme', x: D.x, y: D.y, z: D.z, ref: Object.keys(WEAPONS).sort((a, b) => WEAPONS[b].name.length - WEAPONS[a].name.length)[0] }], ['panneau', { k: 'breche', x: D.x, y: D.y, z: D.z, ref: 0 }]];
  const lignes = [...document.querySelectorAll('#killfeed > *, #radioLog > *, #chatLog > *')]; // une à une : à l'interface agrandie, seules celles qui iraient sur l'anneau se cachent
  const all = ['.mm', '.score', '.ammo', '.streaks', '#hp', '#msg', '#domCap', '#reloadHint', '#pickup', '#nameTag', '#xpbox', '#arsUp', '#rankUp', '#ringOut'].map((q) => [q, document.querySelector(q)]).concat(lignes.map((e, i) => [`${e.parentNode.id} ${i}`, e]), TOUCH.on ? [...document.querySelectorAll('.tcb')].map((b) => ['bouton ' + b.dataset.tc, b]) : []);
  out.avant = all.filter(([, e]) => vis(e)).map(([q]) => q).length;
  for (const [nom, a] of cible) {
    PING.aim = a; pingWheelShow(true); PING.ring.style.transition = 'none'; const S = PING.ring.firstChild, R = S.getBoundingClientRect(), cx = R.left + R.width / 2, cy = R.top + R.height / 2, k = R.width / 400, r = 195 * k;
    if (nom === 'point') {
      for (const [q, e] of all) { if (!vis(e)) continue; const b = e.getBoundingClientRect(), dx = Math.max(b.left - cx, 0, cx - b.right), dy = Math.max(b.top - cy, 0, cy - b.bottom); if (Math.hypot(dx, dy) < r) out.recouvre.push(q); }
      out.rayon = Math.round(r); out.cedees = lignes.filter((e) => e.classList.contains('cede')).length; out.px = +(17 * k).toFixed(1); out.pxTel = +(19.5 * k).toFixed(1); out.centre = [Math.round(cx - innerWidth / 2), Math.round(cy - innerHeight / 2)];
      out.monde = ['#allyMarks', '#pingMarks', '.dpm'].filter((q) => { const e = document.querySelector(q); return !(e.compareDocumentPosition(PING.ring) & 4) || getComputedStyle(e).filter !== 'opacity(0.25)'; }); // derrière l'anneau, et effacés aux trois quarts
    }
    PING.segs.forEach((g, i) => { for (const t of g.querySelectorAll('text')) { if (!t.textContent) continue; const b = t.getBBox(), y1 = +t.getAttribute('y'), fs = parseFloat(getComputedStyle(t).fontSize), y0 = y1 - fs * 0.72; for (const [x, y] of [[b.x, y0], [b.x + b.width, y0], [b.x, y1], [b.x + b.width, y1]]) { const d = Math.hypot(x - 200, y - 200), an = Math.abs(((Math.atan2(x - 200, 200 - y) - i * Math.PI / 2 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); if (d < 123 || d > 194 || an > 0.75) { out.hors.push(`${nom} : ${t.textContent}`); break; } } } });
    const tb = PING.tgt.getBBox(), ty = 86 + new DOMMatrix(getComputedStyle(PING.tgt).transform).f; if (Math.hypot(tb.width / 2, ty) > 121) out.hors.push(`${nom}, cible : ${PING.tgt.textContent}`); out.textes.push(PING.segs.map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent).filter(Boolean).join(' ')).concat(PING.tgt.textContent).join(' | '));
    pingWheelShow(false);
  }
  PING.ring.style.transition = ''; out.apres = all.filter(([, e]) => vis(e)).length; return out;
};
/* La survie a son propre HUD, hors de #hud (#survHud) : rempli (vague, largage, caisse, élite, dernier carré, invite et son anneau, boutique, équipe), il
   ne touche pas l'anneau non plus */
const anneauSurvie = () => {
  const vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; }, H = document.getElementById('survHud'), q = (s) => H.querySelector(s), txt = (e, t) => { if (e) { e.classList.add('on'); const s = e.querySelector('span') || e; s.textContent = t; } };
  $('svWave').textContent = 'Vague 12'; $('svInfo').textContent = 'Morts restants : 48'; txt(q('#svDrop'), 'Largage 128 m'); txt(q('#svCrate'), 'Caisse 64 m'); txt(q('.sv-act'), 'E Clouer une planche'); if (q('.sv-ret')) { q('.sv-ret').className = 'sv-ret on ls'; q('.sv-ret b').textContent = 'Dernier carré 20 s'; q('.sv-ret span').textContent = 'Moins de dégâts, actions plus rapides'; }
  if (ELITE.el) { ELITE.el.bar.classList.add('on'); ELITE.el.name.textContent = 'Le gardien'; ELITE.el.keys.textContent = 'Clés en poche : 2'; } if (q('.sv-shop')) { q('.sv-shop').classList.add('on'); q('.sv-shop').innerHTML = '<div><span>Munitions</span><b>500</b></div>'.repeat(4); }
  $('svTeam').innerHTML = '<div><span>Lindqvist</span><i><b style="width:80%"></b></i></div>'.repeat(3); $('svPts').textContent = '12 480'; $('svPl').textContent = 'Planches 24'; if (TOUCH.on) { touchTick(); for (const id of ['pick', 'ks1', 'ks2', 'ks3', 'chat', 'nade']) TC.el[id].classList.remove('gone'); }
  const all = ['#svWave', '#svInfo', '#svDrop', '#svCrate', '.sv-ret', '#svBoss', '.sv-act', '.sv-shop', '.sv-team', '.sv-r', '.sv-fx'].map((s) => [s, q(s)]).concat(['.mm', '.score', '.ammo', '.streaks', '#hp', '#msg', '#pickup', '#xpbox'].map((s) => [s, document.querySelector(s)]), [...document.querySelectorAll('#killfeed > *, #radioLog > *, #chatLog > *')].map((e, i) => [`${e.parentNode.id} ${i}`, e]), TOUCH.on ? [...document.querySelectorAll('.tcb')].map((b) => ['bouton ' + b.dataset.tc, b]) : []).filter(([, e]) => e);
  const avant = all.filter(([, e]) => vis(e)).map(([s]) => s), op = SURV.open.find((o) => !survOpenWalled(o)), F = survOpenFace(op, new V3()), out = { recouvre: [], avant };
  PING.aim = { k: 'ouverture', x: F.x, y: op.fl, z: F.z, h: 0, ref: op.id }; pingWheelShow(true); const cx = innerWidth / 2, cy = innerHeight / 2, r = PING.ring.offsetWidth * 195 / 400; // (sa taille une fois ouvert)
  for (const [s, e] of all) { if (!vis(e)) continue; const b = e.getBoundingClientRect(), dx = Math.max(b.left - cx, 0, cx - b.right), dy = Math.max(b.top - cy, 0, cy - b.bottom); if (Math.hypot(dx, dy) < r) out.recouvre.push(s); }
  out.rayon = Math.round(r); pingWheelShow(false); out.apres = all.filter(([, e]) => vis(e)).map(([s]) => s); return out;
};
/* Huit marques : autour de soi, près et loin, avec les plus longs libellés ; chacune entière à l'écran, la flèche hors du texte */
const bords = () => {
  const E = PL.ent, out = { n: 0, bord: 0, hors: [], fleche: [], px: 99 }, W = innerWidth, H = innerHeight, id = Object.keys(WEAPONS).sort((a, b) => WEAPONS[b].name.length - WEAPONS[a].name.length)[0], M = entities.filter((e) => e !== E && allied(e, E)); M.forEach((m, i) => { m.name = ['Lieutenant Bravo 12', 'Corbeau', 'Soldat_Fantome_99', 'Lynx', 'Bot Cobra Royal'][i % 5]; });
  for (const [yaw, pitch] of [[0, 0], [1.1, 0.35], [2.4, -0.5], [4, 0.9]]) {
    PING.list.length = 0; PL.yaw = E.yaw = yaw; PL.pitch = pitch; matchTick(1 / 30, false); E.health = 1e9; camera.updateMatrixWorld();
    for (let i = 0; i < 8; i++) { const a = yaw + 0.3 + i * Math.PI / 4, d = i % 2 ? 14 : 38, by = M[i % 3]; pingAdd(i < 2 ? E : by, i % 4 === 0 ? 'arme' : i % 4 === 1 ? 'danger' : i % 4 === 2 ? 'lieu' : 'largage', E.pos.x - Math.sin(a) * d, E.pos.y + (i % 3) * 3, E.pos.z - Math.cos(a) * d, i % 4 === 0 ? id : 0, true); }
    pingMarksUpdate(1 / 30);
    for (const e of PING.els) { if (!(+e.el.style.opacity > 0)) continue; out.n++; const b = e.el.getBoundingClientRect(), T = [e.ic, e.tx, e.who].map((q) => q.getBoundingClientRect()).filter((q) => q.width > 0), t = e.tx.textContent + ' ' + e.who.textContent; out.px = Math.min(out.px, parseFloat(getComputedStyle(e.tx).fontSize), parseFloat(getComputedStyle(e.who).fontSize)); if (e.ar.style.opacity !== '1') continue; out.bord++;
      const i = e.ar.getBoundingClientRect(), m = e.ar.style.transform.match(/translate\((-?\d+)%, ?(-?\d+)%\) rotate\((-?\d+)deg/), ox = b.left + b.width / 2 + (+m[1] / 100) * e.ar.offsetWidth, oy = b.top + b.height / 2 + (+m[2] / 100) * e.ar.offsetHeight;
      if (b.left < 1 || b.top < 1 || b.right > W - 1 || b.bottom > H - 1 || ox < 8 || oy < 8 || ox > W - 8 || oy > H - 8) out.hors.push(`${t} ${[b.left, b.top, b.right, b.bottom, ox, oy].map(Math.round)}`);
      for (const q of T) if (ox > q.left - 6 && ox < q.right + 6 && oy > q.top - 6 && oy < q.bottom + 6) { out.fleche.push(t); break; } }
  }
  PING.list.length = 0; pingMarksUpdate(1 / 30); return out;
};
async function partAnneau() {
  const T = [[1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [1280, 720, 1.3], [1366, 650, 1.3]], M = [[915, 412], [740, 360], [667, 375]]; // (troisième nombre : taille de l'interface réglée par le joueur)
  for (const lang of ['fr', 'en']) for (const mobile of [false, true]) {
    const L = mobile ? M : T, g = await openGame({ page: process.env.PAGE, w: L[0][0], h: L[0][1], mobile, dpr: 1, noHdri: true, settings: { quality: 'low', lang, map: 'sable', mode: 'dom', limitDom: 200, touch: mobile ? 'on' : 'auto' }, init: "try{localStorage.setItem('dc_touch_help','1')}catch(e){}" }), { page } = g;
    try {
      await page.evaluate(() => { GPUX.halt = true; LOCK.fallback = true; startMatch({}); for (let i = 0; i < 20; i++) { PL.ent.health = 1e9; matchTick(1 / 30, false); } window.updateBot = () => {}; });
      for (const [w, h, k = 1] of L) {
        await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400); await page.evaluate(([w, h, k]) => { Settings.hudScale = k; updateHud(1 / 30); onResize(); viewCheck(); matchTick(1 / 30, false); if (VIEW.w !== w || VIEW.h !== h) { VIEW.w = w; VIEW.h = h; camera.aspect = w / h; camera.updateProjectionMatrix(); } }, [w, h, k]);
        const r = await page.evaluate(anneau), nom = `${w}x${h}${mobile ? ' au doigt' : ''}${k > 1 ? ' à ' + Math.round(k * 100) + ' %' : ''}, ${lang}`;
        ok(!r.recouvre.length && r.avant === r.apres && !r.centre[0] && !r.centre[1] && (mobile || k > 1 || !r.cedees), `${nom} : l'anneau (rayon ${r.rayon} px) ne recouvre rien (${mobile ? 'le fil se cache' : r.cedees + ' ligne(s) trop longue(s) cachée(s)'}), ce qu'il cache revient`, r.recouvre.length ? r.recouvre : [r.avant, r.apres]);
        ok(!r.monde.length, `${nom} : les noms des alliés, les marques et les lettres des points passent derrière l'anneau, presque effacés`, r.monde.length ? r.monde : undefined);
        ok(!r.hors.length && (mobile ? r.pxTel : r.px) >= 13.9, `${nom} : les libellés tiennent dans leur secteur, ${mobile ? r.pxTel : r.px} px`, r.hors.length ? r.hors : undefined);
        if (w === L[0][0]) for (const t of r.textes) console.log('        ' + t);
        const b = await page.evaluate(bords); ok(b.bord >= 12 && !b.hors.length && !b.fleche.length && b.px >= 14, `${nom} : ${b.n} marques, dont ${b.bord} au bord, entières à l'écran, la flèche à côté du texte, texte de ${b.px} px`, b.hors.concat(b.fleche).slice(0, 6));
      }
      ok(!(await page.evaluate(() => [...I18N_MISS].length)), `${lang}${mobile ? ', au doigt' : ''} : aucune traduction manquante`, await page.evaluate(() => [...I18N_MISS].slice(0, 5)));
    } finally { await finish(g, `anneau, ${lang}${mobile ? ', au doigt' : ''}`); }
  }
  for (const mobile of [false, true]) {
    const L = mobile ? M : [[1280, 720], [1920, 1080]], g = await openGame({ page: process.env.PAGE, w: L[0][0], h: L[0][1], mobile, dpr: 1, noHdri: true, settings: { quality: 'low', lang: 'fr', map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 2, touch: mobile ? 'on' : 'auto' }, init: "try{localStorage.setItem('dc_touch_help','1')}catch(e){}" }), { page } = g;
    try {
      await page.evaluate(() => { GPUX.halt = true; LOCK.fallback = true; startMatch({}); for (let i = 0; i < 20; i++) { PL.ent.health = 1e9; matchTick(1 / 30, false); } });
      for (const [w, h] of L) {
        await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400); await page.evaluate(() => { updateHud(1 / 30); onResize(); viewCheck(); matchTick(1 / 30, false); }); const r = await page.evaluate(anneauSurvie);
        ok(!r.recouvre.length && r.avant.includes('.sv-act') && r.avant.includes('#svDrop') && r.avant.join() === r.apres.join(), `${w}x${h}${mobile ? ' au doigt' : ''}, survie : l'anneau (rayon ${r.rayon} px) ne recouvre ni la vague, ni les bandeaux, ni l'invite, ce qu'il cache revient`, r.recouvre.length ? r.recouvre : r.avant.length);
      }
    } finally { await finish(g, `anneau, survie${mobile ? ', au doigt' : ''}`); }
  }
}

/* ---------- Coût ---------- */
async function partCout() {
  const g = await open({ map: 'sable', mode: 'dom', limitDom: 200 }, { w: 1280, h: 720 });
  try {
    const r = await g.page.evaluate(() => {
      const B = window.BD, E = PL.ent; B.tick(20, () => { E.health = 1e9; }); const K = ['foe', 'danger', 'lieu', 'dom', 'arme', 'danger', 'lieu', 'foe'], M = entities.filter((e) => allied(e, E));
      B.reset(); K.forEach((k, i) => { const a = i * 0.8; pingAdd(M[i % M.length], k, E.pos.x + Math.sin(a) * 20, E.pos.y, E.pos.z + Math.cos(a) * 20, k === 'arme' ? Object.keys(WEAPONS)[0] : k === 'dom' ? 1 : k === 'foe' ? B.foes()[i ? 1 : 0] : 0, true); }); const n = PING.list.length;
      const L = [], C = [], V = [], best = (L) => Math.min(...L); // (la vue tourne à chaque image ; le meilleur de huit relevés : d'autres programmes occupent la machine)
      for (let i = 0; i < 8; i++) { const t = performance.now(); for (let j = 0; j < 400; j++) { camera.rotation.y += 0.003; MATCH.time += 1e-5; pingMarksUpdate(1 / 60); } L.push((performance.now() - t) / 400); }
      B.reset(); const cv = $('minimap').getContext('2d'); K.forEach((k, i) => pingAdd(M[i % M.length], k, E.pos.x + i * 3, E.pos.y, E.pos.z, k === 'dom' ? 1 : k === 'foe' ? B.foes()[i ? 1 : 0] : k === 'arme' ? Object.keys(WEAPONS)[0] : 0, true)); for (let i = 0; i < 8; i++) { const t = performance.now(); for (let j = 0; j < 400; j++) pingMinimap(cv, 1.5); C.push((performance.now() - t) / 400); cv.clearRect(0, 0, 240, 240); }
      const eye = new V3(), d = new V3(); for (let i = 0; i < 300; i++) { const p = B.node(); eye.set(p.x, p.y + 1.6, p.z); d.set(B.R() * 2 - 1, B.R() * 0.4 - 0.2, B.R() * 2 - 1).normalize(); const t = performance.now(); for (let j = 0; j < 4; j++) pingResolve(E, eye, d); V.push((performance.now() - t) / 4); }
      V.sort((a, b) => a - b); return { marques: n, image: +best(L).toFixed(4), miniCarte: +best(C).toFixed(4), appui: +V[150].toFixed(3), appui95: +V[285].toFixed(3) };
    });
    ok(r.marques === 8 && r.image + r.miniCarte < 0.1, `une image avec huit marques : ${r.image} ms à l'écran, ${r.miniCarte} ms sur la mini-carte (au plus 0,1)`); ok(r.appui95 < 1, `un appui : ${r.appui} ms, ${r.appui95} ms au pire (95 sur 100), au plus 1`);
  } finally { await finish(g, 'cout'); }
}

(async () => {
  if (on('cibles')) await partCibles();
  if (on('eau')) await partEau();
  if (on('gestes')) await partGestes();
  if (on('anneau')) await partAnneau();
  if (on('cout')) await partCout();
  console.log(`${fails ? fails + ' échec(s)' : 'tout est bon'} (${Math.round((Date.now() - T0) / 1000)} s)`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ERREUR', e); process.exit(2); });
