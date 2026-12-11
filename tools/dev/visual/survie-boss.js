/* Nuits nommées de la survie (6.4.0 : src/09ib-survie-elite.js) : node survie-boss.js   (MAP=ferme ou MAP=galerie : cette carte
   seulement ; sans MAP : les deux ; PAGE=autre version)
   Dans la vraie boucle de partie (matchTick), en solo :
   - FERME, VAGUE 5 : une élite et une seule, 1196 points de vie (460 x (2,2 + 0,08 x 5) x (0,6 + 0,4 x 1)), x1,15 ; sa barre en haut de
     l'écran (nom, 100 %), dans la pile sous le titre de la vague, le score par équipes caché ; avec le dernier carré, une clé et un
     largage, chaque ligne de la pile sous la précédente, aucune sur une autre ; son repère sur la mini-carte ; pas d'élite à la vague 6 ; à la vague 10, elle sort même si la vague est déjà
     toute sortie (elle ne la laisse pas se finir sans elle) ;
   - FERME, LANTERNE : une balle dans la lanterne (sa sphère de touche) ne lui ôte rien et l'embrase : 6 points de vie par seconde, +40 %
     d'allure, x1,5 aux coups ; un marcheur qu'il touche prend feu (et brûle encore loin de lui), une lueur ; le baril rouge de l'appentis à
     1,2 m s'allume, le décor pour propriétaire (DMG_WORLD), puis saute ;
   - FERME, OUVERTURE : sa proie dans la maison, lui dehors devant la porte, toutes les ouvertures clouées : il va à la plus faible (une
     planche, au nord), pas à la porte ; il arrache planches et tôles deux fois plus vite qu'une brute ;
   - FERME, CLÉ ET CACHE : l'armoire à fusils de l'étage, fermée (l'action le dit) ; sa mort laisse une clé, ramassée en marchant dessus ;
     l'armoire ouverte en 3 s : 500 points, les réserves pleines, une grenade, la tourelle, deux tôles ; une deuxième fois sans clé : refusée,
     rien de plus ; une tourelle déjà en main, celle de la cache ou du palier de la vague 5 attend qu'elle soit posée ;
   - GALERIE, CLÉS : le responsable de permanence lève un rideau baissé sans planche en 3 s ; pas un rideau cloué ; pas un rideau
     électrique pendant la coupure (avec le courant revenu, si) ; jamais un rideau coupe-feu ni une porte coupe-feu ;
   - GALERIE, COFFRE : vague 5, une élite (tenue du personnel) ; sa clé ouvre le coffre de Lumière par l'arrière de la boutique, la vitrine
     reste baissée ;
   - aucune erreur dans les pages. */
const { openGame } = require('./common');
const ONLY = process.env.MAP || '';

// (dans la page) outils communs : la boucle, le joueur tenu en place, les morts rangés
const tools = () => {
  const E = PL.ent, T = { hold: null };
  T.run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (T.hold) T.hold(); if (f && f(i) === false) return i; matchTick(1 / 30, false); } return -1; };
  T.clearZ = () => { for (const z of ZOMBIES) zombieStow(z); ELITE.z = null; ELITE.due = false; };
  T.r2 = (v) => Math.round(v * 100) / 100;
  T.yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z)); // (l'avant d'un soldat : -sin(cap), -cos(cap))
  T.me = (x, y, z, yaw) => { E.pos.set(x, y, z); E.vel.set(0, 0, 0); if (yaw !== undefined) E.yaw = PL.yaw = yaw; E.health = 1e9; E.downed = false; SURV_DOWN.me = false; };
  T.pin = (z, x, y, zz, yaw) => { z.pos.set(x, y, zz); z.vel.set(0, 0, 0); if (yaw !== undefined) z.yaw = yaw; z.zStuck = 0; z.zProg.copy(z.pos); z.zProgT = 0; };
  T.elite = (x, z, w) => { const e = zombieSpawn('brute', x, z, 0); eliteMake(e, w || 5); return e; };
  T.navNear = (x, y, z) => { const id = navNode(x, y + 0.2, z); return id >= 0 ? { d: T.r2(hyp(NAV.nx[id] - x, NAV.nz[id] - z)), dy: T.r2(NAV.ny[id] - y) } : null; };
  // le haut de l'écran (09ia-survie.js) : le titre de la vague, sa ligne, la carte de la nuit, puis la pile (largage, caisse, bandeau, élite, clés) ;
  // les lignes visibles, celles qui en chevauchent une autre, et le score par équipes, qui doit être caché en survie
  T.pile = () => {
    const R = (q) => q.getBoundingClientRect(), vis = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).display === 'none') return false; const r = R(el); return r.width > 0 && r.height > 0; };
    const L = ['#svWave', '#svInfo', '#svCard', '#svDrop', '#svCrate', '#survHud .sv-ret b', '#survHud .sv-ret span', '#svBoss .svb', '#svBoss .svb-k'].map((q) => [q, document.querySelector(q)]).filter(([, el]) => el && vis(el)).map(([q, el]) => [q, R(el)]);
    const over = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i][1], b = L[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) over.push(L[i][0] + ' / ' + L[j][0]); }
    const sc = document.querySelector('#hud .score');
    return { lignes: L.map(([q]) => q), chevauchements: over, scoreCache: !sc || getComputedStyle(sc).display === 'none' };
  };
  // la barre telle qu'elle s'affiche : son texte, et sa mise en page (hauteur du bloc, largeur de la piste, part remplie, sa place dans la pile)
  T.bar = () => {
    const b = document.querySelector('#svBoss .svb'); if (!b) return null;
    const R = (q) => q.getBoundingClientRect(), t = R(b.querySelector('.svb-t')), f = R(b.querySelector('.svb-f'));
    return { on: b.classList.contains('on'), nom: b.querySelector('.svb-n').textContent, pct: ELITE.hudPct, feu: b.classList.contains('fire'), etiquette: b.querySelector('.svb-e').textContent,
      h: Math.round(R(b).height), piste: Math.round(t.width), rempli: t.width > 0 ? Math.round((f.width / t.width) * 1000) / 1000 : 0, pile: T.pile() };
  };
  T.barOk = (B) => !!B && B.on && B.h >= 20 && B.piste >= 100 && Math.abs(B.rempli - B.pct / 100) <= 0.02 && B.pile.scoreCache && !B.pile.chevauchements.length;
  T.emptyAmmo = () => { for (const w of E.arms.slots) if (ammoUsable(w)) w.reserve = 0; PL.nades = 0; PL.ks.sentry = false; };
  T.fullAmmo = () => E.arms.slots.filter(ammoUsable).every((w) => w.reserve >= ammoMaxOf(w));
  // la vague 5 : une élite, une seule, aux bons points de vie ; sa barre, son repère sur la mini-carte
  T.waveFive = (out, fail, skin) => {
    T.clearZ(); SV.wave = 4; survWaveStart();
    const due = ELITE.due;
    T.run(6.6);
    const el = ZOMBIES.filter((z) => z.alive && !z.off && z.zElite), e = el[0];
    out.vague5 = { prevue: due, elites: el.length, pv: e ? [Math.round(e.health), e.maxHp] : null, taille: e ? T.r2(e.zEliteK) : null, tenue: e ? e.skin : null, sorte: e ? e.zk : null };
    if (!due) fail('vague 5 : l’élite n’est pas prévue au début de la vague');
    if (el.length !== 1) fail('vague 5 : ' + el.length + ' élite(s) au lieu d’une');
    if (e && (e.maxHp !== 1196 || Math.round(e.health) !== 1196)) fail('vague 5 seul : ' + JSON.stringify(out.vague5.pv) + ' points de vie au lieu de 1196');
    if (e && Math.abs(e.zEliteK - 1.15) > 0.005) fail('vague 5 : taille x' + e.zEliteK + ' au lieu de x1,15');
    if (e && skin && e.skin !== skin) fail('vague 5 : tenue ' + e.skin + ' au lieu de ' + skin);
    T.run(0.2);
    out.vague5.barre = T.bar();
    const B = out.vague5.barre, name = _t(eliteDef().name);
    if (!B || !B.on || B.nom !== name || Math.abs(B.pct - 100) > 0.05) fail('vague 5 : barre de l’élite ' + JSON.stringify(B) + ' (attendu : ' + name + ', 100 %)');
    if (!T.barOk(B)) fail('vague 5 : la barre de l’élite ne s’affiche pas comme il faut (hauteur, piste, part remplie, pile, score caché) : ' + JSON.stringify(B));
    // tout à la fois sous le titre : le dernier carré, une clé en poche, un largage (6.4.0 : le bandeau et la barre s'écrivaient l'un sur l'autre)
    { const d0 = SV.drop, i0 = SV.dropId, t0 = SAMMO.dropTaken;
      survCarreSet(E, 40); ELITE.held++; SV.drop = [E.pos.x + 8, E.pos.z]; SV.dropId = 991; SAMMO.dropTaken = -1;
      survHud(); survRetourHud(); eliteHud(); out.vague5.pile = T.pile();
      survCarreSet(null, 0); ELITE.held--; SV.drop = d0; SV.dropId = i0; SAMMO.dropTaken = t0; survHud(); survRetourHud(); eliteHud();
      const P = out.vague5.pile;
      if (P.chevauchements.length || P.lignes.length < 7 || !P.scoreCache) fail('vague 5 : le haut de l’écran, dernier carré, clé et largage ensemble : ' + JSON.stringify(P)); }
    // la mini-carte : son repère est dessiné (drawMinimap appelle eliteMinimap, qui ne lève rien)
    let mm = 0, err = null; const mm0 = eliteMinimap;
    eliteMinimap = function (...a) { mm++; return mm0.apply(this, a); };
    try { drawMinimap(); } catch (x) { err = String(x); }
    eliteMinimap = mm0;
    out.vague5.miniCarte = err || mm;
    if (err || mm < 1) fail('vague 5 : la mini-carte ne dessine pas l’élite (' + out.vague5.miniCarte + ')');
    return e;
  };
  return T;
};

// ---------- la ferme ----------
const ferme = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const T = window.__T = (0, eval)('(' + window.__tools + ')')(), E = PL.ent;
  SV.t = 1e9; SV.evT = 1e9; T.run(0.3);
  const S0 = ELITE.sites[0];
  out.depart = { mode: MATCH.mode, survie: SV.on, sorte: ELITE.kind, caches: ELITE.sites.map((s) => s.k), nav: S0 ? T.navNear(S0.x, S0.y, S0.z) : null };
  if (!SV.on) fail('la partie ne démarre pas en survie');
  if (ELITE.kind !== 'lantern') fail('la ferme n’a pas le vieux Holloway (' + ELITE.kind + ')');
  if (!S0 || ELITE.sites.length !== 1 || S0.k !== 'cabinet') { fail('l’armoire à fusils n’est pas posée : ' + JSON.stringify(out.depart.caches)); return out; }
  const N = out.depart.nav;
  if (!N || N.d > 0.8 || Math.abs(N.dy) > 0.3) fail('personne ne tient devant l’armoire (réseau de marche) : ' + JSON.stringify(N));
  const p0 = findPath(new V3(-1.5, 0, 2.2), new V3(S0.x, S0.y, S0.z));
  out.depart.chemin = p0 ? p0.length : 0;
  if (!p0) fail('aucun chemin de la salle à l’armoire de l’étage');
  // fermée : l'action le dit
  const atCab = () => T.me(S0.x, S0.y, S0.z, T.yawTo({ x: S0.x, z: S0.z }, { x: S0.fx, z: S0.fz }));
  T.hold = atCab; T.run(0.2);
  { const a = survActionAt(E); out.depart.action = a ? a.k + ' / ' + a.label : null; if (!a || a.k !== 'stashLock' || a.label !== _t(eliteDef().need)) fail('devant l’armoire fermée, l’action ne le dit pas : ' + out.depart.action); }
  // ---- vague 5 ----
  T.hold = () => T.me(-1.5, 0, 2.2);
  T.waveFive(out, fail, 'zfarmer');
  // vague 6 : pas d'élite ; vague 10 déjà toute sortie : elle sort quand même, et la vague attend
  T.clearZ(); SV.wave = 5; survWaveStart(); out.vague6 = { prevue: ELITE.due };
  if (ELITE.due) fail('vague 6 : une élite est prévue');
  T.clearZ(); SV.wave = 9; survWaveStart(); SV.toSpawn = 0; T.run(1 / 30 * 2);
  { const el = ZOMBIES.filter((z) => z.alive && !z.off && z.zElite); out.vague10 = { elites: el.length, phase: SV.phase, pv: el[0] ? el[0].maxHp : null, taille: el[0] ? T.r2(el[0].zEliteK) : null };
    if (el.length !== 1 || SV.phase !== 'wave') fail('vague 10 toute sortie : l’élite manque ou la vague se finit sans elle : ' + JSON.stringify(out.vague10));
    if (el[0] && el[0].maxHp !== 1380) fail('vague 10 seul : ' + el[0].maxHp + ' points de vie au lieu de 1380'); }
  // rangée coincée en pleine vague (zombieUnstick) : elle revient du bois avec sa vie d'alors et son feu, la vague ne se tient pas sans elle
  { const z1 = ELITE.z;
    if (z1) {
      z1.health = z1.maxHp * 0.5; eliteIgnite(z1, null); zombieStow(z1); T.run(0.3);
      const z2 = ELITE.z;
      out.retour = { phase: SV.phase, elite: !!z2, pv: z2 ? T.r2(z2.health / z2.maxHp) : null, feu: z2 ? z2.zBurn > 0 : null, lampe: z2 ? z2.zLamp : null, etat: ELITE.ph };
      if (!z2 || SV.phase !== 'wave' || Math.abs(out.retour.pv - 0.5) > 0.02 || !out.retour.feu || out.retour.lampe || out.retour.etat !== 1) fail('l’élite rangée coincée ne revient pas comme elle était : ' + JSON.stringify(out.retour));
    } }
  T.clearZ(); SV.phase = 'prep'; SV.t = 1e9; SV.toSpawn = 0;
  // ---- la lanterne ----
  const spots = [[8, -9, 8, -3], [10, -6, 10, 0], [6, 11, 0, 11], [-9, 10, -3, 10], [12, 4, 12, 10], [-12, -4, -12, 2]];
  let sp = null;
  for (const [ex, ez, px, pz] of spots) {
    const ey = groundHeight(ex, ez, 2, 0.3), py = groundHeight(px, pz, 2, 0.3);
    if (!T.navNear(ex, ey, ez) || T.navNear(ex, ey, ez).d > 1) continue;
    if (!lineClear(new V3(px, py + 1.6, pz), new V3(ex, ey + 0.9, ez)) || !lineClear(new V3(px, py + 1.6, pz), new V3(ex, ey + 1.6, ez))) continue;
    sp = { ex, ey, ez, px, py, pz }; break;
  }
  if (!sp) { fail('aucune place dégagée pour tirer dans la lanterne'); return out; }
  out.lanterne = { place: sp }; window.__sp = sp;
  const zL = T.elite(sp.ex, sp.ez, 5), at = new V3(sp.px, sp.py, sp.pz);
  const pinL = (x, y, z) => { T.pin(zL, x, y, z, T.yawTo(zL.pos, E.pos)); };
  let lx = sp.ex, ly = sp.ey, lz = sp.ez;
  T.hold = () => { T.me(at.x, at.y, at.z, T.yawTo(E.pos, zL.pos)); if (zL.alive) pinL(lx, ly, lz); };
  T.run(1);
  const hp0 = zL.health, spd0 = zL.zSpd;
  out.lanterne.avant = { pv: Math.round(hp0), lampe: zL.zLamp, pos: zL.zLampP ? [T.r2(zL.zLampP.x), T.r2(zL.zLampP.y), T.r2(zL.zLampP.z)] : null, maillage: !!(ELITE.lamp && ELITE.lamp.visible) };
  if (!zL.zLamp || !zL.zLampP || !out.lanterne.avant.maillage) fail('le vieux Holloway ne porte pas sa lanterne : ' + JSON.stringify(out.lanterne.avant));
  if (zL.zLampP) {
    const eye = new V3(E.pos.x, E.pos.y + 1.6, E.pos.z), dir = zL.zLampP.clone().sub(eye).normalize();
    const rh = rayEntities(eye, dir, 100, E);
    out.lanterne.visee = rh ? rh.part : null;
    if (!rh || rh.ent !== zL || rh.part !== 'lantern') fail('la balle visée sur la lanterne ne touche pas sa sphère : ' + JSON.stringify(out.lanterne.visee));
    fireRay(E, eye, dir, WEAPONS.m4, null, false);
  }
  out.lanterne.apres = { pv: Math.round(zL.health), feu: zL.zBurn > 0, phase: ELITE.ph, lampe: zL.zLamp, allure: T.r2(zL.zSpd / spd0) };
  const A = out.lanterne.apres;
  if (!A.feu || A.phase !== 1 || A.lampe) fail('la lanterne touchée ne l’embrase pas : ' + JSON.stringify(A));
  if (A.pv !== Math.round(hp0)) fail('la balle dans la lanterne lui ôte des points de vie : ' + Math.round(hp0) + ' puis ' + A.pv);
  if (Math.abs(A.allure - 1.4) > 0.01) fail('en feu, allure x' + A.allure + ' au lieu de x1,4');
  // 6 points de vie par seconde
  { const h = zL.health; T.run(2); out.lanterne.brule2s = T.r2(h - zL.health); if (Math.abs(out.lanterne.brule2s - 12) > 0.6) fail('le feu lui ôte ' + out.lanterne.brule2s + ' en 2 s au lieu de 12'); }
  out.lanterne.maillage = !!(ELITE.lamp && ELITE.lamp.visible); out.lanterne.lueurs = ELITE.glows.filter((m) => m.visible).length; out.lanterne.barre = T.bar();
  if (out.lanterne.maillage) fail('la lanterne brisée se voit encore à sa main');
  if (!out.lanterne.lueurs) fail('l’élite en feu ne luit pas');
  if (!out.lanterne.barre || !out.lanterne.barre.feu || out.lanterne.barre.etiquette !== _t('En feu')) fail('la barre ne dit pas qu’il brûle : ' + JSON.stringify(out.lanterne.barre));
  if (!T.barOk(out.lanterne.barre)) fail('la barre de l’élite en feu ne s’affiche pas comme il faut : ' + JSON.stringify(out.lanterne.barre));
  // x1,5 aux coups
  { zL.lastForce = null; const h = zL.health; applyDamage(zL, 100, E, 'M4A1', false, new V3(0, 0, -1), E.pos.clone()); out.lanterne.coup100 = T.r2(h - zL.health); if (Math.abs(out.lanterne.coup100 - 150) > 0.5) fail('en feu, un coup de 100 lui ôte ' + out.lanterne.coup100 + ' au lieu de 150'); }
  // un marcheur qu'il touche prend feu, et brûle encore loin de lui
  const sh = zombieSpawn('shambler', sp.ex + 0.7, sp.ez, 0);
  let sx = sp.ex + 0.7, sz = sp.ez;
  const h0 = T.hold; T.hold = () => { h0(); if (sh.alive) T.pin(sh, sx, sp.ey, sz); };
  T.run(0.5);
  out.contact = { feu: T.r2(sh.zBurn), pv: T.r2(sh.health), lueurs: ELITE.glows.filter((m) => m.visible).length };
  if (!(sh.zBurn > 10) || !(sh.health < 100)) fail('le marcheur touché par l’élite en feu ne brûle pas : ' + JSON.stringify(out.contact));
  if (out.contact.lueurs < 2) fail('le marcheur en feu ne luit pas : ' + out.contact.lueurs + ' lueur(s)');
  sx = sp.ex + 6; { const h = sh.health; T.run(1); out.contact.loin = { feu: T.r2(sh.zBurn), perte1s: T.r2(h - sh.health) }; }
  if (!(sh.zBurn > 9) || Math.abs(out.contact.loin.perte1s - 6) > 0.4) fail('loin de l’élite, le marcheur ne brûle plus comme il faut : ' + JSON.stringify(out.contact.loin));
  zombieStow(sh); T.hold = () => { T.me(at.x, at.y, at.z, T.yawTo(E.pos, zL.pos)); if (zL.alive) pinL(lx, ly, lz); };
  // le baril rouge de l'appentis, à 1,2 m
  const drum = PHYS.bodies.find((b) => b.boom && b.state !== 0 && hyp(b.p.x - 14.62, b.p.z + 14.15) < 0.8);
  if (!drum) fail('baril rouge de l’appentis introuvable');
  else {
    lx = drum.p.x - 1.2; lz = drum.p.z; ly = groundHeight(lx, lz, 2, 0.3); zL.health = zL.maxHp;
    T.run(0.45);
    const f = DMG.fires.find((q) => q.b === drum);
    out.baril = { allume: !!drum.lit, proprietaire: f ? (dmgBoomOwner(f.by) === DMG_WORLD ? 'décor' : 'autre') : null };
    T.run(2);
    out.baril.eclate = drum.state === 0;
    if (!out.baril.allume || out.baril.proprietaire !== 'décor') fail('le baril à 1,2 m de l’élite en feu ne s’allume pas par le décor : ' + JSON.stringify(out.baril));
    if (!out.baril.eclate) fail('le baril allumé par l’élite ne saute pas');
    propsReset(); dmgReset();
  }
  // sa mort : la clé
  lx = sp.ex; lz = sp.ez; ly = sp.ey; T.run(0.3);
  applyDamage(zL, 1e6, E, 'M4A1', false, new V3(0, 0, -1), E.pos.clone());
  const K = ELITE.keys[0];
  out.cle = { mort: !zL.alive, cles: ELITE.keys.length, ecart: K ? T.r2(hyp(K.x - zL.pos.x, K.z - zL.pos.z)) : null, barre: null };
  T.hold = () => T.me(at.x, at.y, at.z); T.run(0.3); out.cle.barre = T.bar();
  if (!out.cle.mort || out.cle.cles !== 1 || !(out.cle.ecart < 2.6)) fail('la mort de l’élite ne laisse pas sa clé : ' + JSON.stringify(out.cle));
  if (out.cle.barre && out.cle.barre.on) fail('la barre reste après la mort de l’élite');
  if (K) { T.hold = () => T.me(K.x, K.y, K.z); T.run(0.3); out.cle.ramassee = { enPoche: ELITE.held, auSol: ELITE.keys.length }; if (ELITE.held !== 1 || ELITE.keys.length) fail('la clé ne se ramasse pas en marchant dessus : ' + JSON.stringify(out.cle.ramassee)); }
  // ---- l'ouverture la plus faible ----
  T.clearZ();
  const ops = SURV.open.filter((op) => op.room === 'maison'), weak = ops.find((op) => op.kind === 'fenetre' && op.axis === 'x' && op.out < 0);
  for (const op of ops) { for (const s of op.slots) survBoardRemove(op, s); survPlateRemove(op); op.slots.forEach((s, i) => { if (op !== weak || i === 0) survBoardAdd(op, s); }); }
  const zO = T.elite(-2.5, 11, 5), a0 = survOpenAnchor(weak, 'out', new V3());
  T.hold = () => { T.me(-1.5, 0, 2.2); zO.zTgt = E; zO.zLostT = MATCH.time + 60; };
  zO.zRepT = 0; T.run(1.5);
  const d0 = hyp(zO.pos.x - a0.x, zO.pos.z - a0.z);
  out.ouverture = { cible: zO.zOb && zO.zOb.op ? zO.zOb.op.id : null, faible: weak.id, etat: zO.zs, pv: ops.map((op) => op.id + ':' + survOpenHp(op)).join(' ') };
  T.run(6);
  out.ouverture.approche = [T.r2(d0), T.r2(hyp(zO.pos.x - a0.x, zO.pos.z - a0.z))]; out.ouverture.cibleEnsuite = zO.zOb && zO.zOb.op ? zO.zOb.op.id : null;
  if (out.ouverture.cible !== weak.id) fail('le vieux Holloway ne va pas à l’ouverture la plus faible : ' + JSON.stringify(out.ouverture));
  if (!(out.ouverture.approche[1] < out.ouverture.approche[0] - 3)) fail('il ne s’approche pas de l’ouverture la plus faible : ' + JSON.stringify(out.ouverture.approche));
  // deux fois plus vite sur les planches et la tôle
  const door = ops.find((op) => op.kind === 'porte' && op.out > 0), top = () => door.slots.filter((x) => x.hp > 0).sort((a, b) => b.y - a.y)[0];
  const zB = zombieSpawn('brute', 6, 11, 0);
  const fresh = () => { for (const s of door.slots) survBoardAdd(door, s); survPlateRemove(door); };
  { fresh(); const s = top(), h = s.hp; survOpenHit(door, 60, zO); const tE = h - s.hp; fresh(); const s2 = top(), h2 = s2.hp; survOpenHit(door, 60, zB); const tB = h2 - s2.hp;
    survPlateAdd(door); door.plate.hp = 650; survOpenHit(door, 100, zO); const pE = 650 - door.plate.hp; door.plate.hp = 650; survOpenHit(door, 100, zB); const pB = 650 - door.plate.hp;
    out.arrache = { planche: [tE, tB], tole: [pE, pB] };
    if (tE !== 120 || tB !== 60 || pE !== 200 || pB !== 100) fail('planches et tôles : élite ' + tE + ' / ' + pE + ', brute ' + tB + ' / ' + pB + ' (attendu 120 / 200, 60 / 100)'); }
  T.clearZ();
  for (const op of ops) { for (const s of op.slots) survBoardRemove(op, s); survPlateRemove(op); }
  // ---- l'armoire : 3 s, la part de chacun ----
  T.emptyAmmo(); const pts0 = SVSTAT.points, metal0 = SURV_RES.metal;
  T.hold = atCab; T.run(0.3);
  const a = survActionAt(E);
  out.cache = { action: a ? a.k + ' / ' + a.label + ' / ' + a.dur + ' s' : null };
  if (!a || a.k !== 'stash' || a.dur !== 3 || a.label !== _t(eliteDef().act)) fail('devant l’armoire, la clé en poche : pas d’action pour l’ouvrir en 3 s : ' + out.cache.action);
  if (a && a.k === 'stash') {
    SACT.cur = a; SACT.t = 0; SACT.dur = a.dur;
    let tOpen = null; const t0 = MATCH.time;
    T.run(a.dur + 0.3, () => { if (tOpen === null && ELITE.opened > 0) tOpen = MATCH.time - t0; });
    T.run(1.2);
    Object.assign(out.cache, { apres: tOpen === null ? null : T.r2(tOpen), points: SVSTAT.points - pts0, reservesPleines: T.fullAmmo(), grenades: PL.nades, tourelle: !!PL.ks.sentry, toles: SURV_RES.metal - metal0, enPoche: ELITE.held, porte: T.r2(S0.open) });
    const C = out.cache;
    if (C.apres === null || Math.abs(C.apres - 3) > 0.1) fail('l’armoire ne s’ouvre pas en 3 s : ' + C.apres);
    if (C.points !== 500 || !C.reservesPleines || C.grenades !== 1 || !C.tourelle || C.toles !== 2) fail('la part de l’armoire n’est pas la bonne : ' + JSON.stringify(C));
    if (C.enPoche !== 0 || C.porte < 0.99) fail('l’armoire ouverte : clé encore en poche ou porte fermée : ' + JSON.stringify(C));
    const pts1 = SVSTAT.points, again = eliteStashUse(E, 0); T.run(0.3);
    out.cache.encore = { accepte: again, points: SVSTAT.points - pts1 };
    if (again || out.cache.encore.points) fail('l’armoire rouverte sans clé paie encore : ' + JSON.stringify(out.cache.encore));
    // la tourelle d'une autre ouverture, une tourelle déjà prête en main : elle attend qu'on pose la première, puis elle est prête (une seule fois)
    PL.ks.sentry = true; eliteSentryMe(99); eliteSentryMe(99); T.run(0.2);
    const sp = { attente: ELITE.spare, prete: !!PL.ks.sentry };
    PL.ks.sentry = false; T.run(0.2); sp.apresPose = { attente: ELITE.spare, prete: !!PL.ks.sentry };
    PL.ks.sentry = false; T.run(0.2); sp.ensuite = !!PL.ks.sentry;
    out.cache.tourelleEnAttente = sp;
    if (sp.attente !== 1 || !sp.prete || sp.apresPose.attente !== 0 || !sp.apresPose.prete || sp.ensuite) fail('la tourelle de la cache, une autre déjà prête : perdue ou donnée deux fois : ' + JSON.stringify(sp));
    // la cache ouverte en pleine vague 5, sa tourelle encore en main : celle du palier de la fin de vague (survResupplyMe) attend aussi
    { PL.ks.sentry = true; ELITE.spare = 0; const w0 = SV.wave; SV.wave = 5; survResupplyMe(); SV.wave = w0;
      const pal = { attente: ELITE.spare, prete: !!PL.ks.sentry };
      PL.ks.sentry = false; T.run(0.2); pal.apresPose = !!PL.ks.sentry; PL.ks.sentry = false; T.run(0.2); pal.ensuite = !!PL.ks.sentry;
      out.cache.palier = pal;
      if (pal.attente !== 1 || !pal.prete || !pal.apresPose || pal.ensuite) fail('la tourelle du palier de la vague 5, celle de la cache encore en main : perdue ou donnée deux fois : ' + JSON.stringify(pal)); }
  }
  // à deux, vague 10 : 460 x (2,2 + 0,08 x 10) x (0,6 + 0,4 x 2) = 1932 (la partie à deux elle-même : survie-boss-reseau.js)
  out.pvADeux = eliteHpFor(10, 2);
  if (out.pvADeux !== 1932) fail('vague 10 à deux : ' + out.pvADeux + ' points de vie au lieu de 1932');
  return out;
};

// ---------- la galerie ----------
const galerie = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const T = (0, eval)('(' + window.__tools + ')')(), E = PL.ent;
  SV.t = 1e9; SV.evT = 1e9; T.run(0.3);
  const S0 = ELITE.sites[0];
  out.depart = { mode: MATCH.mode, survie: SV.on, sorte: ELITE.kind, caches: ELITE.sites.map((s) => s.k), nav: S0 ? T.navNear(S0.x, S0.y, S0.z) : null };
  if (ELITE.kind !== 'keys') fail('la galerie n’a pas le responsable de permanence (' + ELITE.kind + ')');
  if (!S0 || ELITE.sites.length !== 1 || S0.k !== 'safe') { fail('le coffre de Lumière n’est pas posé : ' + JSON.stringify(out.depart.caches)); return out; }
  const N = out.depart.nav;
  if (!N || N.d > 0.8 || Math.abs(N.dy) > 0.3) fail('personne ne tient devant le coffre (réseau de marche) : ' + JSON.stringify(N));
  // ---- vague 5 ----
  T.hold = () => T.me(0, 0, 2);
  T.waveFive(out, fail, 'zstaff');
  T.clearZ(); SV.phase = 'prep'; SV.t = 1e9; SV.toSpawn = 0;
  // ---- les vantaux : le responsable devant, en train de forcer, sa proie de l'autre côté ----
  const gateTest = (op, sec, prep) => {
    T.clearZ();
    for (const s of op.slots) survBoardRemove(op, s); survPlateRemove(op);
    op.gate.hp = op.gate.max; survGateSet(op, true); op.gate.k = 1;
    if (prep) prep(op);
    const a = survOpenAnchor(op, 'out', new V3()), b = survOpenAnchor(op, 'in', new V3()), nx = op.axis === 'x' ? 0 : -op.out, nz = op.axis === 'x' ? -op.out : 0;
    const z = T.elite(a.x, a.z, 5), px = b.x + nx * 3.5, pz = b.z + nz * 3.5, py = b.y;
    z.zOb = { t: 'open', op, p: null }; z.zs = 'breach'; z.zRepT = 1e9; z.zPath = null;
    T.hold = () => { T.me(px, py, pz); if (z.alive) { z.zTgt = E; z.zLostT = MATCH.time + 60; z.zRepT = 1e9; z.health = z.maxHp; } };
    const t0 = MATCH.time, b0 = op.slots.reduce((s, x) => s + Math.max(0, x.hp), 0); let tUp = null, seen = false;
    T.run(sec, () => { if (ELITE.ph === 2) seen = true; if (tUp === null && !op.gate.down) tUp = MATCH.time - t0; });
    return { z, leve: !op.gate.down, apres: tUp === null ? null : T.r2(tUp), deverrouille: seen, peut: eliteCanRaise(op), planches: [b0, op.slots.reduce((s, x) => s + Math.max(0, x.hp), 0)], etat: z.zs };
  };
  const grilles = SURV.open.filter((op) => op.gate && op.gate.type === 'grille' && op.wing === undefined && op.fl === 0 && op.room !== 'bijoux');
  const g1 = grilles[0], g2 = grilles[1] || grilles[0];
  const roll = SURV.open.find((op) => op.gate && op.gate.type === 'rollup' && op.wing === undefined);
  const fire = SURV.open.find((op) => op.gate && op.gate.type === 'fire'), fdoor = SURV.open.find((op) => op.gate && op.gate.type === 'door' && op.wing !== undefined);
  if (!g1 || !roll || !fire || !fdoor) { fail('vantaux introuvables : ' + JSON.stringify({ grille: !!g1, rideau: !!roll, coupeFeu: !!fire, porteCoupeFeu: !!fdoor })); return out; }
  // un rideau baissé, sans planche : levé en 3 s
  { const r = gateTest(g1, 3.6); out.grille = { nom: g1.name, leve: r.leve, apres: r.apres, deverrouille: r.deverrouille };
    if (!r.leve || r.apres === null || Math.abs(r.apres - 3) > 0.15 || !r.deverrouille) fail('le responsable ne lève pas le rideau sans planche en 3 s : ' + JSON.stringify(out.grille)); }
  // le même rideau, cloué : il frappe les planches, le rideau reste baissé
  { const r = gateTest(g2, 3.6, (op) => { for (const s of op.slots) survBoardAdd(op, s); }); out.grilleClouee = { nom: g2.name, leve: r.leve, peut: r.peut, deverrouille: r.deverrouille, planches: r.planches };
    if (r.leve || r.peut || r.deverrouille) fail('le responsable ouvre un rideau cloué : ' + JSON.stringify(out.grilleClouee));
    if (!(r.planches[1] < r.planches[0])) fail('devant le rideau cloué, le responsable ne frappe pas les planches : ' + JSON.stringify(r.planches)); }
  // un rideau électrique pendant la coupure : non ; le courant revenu : oui
  { const pw = SV.power, bt = SV.blackT;
    const r = gateTest(roll, 3.6, () => { SV.power = true; SV.blackT = 25; }); out.rideauCoupure = { nom: roll.name, leve: r.leve, peut: r.peut, deverrouille: r.deverrouille };
    SV.power = false; out.rideauCoupure.sansCourant = eliteCanRaise(roll);
    if (r.leve || r.peut || r.deverrouille || out.rideauCoupure.sansCourant) fail('le responsable lève un rideau électrique sans courant ou pendant la coupure : ' + JSON.stringify(out.rideauCoupure));
    SV.power = true; SV.blackT = 0; out.rideauCoupure.avecCourant = eliteCanRaise(roll);
    let tUp = null; const t0 = MATCH.time; T.run(3.5, () => { if (tUp === null && !roll.gate.down) tUp = MATCH.time - t0; });
    out.rideauCoupure.courantRevenu = tUp === null ? null : T.r2(tUp);
    if (!out.rideauCoupure.avecCourant || tUp === null) fail('le courant revenu, le responsable ne lève pas le rideau électrique : ' + JSON.stringify(out.rideauCoupure));
    SV.power = pw; SV.blackT = bt; }
  // jamais un rideau coupe-feu, ni une porte coupe-feu
  { const r = gateTest(fire, 3.6); out.coupeFeu = { nom: fire.name, leve: r.leve, peut: r.peut, deverrouille: r.deverrouille };
    fdoor.gate.hp = fdoor.gate.max; survGateSet(fdoor, true); out.coupeFeu.porte = { nom: fdoor.name, peut: eliteCanRaise(fdoor) };
    if (r.leve || r.peut || r.deverrouille || out.coupeFeu.porte.peut) fail('le responsable ouvre le coupe-feu : ' + JSON.stringify(out.coupeFeu)); }
  T.clearZ();
  // ---- la clé, le coffre ----
  const front = SURV.open.find((op) => op.room === 'bijoux' && op.kind === 'portail'), shut0 = front ? survGateShut(front) : null;
  const zK = T.elite(0, -2, 5); T.hold = () => T.me(0, 0, 4); T.run(0.3);
  applyDamage(zK, 1e6, E, 'M4A1', false, new V3(0, 0, -1), E.pos.clone());
  const K = ELITE.keys[0];
  out.cle = { cles: ELITE.keys.length };
  if (!K) { fail('la mort du responsable ne laisse pas sa clé'); return out; }
  T.hold = () => T.me(K.x, K.y, K.z); T.run(0.3); out.cle.enPoche = ELITE.held;
  if (ELITE.held !== 1) fail('la clé du responsable ne se ramasse pas');
  // pas à travers les murs : du couloir de service derrière le coffre, du local voisin, ni action ni ouverture (la clé reste en poche)
  out.murs = [];
  for (const [px, pz] of [[S0.x, S0.fz + 1.45], [S0.x - 1.1, S0.z]]) {
    const id = navNode(px, 0.2, pz); if (id < 0) continue;
    const at = new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]); T.hold = () => T.me(at.x, at.y, at.z, T.yawTo(at, { x: S0.fx, z: S0.fz })); T.run(0.2);
    const a = survActionAt(E), ok = eliteStashUse(E, 0), r = { piece: survRoomAt(new V3(at.x, at.y + 0.5, at.z)), ecart: T.r2(hyp(at.x - S0.x, at.z - S0.z)), action: a ? a.k : null, ouvert: ok, enPoche: ELITE.held };
    out.murs.push(r);
    if (r.piece === 'bijoux' || (a && a.k === 'stash') || ok || ELITE.held !== 1) fail('le coffre s’ouvre à travers un mur : ' + JSON.stringify(r));
  }
  if (out.murs.length < 2) fail('places derrière les murs du coffre introuvables : ' + JSON.stringify(out.murs));
  T.emptyAmmo(); const pts0 = SVSTAT.points, metal0 = SURV_RES.metal;
  T.hold = () => T.me(S0.x, S0.y, S0.z, T.yawTo({ x: S0.x, z: S0.z }, { x: S0.fx, z: S0.fz })); T.run(0.3);
  const a = survActionAt(E);
  out.coffre = { action: a ? a.k + ' / ' + a.label + ' / ' + a.dur + ' s' : null };
  if (!a || a.k !== 'stash' || a.label !== _t(eliteDef().act)) fail('devant le coffre, la clé en poche : pas d’action pour l’ouvrir : ' + out.coffre.action);
  if (a && a.k === 'stash') {
    SACT.cur = a; SACT.t = 0; SACT.dur = a.dur; T.run(a.dur + 0.3); T.run(1.2);
    Object.assign(out.coffre, { points: SVSTAT.points - pts0, reservesPleines: T.fullAmmo(), grenades: PL.nades, tourelle: !!PL.ks.sentry, toles: SURV_RES.metal - metal0, enPoche: ELITE.held, porte: T.r2(S0.open), porteVisible: !!(S0.g && S0.g.visible), vitrine: front ? survGateShut(front) : null, vitrineAvant: shut0 });
    const C = out.coffre;
    if (C.points !== 500 || !C.reservesPleines || C.grenades !== 1 || !C.tourelle || C.toles !== 2 || C.enPoche !== 0) fail('la part du coffre n’est pas la bonne : ' + JSON.stringify(C));
    if (C.porte < 0.99 || !C.porteVisible) fail('le coffre ouvert ne se voit pas ouvert : ' + JSON.stringify(C));
    if (C.vitrineAvant !== true || C.vitrine !== true) fail('la vitrine de Lumière ne reste pas baissée : ' + JSON.stringify(C));
  }
  // le coffre s'atteint par la porte du fond, la vitrine baissée : depuis le couloir de service ; depuis le mail, par le hall d'entrée et
  // sa porte de service (portes ouvertes à la main, comme le ferait un joueur)
  { const back = SURV.open.find((op) => op.room === 'bijoux' && op.kind === 'porte'), hall = SURV.open.filter((op) => op.room === 'hall' && op.kind === 'porte' && op.gate && op.gate.type === 'door');
    if (front) survGateSet(front, true);
    if (back) survGateSet(back, false);
    const o = back ? survOpenAnchor(back, 'out', new V3()) : null, to = new V3(S0.x, S0.y, S0.z);
    const p1 = o ? findPath(o, to) : null, p0 = findPath(new V3(0, 0, 2), to);
    for (const op of hall) survGateSet(op, false);
    const p2 = findPath(new V3(0, 0, 2), to);
    out.chemin = { porteDuFond: back ? back.name : null, vitrine: front ? survGateShut(front) : null, depuisLeCouloir: p1 ? p1.length : 0, depuisLeMailPortesFermees: p0 ? p0.length : 0, portesDuHall: hall.length, depuisLeMail: p2 ? p2.length : 0 };
    if (!back || !p1 || !p2 || out.chemin.vitrine !== true) fail('le coffre ne s’atteint pas par la porte du fond, la vitrine baissée : ' + JSON.stringify(out.chemin)); }
  return out;
};

(async () => {
  const fails = [], res = {};
  const runs = [];
  if (!ONLY || ONLY === 'ferme') runs.push(['ferme', { map: 'ferme', mode: 'zombie' }, ferme]);
  if (!ONLY || ONLY === 'galerie') runs.push(['galerie', { map: 'galerie', mode: 'zombie' }, galerie]);
  for (const [name, s, fn] of runs) {
    const t = Date.now();
    const { browser, page, logs } = await openGame({ w: 480, h: 270, noHdri: true, settings: Object.assign({ quality: 'low', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr' }, s), page: process.env.PAGE });
    let R;
    try { await page.evaluate((src) => { window.__tools = src; }, tools.toString()); R = await page.evaluate(fn); } catch (e) { R = { fails: ['exception : ' + String(e && e.stack || e).slice(0, 600)] }; }
    // SHOT=chemin.png : une capture en 1280 x 720 du vieux Holloway en feu face au joueur, sa barre en haut de l'écran (à l'œil)
    if (process.env.SHOT && name === 'ferme') {
      try {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.evaluate(() => {
          const T = window.__T, E = PL.ent, sp = window.__sp; if (!T || !sp) return;
          T.clearZ(); SV.phase = 'wave'; SV.toSpawn = 0; SV.wave = 10; ELITE.held = 1;
          const z = T.elite(sp.ex, sp.ez, 10);
          T.hold = () => { T.me(sp.px, sp.py, sp.pz, T.yawTo(E.pos, z.pos)); PL.pitch = 0; if (z.alive) T.pin(z, sp.ex, sp.ey, sp.ez, T.yawTo(z.pos, E.pos)); };
          T.run(1); eliteIgnite(z, E); T.run(0.6); z.health = z.maxHp * 0.62; T.run(0.2);
        });
        await page.waitForTimeout(2500);
        await page.screenshot({ path: process.env.SHOT, timeout: 240000 });
        console.log('capture : ' + process.env.SHOT);
      } catch (e) { console.log('capture impossible : ' + String(e).slice(0, 200)); }
    }
    const errs = logs.filter((l) => l.includes('pageerror'));
    if (errs.length) R.fails.push('erreurs dans la page : ' + errs.slice(0, 5).join(' | '));
    res[name] = R; for (const f of R.fails) fails.push(name + ' : ' + f);
    console.log('--- ' + name + ' (' + Math.round((Date.now() - t) / 1000) + ' s)\n' + JSON.stringify(Object.assign({}, R, { fails: undefined }), null, 1));
    await browser.close();
  }
  if (fails.length) { console.log('ECHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS : nuits nommées (élite, lanterne, clés, cache), rien à signaler');
})();
