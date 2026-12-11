/* ==========================================================================
   LES CARTES DE LA NUIT (Breachline 6.4, survie : 09ia-survie.js) : une vague sur trois (la 3, la 6, la 9...) a sa règle, une carte que l'hôte
   tire dans le paquet de la carte jouée (surv.cards de sa définition), jamais la même deux fois de suite. Tirée à la fin de la vague d'avant,
   annoncée 5 s plus tard (survSay), montrée sous le titre de la vague chez chacun (#svCard) jusqu'à la fin de sa vague.
   Holloway :
     - Brume : le brouillard de la carte x2,5 (il monte pendant la préparation, retombe après la vague), les morts ne voient qu'à 12 m ;
     - Moisson : 60 % des morts sortent du maïs debout (FRM.inCorn, des nœuds du réseau, loin des vivants), 40 % de la vague rampe ;
     - Battue : rien que des coureurs, tous par la même entrée (surv.hordes, dite dans l'annonce), tous sortis en moins de 3 s (la meute tient
       dans la limite des morts debout : la vague s'y réduit) ;
     - Épouvantails : un dormeur sur chacune des quatre croix nues des champs (FRM.scare, 02yo-ferme.js).
   Halcyon :
     - Coupure : le noir (SV.blackT, 45 s) tombe avec la vague, le courant aussi (on relance le groupe électrogène) ;
     - Soldes : tous les rideaux des boutiques se lèvent au début de la vague (le bruit des cinq plus proches chez chacun), 30 % des morts
       sortent du fond des boutiques (la bande du fond, les réserves de l'étage sud, la réserve de Whitcombe) ;
     - Vitrines : des dormeurs debout parmi les mannequins de la vitrine de Maison Vela et de Whitcombe (GAL.manq, 02yp-galerie.js).
   Les dormeurs (07gb-dormeurs.js) sont pris sur la vague (sa taille ne change pas) ; quand le dernier mort éveillé de la vague tombe, tous se
   réveillent, l'hôte l'annonce (« Les mannequins se mettent à bouger »), et la vague peut finir. Les derniers morts de la vague
   (survStragglers) se comptent sans eux.
   Rythme : un pic (une horde, un mur qui cède, le noir, la meute de la Battue, la Coupure) attend au moins 40 s après le précédent. Les
   évènements de survEventTick tirés trop tôt sont remis (survSpikeHold), une carte à pic allonge la préparation d'autant ; pendant la Battue,
   aucun autre pic.
   Ce qu'on entend, chez chacun : la carte qu'on retourne à l'annonce (sfxCardSting, par-dessus le son du bandeau), puis au début de sa vague
   son signe (sfxCardWave) : le vent qui pousse la brume, le maïs qui bruisse, la meute qui hurle de son côté (quand elle est là), des
   corneilles sur une croix, le groupe électrogène qui s'éteint, le carillon des soldes, des mannequins qui craquent.
   Réseau : la carte (son nom, '' sans carte) dans le paquet d'état, s.cd, une fois annoncée, et l'entrée de la Battue, s.cs ; l'annonce par
   survSay ; le dormeur par le bit 2 de a[11]. Le brouillard et les sons se font chez chacun d'après la carte. Bancs : survie-cartes.js (MAP), survie-cartes-reseau.js.
   ========================================================================== */
// sayAt : l'annonce, s après la fin de la vague d'avant ; fog : brouillard x ; sight : vue des morts (Brume) ; corn, crawl, back : parts de la
// vague (Moisson, Soldes) ; gap : entre deux pics (s) ; cut : le noir de la Coupure (s) ; packDt, packN : la meute (s, par fournée) ; far : un
// mort placé loin des vivants (m) ; sleepFree : pas de dormeur près d'un vivant (m) ; rolls : rideaux qu'on entend se lever (Soldes) ; howl :
// coureurs debout pour que la meute hurle, howlT : pendant les s du début de la Battue
const SVC_T = { sayAt: 5, fog: 2.5, fogRate: 0.5, sight: 12, corn: 0.62, crawl: 0.42, back: 0.3, gap: 40, cut: 45, packDt: 0.25, packN: 6, far: 12, sleepFree: 8, rolls: 5, howl: 4, howlT: 8 };
// n : le nom (sous la vague) ; say : l'annonce ; spike : la carte est un pic ; wake : l'annonce des dormeurs réveillés par la chute du dernier
// éveillé (ce sont eux, les morts qui restent au compte de la vague)
const SVCARDS = {
  brume: { n: _tk('Brume'), say: _tk('Brume : le brouillard tombe, ils ne voient qu\u0027à 12 m') },
  moisson: { n: _tk('Moisson'), say: _tk('Moisson : ils sortent du maïs, beaucoup en rampant') },
  battue: { n: _tk('Battue'), say: _tk('Battue : une meute de coureurs arrive par {0}'), spike: true },
  epouv: { n: _tk('Épouvantails'), say: _tk('Épouvantails : des morts dorment sur les croix, ne les réveillez pas'), wake: _tk('Les morts des croix se réveillent') },
  coupure: { n: _tk('Coupure'), say: _tk('Coupure : le courant tombera avec la vague'), spike: true },
  soldes: { n: _tk('Soldes'), say: _tk('Soldes : les rideaux des boutiques vont se lever, et les morts sortent des réserves') },
  vitrines: { n: _tk('Vitrines'), say: _tk('Vitrines : certains mannequins n\u0027en sont pas'), wake: _tk('Les mannequins se mettent à bouger') },
};
survSayKeys(...Object.keys(SVCARDS).map((k) => SVCARDS[k].say), SVCARDS.epouv.wake, SVCARDS.vitrines.wake);
// id : la carte tirée ; show : annoncée (publiée) ; on : sa vague est en cours (chez l'hôte) ; ph, w : la phase et la vague vues à l'image
// d'avant ; n, crawl, corn, back : morts sortis, rampants, sortis du maïs, du fond des boutiques ; nodes : les nœuds où les placer ; pack : la
// meute qui reste à sortir ; spikes : les pics de la partie (bancs) ; log : les morts sortis de la vague à carte (bancs) ; stung : l'annonce
// entendue ; howl : la meute entendue ; rolls, rolled : les rideaux levés à cette image, ceux qu'on a entendus
const SVC = { id: '', show: false, on: false, last: '', site: -1, sayT: 0, ph: '', w: 0, waveAt: -1e9, fogK: 1, n: 0, crawl: 0, corn: 0, back: 0, nodes: null, recent: [], pack: 0, packT: 0, packPts: null, sleep: 0, gd: [], spikeAt: -1e9, spikes: [], log: [], stung: false, howl: false, rolls: [], rolled: 0 };
const _svcA = new V3(), _svcB = new V3();

/* Début et fin de la partie : plus de carte, le brouillard de la carte rendu */
function survCardReset() {
  if (SVC.fogK !== 1) { SVC.fogK = 1; survCardFogSet(); }
  Object.assign(SVC, { id: '', show: false, on: false, last: '', site: -1, sayT: 0, ph: '', w: 0, waveAt: -1e9, n: 0, crawl: 0, corn: 0, back: 0, nodes: null, pack: 0, packT: 0, packPts: null, sleep: 0, spikeAt: -1e9, stung: false, howl: false, rolled: 0 });
  SVC.recent.length = 0; SVC.gd.length = 0; SVC.spikes.length = 0; SVC.log.length = 0; SVC.rolls.length = 0;
}
/* Chaque image, chez chacun (survTick) */
function survCardTick(dt) {
  const host = survLocal();
  // le début et la fin d'une vague, vus de la même façon chez l'hôte et chez l'invité (une image après survWaveStart, survWaveClear)
  if (SV.phase !== SVC.ph || SV.wave !== SVC.w) {
    const was = SVC.ph; SVC.ph = SV.phase; SVC.w = SV.wave;
    if (SV.phase === 'wave' && was !== 'wave') { SVC.waveAt = MATCH.time; SVC.howl = false; SVC.rolled = 0; if (host) survCardWaveStart(); else SVC.on = !!SVC.id; if (SVC.on) sfxCardWave(SVC.id); }
    else if (was === 'wave' && SV.phase !== 'wave') survCardWaveEnd(host);
  }
  if (host) {
    if (SV.phase === 'prep' && SVC.id && !SVC.show && (SVC.sayT -= dt) <= 0) survCardSay();
    // la préparation d'une carte à pic ne finit pas avant que le pic précédent ait 40 s (un départ avancé compris)
    if (SV.phase === 'prep' && SVC.id && SVCARDS[SVC.id].spike && SV.t <= dt * 2) { const l = survSpikeLeft(); if (l > 0) SV.t = l + dt * 2; }
    if (SV.phase === 'wave') { survCardPackTick(dt); survCardWakeTick(); }
  }
  // (chez l'invité, un mort qui vient de sortir est mis tout de suite à la hauteur que dit l'hôte : zombieSpawn prend le sol de haut, et un
  // mort sorti à l'étage, au fond d'une boutique des Soldes, montait à travers la dalle, un dormeur des croix glissait du haut de son poteau)
  if (!host) for (const z of ZOMBIES) if (z.zNet && z.alive && !z.off && MATCH.time - z.spawnAt < 0.5 && Math.abs(z.pos.y - z.zNet.y) > 0.5) z.pos.y = z.zNet.y;
  // l'annonce s'entend chez chacun : la carte qu'on retourne (le bandeau a déjà le son des vagues)
  if (SVC.show !== SVC.stung) { SVC.stung = SVC.show; if (SVC.show) sfxCardSting(); }
  survCardFogTick(dt); survCardGateSfx(); survCardHowlTick(); zombieSleepFxTick(dt);
}

/* ---------- Tirage, annonce ---------- */
/* Le tirage (chez l'hôte, à la fin de la vague d'avant) ; force : la carte imposée (bancs) */
function survCardDraw(force) {
  const deck = (survDef().cards || []).filter((k) => hasKey(SVCARDS, k));
  let id = hasKey(SVCARDS, force) ? force : '';
  if (!id) { const L = deck.filter((k) => k !== SVC.last), P = L.length ? L : deck; id = P.length ? P[Math.floor(Math.random() * P.length)] : ''; }
  Object.assign(SVC, { id, show: false, on: false, sayT: SVC_T.sayAt, site: -1 });
  if (!id) return '';
  SVC.last = id;
  const D = survDef();
  if (id === 'battue' && D.hordes && D.hordes.length) SVC.site = Math.floor(Math.random() * D.hordes.length);
  // une carte à pic : la préparation dure jusqu'à ce que le pic précédent ait 40 s
  if (SVCARDS[id].spike) SV.t = Math.max(SV.t, survSpikeLeft() + 1);
  SV.dirty = true;
  return id;
}
/* L'annonce (chez l'hôte) : la carte devient publique (s.cd) ; la Battue dit son entrée, et son annonce vient de ce côté-là */
function survCardSay() {
  const C = SVCARDS[SVC.id]; if (!C) return;
  SVC.show = true; survPub('c');
  const D = survDef(), h = SVC.site >= 0 && D.hordes ? D.hordes[SVC.site] : null;
  survSay(C.say, h ? [{ h: SVC.site }] : [], 'wave', h ? new V3(h.x, 2, h.z) : null);
}
/* Le début de la vague de la carte (chez l'hôte) */
function survCardWaveStart() {
  Object.assign(SVC, { n: 0, crawl: 0, corn: 0, back: 0, nodes: null, pack: 0, sleep: 0 }); SVC.recent.length = 0; SVC.log.length = 0;
  const id = SVC.id; SVC.on = !!id; if (!id) return;
  if (!SVC.show) survCardSay(); // (une préparation écourtée avant l'annonce)
  if (id === 'moisson') SVC.nodes = survCardNodes((x, y, z) => FRM.inCorn(x, z));
  else if (id === 'soldes') { SVC.nodes = survCardNodes(survCardBack); survCardRollUp(); }
  else if (id === 'battue') survCardPackStart();
  else if (id === 'coupure') survCardCut();
  else if (id === 'epouv' || id === 'vitrines') survCardSleepers();
  survPub('c');
}
/* La fin de sa vague : la carte s'en va ; chez l'hôte, celle de la vague qui vient si c'est la 3, la 6, la 9... */
function survCardWaveEnd(host) {
  SVC.on = false; SVC.pack = 0; SVC.nodes = null;
  if (!host) return;
  SVC.id = ''; SVC.show = false; survPub('c');
  if (SV.phase === 'prep' && (SV.wave + 1) % 3 === 0) survCardDraw();
}
/* Les morts d'une vague à carte : le multiple de leurs points de vie, coups, vitesse (comme survSpawnTick) */
function survCardMul() { const D = SVDIFF[SV.diff]; return { hp: D.hp * (1 + Math.max(0, SV.wave - 6) * 0.04), dmg: D.dmg, spd: D.spd }; }

/* ---------- Où sortent les morts (survSpawnTick) ---------- */
/* La sorte d'un mort qui sort : la Moisson en fait ramper 42 % (une brute remplacée reste à sortir) */
function survCardKind(kind) {
  if (!SVC.on || SVC.id !== 'moisson' || kind === 'crawler') return kind;
  if (SVC.crawl < SVC_T.crawl * (SVC.n + 1)) { if (kind === 'brute') SV.brutes++; return 'crawler'; }
  return kind;
}
/* Un mort vient de sortir (chez l'hôte) : la Moisson le met dans le maïs, les Soldes au fond d'une boutique, tant que leur part n'est pas faite */
function survCardSpawned(z) {
  if (!SVC.on) return;
  SVC.n++;
  let back = 0;
  if (SVC.id === 'moisson' && SVC.corn < SVC_T.corn * SVC.n) survCardPut(z, SVC.nodes, null);
  else if (SVC.id === 'soldes' && SVC.back < SVC_T.back * SVC.n && survCardPut(z, SVC.nodes, survCardShopFree)) { SVC.back++; back = 1; }
  const corn = SVC.id === 'moisson' && FRM.inCorn(z.pos.x, z.pos.z) ? 1 : 0;
  SVC.corn += corn; if (z.zk === 'crawler') SVC.crawl++;
  if (SVC.log.length < 400) SVC.log.push({ t: MATCH.time, k: z.zk, x: z.pos.x, y: z.pos.y, z: z.pos.z, c: corn, b: back });
}
/* Les nœuds du réseau (ouverts, de la grande composante) où f(x, y, z) */
function survCardNodes(f) {
  const L = []; if (!NAV.nx) return L;
  for (let i = 0; i < NAV.count; i++) if (NAV.comp[i] === NAV.mainComp && !(NAV.gate && navGated(i)) && f(NAV.nx[i], NAV.ny[i], NAV.nz[i])) L.push(i);
  return L;
}
/* Un nœud de L loin des vivants debout (12 m ; ok : condition de plus), pas l'un des huit derniers pris ; sinon le plus loin d'eux parmi 24 */
function survCardPick(L, ok) {
  if (!L || !L.length) return -1;
  const H = survStanding(); let best = -1, bd = -1;
  for (let k = 0; k < 24; k++) {
    const id = L[Math.floor(Math.random() * L.length)]; if (SVC.recent.includes(id) || (ok && !ok(id, H))) continue;
    let d = 1e9; for (const h of H) d = Math.min(d, Math.hypot(NAV.nx[id] - h.pos.x, (NAV.ny[id] - h.pos.y) * 2, NAV.nz[id] - h.pos.z));
    if (d >= SVC_T.far) { best = id; break; }
    if (d > bd) { bd = d; best = id; }
  }
  if (best >= 0) { SVC.recent.push(best); if (SVC.recent.length > 8) SVC.recent.shift(); }
  return best;
}
/* Le mort z au nœud choisi, tourné vers le vivant le plus proche */
function survCardPut(z, L, ok) {
  const id = survCardPick(L, ok); if (id < 0) return false;
  z.pos.set(NAV.nx[id], NAV.ny[id], NAV.nz[id]); z.vel.set(0, 0, 0); z.zProg.copy(z.pos); z.zProgT = 0;
  let h = null, bd = 1e9; for (const p of survStanding()) { const d = p.pos.distanceTo(z.pos); if (d < bd) { bd = d; h = p; } }
  if (h) z.yaw = Math.atan2(z.pos.x - h.pos.x, z.pos.z - h.pos.z);
  zombiePose(z, 0); layoutSoldier(z.model, true);
  return true;
}
/* Le fond d'une boutique de la galerie (Soldes) : la bande de 2,6 m le long du mur du fond, la réserve de l'étage sud (au-delà de la cloison) ;
   la réserve de Whitcombe, derrière sa cloison du nord (z < -14, aux deux niveaux) */
function survCardBack(x, y, z) {
  const r = survRoomOf(_svcA.set(x, y + 0.1, z));
  if (r && r[0] === 'whitcombe') return z <= -14.3;
  if (!r || r[0] === 'securite' || !GAL_SHOPS.some((S) => S.id === r[0])) return false;
  return z < 0 ? z <= GL.nb + 2.6 : y > 2 ? z >= GL.sb + 0.3 : z >= GL.sb - 2.6;
}
/* Aucun vivant debout dans la boutique de ce nœud */
function survCardShopFree(id, H) {
  const r = survRoomAt(_svcA.set(NAV.nx[id], NAV.ny[id] + 0.1, NAV.nz[id]));
  return !H.some((h) => survRoomAt(h.pos) === r);
}

/* ---------- Battue : la meute ---------- */
function survCardPackStart() {
  const D = survDef(); if (!D.hordes || !D.hordes.length) return;
  if (SVC.site < 0) SVC.site = 0;
  const h = D.hordes[SVC.site];
  // des coureurs, autant que la limite des morts debout (et la réserve) en laisse sortir d'un coup
  const cap = Math.min(ZOMBIE.max, 12 + SV.players * 3 + Math.floor(SV.wave / 2)), free = ZOMBIES.filter((z) => z.off && z.respawnT === Infinity).length;
  const n = Math.max(1, Math.min(SV.comp ? SV.comp.n : SV.toSpawn, cap, free));
  SV.comp = { n, mix: { shambler: 0, crawler: 0, runner: 1, screamer: 0 }, brutes: 0 }; SV.brutes = 0; SV.toSpawn = n; SV.spawnT = Math.max(SV.spawnT, 1); SV.dirty = true;
  // les nœuds à moins de 5 m des points d'apparition de cette entrée
  const P = ((CURMAP.def && CURMAP.def.zspawns) || []).filter((p) => hyp(p[0] - h.x, p[1] - h.z) <= (D.hordeR || 34));
  SVC.packPts = survCardNodes((x, y, z) => P.some((p) => hyp(x - p[0], z - p[1]) < 5));
  if (!SVC.packPts.length) SVC.packPts = null;
  SVC.pack = n; SVC.packT = 0.1;
  survSpikeMark('battue');
}
/* Les fournées : six coureurs toutes les 0,25 s (survSpawnTick attend pendant ce temps) */
function survCardPackTick(dt) {
  if (SVC.pack <= 0) return;
  SV.spawnT = Math.max(SV.spawnT, 1);
  if ((SVC.packT -= dt) > 0) return;
  SVC.packT = SVC_T.packDt;
  const D = survDef(), h = D.hordes[SVC.site], M = survCardMul();
  for (let i = 0; i < SVC_T.packN && SVC.pack > 0; i++) {
    let x, z, id = -1;
    if (SVC.packPts) { for (let k = 0; k < 8 && (id < 0 || SVC.recent.includes(id)); k++) id = SVC.packPts[Math.floor(Math.random() * SVC.packPts.length)]; x = NAV.nx[id]; z = NAV.nz[id]; SVC.recent.push(id); if (SVC.recent.length > 8) SVC.recent.shift(); }
    else { const P = survSpawnPoint({ pt: [h.x, h.z] }); x = P[0] + rand(-1.5, 1.5); z = P[1] + rand(-1.5, 1.5); }
    const q = zombieSpawn('runner', x, z, Math.atan2(x, z), M);
    // (la réserve vide : ce qui reste de la meute ne sortira pas d'ailleurs)
    if (!q) { SV.toSpawn = Math.max(0, SV.toSpawn - SVC.pack); SVC.pack = 0; break; }
    SVC.pack--; SV.toSpawn--; survCardSpawned(q);
  }
}

/* ---------- Coupure, Soldes ---------- */
function survCardCut() {
  SV.blackT = SVC_T.cut; survLights(false); SV.power = false; SV.dirty = true;
  const g = SURV.objs.find((o) => o.kind === 'power'); if (g) g.done = false;
  survSpikeMark('coupure');
}
/* Les rideaux des boutiques de la galerie (pas celui du hall ni celui du poste de sécurité) */
const survCardShopGates = () => SURV.open.filter((op) => op.gate && op.gate.type === 'grille' && hasKey(GNAME, op.room) && op.room !== 'securite');
function survCardRollUp() { for (const op of survCardShopGates()) if (op.gate.down && op.gate.hp > 0) { survGateSet(op, false); survPub('b', op.id); } }
/* Chez chacun, pendant les Soldes : un rideau qui se lève dans les 4 premières secondes de la vague s'entend, les cinq plus proches seulement
   (une vingtaine de rideaux levés ensemble ne faisaient qu'un vacarme) */
function survCardGateSfx() {
  if (SVC.id !== 'soldes' || !SVC.show) { SVC.gd.length = 0; return; }
  const fresh = SV.phase === 'wave' && MATCH.time - SVC.waveAt < 4;
  let n = 0;
  for (const op of SURV.open) {
    const G = op.gate; if (!G || G.type !== 'grille') continue;
    if (fresh && SVC.gd[op.id] && !G.down && G.hp > 0) SVC.rolls[n++] = op;
    SVC.gd[op.id] = G.down ? 1 : 0;
  }
  while (n > 0 && SVC.rolled < SVC_T.rolls) {
    let k = 0, bd = 1e9;
    for (let i = 0; i < n; i++) { const d = survOpenFace(SVC.rolls[i], _svcA).distanceToSquared(camera.position); if (d < bd) { bd = d; k = i; } }
    sfxBarr(survOpenFace(SVC.rolls[k], _svcA), 'roll'); SVC.rolled++;
    SVC.rolls[k] = SVC.rolls[--n];
  }
}

/* ---------- Dormeurs (Épouvantails, Vitrines) ---------- */
/* Les places : [x, y, z, cap, croix] */
function survCardSleepSlots() {
  const out = [];
  if (SVC.id === 'epouv' && CURMAP.id === 'ferme' && FRM.scare) {
    // devant le poteau, le dos contre lui, tourné vers la maison comme la croix
    // (le sol pris d'en bas : le poteau, à 0,2 m, n'est pas un sol)
    for (const [x, z, a] of FRM.scare) { const px = x - Math.sin(a) * ZSLEEP.post, pz = z - Math.cos(a) * ZSLEEP.post; out.push([px, groundHeight(px, pz, 0.5, 0.15), pz, a, true]); }
  } else if (SVC.id === 'vitrines' && CURMAP.id === 'galerie' && GAL.manq && NAV.nx) {
    // à côté de chaque mannequin (le nœud le plus proche entre 0,7 et 1,8 m, du même étage, à l'écart des autres mannequins), tourné vers le mail
    const M = GAL.manq;
    for (const m of M) {
      let best = -1, bd = 1e9; const cx0 = Math.floor(m[0] - NAV.x0), cz0 = Math.floor(m[2] - NAV.z0);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const cx = cx0 + dx, cz = cz0 + dz; if (cx < 0 || cz < 0 || cx >= NAV.W || cz >= NAV.H) continue;
        for (const id of NAV.cells[cz * NAV.W + cx]) {
          if (NAV.comp[id] !== NAV.mainComp || Math.abs(NAV.ny[id] - m[1]) > 0.6) continue;
          const x = NAV.nx[id], z = NAV.nz[id], d = hyp(x - m[0], z - m[2]);
          if (d < 0.7 || d > 1.8 || d >= bd || M.some((o) => o !== m && hyp(x - o[0], z - o[2]) < 0.7) || out.some((s) => hyp(x - s[0], z - s[2]) < 0.9)) continue;
          bd = d; best = id;
        }
      }
      if (best >= 0) { const x = NAV.nx[best], z = NAV.nz[best]; out.push([x, NAV.ny[best], z, Math.atan2(x, z), false]); }
    }
  }
  return out;
}
/* Les dormeurs de la carte, pris sur la vague (chez l'hôte) : un par croix ; parmi les mannequins, 3 plus un toutes les trois vagues. Pas à
   moins de 8 m d'un vivant. Leur nombre */
function survCardSleepers() {
  const H = survStanding(), S = survCardSleepSlots().filter((s) => !H.some((h) => Math.hypot(h.pos.x - s[0], (h.pos.y - s[1]) * 2, h.pos.z - s[2]) < SVC_T.sleepFree));
  const want = SVC.id === 'epouv' ? S.length : Math.min(S.length, 3 + Math.floor(SV.wave / 3)), M = survCardMul();
  for (let i = S.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = S[i]; S[i] = S[j]; S[j] = t; }
  let n = 0;
  for (const s of S) {
    if (n >= want) break;
    const z = zombieSpawn('shambler', s[0], s[2], s[3], M); if (!z) break;
    z.pos.y = s[1]; z.zProg.copy(z.pos); zombieSleep(z, s[4]); n++;
    if (SVC.log.length < 400) SVC.log.push({ t: MATCH.time, k: z.zk, x: z.pos.x, y: z.pos.y, z: z.pos.z, c: 0, b: 0, s: 1 });
  }
  SVC.sleep = n; SV.toSpawn = Math.max(0, SV.toSpawn - n); SV.dirty = true;
  return n;
}
/* Le dernier mort éveillé de la vague tombé (plus rien à sortir) : les dormeurs se réveillent, annoncé à tous (le compte de la vague ne
   tombait plus à zéro sans qu'on sache pourquoi) */
function survCardWakeTick() {
  if (SV.toSpawn > 0 || SV.horde || SVC.pack > 0) return;
  let up = 0, asleep = 0;
  for (const z of ZOMBIES) if (z.alive && !z.off) { if (z.zSleep) asleep++; else up++; }
  if (!asleep || up || !zombieWakeAll('last')) return;
  const C = SVCARDS[SVC.id];
  if (C && C.wake) survSay(C.wake, [], 'warn');
}

/* ---------- Rythme : les pics ---------- */
/* Secondes avant qu'un pic soit permis */
function survSpikeLeft() { return Math.max(0, SVC_T.gap - (MATCH.time - SVC.spikeAt)); }
/* Chez l'hôte : ce qu'il reste du pic en cours quand la vague qui vient a une carte à pic (sa préparation ne finit pas avant), 0 sinon ; le
   départ au plus tôt d'une vague appelée (survVoteSol, 09ib-survie-retour.js) */
function survCardHoldLeft() { const C = SVC.id ? SVCARDS[SVC.id] : null; return SV.phase === 'prep' && C && C.spike ? survSpikeLeft() : 0; }
function survSpikeMark(k) { SVC.spikeAt = MATCH.time; SVC.spikes.push({ t: MATCH.time, k, w: SV.wave }); if (SVC.spikes.length > 64) SVC.spikes.shift(); }
/* survEventTick : un pic tiré trop tôt (moins de 40 s après le précédent, ou pendant la Battue) est remis, vrai (l'évènement n'a pas lieu) ;
   sinon il compte, faux */
function survSpikeHold() {
  const l = SVC.on && SVC.id === 'battue' ? 60 : survSpikeLeft();
  if (l > 0) { SV.evT = l + rand(2, 8); return true; }
  survSpikeMark('ev'); return false;
}

/* ---------- Brume ---------- */
/* La vue des morts (zombieSense) */
function survCardSight() { return SVC.on && SVC.id === 'brume' ? SVC_T.sight : ZOMBIE.sight; }
function survCardFogBase() { const A = CURMAP.def && CURMAP.def.atmo; return A ? A.fogD * (A.fogH && A.fogH[0] > 0 ? 1.3 : 1) : scene.fog.density; }
function survCardFogSet() { scene.fog.density = survCardFogBase() * SVC.fogK; }
/* Chez chacun : le brouillard de la carte monte vers x2,5 une fois la Brume annoncée, et retombe à la fin de sa vague (rendu tel quel) */
function survCardFogTick(dt) {
  const want = SVC.id === 'brume' && SVC.show && (SV.phase === 'prep' || SV.phase === 'wave') ? SVC_T.fog : 1;
  if (want === 1 && SVC.fogK === 1) return;
  SVC.fogK = Math.abs(SVC.fogK - want) < 0.004 ? want : damp(SVC.fogK, want, SVC_T.fogRate, dt);
  survCardFogSet();
}

/* ---------- HUD, réseau ---------- */
/* Sous le titre de la vague (survHud) : la carte annoncée, pendant la préparation et sa vague */
function survCardHud() {
  const w = document.getElementById('svWave'); if (!w) return;
  let el = document.getElementById('svCard');
  if (!el) { el = document.createElement('div'); el.id = 'svCard'; el.style.cssText = 'margin-top:5px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#e0a458;text-shadow:0 2px 4px #000'; w.parentNode.insertBefore(el, document.getElementById('svStack')); }
  if (!document.getElementById('svCardCss')) { const st = document.createElement('style'); st.id = 'svCardCss'; st.textContent = '@keyframes svCardIn{0%{transform:scale(1.45);color:#fff;text-shadow:0 0 14px #e0a458,0 2px 4px #000}100%{transform:scale(1)}}'; document.head.appendChild(st); }
  const C = SVC.show ? SVCARDS[SVC.id] : null, t = C && (SV.phase === 'prep' || SV.phase === 'wave') ? _t('Carte de la nuit : {0}', _t(C.n)) : '';
  // (la carte qui apparaît : son nom arrive gros et clair, puis se pose)
  if (el.textContent !== t) { el.textContent = t; if (t) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = 'svCardIn 1.4s ease-out'; } }
  el.style.display = t ? 'block' : 'none';
  // (le largage, la caisse, le bandeau et l'élite suivent, dans la pile sous le titre : #svStack, 09ia-survie.js)
}
/* Paquet d'état (survNetSnap) : la carte une fois annoncée */
function survCardNetOut() { return SVC.show ? SVC.id : ''; }
/* ... et l'entrée de la Battue annoncée (s.cs) : devenu l'hôte, un invité lâche la meute de ce côté-là */
function survCardSiteOut() { return SVC.show && SVC.site >= 0 ? SVC.site : undefined; }
/* ... et ce qu'il reste avant qu'un pic soit permis (s.sk, en secondes ; 0 : permis). (6.4.0) L'horloge des pics n'était que chez l'hôte : un
   invité devenu l'hôte pendant la préparation d'une carte à pic la lançait sans attendre les 40 s, et le vote rouvert l'avançait encore */
function survSpikeNetOut() { const l = survSpikeLeft(); return l > 0 ? Math.ceil(l) : 0; }
/* Chez l'invité (survNetSnapIn) : l'horloge refaite d'après ce qu'il reste */
function survSpikeNetIn(sk) { if (typeof sk === 'number' && isFinite(sk)) SVC.spikeAt = MATCH.time - SVC_T.gap + clamp(sk, 0, SVC_T.gap); }
/* Chez l'invité (survNetSnapIn) */
function survCardNetIn(cd, cs) {
  if (typeof cd !== 'string') return;
  const id = hasKey(SVCARDS, cd) ? cd : '', H = survDef().hordes;
  SVC.site = id && Number.isInteger(cs) && cs >= 0 && H && cs < H.length ? cs : -1;
  if (id !== SVC.id) {
    SVC.id = id; SVC.gd.length = 0;
    // (l'annonce reçue après le début de sa vague, une préparation écourtée : la carte joue ici aussi, son signe compris)
    if (id && SVC.ph === 'wave' && SV.phase === 'wave' && !SVC.on) { SVC.on = true; sfxCardWave(id); }
  }
  SVC.show = !!id;
  // (devenu l'hôte, il ne tirera pas la même deux fois de suite)
  if (id) SVC.last = id;
}

/* ---------- Sons ---------- */
/* Chez chacun, au début de la Battue : quand la meute est là (quatre coureurs debout), son hurlement vient de son côté */
function survCardHowlTick() {
  if (!SVC.on || SVC.id !== 'battue' || SVC.howl || MATCH.time - SVC.waveAt > SVC_T.howlT) return;
  let n = 0; _svcB.set(0, 0, 0);
  for (const z of ZOMBIES) if (z.alive && !z.off && z.zk === 'runner') { n++; _svcB.add(z.pos); }
  if (n < SVC_T.howl) return;
  SVC.howl = true; sfxCardHowl(_svcB.multiplyScalar(1 / n));
}
/* La carte qu'on retourne : un froissement, puis deux notes graves qui sonnent faux (sous le son du bandeau) */
function sfxCardSting() {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.04, o = auOut(null, 0.7, 0.9);
  nz(o, t, 0.09, 'highpass', 2600, 4200, 0.7, 0.12, 0.002); nz(o, t + 0.07, 0.07, 'highpass', 3200, 2000, 0.7, 0.08, 0.002);
  tn(o, t + 0.12, 2.6, 196, 194, 'sine', 0.09, 0.005); tn(o, t + 0.12, 2.2, 277, 274, 'sine', 0.05, 0.005); tn(o, t + 0.12, 1.3, 587, 584, 'triangle', 0.02, 0.005);
}
/* Le début de la vague d'une carte : son signe */
function sfxCardWave(id) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime;
  if (id === 'brume') { const o = auOut(null, 0.8, 1); nz(o, t, 3.2, 'lowpass', 260, 900, 0.8, 0.14, 1.2); nz(o, t + 1.5, 2.6, 'lowpass', 900, 240, 0.8, 0.1, 0.5); }
  else if (id === 'moisson') {
    // le maïs qui bruisse, de son côté
    const o = auOut(_svcB.set(-23.3, 1.2, 13), 0.3, 1.6, 1, 14);
    for (let i = 0; i < 7; i++) nz(o, t + i * 0.32 + rand(0, 0.15), rand(0.25, 0.45), 'bandpass', rand(2600, 3600), rand(1500, 2200), 1.1, 0.16, 0.04);
  } else if (id === 'epouv' && FRM.scare) {
    // des corneilles qui s'envolent de la croix la plus proche
    let c = FRM.scare[0], bd = 1e9; for (const s of FRM.scare) { const d = hyp(s[0] - camera.position.x, s[1] - camera.position.z); if (d < bd) { bd = d; c = s; } }
    const o = auOut(_svcB.set(c[0], 2.4, c[1]), 0.4, 1.3, 1, 10);
    for (let i = 0; i < 3; i++) { const s = t + i * 0.42 + rand(0, 0.1); nz(o, s, 0.26, 'bandpass', 1250, 900, 3, 0.2, 0.01); tn(o, s, 0.24, 640, 430, 'sawtooth', 0.035, 0.01); }
  } else if (id === 'coupure') {
    // le disjoncteur qui claque, le groupe électrogène qui s'éteint
    const o = auOut(null, 0.5, 1);
    nz(o, t, 0.08, 'highpass', 1800, 1200, 0.8, 0.3, 0.001); tn(o, t + 0.02, 1.7, 110, 26, 'sawtooth', 0.1, 0.01); tn(o, t + 0.02, 1.5, 220, 40, 'square', 0.025, 0.01); nz(o, t, 1.2, 'lowpass', 300, 60, 1, 0.12, 0.01);
  } else if (id === 'soldes') {
    // le carillon de la galerie, trois notes qui descendent
    const o = auOut(null, 0.9, 0.8);
    tn(o, t, 0.9, 784, 784, 'sine', 0.07, 0.01); tn(o, t + 0.38, 0.9, 659, 659, 'sine', 0.07, 0.01); tn(o, t + 0.76, 1.5, 523, 523, 'sine', 0.07, 0.01); tn(o, t, 0.6, 1568, 1568, 'sine', 0.012, 0.01);
  } else if (id === 'vitrines' && GAL.manq && GAL.manq.length) {
    // deux coups secs, du plastique, du côté du mannequin le plus proche
    let m = GAL.manq[0], bd = 1e9; for (const q of GAL.manq) { const d = Math.hypot(q[0] - camera.position.x, q[1] - camera.position.y, q[2] - camera.position.z); if (d < bd) { bd = d; m = q; } }
    const o = auOut(_svcB.set(m[0], m[1] + 1.3, m[2]), 0.4, 1.1, 1, 8);
    nz(o, t, 0.05, 'bandpass', 1700, 1500, 4, 0.22, 0.001); nz(o, t + 0.55, 0.06, 'bandpass', 1500, 1300, 4, 0.18, 0.001);
  }
}
/* La meute qui hurle (Battue), à la place p : des cris rauques qui se chevauchent */
function sfxCardHowl(p) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime, o = auOut(p, 0.5, 1.5, 1, 12);
  for (let i = 0; i < 4; i++) { const s = t + i * 0.18 + rand(0, 0.08); tn(o, s, 1.1, rand(250, 320), rand(480, 560), 'sawtooth', 0.045, 0.25); nz(o, s, 1.0, 'bandpass', 900, 1500, 2, 0.12, 0.2); }
}
