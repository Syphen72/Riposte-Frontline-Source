/* ==========================================================================
   ORDRES D'ESCOUADE (Breachline 6.5) : les alliés bots exécutent ce que le joueur demande.
   L'anneau des ordres (appui long sur Désigner, 09mb-pings.js) appelle ordreAsk. Quatre ordres :
     Suivez-moi            (follow)  trois bots se placent derrière le meneur et avancent avec lui, 90 s ;
     Prenez B, Allez là    (attack)  trois bots vont au point ou à l'endroit visé, 45 s au plus (ils y restent 8 s) ; un point pris est rendu
                                     au plan d'équipe après 4 s, et deux bots suffisent s'il est déjà à nous et tranquille ;
     Tenez ici, Tenez B    (hold)    deux bots s'y postent, chacun son secteur, 60 s (120 s en survie) ; un point à nous, ils le défendent à couvert ;
     Reprenez votre route  (free)    ils retournent à leurs affaires.
   Un ordre est porté par le bot (b.ord), alloué au moment où il est donné ; un joueur n'a qu'un groupe à la fois : un nouvel ordre remplace
   l'ancien. Il survit à une réapparition et finit à son heure (until). Il ne prend jamais la main sur le combat : un bot qui voit un adversaire
   se bat ; l'ordre décide où il va quand il ne voit personne (ordreGoal, première ligne de pickGoal), à quelle allure (ordreTick) et
   jusqu'où il poursuit (ordreFar : au-delà de la laisse, il lâche la piste ; posté par « Tenez ici », il se bat de sa place, ordrePoste). En
   domination, un bot sous ordre sort du plan d'équipe, qui compte sa présence (squadPlan, 07d-squad.js). En survie, « Clouez ici » confie une
   ouverture au compagnon le plus proche (compagnonPlace, 09ib-survie-compagnons.js), et relever le joueur à terre passe avant tout ordre.
   En ligne, l'hôte simule les bots : lui seul applique les ordres. Un invité demande ('or'), l'hôte décide et répond ('oa' : qui y va) ;
   chaque coéquipier humain lit l'ordre et voit la marque. Une page plus ancienne ignore ces deux évènements. Les ordres se perdent si l'hôte
   change (le suivant ne les connaît pas).
   ========================================================================== */
const ORDRE = { n: { follow: 3, attack: 3, hold: 2 }, life: { follow: 90, attack: 45, hold: 60, siege: 120 }, leash: { follow: 12, attack: 18, hold: 11 }, stay: 8, stayDom: 4, own: 2, keep: 20, rev: 0, askT: -1 };
/* Secteurs de l'anneau : en haut, à droite, en bas, à gauche */
const ORDRE_KIND = ['follow', 'attack', 'free', 'hold'];
/* Places autour du meneur : angle depuis sa direction, mètres, puis le secteur surveillé de là (depuis la même direction, du côté où l'on est :
   les deux premiers l'avant, le troisième les arrières, les autres les flancs). Jamais devant lui (sa ligne de tir) */
const ORDRE_SLOT = [[2.45, 3.2, 0.8], [-2.45, 3.2, 0.8], [3.14, 4.4, 3.14], [1.8, 4.6, 1.5], [-1.8, 4.6, 1.5]];
/* Secteur surveillé par chacun, depuis la direction du meneur au moment de l'ordre */
const ORDRE_WATCH = [0, 1.1, -1.1, 2.4, -2.4];
const _orP = new V3(), _orQ = new V3();
const ordreYaw = (e) => (e === PL.ent ? PL.yaw : e.yaw);
/* Un bot que cette machine simule et qui peut recevoir un ordre */
function ordreBot(e) { return !e.isPlayer && !e.isRemote && !e.isZombie && !e.off && (!MATCH.online || !!e.netBot); }
/* Le nœud du réseau au plus près d'un point (2 m, même étage). Un vecteur neuf, ou null */
function ordreNode(x, y, z) {
  const id = navNode(x, y, z);
  if (id < 0 || Math.abs(NAV.ny[id] - y) > 1.2 || hyp(NAV.nx[id] - x, NAV.nz[id] - z) > 2) return null;
  return new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]);
}

/* ---------- Une place autour du meneur ---------- */
/* p est dans sa ligne de tir : devant lui, au même étage, à moins de 12 m, dans un couloir qui s'élargit */
function ordreDevant(p, L) {
  const y = ordreYaw(L), dx = p.x - L.pos.x, dz = p.z - L.pos.z, f = -dx * Math.sin(y) - dz * Math.cos(y);
  return f > 0.3 && f < 12 && Math.abs(p.y - L.pos.y) < 2 && Math.abs(dx * Math.cos(y) - dz * Math.sin(y)) < 0.9 + 0.3 * f;
}
/* p gêne le meneur : dans sa ligne de tir, ou collé à lui */
const ordreGene = (p, L) => ordreDevant(p, L) || (Math.abs(p.y - L.pos.y) < 2 && hyp(p.x - L.pos.x, p.z - L.pos.z) < 1.7);
/* Un allié est déjà à cette place, ou y va */
function ordrePris(b, p) {
  for (const e of entities) {
    if (e === b || !e.alive || e.off || e.team !== b.team) continue;
    if (Math.abs(e.pos.y - p.y) < 1.5 && hyp(e.pos.x - p.x, e.pos.z - p.z) < 1.1) return true;
    const g = e.goal; if (g && g.hold && Math.abs(g.y - p.y) < 1.5 && hyp(g.x - p.x, g.z - p.z) < 1.1) return true;
  }
  return false;
}
/* Dans une embrasure, ou un passage aussi étroit (un mur à moins d'un mètre des deux côtés) : on n'y attend pas, les autres y passent */
function ordreEmbrasure(p) {
  const r = 0.75;
  return (!botSpotFree(p.x + r, p.z, p.y, false) && !botSpotFree(p.x - r, p.z, p.y, false)) || (!botSpotFree(p.x, p.z + r, p.y, false) && !botSpotFree(p.x, p.z - r, p.y, false));
}
/* Les nœuds à moins de r mètres de marche du nœud r0 (leurs numéros dans _orN, la distance dans NAV.g), portes closes, sauts et chutes exclus */
const _orN = [];
function ordreAutour(r0, r) {
  const gen = ++NAV.gen, g = NAV.g, st = NAV.stamp, N = _orN; N.length = 0; N.push(r0); st[r0] = gen; g[r0] = 0;
  for (let k = 0; k < N.length; k++) for (let n = N[k], j = NAV.adjStart[n]; j < NAV.adjStart[n + 1]; j++) {
    const m = NAV.adj[j], d = g[n] + NAV.adjCost[j];
    if (d > r || NAV.adjKind[j] || (st[m] === gen && g[m] <= d) || (NAV.gate && navGated(m))) continue;
    if (st[m] !== gen) { st[m] = gen; N.push(m); }
    g[m] = d;
  }
  return N;
}
/* La place g est à moins de 8 m de marche du nœud r0 (pas dans la pièce d'à côté, de l'autre côté du mur) */
function ordreVoisins(r0, g) { ordreAutour(r0, 8); return NAV.stamp[navNode(g.x, g.y, g.z)] === NAV.gen; }
/* (survie) p est du même côté de l'ouverture désignée que celui qui a parlé : on ne va pas l'attendre dehors, derrière la porte. o : l'ordre */
const ordreCote = (o, p) => !(o.q >= 0) || survOpenSide(SURV.open[o.q], p) === o.qs;
/* Le meilleur de ces nœuds autour du point P, au plus près de l'endroit voulu (tx, tz), entre r1 et r2 mètres de P : pas derrière un mur s'il y a
   mieux, ni à la place d'un autre, ni dans une embrasure, ni devant le meneur L (quand il y en a un). r0 si aucun ne convient */
function ordrePlace(b, P, r0, tx, tz, r1, r2, L) {
  let best = r0, bs = 99;
  for (const id of ordreAutour(r0, r2 + 2.5)) {
    const d = hyp(NAV.nx[id] - P.x, NAV.nz[id] - P.z); if (d < r1 || d > r2 || Math.abs(NAV.ny[id] - NAV.ny[r0]) > 1.2) continue;
    let s = hyp(NAV.nx[id] - tx, NAV.nz[id] - tz) + Math.max(0, NAV.g[id] - d - 0.6); if (s >= bs) continue;
    _orP.set(NAV.nx[id], NAV.ny[id], NAV.nz[id]); if (!ordreCote(P, _orP)) continue;
    if (L) s += ordreDevant(_orP, L) ? 8 : d < 2.2 ? 5 : 0; // (collé à lui, faute de mieux seulement)
    if (s < bs && ordrePris(b, _orP)) s += 6;
    if (s < bs && ordreEmbrasure(_orP)) s += 7; // (moins mal que devant lui, pire que tout le reste)
    if (s < bs) { bs = s; best = id; }
  }
  return new V3(NAV.nx[best], NAV.ny[best], NAV.nz[best]);
}
/* Le nœud le plus proche de l'endroit d'un ordre, du bon côté du mur quand c'est une ouverture (navNode prend le plus proche, à travers) ; -1 : aucun à 4 m */
function ordreRacine(o) {
  const far = (n) => hyp(NAV.nx[n] - o.x, NAV.nz[n] - o.z), ok = (n) => ordreCote(o, _orQ.set(NAV.nx[n], NAV.ny[n], NAV.nz[n])), id = navNode(o.x, o.y, o.z);
  if (id < 0 || !(o.q >= 0) || ok(id)) return id < 0 || far(id) > 4 ? -1 : id;
  let best = -1, bd = 4; for (let n = 0; n < NAV.count; n++) { const d = far(n); if (d < bd && Math.abs(NAV.ny[n] - o.y) < 1.2 && ok(n)) { bd = d; best = n; } }
  return best;
}
/* Ce qu'il surveille depuis g : la direction w, ou la plus proche qui ne donne pas contre un mur */
function ordreVue(g, w) {
  _orP.set(g.x, g.y + 1.4, g.z); let a = w;
  for (let k = 0; k < 8; k++) { a = w + (k % 2 ? 0.7 : -0.7) * Math.ceil(k / 2); if (lineClear(_orP, _orQ.set(g.x - Math.sin(a) * 4, g.y + 1.4, g.z - Math.cos(a) * 4))) break; }
  g.look = { x: g.x - Math.sin(a) * 25, z: g.z - Math.cos(a) * 25 };
}
/* La place de celui de rang i près du meneur L (ordre « Suivez-moi », et le compagnon de survie sans ordre) : celle d'ORDRE_SLOT, ou la meilleure
   des environs, à quelques pas de lui (derrière la porte s'il est dans un réduit). Celui qui est déjà bien placé y reste : le meneur qui tourne la
   tête ne les fait pas tourner autour de lui. Un vecteur neuf, ou null (aucun nœud près du meneur) */
function ordrePres(b, L, i) {
  const P = L.pos, y = ordreYaw(L), r0 = navNode(P.x, P.y, P.z); if (r0 < 0) return null;
  const S = ORDRE_SLOT[i % ORDRE_SLOT.length], d0 = hyp(b.pos.x - P.x, b.pos.z - P.z);
  let g = d0 > 1.9 && d0 < 6 && Math.abs(b.pos.y - NAV.ny[r0]) < 1.2 ? ordreNode(b.pos.x, b.pos.y, b.pos.z) : null;
  if (g && (ordreGene(g, L) || ordrePris(b, g) || ordreEmbrasure(g) || !ordreVoisins(r0, g))) g = null;
  if (!g) { const a = y + S[0]; g = ordrePlace(b, P, r0, P.x - Math.sin(a) * S[1], P.z - Math.cos(a) * S[1], 1.3, 5.5, L); }
  const side = angDiff(y, Math.atan2(P.x - g.x, P.z - g.z)) < 0 ? -1 : 1;
  g.hold = true; g.holdFor = 1.2; ordreVue(g, y + side * S[2]);
  return g;
}

/* ---------- Donner, retirer ---------- */
/* Les bots en vie de l'équipe du meneur, du plus près au plus loin (de lui pour le suivre, sinon de l'endroit), ceux qui sont déjà sous ses
   ordres d'abord ; jamais ceux qui suivent un autre joueur depuis moins de 20 s. o : { dom, op }. Rend les bots choisis ; pour clouer, un seul, le plus
   proche de ceux qui n'ont pas déjà une autre ouverture à clouer : deux ouvertures désignées, deux compagnons au travail */
function ordreGive(by, k, p, o = {}) {
  const now = MATCH.time, q = SV.on && (k === 'attack' || k === 'hold') ? SURV.open[o.op] : null, op = q && k === 'hold' ? o.op : -1, P = k === 'attack' ? DOM.pts[o.dom] : null;
  // (une ouverture : l'endroit est à son pied, du côté de celui qui parle ; dans le plan du mur, le nœud le plus proche était parfois de l'autre côté)
  const ref = k === 'follow' ? by.pos : q ? survOpenAnchor(q, survOpenSide(q, by.pos), new V3()) : p;
  const d = (e) => hyp(e.pos.x - ref.x, e.pos.z - ref.z) - (!e.ord || e.ord.by !== by ? 0 : op < 0 || e.ord.op === op ? 25 : e.ord.op >= 0 ? -25 : 0);
  const n = op >= 0 ? 1 : P && P.owner === by.team && !P.contest && !P.n[1 - by.team] ? ORDRE.own : ORDRE.n[k];
  const S = entities.filter((e) => ordreBot(e) && e.alive && e.team === by.team && !(e.ord && e.ord.by !== by && now < e.ord.t + ORDRE.keep)).sort((a, b) => d(a) - d(b)).slice(0, n);
  const old = new Set(S.map((b) => b.ord && b.ord.by).filter((L) => L && L !== by));
  for (const e of entities) if (e.ord && e.ord.by === by && !S.includes(e) && !(op >= 0 && e.ord.op >= 0)) ordreDrop(e);
  const life = k === 'hold' && SV.on ? ORDRE.life.siege : ORDRE.life[k], grp = { said: false };
  S.forEach((b, i) => {
    b.ord = { k, by, x: ref.x, y: ref.y, z: ref.z, dom: Number.isInteger(o.dom) ? o.dom : -1, op, q: q ? o.op : -1, qs: q ? survOpenSide(q, by.pos) : '', yaw: ordreYaw(by), i, t: now, until: now + life, rev: ++ORDRE.rev, at: 0, in: 0, pl: null, n: 0, gy: ref.y, grp };
  });
  squadDirty(); for (const L of old) ordreTell(L);
  return S;
}
/* Le bot n'a plus d'ordre ; s'il était en route, il choisit de nouveau où aller */
function ordreDrop(b) { b.ord = null; if (b.tactic === 'roam') { b.goal = null; b.path = null; b.holdT = 0; } }
function ordreFree(by) {
  const S = entities.filter((e) => e.ord && e.ord.by === by);
  for (const e of S) ordreDrop(e);
  if (S.length) squadDirty();
  return S;
}
/* Début de partie, changement de carte, nouvel hôte : plus aucun ordre */
function ordreClear() { for (const e of entities) { e.ord = null; e.ordUntil = 0; } compagnonClear(); }

/* ---------- Exécuter ---------- */
/* Où va un bot sous ordre (pickGoal) ; null : son comportement habituel */
function ordreGoal(b, now) {
  const o = b.ord; if (!o) return null;
  b.mateOp = null;
  if (o.k === 'follow') return o.by.alive ? ordrePres(b, o.by, o.i) : null;
  // (survie) une ouverture à clouer : le compagnon en fait la sienne
  if (o.op >= 0) { b.mateOp = SURV.open[o.op]; const g = compagnonPlace(b, b.mateOp, now); if (g) return g; }
  // un point : dedans tant qu'il n'est pas à nous ; « Tenez B », une fois pris, à couvert et face à l'arrivée adverse, comme un défenseur du plan
  if (o.dom >= 0) { const p = DOM.pts[o.dom]; if (!p) return null; if (o.k === 'hold' && p.owner === b.team && b.sq && b.sq.p === o.dom && b.sq.role === 'defend') return squadGoal(b, now); const g = domSpot(p, 0.5, 3.2); g.holdFor = rand(3, 6); return g; }
  // un endroit : le premier au point même (à côté si c'est une porte), les autres autour. Pour tenir, d'abord un couvert : le premier contre celui
  // qui touche le point, plutôt que planté à découvert, les autres à moins de 5 m
  let g = null;
  if (o.k === 'hold') {
    const r0 = o.i ? 1.5 : 0, r1 = o.i ? 5 : 1.8, D = (c) => hyp(c.x - o.x, c.z - o.z);
    const C = coverNear(o.x, o.z, r1, []).filter((c) => (!c.owner || !c.owner.alive || c.owner === b) && Math.abs(c.y - o.y) < 1.2 && D(c) >= r0 && D(c) < r1).sort((p, q) => D(p) - D(q));
    for (let k = 0; !g && k < C.length; k++) { const c = C[(o.i ? o.i + (o.rev % 7) + k : k) % C.length], n = ordreNode(c.x, c.y, c.z); if (n && ordreCote(o, n) && !ordrePris(b, n) && !ordreEmbrasure(n) && lineClear(_orP.set(o.x, o.y + 1, o.z), _orQ.set(n.x, n.y + 1, n.z))) g = n; }
  }
  if (!g && !o.i) { g = ordreNode(o.x, o.y, o.z); if (g && (ordreEmbrasure(g) || !ordreCote(o, g))) g = null; }
  if (!g) {
    const r0 = ordreRacine(o), a = o.yaw + (o.i % 2 ? 1.2 : -1.2), r = 1.8 + 0.5 * o.i; if (r0 < 0) return null;
    g = ordrePlace(b, o, r0, o.x - Math.sin(a) * r, o.z - Math.cos(a) * r, 0, 4.5, null);
  }
  o.gy = g.y; g.hold = true; g.holdFor = o.k === 'hold' ? rand(6, 10) : rand(3, 5); ordreVue(g, o.yaw + ORDRE_WATCH[o.i % ORDRE_WATCH.length]);
  if (SV.on && o.k === 'hold') b.mateOp = compagnonVoisine(g); // (il entretient l'ouverture à portée de main)
  return g;
}
/* La dernière place connue de l'adversaire est trop loin du meneur ou de l'endroit : on ne poursuit pas (decideTactic). Perdu de vue à l'instant,
   il peut reparaître : on ne lui tourne pas le dos tout de suite */
function ordreFar(b) { const o = b.ord, A = o.k === 'follow' ? o.by.pos : o; return MATCH.time - b.lastSeenT > 1.5 && hyp(b.lastKnown.x - A.x, b.lastKnown.z - A.z) > ORDRE.leash[o.k]; }
/* « Tenez ici », une fois arrivé : il se bat de sa place. Ni assaut, ni contournement, ni traque, un abri tout près (decideTactic, updateBot) */
const ordrePoste = (b) => !!b.ord && b.ord.k === 'hold' && b.ord.in > 0;
/* Posté, il ne voit plus personne, ou entend un bruit : il reste là, l'œil de ce côté, puis regagne sa place */
function ordreGuet(b) {
  if (b.tactic === 'roam') return; // (il y est, ou y retourne : tourner la tête suffit, botLookAt)
  const P = b.ord.pl || b.ord, low = b.crouch; releaseCover(b); b.atCover = false; b.tactic = 'roam'; b.goal = null; b.path = null;
  b.holdT = hyp(b.pos.x - P.x, b.pos.z - P.z) < 6 ? rand(1.2, 2.2) : 0; b.holdCrouch = low; b.holdLookP = { x: b.lastKnown.x, z: b.lastKnown.z };
}
/* De quel côté il fait un pas pendant qu'il tire : au hasard ; posté et à plus de 2 m de sa place, du côté qui l'en rapproche */
function ordrePas(b, yaw) {
  const P = ordrePoste(b) ? b.ord.pl || b.ord : null, s = P ? (P.x - b.pos.x) * Math.cos(yaw) - (P.z - b.pos.z) * Math.sin(yaw) : 0;
  return Math.abs(s) > 2 ? Math.sign(s) : Math.random() < 0.5 ? -1 : 1;
}
/* À chaque mise à jour d'un bot sous ordre (updateBot) : sa fin, son départ, son allure, son arrivée */
function ordreTick(b, now) {
  const o = b.ord, L = o.by;
  if (now > o.until || L.off || (!L.isPlayer && !entities.includes(L))) { ordreDrop(b); squadDirty(); ordreTell(L); return; }
  const vis = b.visible && b.target && b.target.alive;
  if (b.ordSeen !== o.rev) { // un ordre neuf : un bot libre, ou sur une simple piste, part tout de suite ; un bot en plein combat le finit d'abord
    b.ordSeen = o.rev;
    if (b.tactic === 'roam' || (!vis && (b.tactic === 'hunt' || b.tactic === 'search' || b.tactic === 'flank'))) {
      releaseCover(b); b.tactic = 'roam'; b.goal = null; b.path = null; b.holdT = 0; b.lastSeenT = Math.min(b.lastSeenT, now - 20); b.contactT = -99; b.revenge = null;
    }
  }
  if (b.tactic !== 'roam') return;
  const A = o.k === 'follow' ? L.pos : o, d = hyp(A.x - b.pos.x, A.z - b.pos.z) + Math.max(0, Math.abs((A === o ? o.gy : A.y) - b.pos.y) - 1.5) * 2; // (un étage compte)
  b.paceT = 1; // (l'allure est celle de l'ordre, pas celle que le jeu tire au hasard)
  if (o.k === 'follow') {
    if (!L.alive) return;
    if (now >= o.at) { // le meneur est parti : une place neuve ; il s'est tourné vers lui, ou s'est arrêté contre lui : il se range, au second constat
      o.at = now + 0.5;
      const go = hyp(L.vel.x, L.vel.z) > 2, gd = b.goal ? hyp(b.goal.x - A.x, b.goal.z - A.z) : 99;
      o.n = (go ? ordreDevant(b.pos, L) : ordreGene(b.pos, L)) && (b.holdT > 0 || !b.goal || ordreGene(b.goal, L)) ? o.n + 1 : 0;
      if (o.n > 1 || (d > (go ? 4 : 6) && (gd > 6 || b.holdT > 0))) { o.n = 0; b.goal = null; b.path = null; b.holdT = 0; }
    }
    b.pace = d > 12 ? 3 : d > 7 ? 2 : d > 4.5 ? 1 : 0;
    return;
  }
  b.pace = d > 30 ? 3 : d > 12 ? 2 : 1;
  const P = o.k === 'attack' && o.in ? DOM.pts[o.dom] : null;
  if (P && P.owner === b.team && !P.contest) o.until = Math.min(o.until, now + ORDRE.stayDom); // le point est pris : le plan d'équipe dira qui le garde
  // (arrivé, ou posté un peu plus loin, à un couvert, à la défense d'un point : il tient la place de cet ordre, il n'est pas arrêté en chemin par un
  // ouvrage, un soin, une porte fermée. o.pl est cette place, retenue en route : le but s'efface à l'instant où il se poste, 07b-tactics.js)
  if (b.goal && b.goal.ord === o) o.pl = b.goal;
  if (!o.in && (d < 4 || (b.holdT > 0 && o.pl && o.pl.distanceTo(b.pos) < 2.5 && d < 10))) {
    o.in = now;
    if (o.k === 'attack' && o.dom < 0) o.until = Math.min(o.until, now + ORDRE.stay);
    if (!o.grp.said && now - o.t > 1) { // une fois par ordre, et jamais avant sa réponse : un bot déjà sur place ne dit que celle-ci
      o.grp.said = true;
      if (L === PL.ent) radioLine(b, _t('En position')); else if (MATCH.online && L.isRemote) netEvent({ k: 'oa', to: L.peer, o: 'free', p: -1, q: -1, m: 2, b: [netIdOf(b)] }, PL.ent);
    }
  }
}

/* ---------- Demander, répondre ---------- */
const ordreHere = () => !MATCH.online || NET.role === 'host';
/* L'ordre du secteur choisi sur l'anneau (sec : ORDRE_KIND) ; aim : ce que l'on visait à l'appui (pingResolve). Rend vrai s'il part */
function ordreAsk(sec, aim) {
  const k = ORDRE_KIND[sec], me = PL.ent, at = k === 'attack' || k === 'hold';
  if (!k || !me.alive || me.downed || MATCH.mode === 'ffa') return false;
  if (at && !aim) { sfxUi('error'); return false; }
  const dom = at && aim.k === 'dom' ? aim.ref : -1, op = at && aim.k === 'ouverture' ? aim.ref : -1, p = at ? aim : me.pos;
  if (Settings.ordTip < 9) { Settings.ordTip = 9; saveSettings(); }
  sfxMark('ordre'); padRumble(0.15, 0.3, 40); touchBuzz(12);
  if (at) ordreMark(me, dom, op, p);
  if (MATCH.online) netEvent({ k: 'or', o: k, x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), p: dom, q: op }, me);
  if (!ordreHere()) { // sans réponse de l'hôte (sa page date d'avant les ordres) : on le dit, sinon l'ordre a l'air perdu
    const t = ORDRE.askT = MATCH.time; if (k !== 'free') MATCH.events.push({ t: t + 3, fn: () => { if (ORDRE.askT === t) ordreNobody(NET.hostId); } });
    return true;
  }
  if (k === 'free') { const S = ordreFree(me); if (S.length) ordreAnswer(S, k, dom, op); return true; }
  const S = ordreGive(me, k, p, { dom, op });
  if (S.length) ordreAnswer(S, k, dom, op); else ordreNobody();
  return true;
}
/* La marque d'un ordre qui vise un endroit, pour toute l'équipe : la lettre du point, l'ouverture, sinon l'endroit */
function ordreMark(by, dom, op, p) { pingAdd(by, dom >= 0 ? 'dom' : op >= 0 ? 'ouverture' : 'lieu', p.x, p.y, p.z, dom >= 0 ? dom : op >= 0 ? op : 1, true); }
/* Un des bots de S répond à la radio, une fraction de seconde après (un seul par ordre, jamais d'autre bavardage) : le premier encore debout */
function ordreAnswer(S, k, dom, op) {
  const pt = dom >= 0 ? DOM.pts[dom] : null;
  const nail = op >= 0 && k === 'hold' ? compagnonReponse(SURV.open[op]) : '';
  const t = k === 'follow' ? _t('Je vous suis') : k === 'free' ? _t('Je reprends ma route') : nail || (k === 'hold' ? _t('Je tiens la position') : pt ? _t('En route vers {0}', pt.name) : _t('J\u0027y vais'));
  MATCH.events.push({ t: MATCH.time + rand(0.3, 0.8), fn: () => { const b = S.find((e) => e.alive && entities.includes(e)); if (b) radioLine(b, t); } });
}
/* Aucun bot ne peut y aller : on le dit, sauf si un coéquipier humain a pu lire l'ordre (pas celui de sauf : l'hôte dont la page ne les connaît pas) */
function ordreNobody(sauf) { if (!entities.some((e) => e.isRemote && !e.remoteBot && e.peer !== sauf && allied(e, PL.ent))) hudMsg(_t('Personne de libre'), 'none', 2); }

/* ---------- En ligne ---------- */
/* L'ordre d'un joueur du salon ('or'). L'hôte l'applique aux bots de l'équipe de ce joueur ; chaque coéquipier le lit et voit la marque.
   Un joueur masqué garde ses bots, mais rien de lui ne s'affiche */
function ordreIn(e, ev) {
  if (MATCH.mode === 'ffa' || !e || !e.net || !ORDRE_KIND.includes(ev.o)) return;
  if (Math.abs(MATCH.time - (e.net.ordT === undefined ? -9 : e.net.ordT)) < 1.5) return; // (l'horloge repart de zéro à la partie suivante du salon)
  e.net.ordT = MATCH.time;
  const at = ev.o === 'attack' || ev.o === 'hold';
  const dom = at && MATCH.mode === 'dom' && Number.isInteger(ev.p) && DOM.pts[ev.p] ? ev.p : -1, op = at && SV.on && Number.isInteger(ev.q) && SURV.open[ev.q] ? ev.q : -1;
  if (at && ![ev.x, ev.y, ev.z].every((v) => typeof v === 'number' && Number.isFinite(v))) return;
  const p = at ? { x: clamp(ev.x, MAP.x0, MAP.x1), y: clamp(ev.y, -50, 300), z: clamp(ev.z, MAP.z0, MAP.z1) } : e.pos;
  if (NET.role === 'host') {
    const S = ev.o === 'free' ? ordreFree(e) : ordreGive(e, ev.o, p, { dom, op });
    netEvent({ k: 'oa', to: e.peer, o: ev.o, p: dom, q: op, b: S.concat(entities.filter((b) => b.ord && b.ord.by === e && !S.includes(b))).map(netIdOf) }, PL.ent); // (ceux qui clouent encore ailleurs restent sous ses ordres)
  }
  if (!allied(e, PL.ent) || NET.muted.has(e.peer) || !Settings.pingShow) return;
  if (at) ordreMark(e, dom, op, p);
  const pt = dom >= 0 ? DOM.pts[dom].name : '';
  radioLine(e, ev.o === 'follow' ? _t('Suivez-moi') : ev.o === 'free' ? _t('Reprenez votre route') : ev.o === 'hold' ? (op >= 0 ? _t('Clouez ici') : pt ? _t('Tenez {0}', pt) : _t('Tenez ici')) : pt ? _t('Prenez {0}', pt) : _t('Allez là'));
}
/* (hôte) Un ordre donné par un autre joueur a pris fin avant l'heure (point pris, endroit atteint, bot repris par un autre) : il apprend qui reste sous ses ordres,
   sans réponse à la radio (m) ; sans cela ses chevrons restaient jaunes jusqu'à la durée prévue */
function ordreTell(L) { if (MATCH.online && NET.role === 'host' && L.isRemote && entities.includes(L)) netEvent({ k: 'oa', to: L.peer, o: 'free', p: -1, q: -1, m: 1, b: entities.filter((b) => b.ord && b.ord.by === L).map(netIdOf) }, PL.ent); }
/* La réponse de l'hôte ('oa') à celui qui a donné l'ordre : ses bots sont repérés (chevron jaune), le premier répond */
function ordreAckIn(e, ev) {
  if (ev.to !== NET.me || !e || netIdOf(e) !== NET.hostId || !ORDRE_KIND.includes(ev.o) || !Array.isArray(ev.b)) return;
  const S = ev.b.slice(0, 5).map((id) => (typeof id === 'string' ? NET.remotes.get(id) : null)).filter(Boolean);
  if (ev.m === 2) { if (S[0]) radioLine(S[0], _t('En position')); return; } // (arrivés, ordreTick)
  if (ev.m !== 1) ORDRE.askT = -1;
  for (const x of entities) if (ev.m !== 1 || !S.includes(x)) x.ordUntil = 0;
  if (ev.m === 1) return;
  if (ev.o !== 'free') for (const x of S) x.ordUntil = MATCH.time + ORDRE.life[ev.o];
  const dom = Number.isInteger(ev.p) && DOM.pts[ev.p] ? ev.p : -1, op = Number.isInteger(ev.q) && SV.on && SURV.open[ev.q] ? ev.q : -1;
  if (S.length) ordreAnswer(S, ev.o, dom, op); else if (ev.o !== 'free') ordreNobody();
}
/* Sous mes ordres (le chevron de l'allié passe au jaune, 09m-marqueurs.js) */
function ordreMine(e) { return e.ord ? e.ord.by === PL.ent : e.ordUntil > MATCH.time; }
