/* ==========================================================================
   COMPAGNONS DE SURVIE (Breachline 6.5)
   Les bots qui accompagnent le joueur en survie (Settings.survMates, deux au départ ; en ligne il n'y en a pas). Jusqu'à la 6.4 ils jouaient
   un match entre tireurs : ils quittaient la maison, se mettaient à couvert des morts sans plus tirer, ne clouaient rien, et la partie
   finissait à la seconde chute du joueur alors qu'ils étaient debout à côté de lui. Chacun fait maintenant, dans cet ordre :
     1. le secours : le joueur à terre, un seul y va (compagnonMedecin, le plus proche) et le relève en COMPAGNON.rev s, les autres se battent ;
     2. l'ordre du joueur (07db-ordres.js) ; « Clouez ici » lui confie une ouverture (b.ord.op) ;
     3. sa place (compagnonBut) : le joueur posé dans un bâtiment, chacun garde une ouverture, tout près d'elle, à trois mètres en retrait quand
        les morts y sont, debout ou accroupi selon ce qui laisse voir entre les planches (compagnonJour) ; dehors, ou en marche, autour de lui.
   Contre des morts, ni couvert, ni assaut, ni traque (compagnonDecide) : il tire sur ce qu'il voit, sans bouger, recule quand un mort vient à lui
   (compagnonRecule) et regagne sa place en tirant s'il en est loin (compagnonRentre). Des morts sur le joueur : il se retourne et les abat, ou court
   à lui (compagnonAlerte). Au calme, il remet à neuf ce qui est abîmé et cloue les planches de la réserve commune, dont il laisse COMPAGNON.keep
   au joueur (compagnonTravaille) ; il ne ferme pas de lui-même une porte que personne n'a barricadée, le joueur y passe. Une porte fermée le
   sépare de sa place : il l'ouvre, ou en décroche les planches, passe et la referme (compagnonPasse).
   Ses dégâts sont réduits (COMPAGNON.dmg) : il est avec le joueur au lieu de se faire tuer dehors, la nuit doit rester dure et le joueur rester
   celui des trois qui abat le plus de morts.
   ========================================================================== */
const COMPAGNON = {
  rev: 3.5, reach: 1.9,    // relever : durée (s), distance (m)
  fixT: 1.8, nailT: 2.2,   // réparer, clouer : durée (s)
  cd: 6, cdOrd: 1,         // repos entre deux travaux (s) ; quand le joueur a demandé cette ouverture
  keep: 4,                 // planches laissées au joueur
  near: 7,                 // dehors, il reste à moins de tant de mètres du joueur
  eye: [1.55, 1.21],       // ses yeux, debout et accroupi, l'arme épaulée (m)
  back: 3.2, vue: 1.5,     // retrait derrière l'ouverture gardée quand des morts y sont ; au calme, tout près, d'où l'on voit loin (m)
  post: 11,                // dans une grande salle, il ne garde pas une ouverture plus loin du joueur (m)
  kite: 4, kiteOut: 2.4,   // il recule d'un mort qui vient à lui plus près que cela, et d'un mort encore de l'autre côté du mur
  arm: 1.9,                // à moins, il recule de n'importe lequel
  grip: 2.5, ear: 12,      // le joueur est aux prises : un mort à moins de tant de mètres ; un mort dans la maison s'entend jusque-là
  dmg: 0.45,               // part de ses dégâts (médianes de 24 nuits : un joueur qui reste chez lui en prend 48 par minute à la vague 5, 130 à la vague 9 ; en 6.4.0, 93 et 380)
  passT: 1.6, passMax: 5,  // porte barricadée entre lui et sa place : décrocher les planches (s), puis la porte ouverte au plus (s)
};
/* med : celui qui relève le joueur ; pass : la porte qu'un compagnon tient ouverte ; shut : les portes que le joueur a barricadées ; at, atT :
   l'endroit où se tient le joueur, et depuis quand (compagnonPose) ; grip : la dernière fois qu'on a vu des morts sur lui (compagnonAlerte) */
const COMPA = { med: null, medAt: 0, pass: null, shut: new Set(), at: new V3(), atT: 0, grip: -99 };
const _cpA = new V3(), _cpB = new V3(), _cpC = new V3(), _cpD = new V3();
/* Début de partie, changement de carte (ordreClear, 07db-ordres.js) */
function compagnonClear() { COMPA.med = null; COMPA.medAt = 0; COMPA.pass = null; COMPA.shut.clear(); COMPA.atT = 0; COMPA.grip = -99; }

/* ---------- Qui ---------- */
const compagnonOn = () => survOn() && !MATCH.online;
/* Un compagnon : un bot de l'équipe du joueur, dans une survie jouée seul */
const compagnonEst = (e) => !e.isPlayer && !e.isRemote && !e.isZombie && !e.off && e.team === PL.ent.team;
/* Combien sont debout (la partie n'est pas perdue tant que l'un d'eux peut relever le joueur : survDirector, 09ia-survie.js) */
function compagnonsDebout() {
  let n = 0; if (compagnonOn()) for (const e of entities) if (e.alive && compagnonEst(e)) n++;
  return n;
}
/* Celui qui relève le joueur à terre, ou null. On garde le même tant qu'il vit, sauf si un autre est devenu nettement plus proche */
function compagnonMedecin() {
  const E = PL.ent;
  if (!E.downed || !E.alive || !compagnonOn()) { COMPA.med = null; return null; }
  const M = COMPA.med, now = MATCH.time;
  if (M && M.alive && !M.off && (M.mateT > 0 || (now < COMPA.medAt && now > COMPA.medAt - 2))) return M;
  COMPA.medAt = now + 1.5;
  let best = null, bd = 1e9;
  for (const e of entities) {
    if (!e.alive || !compagnonEst(e)) continue;
    const d = hyp(e.pos.x - E.pos.x, e.pos.z - E.pos.z) + Math.abs(e.pos.y - E.pos.y) * 2 + (survOpenReach(e.pos, E.pos) ? 0 : 30) - (e === M ? 5 : 0);
    if (d < bd) { bd = d; best = e; }
  }
  if (best && best !== M) best.mateT = 0;
  COMPA.med = best; return best;
}
/* Un mort éveillé à moins de r mètres */
function compagnonColle(p, r) {
  for (const z of ZOMBIES) if (z.alive && !z.zSleep && Math.abs(z.pos.y - p.y) < 1.8 && hyp(z.pos.x - p.x, z.pos.z - p.z) < r) return true;
  return false;
}
/* Un mort contre lui, que rien n'arrête : ni mur, ni ouverture encore fermée entre eux (on se voit au travers des planches et d'une grille). Celui qui
   tape de l'autre côté ne l'empêche pas de relever le joueur (il restait planté à côté de lui jusqu'à ce que la partie soit perdue). Le bâtiment ne
   suffit pas à en juger : à la galerie, la boutique et l'allée sont dans le même */
function compagnonPresse(b) {
  for (const z of ZOMBIES) {
    if (!z.alive || z.zSleep || Math.abs(z.pos.y - b.pos.y) > 1.8 || hyp(z.pos.x - b.pos.x, z.pos.z - b.pos.z) > 2.5) continue;
    if (lineClear(_cpA.set(b.pos.x, b.pos.y + 1, b.pos.z), _cpB.set(z.pos.x, z.pos.y + 1, z.pos.z)) && !compagnonSepare(b.pos, z.pos)) return true;
  }
  return false;
}
/* Une ouverture encore fermée sur la ligne droite de p à q */
function compagnonSepare(p, q) {
  return SURV.open.some((op) => {
    if (!survOpenShut(op) || Math.abs(op.fl - p.y) > 1.8) return false;
    const X = op.axis === 'x', a = X ? p.z : p.x, c = X ? q.z : q.x, k = (op.fixed - a) / ((c - a) || 1e-9), m = X ? p.x + (q.x - p.x) * k : p.z + (q.z - p.z) * k;
    return k >= 0 && k <= 1 && m > op.a0 - 0.3 && m < op.a1 + 0.3;
  });
}

/* ---------- Où il va (pickGoal, 07-bots.js) ---------- */
/* Relever le joueur à terre : avant tout ordre. Ou courir à lui quand les morts le tiennent et qu'un mur les lui cache (compagnonAlerte) */
function compagnonSecours(b, now) {
  if (b !== compagnonMedecin() && !(now < b.mateSos && compagnonOn() && compagnonEst(b))) return null;
  const g = compagnonPres(PL.ent.pos); if (!g) return null;
  g.hold = true; g.holdFor = 1; g.look = PL.ent.pos;
  return g;
}
/* Le nœud d'où l'on touche un corps à terre : le plus proche, du même côté des murs que lui */
function compagnonPres(p) {
  const cx = Math.floor(p.x - NAV.x0), cz = Math.floor(p.z - NAV.z0); let best = -1, bd = 1e9;
  _cpA.set(p.x, p.y + 0.6, p.z);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= NAV.W || z >= NAV.H) continue;
    for (const id of NAV.cells[z * NAV.W + x]) {
      if (NAV.comp[id] !== NAV.mainComp || Math.abs(NAV.ny[id] - p.y) > 1.2 || (NAV.gate && navGated(id))) continue;
      const d = hyp(NAV.nx[id] - p.x, NAV.nz[id] - p.z);
      if (d < bd && lineClear(_cpA, _cpB.set(NAV.nx[id], NAV.ny[id] + 1, NAV.nz[id]))) { bd = d; best = id; }
    }
  }
  if (best < 0) best = navNode(p.x, p.y, p.z);
  return best < 0 ? null : new V3(NAV.nx[best], NAV.ny[best], NAV.nz[best]);
}
/* Sans ordre : une ouverture de la pièce où se trouve le joueur, sinon une place près de lui */
function compagnonBut(b, now) {
  if (!compagnonOn() || !compagnonEst(b) || !PL.ent.alive) return null;
  const op = compagnonPoste(b); b.mateOp = op;
  return (op && compagnonPlace(b, op, now)) || ordrePres(b, PL.ent, compagnonRang(b));
}
/* Son rang parmi les compagnons : chacun sa place autour du joueur */
function compagnonRang(b) { let i = 0; for (const e of entities) { if (e === b) return i; if (compagnonEst(e)) i++; } return i; }
/* L'ouverture à garder dans la pièce où le joueur s'est posé (il ne fait que passer : ils marchent avec lui) : celle où les morts se pressent,
   l'abîmée, celle où il manque des planches (au calme, le travail d'abord : il fait le tour de la maison), la plus proche ; pas celle d'un autre
   compagnon, ni celle où le joueur se tient déjà. Dans une grande salle (la galerie), seulement celles près du joueur. Aucune tant que des morts sont
   sur lui : on reste à ses côtés */
function compagnonPoste(b) {
  const E = PL.ent, R = survRoomOf(E.pos); if (!R || !compagnonPose() || MATCH.time - COMPA.grip < 2) return null;
  const big = compagnonGrande(R), calm = MATCH.time - b.lastSeenT > 4 ? 3 : 0;
  let best = null, bs = -1e9;
  for (const op of SURV.open) {
    if (survOpenWalled(op) || Math.abs(op.fl - E.pos.y) > 4) continue;
    if (compagnonPorte(op) && op.slots.some((s) => s.hp > 0)) COMPA.shut.add(op.id);
    if (survGateShut(op) && !SGATE[op.gate.type].see) continue;
    const a = survOpenAnchor(op, 'in', _cpA); if (survRoomOf(a) !== R) continue;
    const dE = hyp(a.x - E.pos.x, a.z - E.pos.z); if (big && dE > COMPAGNON.post) continue;
    let s = Math.min(3, op.crowd) * 4 - hyp(a.x - b.pos.x, a.z - b.pos.z) * 0.35 - dE * 0.15 + (b.mateOp === op ? 1.5 : 0) - (dE < 2 ? 4 : 0);
    const k = compagnonBesoin(op, false); if (k === 'fix') s += 3;
    if (k) s += compagnonManque(op) / Math.max(1, op.max) * 4 + calm;
    for (const o of entities) if (o !== b && o.alive && o.mateOp === op && compagnonEst(o)) s -= 7;
    if (s > bs) { bs = s; best = op; }
  }
  return best;
}
const compagnonGrande = (R) => (R[2] - R[1]) * (R[4] - R[3]) > 160;
/* Le joueur s'est posé : depuis cinq secondes, à moins de 8 m du même endroit */
function compagnonPose() {
  const p = PL.ent.pos, A = COMPA.at, now = MATCH.time;
  if (now < COMPA.atT || hyp(p.x - A.x, p.z - A.z) > 8 || Math.abs(p.y - A.y) > 2) { A.copy(p); COMPA.atT = now; }
  return now - COMPA.atT > 5;
}
/* On passe à pied par cette ouverture (une porte, un portail ; une fenêtre a un appui) */
const compagnonPorte = (op) => op.b0 < op.fl + 0.4;
const compagnonManque = (op) => op.slots.reduce((n, s) => n + (s.hp <= 0 ? 1 : 0), 0);
/* Le travail à faire à cette ouverture : 'fix' (réparer), 'nail' (clouer) ou null ; ordered : le joueur l'a demandé */
function compagnonBesoin(op, ordered) {
  if ((op.plate.hp > 0 && op.plate.hp < op.plate.max * 0.95) || op.slots.some((s) => s.hp > 0 && s.hp < s.max * 0.95)) return 'fix';
  if (SURV_RES.planks <= COMPAGNON.keep || !compagnonManque(op)) return null;
  if (!ordered && ((compagnonPorte(op) && !COMPA.shut.has(op.id)) || SURV_RES.planks <= COMPAGNON.keep + compagnonReserve())) return null;
  return 'nail';
}
/* Les planches qu'il faut encore à l'ouverture que le joueur a demandée (« Clouez ici ») : les autres compagnons les lui laissent */
function compagnonReserve() {
  let n = 0; for (const e of entities) if (e.alive && e.ord && e.ord.op >= 0 && compagnonEst(e)) n += compagnonManque(SURV.open[e.ord.op]);
  return n;
}
/* Sa place à cette ouverture : contre elle s'il y a du travail et personne derrière, sinon là d'où l'on voit le mieux dehors (compagnonJour) : tout
   près tant que c'est calme, en retrait quand les morts y sont, de côté derrière une porte (on y passe), en face d'une fenêtre. Dedans ; pour un
   ordre, du côté où se tient le joueur, ou de l'autre s'il ne peut aller que là (on cloue des deux côtés) */
const COMPA_Q = [[0.55, -0.55, 0], [-0.55, 0.55, 0], [0, 0.5, -0.5]];
function compagnonPlace(b, op, now) {
  const ord = !!b.ord && b.ord.op === op.id; let side = 'in', far = 'out';
  if (ord && survOpenSide(op, PL.ent.pos) === 'out') { side = 'out'; far = 'in'; }
  if (ord && !survOpenReach(b.pos, survOpenAnchor(op, side, _cpA)) && survOpenReach(b.pos, survOpenAnchor(op, far, _cpA))) { const s = side; side = far; far = s; }
  const a = survOpenAnchor(op, side, _cpA), f = survOpenFace(op, _cpB), nx = a.x - f.x, nz = a.z - f.z, l = hyp(nx, nz) || 1, bld = survBldAt(a);
  let g = null, spare = null;
  if ((now < b.mateCd && !ord) || op.crowd > 0 || !compagnonBesoin(op, ord) || compagnonColle(f, 3.5)) { // (sous ordre, il souffle une seconde sans quitter son ouvrage)
    const door = compagnonPorte(op), Q = COMPA_Q[door ? b.id % 2 : 2], hot = op.crowd > 0 || compagnonColle(f, 5), back = hot || (door && !compagnonCloue(op));
    let bs = 0;
    for (let i = 0, m = 0; i < 3 && m < 3; i++) for (let k = 0; k < 3 && m < 3; k++) {
      const r = back ? COMPAGNON.back - i * 0.8 : COMPAGNON.vue + i * 0.8;
      const c = Math.cos(Q[k]), s = Math.sin(Q[k]), n = ordreNode(f.x + (nx * c - nz * s) / l * r, a.y, f.z + (nx * s + nz * c) / l * r);
      if (!n || survBldAt(n) !== bld || ordrePris(b, n) || ordreEmbrasure(n) || !lineClear(_cpC.set(n.x, n.y + 1.5, n.z), f)) continue;
      const j = 1 + (back && !hot ? 0 : compagnonJour(n, op, f, hot)); m++; // (une porte sans planches, au calme : la première place, de côté)
      if (ordreDevant(n, PL.ent)) spare = spare || n; else if (j > bs) { bs = j; g = n; } // (hors de la ligne de tir du joueur s'il y a le choix)
    }
  }
  g = g || spare || ordreNode(a.x, a.y, a.z);
  if (!g) return null;
  const o = survOpenAnchor(op, far, _cpC);
  g.hold = true; g.holdFor = op.crowd > 0 ? rand(1.5, 2.5) : rand(3, 5); g.look = { x: g.x + (o.x - g.x) * 12, z: g.z + (o.z - g.z) * 12 }; // (des morts derrière : il cherche plus souvent un jour entre les planches)
  return g;
}
/* Ce qu'on voit de l'autre côté de l'ouverture depuis la place n, entre les planches : la tête et le buste des morts qui s'y pressent (trois au plus),
   sinon des points du dehors, à quatre et à douze mètres. Rend combien ; n.crouch : on y voit mieux accroupi (une planche barre la vue debout) */
function compagnonJour(n, op, f, hot) {
  const s = survOpenSide(op, n) === 'in' ? op.out : -op.out, X = op.axis === 'x'; let up = 0, low = 0, k = 0;
  const vu = () => { if (lineClear(_cpC.set(n.x, n.y + COMPAGNON.eye[0], n.z), _cpD)) up++; if (lineClear(_cpC.set(n.x, n.y + COMPAGNON.eye[1], n.z), _cpD)) low++; };
  if (hot) for (const z of ZOMBIES) if (k < 3 && z.alive && survOpenDist(op, z.pos) < 2.5 && Math.abs(z.pos.y - op.fl) < 2) { k++; entHead(z, _cpD); vu(); entChest(z, _cpD); vu(); }
  if (!k) for (const d of [4, 12]) for (let l = -1; l <= 1; l++) for (const h of [1.2, 1.6]) { _cpD.set(f.x + (X ? l * d * 0.25 : s * d), op.fl + h, f.z + (X ? s * d : l * d * 0.25)); vu(); }
  n.crouch = low > up; return Math.max(up, low);
}
/* L'ouverture à portée de main d'une place à tenir : il l'entretient (ordre « Tenez ici » dans une maison) */
function compagnonVoisine(g) {
  for (const op of SURV.open) if (!survOpenWalled(op) && Math.abs(op.fl - g.y) < 1.5 && survOpenDist(op, g) < BARR.reach) return op;
  return null;
}
/* Le but g, s'il y est relié par un chemin ouvert. Sinon ce qui l'en sépare : une porte à ouvrir (b.mateDoor), et il va d'abord devant elle ;
   sans porte possible il reste où il est, plutôt que d'errer sur la carte (et la recherche de chemin n'échoue pas en boucle) */
function compagnonVers(b, g) {
  b.mateDoor = null;
  if (!compagnonOn() || !compagnonEst(b) || survOpenReach(b.pos, g)) return g;
  const p = findPath(b.pos, g, botNearNode(b), compagnonCout), O = p && NAV.softId >= 0 ? survObstacleOf(NAV.softId) : null;
  let n = null;
  if (O && O.op) {
    for (const s of ['out', 'in']) { const a = survOpenAnchor(O.op, s, _cpA); if (!n && survOpenReach(b.pos, a)) n = ordreNode(a.x, a.y, a.z); }
    if (n) b.mateDoor = O.op;
  }
  if (!n) n = ordreNode(b.pos.x, b.pos.y, b.pos.z);
  if (!n) return g; // (en l'air, ou perché : on verra dans un instant)
  n.hold = true; n.holdFor = 2; n.look = { x: g.x, z: g.z };
  return n;
}
/* Ce que coûte un nœud fermé à un compagnon (findPath, « soft ») : une porte s'ouvre, des planches se décrochent ; pas un meuble, pas un vantail sans
   courant, pas un pan de mur (négatif) */
function compagnonCout(id) {
  const w = NAV.gate[id]; if (w > 0 && BRCH.open && !BRCH.open[w - 1]) return -1;
  if (NAV.pblock && NAV.pblock[id] > 0) return -1;
  const k = NAV.bgate ? NAV.bgate[id] : 0, op = k ? SURV.open[k - 1] : null;
  if (!op || !survOpenShut(op)) return 0;
  if (op.prop && op.prop.hp > 0) return -1;
  if (survGateShut(op) && (!SGATE[op.gate.type].user || (SGATE[op.gate.type].power && !SV.power))) return -1;
  return 3 + (compagnonCloue(op) ? 8 : 0) + op.crowd * 5;
}
const compagnonCloue = (op) => op.plate.hp > 0 || op.slots.some((s) => s.hp > 0);

/* ---------- Comment il se bat (decideTactic, 07b-tactics.js) ---------- */
/* Un mort en vue : il lui fait face et tire. Plus rien en vue : il reprend sa place, sans poursuivre. Rend vrai s'il a décidé */
function compagnonDecide(b, now) {
  if (!compagnonOn() || !compagnonEst(b)) return false;
  if ((b === COMPA.med || now < b.mateSos) && b.tactic === 'roam' && !compagnonPresse(b)) return true; // il court au joueur
  const vis = b.visible && b.target && b.target.alive;
  if (vis) { if (b.tactic !== 'fight') { releaseCover(b); b.atCover = false; b.tactic = 'fight'; b.moveT = 0; b.path = null; b.mateBack = false; } }
  else if (b.tactic !== 'roam' && now - b.lastSeenT > 0.7) {
    const low = b.crouch; compagnonRepos(b);
    // à son ouverture, il guette un instant là où il l'a perdu de vue, sans changer de posture
    if (b.mateOp && (!b.ord || b.ord.in) && MATCH.time - COMPA.grip > 2 && survOpenDist(b.mateOp, b.pos) < COMPAGNON.back + 0.6) { b.holdT = 1.2; b.holdCrouch = low; b.holdLookP = { x: b.lastKnown.x, z: b.lastKnown.z }; }
  }
  return true;
}
/* Retour au calme : il choisit de nouveau où aller */
function compagnonRepos(b) { releaseCover(b); b.atCover = false; b.tactic = 'roam'; b.goal = null; b.path = null; b.holdT = 0; b.mateBack = false; }
/* Il garde sa fenêtre, mais il a des oreilles. Des morts tiennent le joueur : il prend le plus proche pour cible, l'avait-il dans le dos, sauf s'il en a
   déjà un sur les bras ; un mur les lui cache, il court au joueur (b.mateSos), à moins d'être posté ailleurs par un ordre. Un mort entré dans la
   maison : il se retourne vers lui. Rend vrai tant qu'il y a de quoi lâcher le marteau. (Sans cela le joueur se faisait dévorer à quatre mètres d'un
   compagnon qui surveillait sa fenêtre) */
function compagnonAlerte(b, now) {
  if (now < b.mateEar && now > b.mateEar - 2) return b.mateHot;
  b.mateEar = now + 0.35; b.mateHot = false; if (b.mateOn && !compagnonTient(b.mateOn)) b.mateOn = null;
  const E = PL.ent, T = b.visible ? b.target : null, bld = survBldAt(b.pos);
  const pris = (A) => hyp(T.pos.x - A.pos.x, T.pos.z - A.pos.z) < COMPAGNON.kite && !compagnonSepare(A.pos, T.pos) && lineClear(entChest(A, _cpC), entChest(T, _cpD)); // (ni celui qui gratte derrière ses planches, ni celui dont un mur le sépare)
  if (T && (pris(b) || pris(E))) return false;
  let best = null, bs = 1e9, grip = false; entEye(b, _cpA);
  for (const z of ZOMBIES) {
    if (!z.alive || z.zSleep) continue;
    const d = hyp(z.pos.x - b.pos.x, z.pos.z - b.pos.z);
    let on = !E.downed && Math.abs(z.pos.y - E.pos.y) < 1.8 && hyp(z.pos.x - E.pos.x, z.pos.z - E.pos.z) < COMPAGNON.grip;
    if (!on && (T || !bld || d > COMPAGNON.ear || Math.abs(z.pos.y - b.pos.y) > 1.8)) continue;
    entChest(z, _cpB); if (on) on = lineClear(entChest(E, _cpD), _cpB) && !compagnonSepare(E.pos, z.pos); // (pas celui qui gratte derrière ses planches, même si une porte est ouverte ailleurs)
    if (on) grip = true; else if (T || survBldAt(z.pos) !== bld) continue;
    const s = d + (on ? 0 : 99); if (s < bs && (compagnonVoit(_cpA, _cpB, d) || compagnonVoit(_cpA, entHead(z, _cpD), d))) { bs = s; best = z; }
  }
  if (grip) COMPA.grip = now;
  b.mateHot = grip || !!best;
  if (best && bs < 99) compagnonVise(b, best, now);
  else if (grip && !(b.ord && b.ord.k !== 'follow')) b.mateSos = now + 1.2;
  else if (best) botLookAt(b, best.pos, now, 0.9);
  return b.mateHot;
}
/* Comme ses yeux (botSense) : ni à travers la fumée, ni à travers le maïs debout, sauf de tout près. Sans cela, mordu dans le maïs, le joueur le voyait planté là, à viser
   un mort que ses yeux ne trouvaient pas, au lieu de courir à lui. d : la distance entre les corps, celle que ses yeux prennent aussi. De l'œil à la
   poitrine d'un mort penché elle est plus courte, et à trois mètres pile il le visait sans jamais tirer */
const compagnonVoit = (a, p, d) => lineClear(a, p) && (d < SEE.near || !cornBlocks(a, p)) && !smokeBlocks(a, p);
/* Le mort dont il débarrasse le joueur (b.mateOn) est encore sur lui */
const compagnonTient = (z) => z.alive && hyp(z.pos.x - PL.ent.pos.x, z.pos.z - PL.ent.pos.z) < COMPAGNON.kite;
/* Lequel viser (botSense ; s, la distance de e, moindre s'il le vise déjà) : celui qui tient le joueur passe avant les autres, sauf un mort qui vient
   sur lui-même (à moins de 2,4 m, ou de 4 m s'il le vise déjà), que des planches n'arrêtent pas. Sans cela il hésitait entre deux morts sans tirer
   sur aucun ; à ne plus voir que celui du joueur, il se faisait tuer sans se défendre */
function compagnonPrio(b, e, s) {
  const near = COMPAGNON.kite * 0.6;
  return e === b.mateOn ? Math.min(s, near) : s < near && compagnonSepare(b.pos, e.pos) ? s + near : s;
}
/* Ce mort-là, tout de suite : le temps de réagir et de se tourner reste celui de son niveau */
function compagnonVise(b, z, now) {
  const D = botDiff(); b.reactT = rand(D.react[0], D.react[1]); b.seenT = 0; b.aimHead = false;
  b.target = b.mateOn = z; b.visible = true; b.headOnly = false; b.aw.set(z, 1); b.lastKnown.copy(z.pos); b.lastSeenT = now; b.mateSos = 0; b.forceDecide = true;
}
/* Les morts trop près : un pas de recul du côté le plus dégagé (b.recT mène ses jambes, il continue de viser et de tirer), dans le bâtiment tant
   qu'il y a de la place, et vers sa place s'il en est loin : à fuir droit devant lui, il finissait seul au milieu du champ. Celui qui est encore de
   l'autre côté du mur laisse plus de temps, celui qui s'en prend à un autre ne le fait pas reculer. Rend vrai s'il recule */
function compagnonRecule(b) {
  if (!compagnonColle(b.pos, COMPAGNON.kite)) return false; // (le cas courant, à chaque image : sans un seul rayon)
  const y = b.pos.y, bld = survBldAt(b.pos); let ax = 0, az = 0, hot = false;
  _cpA.set(b.pos.x, y + 1, b.pos.z);
  for (const z of ZOMBIES) {
    if (!z.alive || z.zSleep || Math.abs(z.pos.y - y) > 1.6) continue;
    const dx = b.pos.x - z.pos.x, dz = b.pos.z - z.pos.z, d2 = dx * dx + dz * dz; if (d2 > 36 || !lineClear(_cpA, _cpB.set(z.pos.x, z.pos.y + 1, z.pos.z))) continue;
    const lim = z.zTgt && z.zTgt !== b ? COMPAGNON.arm : survBldAt(z.pos) === bld ? COMPAGNON.kite : COMPAGNON.kiteOut; if (d2 < lim * lim) hot = true;
    ax += dx / (d2 + 0.1); az += dz / (d2 + 0.1);
  }
  if (!hot) return false;
  const l = hyp(ax, az) || 1; let bs = -9, bx = 0, bz = 0, br = 0, hx = 0, hz = 0;
  if (!compagnonBienPlace(b, b.pos)) { const P = b.mateBack && b.path && b.path[b.pathI] ? b.path[b.pathI] : PL.ent.pos, k = 0.8 / (hyp(P.x - b.pos.x, P.z - b.pos.z) || 1); hx = (P.x - b.pos.x) * k; hz = (P.z - b.pos.z) * k; }
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * TAU, dx = Math.cos(a), dz = Math.sin(a), r = botRoom(b, dx, dz, 3); if (r < 0.8) continue;
    const s = (dx * ax + dz * az) / l + r * 0.35 + dx * hx + dz * hz - (bld && survBldAt(_cpB.set(b.pos.x + dx * r, y, b.pos.z + dz * r)) !== bld ? 3 : 0);
    if (s > bs) { bs = s; bx = dx; bz = dz; br = r; }
  }
  if (bs === -9) return false;
  b.recT = 0.25; b.recX = b.pos.x + bx * br; b.recZ = b.pos.z + bz * br; return true;
}
/* Dans une porte de la carte */
function compagnonSeuil(p) {
  for (const op of SURV.open) if (compagnonPorte(op) && Math.abs(op.fl - p.y) < 1.5 && survOpenDist(op, p) < 0.7) return true;
  return false;
}
/* Est-il où il doit être : là où le joueur l'a envoyé, avec lui s'il le suit, sinon dans la même pièce que lui ou à quelques mètres */
function compagnonBienPlace(b, p) {
  const o = b.ord, E = PL.ent, pose = compagnonPose();
  if (o && o.k !== 'follow') return hyp(p.x - o.x, p.z - o.z) < 7;
  if (survBldAt(p) !== survBldAt(E.pos)) return false;
  const R = survRoomOf(E.pos), d = hyp(p.x - E.pos.x, p.z - E.pos.z) + Math.max(0, Math.abs(p.y - E.pos.y) - 1.5) * 2;
  return d < COMPAGNON.near + 2 || (pose && !o && !!R && (d < COMPAGNON.post + 3 || (!compagnonGrande(R) && survRoomOf(p) === R)));
}
/* Il n'est pas à sa place, ni en chemin vers elle : deux constats de suite, à 0,7 s (le joueur qui fait un pas dehors ne l'emmène pas), un seul quand
   le joueur est en marche */
function compagnonEgare(b, now, bad) {
  if (now < b.mateAt && now > b.mateAt - 2) return false;
  b.mateAt = now + 0.7;
  b.mateN = !bad && (compagnonBienPlace(b, b.pos) || (b.goal && b.path && compagnonBienPlace(b, b.goal))) ? 0 : b.mateN + 1;
  if (b.mateN < (compagnonPose() ? 2 : 1)) return false;
  b.mateN = 0; return true;
}
/* En plein combat mais loin de sa place (le joueur est rentré, ou reparti), ou dans une porte où l'on passe : il la regagne en tirant */
function compagnonRentre(b, now) {
  if (compagnonEgare(b, now, compagnonSeuil(b.pos))) { const g = pickGoal(b, now); if (g) setPath(b, g); b.mateBack = !!g && !!b.path; }
  const pd = b.mateBack ? pathDir(b) : null; if (!pd) { b.mateBack = false; return; }
  b.recT = 0.25; b.recX = b.pos.x + pd[0]; b.recZ = b.pos.z + pd[1];
}

/* ---------- Ce qu'il fait (updateBot, 07b-tactics.js) ---------- */
function compagnonTick(b, dt, now) {
  if (!compagnonOn() || !compagnonEst(b)) return;
  // ni flash ni fumigène, qui aveuglent le joueur plus que les morts, et rien entre quatre murs
  if (b.nadeType !== 'frag' || survBldAt(b.pos)) b.nadeCd = Math.max(b.nadeCd, 1);
  if (b === compagnonMedecin()) { compagnonSoigne(b, dt, now); return; }
  const hot = compagnonAlerte(b, now);
  if (b.recT <= 0.05) { if (compagnonRecule(b)) { b.mateT = 0; return; } if (b.tactic === 'fight') compagnonRentre(b, now); }
  if (b.mateDoor && (b.tactic === 'roam' || b.mateBack) && compagnonPasse(b, dt, now)) return;
  if (now < b.mateSos) { b.mateT = 0; if (b.tactic !== 'roam') compagnonRepos(b); b.paceT = 1; b.pace = 3; b.lookAtT = 0; compagnonCourt(b, now); return; }
  if (b.tactic !== 'roam') { b.mateT = 0; return; }
  if (!b.ord) { // le joueur a changé de place : il le rejoint ; le joueur marche : il ne s'arrête pas à chaque place, il repart dès 6 m
    const E = PL.ent, d = hyp(E.pos.x - b.pos.x, E.pos.z - b.pos.z), go = !b.mateOp && b.holdT > 0 && d > 6 && hyp(E.vel.x, E.vel.z) > 2;
    if ((compagnonEgare(b, now, false) || go) && !b.mateDoor) { b.goal = null; b.path = null; b.holdT = 0; }
    b.paceT = 1; b.pace = d > 10 ? 3 : d > 6 ? 2 : 1;
  }
  if (hot) b.mateT = 0; else compagnonTravaille(b, dt, now);
}
/* Vers le joueur, au plus court : le but est refait s'il n'est pas à ses pieds, au plus toutes les 0,6 s */
function compagnonCourt(b, now) {
  const p = PL.ent.pos;
  if ((now >= b.mateAt || now < b.mateAt - 2) && (b.holdT > 0 || !b.goal || hyp(b.goal.x - p.x, b.goal.z - p.z) > 2.4)) { b.mateAt = now + 0.6; b.goal = null; b.path = null; b.holdT = 0; }
}
/* Réparer ou clouer l'ouverture gardée, quand il est à portée et que personne ne pousse derrière */
function compagnonTravaille(b, dt, now) {
  const op = b.mateOp, ord = !!op && !!b.ord && b.ord.op === op.id;
  compagnonMetier(b, 'ouvrage');
  const k = !op || now < b.mateCd || survOpenDist(op, b.pos) > BARR.reach + 0.3 || Math.abs(op.fl - b.pos.y) > 1.5 ? null : compagnonBesoin(op, ord);
  if (!k || (k === 'nail' && op.crowd > 0) || (b.mateT <= 0 && b.goal && ordreEmbrasure(b.pos))) { b.mateT = 0; return; } // (en chemin, dans un passage : il va d'abord jusqu'à sa place)
  compagnonOeuvre(b, dt, survOpenFace(op, _cpB));
  if (b.mateT < (k === 'fix' ? COMPAGNON.fixT : COMPAGNON.nailT)) return;
  b.mateT = 0; b.mateCd = now + (ord ? COMPAGNON.cdOrd : COMPAGNON.cd); b.holdT = Math.min(b.holdT, 0.4);
  survApply(k, op.id, b);
}
/* Un travail à la fois : le temps passé à décrocher une porte ne compte pas pour le soin, ni l'inverse */
function compagnonMetier(b, k) { if (b.mateJob !== k) { b.mateJob = k; b.mateT = 0; } }
/* Les mains occupées : il reste là, tourné vers son ouvrage, l'arme baissée (b.mateT), et on l'entend taper */
function compagnonOeuvre(b, dt, p) {
  if (Math.floor(b.mateT * 2.6) !== Math.floor((b.mateT + dt) * 2.6)) { sfxBarr(p, 'tap'); b.model.rgV = (b.model.rgV || 0) + 4; } // (rgV : l'arme bouge en main, poseSoldier)
  b.mateT += dt; b.holdT = Math.max(b.holdT, 0.3); b.holdCrouch = false;
  if (!b.holdLookP || b.holdLookP === PL.ent.pos) b.holdLookP = { x: p.x, z: p.z }; else { b.holdLookP.x = p.x; b.holdLookP.z = p.z; }
}
/* Relever le joueur à terre : il lâche son combat tant qu'aucun mort n'est sur lui, court, et reste COMPAGNON.rev s contre lui. Le temps qui
   restait au joueur ne court plus pendant qu'on le relève */
function compagnonSoigne(b, dt, now) {
  const E = PL.ent, dx = E.pos.x - b.pos.x, dz = E.pos.z - b.pos.z, d = hyp(dx, dz), flat = Math.abs(E.pos.y - b.pos.y) < 1.5;
  if (compagnonPresse(b)) { if (b.recT <= 0.05 && d > 2.2) compagnonRecule(b); return; } // (ce qui est fait reste fait)
  if (b.tactic !== 'roam') compagnonRepos(b);
  b.paceT = 1; b.pace = 3;
  const see = flat && d < 3.4 && lineClear(_cpA.set(b.pos.x, b.pos.y + 1, b.pos.z), _cpB.set(E.pos.x, E.pos.y + 0.6, E.pos.z));
  if (see && d < COMPAGNON.reach) {
    compagnonMetier(b, 'soin'); b.holdT = Math.max(b.holdT, 0.3); b.holdLookP = E.pos; b.holdCrouch = true;
    b.mateT += dt; SURV_DOWN.t += dt;
    if (b.mateT >= COMPAGNON.rev) { b.mateT = 0; b.goal = null; b.path = null; b.holdT = 0; COMPA.med = null; survRevive(0.4); survStat(b, 'revives'); } // (relevé : il repart aussitôt à sa place)
    return;
  }
  if (b.mateDoor && compagnonPasse(b, dt, now)) return; // (après le soin : au travers de la grille, il le remettait à zéro à chaque image)
  b.mateT = 0;
  if (see) { if (b.recT <= 0.05) { b.recT = 0.2; b.recX = E.pos.x - dx / d; b.recZ = E.pos.z - dz / d; } return; } // le dernier mètre, hors du réseau
  compagnonCourt(b, now);
}

/* ---------- Une porte fermée entre lui et sa place ---------- */
/* Devant elle, au calme, il l'ouvre (des planches : le temps de les décrocher). Rend vrai s'il s'en occupe */
function compagnonPasse(b, dt, now) {
  const op = b.mateDoor, f = survOpenFace(op, _cpB);
  if (survOpenClear(op)) { b.mateDoor = null; b.goal = null; b.path = null; b.holdT = 0; return false; } // ouverte entre-temps
  if (COMPA.pass || survOpenDist(op, b.pos) > 1.7 || op.crowd > 0 || compagnonColle(f, 6)) { b.mateT = 0; return false; }
  compagnonMetier(b, 'porte'); compagnonOeuvre(b, dt, f);
  if (b.mateT < (compagnonCloue(op) ? COMPAGNON.passT : 0.4)) return true;
  b.mateT = 0; b.mateDoor = null; b.goal = null; b.path = null; b.holdT = 0;
  compagnonOuvre(b, op); return true;
}
/* Planches, tôle et vantail écartés le temps de passer, puis remis comme ils étaient (compagnonReferme) */
function compagnonOuvre(b, op) {
  const K = COMPA.pass = { op, b, side: survOpenSide(op, b.pos), until: MATCH.time + COMPAGNON.passMax, hp: op.slots.map((s) => Math.max(0, s.hp)), plate: Math.max(0, op.plate.hp), gate: survGateShut(op) };
  for (const s of op.slots) if (s.hp > 0) survBoardRemove(op, s);
  if (K.plate) survPlateRemove(op);
  if (K.gate) survGateSet(op, false);
  sfxBarr(survOpenFace(op, _cpB), K.gate ? 'door' : 'drag');
  const tick = () => { if (COMPA.pass === K && !compagnonReferme(K)) MATCH.events.push({ t: MATCH.time + 0.2, fn: tick }); };
  tick();
}
/* Il est passé (ou n'est plus là pour passer) et personne n'est dans l'embrasure : la porte se referme. Rend vrai si c'est fait. Une planche que le
   joueur a clouée entre-temps garde sa place, celle d'avant retourne à la réserve */
function compagnonReferme(K) {
  const op = K.op, b = K.b, late = MATCH.time > K.until;
  if (SURV.open[op.id] !== op || !compagnonOn()) { COMPA.pass = null; return true; }
  if (!late && b.alive && !(survOpenSide(op, b.pos) !== K.side && survOpenDist(op, b.pos) > 0.6)) return false;
  for (const e of entities) if (e.alive && !e.off && Math.abs(e.pos.y - op.fl) < 1.5 && survOpenDist(op, e.pos) < 0.5) return false;
  op.slots.forEach((s, i) => { if (!K.hp[i]) return; if (s.hp > 0) SURV_RES.planks++; else { s.hp = K.hp[i]; survBoardSet(op, s, true); survBoardLook(op, s); } });
  if (K.plate && op.plate.hp <= 0) { op.plate.hp = K.plate; Object.assign(op.plate.c, op.plate.c.o); survPlateLook(op); SURV.ver++; }
  if (K.gate && op.gate.hp > 0) survGateSet(op, true);
  sfxBarr(survOpenFace(op, _cpB), K.gate ? 'door' : 'nail'); survReplanAll();
  COMPA.pass = null; return true;
}

/* ---------- Ce qu'on en dit ---------- */
/* La réponse à « Clouez ici » (ordreAnswer) : il a de quoi faire, il manque de planches, ou il n'y a qu'à garder */
function compagnonReponse(op) { return compagnonBesoin(op, true) ? _t('Je m\u0027en occupe') : compagnonManque(op) ? _t('Il nous faut des planches') : _t('Je tiens la position'); }
/* Sous le compte à rebours du joueur à terre (survHud) : qui arrive, ou le relève */
function compagnonVient() { const M = COMPA.med; return !M || !M.alive ? '' : ' · ' + (M.mateT > 0 && M.mateJob === 'soin' ? _t('{0} vous relève', M.name) : _t('{0} arrive', M.name)); }
/* Dans la liste de l'équipe (survTeamHtml, 09ib-survie-equipe.js), ce qu'il fait en deux mots : le secours, son travail, l'ordre reçu, sa garde */
function compagnonEtat(b) {
  if (!b.alive) return _t('mort');
  if (b === COMPA.med && PL.ent.downed) return b.mateT > 0 && b.mateJob === 'soin' ? _t('vous relève') : _t('vient vous relever');
  if (b.mateT > 0 && b.mateJob === 'ouvrage' && b.mateOp) return compagnonBesoin(b.mateOp, true) === 'fix' ? _t('répare') : _t('cloue');
  const o = b.ord;
  if (o) return o.k === 'follow' ? _t('vous suit') : !o.in ? _t('en route') : o.op >= 0 ? _t('garde l\u0027ouverture') : _t('tient la position');
  return b.mateOp ? (compagnonPorte(b.mateOp) ? _t('garde une porte') : _t('garde une fenêtre')) : _t('avec vous');
}
