/* ==========================================================================
   LEURRES DE LA SURVIE (Breachline 6.4.0) : ce qui attire les morts ailleurs que sur les vivants.
   - Une courte liste de leurres (LURE.list : position, rayon, fin) que lit zombieSense (07g-zombies.js). Un mort qui n'a pas de vivant à
     moins de 6 m va au leurre actif le plus proche dont il est à portée, puis piétine autour : un point à lui sur un anneau autour du
     leurre, du côté d'où il arrive (il ne traverse pas le cercle), qui dérive lentement ; le leurre tu, il y reste trois secondes et
     reprend sa route. Les leurres ne passent pas par soundEvents : douze secondes d'alarme en auraient chassé tous les autres bruits.
     D'autres sources de leurre (après la 6.4.0) passent par lureAdd.
   - Holloway : la vieille cloche des champs sur son poteau, en tête du chemin (sonnée : 12 s, 60 m, puis 45 s avant de la sonner encore).
     Le baril de carburant rouge à son pied est le centre de l'anneau : les morts piétinent autour, un tir dans le baril les fauche.
   - Halcyon : l'alarme d'une voiture abîmée (12 s, 40 m, un coup toutes les 0,8 s, feux de détresse en mesure ; une fois par voiture) ;
     la sono du poste de sécurité, à l'étage, et ses deux zones (les haut-parleurs du totem du parking, ceux de la cour de livraison) : le
     carillon, puis 12 s d'appel dans la zone choisie, 45 s avant de la relancer.
   Réseau : l'hôte décide. Un invité sonne la cloche ou lance la sono par 'sq' (a : 'bell', ou 'pa' et la zone en o) ; l'hôte vérifie la
   portée et l'attente. Chaque leurre part en 'lu' (le son, la cloche qui se balance, les feux, chez les invités, au bon endroit) ; les
   leurres actifs et les attentes voyagent dans le paquet d'état de la survie (s.lu, lureNetOut). Une explosion du décor (DMG_WORLD,
   04c-degats.js) qui touche un survivant distant lui envoie son coup en 'wd', appliqué chez lui.
   ========================================================================== */
const LURE_DEF = {
  bell: { r: 60, dur: 12, cd: 45, ri: 1.05, ro: 1.6 },
  pa: { r: 50, dur: 12, cd: 45, ri: 1.3, ro: 2.6 },
  car: { r: 40, dur: 12, beat: 0.8, ri: 2.7, ro: 3.6 },
};
// un vivant plus près que ça (distance des morts : à plat, plus deux fois l'écart de hauteur) : le mort s'en prend à lui, leurre ou pas
const LURE_NEAR = 6;
const LURE_KINDS = ['bell', 'pa', 'car'];
// la cloche : hauteur de son axe au-dessus du pied du poteau, longueur du levier où pend la corde (PF.frmBell, 02yoa-ferme-kit.js)
const LURE_BELL = { axle: 3.2, rope: 0.33 };
// décalages essayés autour de l'angle d'un mort quand son point tombe dans un obstacle (radians)
const LURE_TRY = [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.2, -2.2];
const LURE = { list: [], sites: [], zones: [], seq: 0, cd: { bell: 0, pa: 0 }, log: [], acts: [], mat: null, geo: null, bell: null, paLamp: null, paPos: null, paState: -1 };
const _luA = new V3();

/* ---------- Le décor (à la construction de la carte) ---------- */
/* Un endroit où l'on déclenche un leurre (k : 'bell' ou 'pa', o : la zone de la sono) : l'action est proposée à portée (lureActions). Ses
   deux actions (déclencher, attendre) sont faites ici une fois : survActionAt les demande à chaque image */
function lureSite(k, o, x, y, z, label) {
  const s = { k, o, x, y, z, label, run: () => lureReq(k, o), act: null, wait: null, waitN: -1 };
  s.act = { k, o, x, y, z, pen: 0, label, dur: k === 'bell' ? 0.6 : 0.35, run: s.run };
  s.wait = { k: 'lureWait', o, x, y, z, pen: 0.4, label: '', dur: 0, run: lureNoop };
  LURE.sites.push(s);
  return s;
}
/* Une zone de la sono : ses haut-parleurs (sx, sy, sz : d'où vient le son) et le centre de l'anneau des morts (mx, my, mz) */
function lureZone(o, sx, sy, sz, mx, my, mz, banner) { LURE.zones[o] = { x: sx, y: sy, z: sz, mx, my, mz, banner }; }
/* La cloche des champs : le prefab de la partie qui se balance (axe en 0, corde au bout du levier, +z) devient un groupe à part, posé sur le
   poteau (x, y, z : pied du poteau ; ry : son orientation) ; mx, mz : le centre de l'anneau des morts (le baril à son pied) */
function lureBellSite(pf, x, y, z, ry, mx, mz) {
  const T = new DmgTarget(); new Maker(T).place(pf, 0, 0, 0, 0, { nocol: true });
  const g = dmgGroup(T); g.name = 'cloche'; g.rotation.order = 'YXZ'; g.position.set(x, y + LURE_BELL.axle, z); g.rotation.y = ry;
  const s = lureSite('bell', 0, x + Math.sin(ry) * LURE_BELL.rope, y, z + Math.cos(ry) * LURE_BELL.rope, _t('Sonner la cloche'));
  Object.assign(s, { g, a: 0, sx: x, sy: y + LURE_BELL.axle - 0.15, sz: z, mx, my: y, mz });
  LURE.bell = s;
}
/* Le voyant de la sono : vert (prête), rouge (elle appelle), orange (elle attend) ; pos : d'où l'on entend le carillon au pupitre */
function lurePaLamp(x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 0.5) }));
  m.position.set(x, y, z); m.userData.noPrepass = true; m.userData.noAO = true; mapAdd(m);
  LURE.paLamp = m; LURE.paState = -1; LURE.paPos = new V3(x, y, z);
}

/* ---------- Début de partie, carte déchargée ---------- */
function lureReset() {
  for (const L of LURE.list) lureEnd(L);
  LURE.list.length = 0; LURE.log.length = 0; LURE.cd.bell = LURE.cd.pa = 0; LURE.paState = -1;
  if (LURE.bell && LURE.bell.g) { LURE.bell.a = 0; LURE.bell.g.rotation.x = 0; }
  for (const z of ZOMBIES) { z.zLure = null; z.zLureId = 0; }
}
function lureClear() {
  LURE.list.length = 0; LURE.sites.length = 0; LURE.zones.length = 0; LURE.log.length = 0; LURE.acts.length = 0;
  LURE.bell = null; LURE.paLamp = null; LURE.paPos = null; LURE.cd.bell = LURE.cd.pa = 0;
  if (LURE.geo) LURE.geo.dispose(); if (LURE.mat) LURE.mat.dispose();
  LURE.geo = null; LURE.mat = null;
}

/* ---------- Les leurres ---------- */
/* Où un leurre sonne (x, y, z) et où piétinent les morts (mx, my, mz) ; src : la voiture */
function lurePlace(k, o) {
  if (k === 'bell') { const s = LURE.bell; return s ? { x: s.sx, y: s.sy, z: s.sz, mx: s.mx, my: s.my, mz: s.mz, src: null } : null; }
  if (k === 'pa') { const Z = LURE.zones[o]; return Z ? { x: Z.x, y: Z.y, z: Z.z, mx: Z.mx, my: Z.my, mz: Z.mz, src: null } : null; }
  const rec = DMG.veh[o];
  return rec && rec.state === 0 ? { x: rec.c.x, y: rec.c.y, z: rec.c.z, mx: rec.c.x, my: rec.pose ? rec.pose.y : 0, mz: rec.c.z, src: rec } : null;
}
/* Un leurre qui commence (ou qui est en cours depuis dur - left secondes : un invité qui le reçoit tard). Déjà en cours : rien ne repart.
   fx : le son du début et l'annonce (une fois par leurre) */
function lureStart(k, o, left, fx) {
  const D = LURE_DEF[k]; if (!D) return null;
  let L = null;
  for (const q of LURE.list) if (q.k === k && q.o === o) L = q;
  if (!L) {
    const P = lurePlace(k, o); if (!P) return null;
    const now = MATCH.time; left = clamp(left, 0, D.dur);
    L = { id: ++LURE.seq, k, o, x: P.x, y: P.y, z: P.z, mx: P.mx, my: P.my, mz: P.mz, r: D.r, ri: D.ri, ro: D.ro, t0: now - (D.dur - left), until: now + left, n: 0, g: null, src: P.src, fx: false };
    if (k === 'car') { L.n = Math.ceil((now - L.t0) / D.beat - 1e-6); L.g = lureCarLights(P.src); P.src.alarm = true; }
    if (LURE.list.length >= 8) lureEnd(LURE.list.shift());
    LURE.list.push(L);
    if (survLocal() && MATCH.online) { netEvent({ k: 'lu', a: k, o, t: Math.round(left * 10) }); survPub(); }
  }
  if (fx && !L.fx) { L.fx = true; lureFx(L); }
  return L;
}
function lureEnd(L) {
  if (L.g) { if (L.g.parent) L.g.parent.remove(L.g); L.g = null; }
}
/* Un leurre d'une autre source (pour les ajouts après la 6.4.0 : une alarme de magasin, par exemple), chez l'hôte ou seul : k son nom (hors
   de LURE_KINDS : ni 'lu' ni paquet d'état, la source joue elle-même son son et ses lumières chez chacun), (x, y, z) le centre de l'anneau,
   r la portée (m), dur la durée (s), ri et ro l'anneau où piétinent les morts. Rend l'entrée de LURE.list, ou null chez un invité */
function lureAdd(k, x, y, z, r, dur, ri = 1.5, ro = 2.6) {
  if (!survLocal()) return null;
  const now = MATCH.time, L = { id: ++LURE.seq, k, o: 0, x, y, z, mx: x, my: y, mz: z, r, ri, ro, t0: now, until: now + dur, n: 0, g: null, src: null, fx: true };
  if (LURE.list.length >= 8) lureEnd(LURE.list.shift());
  LURE.list.push(L);
  return L;
}
/* La voiture abîmée (vehDamage, 04c-degats.js) : son alarme devient un leurre, chez l'hôte ; un invité attend 'lu' */
function lureCar(rec) {
  if (!SV.on) { sfxCarAlarm(rec.c); return; }
  // (un premier coup qui l'embrase, roquette ou souffle d'un baril : pas d'alarme, son annonce viendrait pour un leurre aussitôt tu)
  if (!survLocal() || rec.hp <= 0) return;
  lureStart('car', rec.id, LURE_DEF.car.dur, true);
}
/* Chez l'hôte : by sonne la cloche ou lance la sono (zone o). Refus : trop loin (la portée des actions, avec la marge d'un invité qui a
   bougé entre sa demande et son arrivée), à terre, ou pendant l'attente */
function lureUse(by, k, o) {
  let s = null;
  for (const q of LURE.sites) if (q.k === k && q.o === o) s = q;
  if (!s || !by || !by.alive || by.downed || !LURE_DEF[k]) return false;
  if (Math.abs(s.y - by.pos.y) > 1.6 || hyp(s.x - by.pos.x, s.z - by.pos.z) > BARR.reach + 1.1) return false;
  const now = MATCH.time;
  if (now < LURE.cd[k]) { hudMsgTo(by, lureWaitKey(k), [Math.ceil(LURE.cd[k] - now)]); return false; }
  LURE.cd[k] = now + LURE_DEF[k].cd;
  lureStart(k, o, LURE_DEF[k].dur, true);
  return true;
}
/* La touche d'action : chez l'hôte (ou seul), tout de suite ; un invité demande */
function lureReq(k, o) { if (survLocal()) lureUse(PL.ent, k, o); else survNetReq(k, o); }
// l'attente, dite au joueur refusé dans sa langue (hudMsgTo : la clé, déclarée pour les invités par survSayKeys)
const lureWaitKey = (k) => (k === 'bell' ? _tk('Cloche disponible dans {0} s') : _tk('Sono disponible dans {0} s'));
survSayKeys(lureWaitKey('bell'), lureWaitKey('pa'));
const lureWaitText = (k, left) => _t(lureWaitKey(k), Math.ceil(left));
const lureNoop = () => {};
/* Ce qu'on peut faire ici (survActionAt, 08m-barricades.js) : sonner, appeler, ou le temps qu'il reste à attendre */
function lureActions(e) {
  const A = LURE.acts; A.length = 0;
  for (const s of LURE.sites) {
    if (Math.abs(s.y - e.pos.y) > 1.2 || hyp(s.x - e.pos.x, s.z - e.pos.z) > BARR.reach + 0.6) continue;
    // (6.4.0) pendant la préparation, l'endroit appelle la vague au lieu du leurre (09ib-survie-retour.js)
    const v = survVoteAct(e, s); if (v) { A.push(v); continue; }
    const left = LURE.cd[s.k] - MATCH.time;
    if (left > 0.5) {
      // (le texte refait une fois par seconde affichée)
      const n = Math.ceil(left); if (n !== s.waitN) { s.waitN = n; s.wait.label = lureWaitText(s.k, left); }
      A.push(s.wait);
    } else A.push(s.act);
  }
  return A;
}

/* ---------- Chaque image (dmgTick, 04c-degats.js) ---------- */
function lureTick() {
  if (LURE.list.length) {
    const now = MATCH.time, B = LURE_DEF.car.beat;
    for (let i = LURE.list.length - 1; i >= 0; i--) {
      const L = LURE.list[i];
      // (une voiture qui s'embrase : l'alarme se tait)
      if (now >= L.until || (L.src && L.src.state !== 0)) { LURE.list.splice(i, 1); lureEnd(L); continue; }
      if (L.k !== 'car') continue;
      // l'alarme : un coup toutes les 0,8 s, les feux de détresse allumés la première moitié de chaque coup
      while (L.n * B <= now - L.t0 && L.n * B < LURE_DEF.car.dur - 1e-6) { L.n++; lureBeat(L); }
      if (L.g) L.g.visible = (now - L.t0) % B < B * 0.5;
    }
  }
  if (LURE.bell) lureBellTick();
  if (LURE.paLamp) lurePaLook();
}
/* Un coup d'alarme : le son, et la trace que lit le banc (tools/dev/visual/survie-leurres.js) */
function lureBeat(L) {
  LURE.log.push({ k: L.k, o: L.o, t: MATCH.time }); if (LURE.log.length > 64) LURE.log.shift();
  sfxLureCar(_luA.set(L.x, L.y, L.z));
}
/* La cloche se balance pendant qu'elle sonne (un aller et retour en 1,3 s, un coup à chaque bout), puis s'arrête en 2,5 s */
function lureBellTick() {
  const s = LURE.bell; if (!s.g) return;
  let L = null;
  for (let i = 0; i < LURE.list.length; i++) if (LURE.list[i].k === 'bell') L = LURE.list[i];
  let a = 0;
  if (L) { const t = MATCH.time - L.t0, A = 0.4 * clamp(t * 3, 0, 1) * clamp((9.5 - t) / 2.5, 0, 1); a = A * Math.sin((t * TAU) / 1.3); }
  if (a !== s.a) { s.a = a; s.g.rotation.x = a; }
}
function lurePaLook() {
  const m = LURE.paLamp; let st = 0;
  for (let i = 0; i < LURE.list.length; i++) if (LURE.list[i].k === 'pa') st = 2;
  if (!st && LURE.cd.pa > MATCH.time) st = 1;
  if (st === LURE.paState) return;
  LURE.paState = st;
  if (st === 2) m.material.color.setRGB(2.6, 0.25, 0.2); else if (st === 1) m.material.color.setRGB(2.2, 1.2, 0.15); else m.material.color.setRGB(0.3, 2.2, 0.5);
}

/* ---------- Les morts (zombieSense, chez l'hôte et en solo) ---------- */
/* Le leurre qui appelle ce mort (e.zLure), et son point autour (e.zHeard : zombieTick y va par la branche sans proie, qui ne replanifie
   qu'à son rythme). Appelé à chaque perception ; near : le vivant le plus proche (zombieNearest) */
function lureSense(e, near, now) {
  const n = LURE.list.length;
  if (!n || (near && near.d < LURE_NEAR)) { lureDrop(e, now); return; }
  let best = null, bd = 1e9;
  for (let i = 0; i < n; i++) {
    const L = LURE.list[i]; if (now >= L.until) continue;
    const d = hyp(L.mx - e.pos.x, L.mz - e.pos.z) + Math.abs(L.my - e.pos.y);
    if (d < L.r && d < bd) { bd = d; best = L; }
  }
  if (!best) { lureDrop(e, now); return; }
  if (e.zLureId !== best.id || e.zLureS !== e.spawnAt) {
    // un nouvel appel (ou un mort sorti de la réserve depuis) : son côté de l'anneau (celui d'où il vient), un chemin tout de suite ; il lâche
    // l'obstacle qu'il frappait
    e.zLureId = best.id; e.zLureS = e.spawnAt; e.zLureA = Math.atan2(e.pos.z - best.mz, e.pos.x - best.mx); e.zRepT = 0;
    if (e.zs === 'breach') { e.zOb = null; e.zs = 'wander'; e.zPath = null; }
  }
  e.zLure = best;
  lureMill(e, best, now); e.zHeardT = now;
}
/* Le leurre s'est tu, ou un vivant est à moins de 6 m : il reste encore trois secondes vers son point de l'anneau (pas les 20 s d'un bruit
   entendu, qui auraient fait durer un leurre de 12 s plus de 30 s), puis il reprend sa route. Un bruit entendu à cette perception
   (zHeardT === now) garde sa mémoire */
function lureDrop(e, now) {
  if (!e.zLure) return;
  e.zLure = null;
  if (e.zHeard && e.zHeardT !== now) e.zHeardT = Math.min(e.zHeardT, now - 17);
}
/* Son point sur l'anneau : l'angle d'arrivée qui dérive (± 0,55 rad), le rayon qui respire ; un point pris dans un obstacle : on tourne */
function lureMill(e, L, now) {
  const k = e.zSeed * TAU, h = e.zHeard || (e.zHeard = new V3());
  const rr = L.ri + (L.ro - L.ri) * (0.5 + 0.5 * Math.sin(now * 0.29 + k * 1.7)), a0 = e.zLureA + 0.55 * Math.sin(now * 0.21 + k);
  for (let i = 0; i < LURE_TRY.length; i++) {
    const a = a0 + LURE_TRY[i], x = L.mx + Math.cos(a) * rr, z = L.mz + Math.sin(a) * rr;
    if (lureFree(x, L.my, z)) { h.set(x, L.my, z); return; }
  }
  h.set(L.mx + Math.cos(a0) * L.ro, L.my, L.mz + Math.sin(a0) * L.ro);
}
/* Rien à hauteur de jambes dans 0,4 m (mur, poteau, voiture, baril, botte), et un nœud du réseau tout près */
function lureFree(x, y, z) {
  const r = 0.4, B = queryBoxes(x - r, z - r, x + r, z + r);
  for (let i = 0; i < B.length; i++) {
    const c = B[i];
    if (c.ray || c.x0 > 1e5 || c.x1 < x - r || c.x0 > x + r || c.z1 < z - r || c.z0 > z + r || c.y1 < y + 0.15 || c.y0 > y + 1.6) continue;
    return false;
  }
  return !NAV.nx || navNode(x, y, z) >= 0;
}

/* ---------- Réseau ---------- */
/* Événements de la survie (survNetEvent, 09ia-survie.js) : vrai s'ils sont des leurres ou du décor */
function lureNet(e, ev) {
  if (ev.k === 'sq' && (ev.a === 'bell' || ev.a === 'pa')) { if (survLocal()) lureUse(e, ev.a, ev.o | 0); return true; }
  if (ev.k === 'lu') {
    if (survLocal() || !LURE_KINDS.includes(ev.a)) return true;
    const D = LURE_DEF[ev.a], left = clamp((+ev.t || 0) / 10, 0, D.dur);
    if (D.cd) LURE.cd[ev.a] = Math.max(LURE.cd[ev.a], MATCH.time + D.cd - (D.dur - left));
    if (left > 0.2) lureStart(ev.a, ev.o | 0, left, true);
    return true;
  }
  if (ev.k === 'wd') {
    if (ev.to === NET.me && PL.ent.alive) {
      const p = DMG_WORLD.pos.set(clamp(+ev.x || 0, -1e3, 1e3), clamp(+ev.y || 0, -50, 300), clamp(+ev.z || 0, -1e3, 1e3));
      applyDamage(PL.ent, clamp(+ev.d || 0, 0, 250), DMG_WORLD, netWeaponName(ev.w), false, new V3(+ev.dx || 0, 0.25, +ev.dz || 0).normalize(), p.clone());
    }
    return true;
  }
  return false;
}
/* Paquet d'état (survNetSnap) : attentes de la cloche et de la sono (secondes), puis chaque leurre actif (sorte, numéro, dixièmes restants) */
function lureNetOut() {
  const now = MATCH.time, a = [Math.max(0, Math.ceil(LURE.cd.bell - now)), Math.max(0, Math.ceil(LURE.cd.pa - now))];
  for (const L of LURE.list) { const i = LURE_KINDS.indexOf(L.k); if (i >= 0) a.push(i, L.o, Math.max(0, Math.round((L.until - now) * 10))); }
  return a;
}
/* Chez un invité : les attentes, et les leurres en cours qu'il n'a pas (arrivé en route, 'lu' perdu) : sans le son du début ni l'annonce */
function lureNetIn(a) {
  if (!Array.isArray(a) || survLocal()) return;
  const now = MATCH.time;
  LURE.cd.bell = now + clamp(+a[0] || 0, 0, 60); LURE.cd.pa = now + clamp(+a[1] || 0, 0, 60);
  for (let i = 2; i + 2 < a.length && i < 2 + 3 * 8; i += 3) {
    const k = LURE_KINDS[a[i] | 0], left = clamp((+a[i + 2] || 0) / 10, 0, 12);
    if (k && left > 0.3) lureStart(k, a[i + 1] | 0, left, false);
  }
}

/* ---------- Son, annonce, feux ---------- */
/* Le début d'un leurre : le son, et l'annonce. Chez chacun : l'hôte en le lançant, un invité en recevant 'lu', dans sa langue ; l'annonce
   reste donc locale (survAnnounce) : passée par une annonce que l'hôte diffuse, l'invité la verrait deux fois */
function lureFx(L) {
  if (L.k === 'bell') { sfxLureBell(_luA.set(L.x, L.y, L.z)); survAnnounce(_t('La cloche attire les morts'), 'info'); }
  else if (L.k === 'pa') { const Z = LURE.zones[L.o]; sfxLurePa(_luA.set(L.x, L.y, L.z), LURE.paPos); if (Z && Z.banner) survAnnounce(Z.banner, 'info'); }
  else survAnnounce(_t('Une alarme de voiture attire les morts'), 'info');
}
/* La cloche de fonte : un coup au bout de chaque balancement (partiels inharmoniques, longue tenue, claquement du battant), qui faiblit avec
   le balancement (lureBellTick : pleine volée jusqu'à 7 s, arrêtée à 9,5 s) */
function sfxLureBell(p) {
  if (!AU.ready) return;
  const d = p.distanceTo(camera.position); if (d > 160 || (auAfford && !auAfford(6, d))) return;
  const o = auOut(p, 0.45, 1.4, 0.6, 14), t0 = AU.ctx.currentTime + 0.05;
  for (let i = 0; i < 14; i++) {
    const s = 0.33 + i * 0.65, k = clamp((9.5 - s) / 2.5, 0, 1); if (k < 0.1) break;
    const t = t0 + s, g = 0.1 * k, f = i % 2 ? 612 : 606;
    tn(o, t, 2.4, f, f * 0.998, 'sine', g, 0.002); tn(o, t, 1.6, f * 2.32, f * 2.31, 'sine', g * 0.5, 0.002);
    tn(o, t, 1.0, f * 3.56, f * 3.55, 'sine', g * 0.28, 0.002); tn(o, t, 3.0, f * 0.5, f * 0.5, 'sine', g * 0.4, 0.004);
    nz(o, t, 0.06, 'bandpass', 3200, 2600, 1.5, g * 0.8, 0.001);
  }
}
/* La sono : le carillon (trois notes qui descendent) dans les haut-parleurs de la zone, et plus bas au pupitre ; une voix qu'on ne comprend
   pas (syllabes de bruit filtré) ; le carillon encore à mi-appel */
function sfxLurePa(p, q) {
  if (!AU.ready) return;
  const t0 = AU.ctx.currentTime + 0.05;
  for (let s = 0; s < 2; s++) {
    const pos = s ? q : p; if (!pos || pos.distanceTo(camera.position) > 130) continue;
    const o = auOut(pos, 0.55, s ? 0.45 : 1.3, 0.8, s ? 3 : 12);
    for (let k = 0; k < 2; k++) {
      const t = t0 + k * 6;
      for (let j = 0; j < 3; j++) { const f = [784, 659, 523][j]; tn(o, t + j * 0.55, 1.5, f, f, 'sine', 0.09, 0.004); tn(o, t + j * 0.55, 0.9, f * 2, f * 2, 'sine', 0.025, 0.004); }
      for (let j = 0; j < 9; j++) nz(o, t + 2.0 + j * 0.38 + Math.random() * 0.08, 0.26, 'bandpass', 700 + Math.random() * 900, 600 + Math.random() * 700, 3, 0.05, 0.03);
    }
  }
}
/* Un coup d'alarme de voiture : deux tons */
function sfxLureCar(p) {
  if (!AU.ready || p.distanceTo(camera.position) > 70) return;
  const t = AU.ctx.currentTime + 0.02, o = auOut(p, 0.25, 0.5, 1, 6);
  for (let i = 0; i < 2; i++) { const f = i ? 700 : 940; tn(o, t + i * 0.36, 0.32, f, f * 0.98, 'square', 0.05, 0.01); tn(o, t + i * 0.36, 0.32, f * 0.5, f * 0.49, 'triangle', 0.08, 0.01); }
}
/* Feux de détresse d'une voiture (quatre coins, d'après les boîtes du modèle : rec.pose, vehReg) : un groupe à part, qui clignote */
function lureCarLights(rec) {
  const P = rec && rec.pose; if (!P || !P.vc || !MAPL.root) return null;
  if (!LURE.mat) { LURE.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.25) }); LURE.geo = new THREE.BoxGeometry(0.2, 0.08, 0.04); }
  let zf = 1e9, zr = -1e9, w = 0, yf = 0.7, yr = 0.8;
  for (const b of P.vc) { if (b[4] < zf) { zf = b[4]; yf = b[3]; } if (b[5] > zr) { zr = b[5]; yr = b[3]; } w = Math.max(w, Math.abs(b[0]), Math.abs(b[1])); }
  const g = new THREE.Group(); g.name = 'feux';
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(LURE.geo, LURE.mat), s = i & 1 ? 1 : -1, back = i > 1;
    m.position.set(s * Math.max(0.3, w - 0.16), back ? yr * 0.82 : yf * 0.8, back ? zr + 0.02 : zf - 0.02);
    m.userData.noPrepass = true; m.userData.noAO = true; g.add(m);
  }
  g.position.set(P.x, P.y, P.z); g.rotation.y = P.rot; g.visible = false;
  mapAdd(g);
  return g;
}
