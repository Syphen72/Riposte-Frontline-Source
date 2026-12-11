/* ==========================================================================
   CORPS À CORPS (Breachline 6.4, survie : 07g-zombies.js, 09ia-survie.js) : l'élan, l'équilibre, la bourrade.
   L'élan : un mort ne frappe plus à l'instant où il touche sa proie. Il arme son coup (ZMEL.wu, divisé par la vitesse de la difficulté,
   SVDIFF.spd) ; le coup ne porte que si la proie est encore à portée à la fin, sinon il frappe dans le vide (un souffle ; le coureur s'étale
   une seconde). Au plus 3 + n/8 morts arment leur coup sur une même proie (n : les morts debout, rampants à part, à moins de 4 m), un départ
   tous les quarts de seconde au plus ; les autres attendent à 1,6-2,2 m en se bousculant.
   Les coups : le marcheur griffe, ou empoigne (une fois sur quatre, une proie qui ne court pas : 1,5 s à 40 % de sa vitesse, ni course ni
   saut) ; le coureur bondit de 2 m ; la brute abat ses deux poings (2,2 m autour : recul, secousse, les objets volent).
   L'équilibre (ZMEL.poise) remplace le seuil de dégâts : chaque touche l'entame (tête x1,4, jambes x1,3, pendant l'élan x1,25 ; les plombs
   d'une décharge s'additionnent) ; à zéro, le mort vacille et perd son élan ; il revient en 1,5 s sans touche. La brute ne vacille qu'une
   fois toutes les 2,5 s.
   La bourrade (survie seulement) : un appui bref sur le bouton couteau (F, bouton à l'écran, R3) donne un coup de crosse (cône de 50°, 1,8 à
   2,2 m et 0,45 à 0,85 s d'attente selon le poids de l'arme) ; maintenu, le bouton sort toujours le couteau. Les morts touchés vacillent et
   reculent, le rampant se retrouve sur le dos, la brute n'encaisse que 30 % et c'est le joueur qui recule ; le mort qui enjambe une fenêtre
   repart dehors. Poussé contre un garde-corps ou un rebord de moins de 1,2 m avec plus de 2,5 m de vide derrière, un mort bascule (mort par
   chute, +50 points) ; contre la margelle d'un puits (surv.pits de la carte), il y tombe. Jamais sur un escalier ni à son sommet.
   Le couteau : 200 sur un mort qui vacille ou de dos, sinon 75 et un gros coup à son équilibre (la bourrade puis le couteau : l'enchaînement).
   En survie, l'appui sur le bouton couteau face à un mort qui vacille ou qui tourne le dos donne le coup de couteau tout de suite.
   Réseau : l'hôte décide. Son paquet publie l'état du coup (a[7] : 0 rien, 1 élan, 2 coup, 3 prise, 4 coup de la brute, 5 à terre ou
   basculant, 6 coup dans le vide), la cause
   de la mort (a[9] : 0 corps, 1 tête, 2 chute, 3 explosion, 4 couteau), les drapeaux (a[11] : bit 0 vacille, bit 1 élan ; les suivants sont
   à d'autres) et l'avancée de l'élan en dixièmes (a[12]). Le coup sur un invité ('zb') porte la prise (g, en secondes) et le recul (kb, m/s) ;
   la bourrade d'un invité ('zv' : les morts, la direction) est vérifiée par l'hôte (chaque mort à 2,6 m au plus de sa place publiée, attente
   respectée) ; sa touche ('zh') dit si c'est le couteau, les jambes, une explosion (m).
   ========================================================================== */
const ZMEL = {
  wu: { shambler: 0.5, runner: 0.3, crawler: 0.35, screamer: 0.4, brute: 0.8 }, // élan (s) à la difficulté normale
  poise: { shambler: 45, runner: 30, crawler: 25, screamer: 35, brute: 220 },
  stag: { shambler: 0.7, runner: 0.6, crawler: 0.6, screamer: 0.6, brute: 0.3 }, // durée d'un vacillement (s)
  head: 1.4, legs: 1.3, counter: 1.25, blast: 1.5, refill: 1.5, bruteCd: 2.5, bruteStagK: 0.4, // bruteStagK : part de sa charge qu'une brute garde en vacillant
  gap: 0.25, hold: [1.6, 2.2], zone: 2.6, slotWait: 2, // gap : entre deux élans sur une même proie ; zone : où se règlent les places
  grabP: 0.25, grabT: 1.5, grabMove: 0.4, grabDmg: 0.5,
  lunge: 2.0, slam: 2.2, slamKb: 6.5, sprawl: 1.0, flip: 1.6,
  push: 7.5, pushDecay: 5, kbDecay: 4, // poussée : vitesse de départ, puis décroissance (5 par seconde : 1,5 m en tout)
  shove: { cone: Math.cos((50 * Math.PI) / 180), range: [1.8, 2.2], cd: [0.45, 0.85], stag: 1.1, poise: 100, brute: 0.3, kb: 4.5, dur: 0.3, climbStag: 1.0 },
  stab: { back: 200, front: 75, poise: 100 },
  tip: { rail: 1.2, drop: 2.5, pts: 50, dur: 0.45, ramp: 0.8 },
  netReach: 2.6,
};
const ZMQ = { goal: null, face: null, speed: 0, hold: new V3(), list: [], props: [], knife: 0, t1: 0, w: { range: 2, cd: 0.6 } };
const ZMSTAT = { whiffs: 0, tips: 0, slams: 0, grabs: 0, shoves: 0, zvOk: 0, zvFar: 0, zvCd: 0 };
const _zmA = new V3(), _zmB = new V3(), _zmC = new V3(), _zmS = new V3();

/* ---------- État d'un mort ---------- */
function zombieMeleeReset(e) {
  e.zWu = 0; e.zWuT = 0; e.zWuTgt = null; e.zAtkK = ''; e.zAtkS = 0; e.zAtkST = 0; e.zPoise = ZMEL.poise[e.zk] || 45; e.zPoiseT = 9; e.zStagCd = 0;
  e.zDown = 0; e.zPx = 0; e.zPz = 0; e.zTip = 0; e.zTipT = 0; e.zTipH = 0; e.zTipBy = null; e.zShover = null; e.zShoveAt = -9; e.zSlot = null; e.zSlotW = 0;
  e.zCause = 0; e.zHitM = 0; e.voidDead = false;
  if (!e.zTipA) { e.zTipA = new V3(); e.zTipB = new V3(); }
}
/* Durée de l'élan : celle de sa sorte, plus courte quand la difficulté presse les morts (SVDIFF.spd) */
function zombieWuDur(e) { const D = SVDIFF[SV.diff] || SVDIFF[1]; return (ZMEL.wu[e.zk] || 0.5) / (D.spd || 1); }
/* À chaque image, avant le reste (zombieTick) : la bascule en cours, les minuteries, la bascule qui commence. Vrai : l'image est prise */
function zombieMeleePre(e, dt) {
  if (e.zTip) { zombieTipStep(e, dt); return true; }
  if ((e.zPoiseT += dt) > ZMEL.refill) e.zPoise = ZMEL.poise[e.zk] || 45;
  if (e.zStagCd > 0) e.zStagCd -= dt;
  if (e.zDown > 0) e.zDown -= dt;
  if (e.zAtkST > 0 && (e.zAtkST -= dt) <= 0) { e.zAtkST = 0; e.zAtkS = 0; }
  if (e.zWu > 0 && (e.zStag > 0 || !e.zTgt || !e.zTgt.alive)) e.zWu = 0; // (il vacille, ou sa proie n'est plus : l'élan est perdu)
  if (e.zSlot && (e.zSlot !== e.zTgt || !e.zSlot.alive)) e.zSlot = null; // (sa place devant une proie perdue de vue, ou tombée, revient aux autres)
  return MATCH.time - e.zShoveAt < 0.75 && zombieTipCheck(e);
}

/* ---------- Au contact ---------- */
/* zombieTick, une proie vivante à d mètres (dy plus haut) : vrai si le corps à corps décide du pas (ZMQ : but, regard, vitesse), faux pour
   le chemin ordinaire */
function zombieMelee(e, T, d, dy, dt) {
  const Q = ZMQ; Q.goal = null; Q.face = null; Q.speed = 0;
  if (e.zSlot && e.zSlot !== T) e.zSlot = null;
  // à terre (le coureur étalé, le rampant sur le dos) : il ne fait rien d'autre
  if (e.zDown > 0) { e.zSlot = null; return true; }
  // l'élan : il regarde sa proie, avance à peine ; à la fin, le coup part
  if (e.zWu > 0) {
    const W = e.zWuTgt && e.zWuTgt.alive && !e.zWuTgt.off ? e.zWuTgt : T;
    Q.face = W.pos;
    if ((e.zk === 'shambler' || e.zk === 'screamer') && hyp(W.pos.x - e.pos.x, W.pos.z - e.pos.z) > 0.85) { Q.goal = W.pos; Q.speed = e.zSpd * 0.3; }
    if ((e.zWu -= dt) <= 0) { e.zWu = 0; zombieStrike(e, W); }
    return true;
  }
  // la prise : il tient sa proie et la suit
  if (e.zAtkS === 3) { Q.face = T.pos; if (d > 0.8) { Q.goal = T.pos; Q.speed = e.zSpd; } return true; }
  if (d > ZMEL.zone || dy > 1.9 || dy < -1.3) { if (d > ZMEL.zone + 0.6) e.zSlot = null; else zombieSlotIdle(e, dt); return false; }
  if (!lineClear(_zmA.set(e.pos.x, e.pos.y + 1.1, e.pos.z), _zmB.set(T.pos.x, Math.min(T.pos.y + 1.0, e.pos.y + 1.6), T.pos.z))) { zombieSlotIdle(e, dt); return false; }
  // plus de place devant la proie : il attend à 1,6-2,2 m, en se bousculant
  if (!zombieSlotTake(e, T)) {
    zombieHoldPoint(e, T, Q.hold); Q.goal = Q.hold; Q.face = T.pos;
    Q.speed = Math.min(e.zSpd, 1.4) * clamp(hyp(Q.hold.x - e.pos.x, Q.hold.z - e.pos.z) / 0.5, 0, 1) * (e.zStag > 0 ? 0.15 : 1);
    return true;
  }
  const reach = e.zk === 'runner' ? ZMEL.lunge * 0.9 : ZKIND[e.zk].reach;
  // sa place : il approche (chemin ordinaire) ; s'il n'y arrive pas en 2 s, il la laisse
  if (d >= reach) { zombieSlotIdle(e, dt); return false; }
  e.zSlotW = 0; Q.face = T.pos;
  const last = T.zWuAt === undefined ? -9 : T.zWuAt;
  if (e.zAtkT <= 0 && e.zStag <= 0 && (MATCH.time >= last + ZMEL.gap || MATCH.time < last)) zombieWindUp(e, T);
  return true;
}
/* Une place devant la proie : au plus 3 + n/8 (n : les morts debout, rampants à part, à moins de 4 m d'elle) */
function zombieSlotTake(e, T) {
  if (e.zSlot === T) return true;
  let n = 0, used = 0;
  for (const o of ZOMBIES) {
    if (!o.alive || o.off) continue;
    if (o.zSlot === T) used++;
    if (o.zk !== 'crawler') { const dx = o.pos.x - T.pos.x, dz = o.pos.z - T.pos.z; if (dx * dx + dz * dz < 16) n++; }
  }
  if (used >= 3 + Math.floor(n / 8)) return false;
  e.zSlot = T; e.zSlotW = 0;
  return true;
}
/* Sa place, sans pouvoir frapper (hors de portée, plus haut ou plus bas, un mur entre eux) : au bout de 2 s, il la laisse aux autres */
function zombieSlotIdle(e, dt) { if (e.zSlot && (e.zSlotW += dt) > ZMEL.slotWait) { e.zSlot = null; e.zSlotW = 0; } }
/* Où attendre son tour : sur son côté de la proie, entre 1,6 et 2,2 m (la distance et le côté vont et viennent : ils se bousculent) */
function zombieHoldPoint(e, T, out) {
  const t = MATCH.time, s = e.zSeed * 17, H = ZMEL.hold;
  const a = Math.atan2(e.pos.z - T.pos.z, e.pos.x - T.pos.x) + Math.sin(t * 0.5 + s) * 0.08;
  const r = H[0] + (H[1] - H[0]) * (0.5 + 0.5 * Math.sin(t * 0.55 + s * 1.3));
  return out.set(T.pos.x + Math.cos(a) * r, e.pos.y, T.pos.z + Math.sin(a) * r);
}
/* L'élan commence : sa sorte de coup (la prise, une fois sur quatre, sur une proie qui ne court pas), le grognement qui l'annonce */
function zombieWindUp(e, T) {
  const K = ZKIND[e.zk], dur = zombieWuDur(e);
  e.zWu = dur; e.zWuT = dur; e.zWuTgt = T; T.zWuAt = MATCH.time;
  e.zAtkT = Math.max(K.rate, dur + 0.2); // (le rythme des coups ne change pas : l'élan est pris sur l'attente entre deux)
  e.zAtkK = e.zk === 'brute' ? 'slam' : e.zk === 'runner' ? 'lunge' : e.zk === 'shambler' && !T.sprinting && Math.random() < ZMEL.grabP ? 'grab' : 'rake';
  zombieGroan(e, 'attack');
}
/* Fin de l'élan : la proie encore à portée prend le coup, sinon il frappe dans le vide */
function zombieStrike(e, T) {
  e.zAtk = 1;
  if (e.zAtkK === 'slam') { zombieSlam(e); return; }
  const dx = T.pos.x - e.pos.x, dz = T.pos.z - e.pos.z, d = hyp(dx, dz), dy = T.pos.y - e.pos.y, lunge = e.zAtkK === 'lunge';
  const R = lunge ? ZMEL.lunge + 0.2 : ZKIND[e.zk].reach + 0.25;
  // le coureur bondit vers elle (jusqu'à 2 m), qu'il la touche ou non
  if (lunge && d > 0.05) { const v = clamp(d - 0.6, 0.3, ZMEL.lunge) * ZMEL.pushDecay; e.zPx += (dx / d) * v; e.zPz += (dz / d) * v; }
  const ok = T.alive && !T.off && d < R && dy < 1.9 && dy > -1.3 && lineClear(_zmA.set(e.pos.x, e.pos.y + 1.1, e.pos.z), _zmB.set(T.pos.x, Math.min(T.pos.y + 1.0, e.pos.y + 1.6), T.pos.z));
  if (!ok) { zombieWhiff(e); return; }
  if (e.zAtkK === 'grab') { e.zAtkS = 3; e.zAtkST = ZMEL.grabT; ZMSTAT.grabs++; } else { e.zAtkS = 2; e.zAtkST = 0.35; }
  zombieHit(e, T);
}
/* Dans le vide : un souffle ; le coureur emporté par son élan s'étale */
function zombieWhiff(e) {
  ZMSTAT.whiffs++; e.zAtkS = 6; e.zAtkST = 0.35; // (6 : coup dans le vide, pour le paquet de l'hôte : l'invité entend le souffle)
  sfxZombieWhoosh(e.pos);
  if (e.zk === 'runner') { e.zDown = ZMEL.sprawl; e.zStag = Math.max(e.zStag, ZMEL.sprawl); e.zSlot = null; }
}
/* La brute abat ses poings : tout vivant à 2,2 m devant elle prend le coup et recule, la vue tremble, les objets volent */
function zombieSlam(e) {
  e.zAtkS = 4; e.zAtkST = 0.5; ZMSTAT.slams++;
  const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), cx = e.pos.x + fx * 0.6, cz = e.pos.z + fz * 0.6, R = ZMEL.slam;
  for (const p of entities) {
    if (!p.alive || p.off || p.isZombie || p.team === 2) continue;
    const dx = p.pos.x - cx, dz = p.pos.z - cz, dy = p.pos.y - e.pos.y;
    if (dx * dx + dz * dz > R * R || dy > 1.6 || dy < -1.0) continue;
    if (!lineClear(_zmA.set(e.pos.x, e.pos.y + 1.2, e.pos.z), _zmB.set(p.pos.x, p.pos.y + 1.0, p.pos.z))) continue;
    zombieHit(e, p);
  }
  // les props physiques alentour (chaises, poubelles, cartons) : poussés comme d'une explosion, vu de tous en ligne (événement 'prop')
  const seen = ZMQ.props; seen.length = 0;
  for (const c of queryBoxes(cx - R, cz - R, cx + R, cz + R)) {
    const b = c.prop; if (!b || !b.d || b.state === 0 || seen.includes(b) || c.y1 < e.pos.y - 0.2 || c.y0 > e.pos.y + 1.6) continue;
    const px = clamp(cx, c.x0, c.x1), pz = clamp(cz, c.z0, c.z1), dx = px - cx, dz = pz - cz, d = hyp(dx, dz); if (d > R) continue;
    seen.push(b);
    const P = _zmA.set(px, clamp(e.pos.y + 0.5, c.y0, c.y1), pz), dir = _zmB.set(d > 0.05 ? dx / d : fx, 0.45, d > 0.05 ? dz / d : fz).normalize();
    propShot(b, P, dir, 70, e);
    if (MATCH.online && survLocal()) netEvent({ k: 'prop', n: b.id, x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), dx: +dir.x.toFixed(2), dy: +dir.y.toFixed(2), dz: +dir.z.toFixed(2), d: 70 }, PL.ent);
  }
  sfxZombieSlam(e.pos); zombieSlamShake(e.pos);
}
function zombieSlamShake(p) { const d = p.distanceTo(camera.position); if (d < 12) PL.shake = Math.max(PL.shake, (1 - d / 12) * 1.4); }
/* Le coup a porté sur T (zombieHit) : la prise et le recul, chez la machine du vivant touché (le joueur ici, un bot chez l'hôte) */
function zombieBiteApply(T, z, g, kb, dx, dz) {
  if (g > 0 && z) { T.zGrabT = g; T.zGrabBy = z; }
  if (kb > 0) {
    const l = hyp(dx, dz) || 1; T.kbx = (dx / l) * kb; T.kbz = (dz / l) * kb;
    if (T === PL.ent) { PL.shake = Math.max(PL.shake, 1.2); PL.vpP += 1.2; }
  }
}
/* Dans ctlMove (07c-controller.js), avant le pas : la prise d'un mort (tiré vers lui, lâché s'il vacille, meurt ou s'éloigne) et le recul
   (un coup de la brute, une bourrade sur une brute), par pas de 20 cm contre les murs */
function ctlZombieTouch(ent, dt) {
  if (ent.zGrabT > 0) {
    const z = ent.zGrabBy, dx = z ? z.pos.x - ent.pos.x : 0, dz = z ? z.pos.z - ent.pos.z : 0, l = hyp(dx, dz);
    if ((ent.zGrabT -= dt) <= 0 || !z || !z.alive || z.zStag > 0 || ent.downed || l > 3) { ent.zGrabT = 0; ent.zGrabBy = null; }
    else { const v = clamp((l - 0.9) * 2, 0, 1.2) * dt; if (v > 0) { ent.pos.x += (dx / l) * v; ent.pos.z += (dz / l) * v; } }
  }
  if (ent.kbx || ent.kbz) {
    const n = Math.min(6, Math.max(1, Math.ceil((hyp(ent.kbx, ent.kbz) * dt) / 0.2)));
    for (let k = 0; k < n; k++) { ent.pos.x += (ent.kbx * dt) / n; ent.pos.z += (ent.kbz * dt) / n; collideCircle(ent.pos, ent.isPlayer ? 0.36 : 0.34, ent.crouch ? 1.2 : 1.75); }
    const f = Math.exp(-ZMEL.kbDecay * dt); ent.kbx *= f; ent.kbz *= f;
    if (hyp(ent.kbx, ent.kbz) < 0.08) { ent.kbx = 0; ent.kbz = 0; }
  }
}
/* La poussée d'un mort (bourrade, bond du coureur) s'éteint (zombieMove) */
function zombiePushDecay(e, dt) {
  const f = Math.exp(-ZMEL.pushDecay * dt); e.zPx *= f; e.zPz *= f;
  if (Math.abs(e.zPx) + Math.abs(e.zPz) < 0.05) { e.zPx = 0; e.zPz = 0; }
}

/* ---------- L'équilibre ---------- */
/* Touché (zombieHurt, dans applyDamage) : la touche entame son équilibre. La partie touchée vient de lastForce, posé juste avant par le tir
   (marqué lu : une touche suivante qui n'en pose pas compte au corps) ; ZMQ.knife : un coup de couteau */
function zombiePoiseHurt(e, dmg, head) {
  const f = e.lastForce, fresh = !!f && !f.zU; if (f) f.zU = 1;
  const legs = fresh && f.part === 'legs' && !head, blast = fresh && !!f.radial;
  e.zHitM = (ZMQ.knife ? 1 : 0) | (legs ? 2 : 0) | (blast ? 4 : 0);
  let p = dmg * (head ? ZMEL.head : legs ? ZMEL.legs : 1) * (blast ? ZMEL.blast : 1);
  if (ZMQ.knife) p += ZMEL.stab.poise;
  if (e.zWu > 0) p *= ZMEL.counter;
  zombiePoiseHit(e, p);
}
function zombiePoiseHit(e, p) {
  e.zPoiseT = 0;
  if (e.zk === 'brute' && e.zStagCd > 0) return; // (la brute : une fois toutes les 2,5 s ; entre-temps, son équilibre ne baisse pas)
  if ((e.zPoise -= p) > 0) return;
  e.zPoise = ZMEL.poise[e.zk] || 45;
  zombieStagger(e, ZMEL.stag[e.zk] || 0.6);
}
/* Il vacille : l'élan est perdu, la prise lâchée */
function zombieStagger(e, t) {
  e.zStag = Math.max(e.zStag, t); e.zWu = 0;
  if (e.zk === 'brute') e.zStagCd = ZMEL.bruteCd;
  if (e.zAtkS === 3) { e.zAtkS = 0; e.zAtkST = 0; }
}

/* ---------- La bourrade (le joueur) ---------- */
/* Portée et attente selon le poids de l'arme (sa mobilité, d.move : de 1,09, la plus légère, à 0,74) */
function survShoveW(E) {
  const d = armsW(E).def || {}, w = clamp((1.09 - (d.move || 0.95)) / 0.35, 0, 1), S = ZMEL.shove, W = ZMQ.w;
  W.range = lerp(S.range[0], S.range[1], w); W.cd = lerp(S.cd[0], S.cd[1], w);
  return W;
}
/* Les morts dans le cône (50° de part et d'autre du regard), à portée, au même étage, sans rien entre eux et le joueur */
function survShoveTargets(E, fx, fz, range, out) {
  out.length = 0;
  const eye = _zmC.set(E.pos.x, E.pos.y + 1.2, E.pos.z);
  for (const z of ZOMBIES) {
    if (!z.alive || z.off || z.zTip) continue;
    const dx = z.pos.x - E.pos.x, dz = z.pos.z - E.pos.z, d = hyp(dx, dz), dy = z.pos.y - E.pos.y;
    if (d > range || dy > (z.zClimb > 0 ? 1.7 : 1.3) || dy < -1.0) continue;
    if (d > 0.3 && (dx * fx + dz * fz) / d < ZMEL.shove.cone) continue;
    // (la poitrine, ou le bas du corps : celle d'un mort qui enjambe une fenêtre passe au-dessus du linteau)
    if (!lineClear(eye, _zmS.set(z.pos.x, z.pos.y + (ZKIND[z.zk].low ? 0.4 : 1.1), z.pos.z)) && !lineClear(eye, _zmS.set(z.pos.x, z.pos.y + 0.45, z.pos.z))) continue;
    out.push(z); if (out.length >= 6) break;
  }
  return out;
}
/* Le coup de crosse. En ligne, l'invité l'annonce à l'hôte ('zv'), qui pousse les morts ; la brute le repousse tout de suite chez lui */
function survShove() {
  const E = PL.ent;
  if (!survOn() || !E.alive || E.downed || PL.shoveCd > 0 || PL.knifeT > 0 || PL.nadeState || KS.mode || playHold()) return false;
  const W = survShoveW(E), fx = -Math.sin(PL.yaw), fz = -Math.cos(PL.yaw), L = survShoveTargets(E, fx, fz, W.range, ZMQ.list);
  PL.shoveCd = W.cd; PL.shoveT = ZMEL.shove.dur; PL.actT = MATCH.time; ZMSTAT.shoves++;
  // le geste : l'arme part en avant, la vue suit
  VM.rec.vz -= 4.5; VM.rec.z -= 0.05; VM.rec.vrz += 2.5; VM.rec.vry -= 1.2; VM.rec.vy += 0.5; PL.vpP -= 0.55; PL.vlunge = (PL.vlunge || 0) + 0.9; PL.fovK = (PL.fovK || 0) + 2;
  sfxShove(L.length > 0);
  let brute = false;
  if (survLocal()) for (const z of L) { zombieShoved(z, E, fx, fz); if (z.zk === 'brute') brute = true; }
  else if (L.length) {
    netEvent({ k: 'zv', z: L.map((z) => ZOMBIES.indexOf(z)), x: +fx.toFixed(2), zz: +fz.toFixed(2) });
    for (const z of L) { z.zFlinch = 1; if (z.zk === 'brute') brute = true; }
  }
  if (brute) { E.kbx = -fx * ZMEL.shove.kb; E.kbz = -fz * ZMEL.shove.kb; PL.vpP += 0.8; }
  return true;
}
function survShoveTick(dt) { if (PL.shoveT > 0) PL.shoveT -= dt; if (PL.shoveCd > 0) PL.shoveCd -= dt; }
/* Appui sur le bouton couteau en survie (knifeButton, 08-player.js) : le couteau sur un mort qui vacille ou de dos, la bourrade s'il y a un
   mort à portée ; vrai si un geste est parti (sinon il partira au relâchement, ou le couteau sortira si le bouton reste tenu) */
function survMeleePress() {
  if (survStabTarget()) { knife(); return true; }
  const E = PL.ent, W = survShoveW(E);
  if (survShoveTargets(E, -Math.sin(PL.yaw), -Math.cos(PL.yaw), W.range, ZMQ.list).length) return survShove();
  return false;
}
function survStabTarget() { const T = knifePick(); return T && T.isZombie && (T.zStag > 0 || T.zDown > 0 || zombieFromBehind(T, PL.ent)) ? T : null; }
/* Le pousseur est-il dans le dos du mort (à plus de 110° de son regard) */
function zombieFromBehind(z, by) {
  const fx = -Math.sin(z.yaw), fz = -Math.cos(z.yaw), dx = by.pos.x - z.pos.x, dz = by.pos.z - z.pos.z, l = hyp(dx, dz) || 1;
  return (dx * fx + dz * fz) / l < -0.34;
}
/* Le coup de couteau du joueur sur un mort (08-player.js) */
function knifeStabZombie(T, e) {
  const dmg = T.zStag > 0 || T.zDown > 0 || zombieFromBehind(T, e) ? ZMEL.stab.back : ZMEL.stab.front;
  ZMQ.knife = 1; applyDamage(T, dmg, e, _t('Couteau'), false, camFwd(new V3())); ZMQ.knife = 0;
}
/* Un mort poussé (chez l'hôte) : il vacille et recule ; le rampant se retrouve sur le dos ; la brute n'encaisse que 30 % ; celui qui enjambe
   une fenêtre repart d'où il venait */
function zombieShoved(z, by, fx, fz) {
  if (!z.alive || z.off || z.zTip) return;
  const S = ZMEL.shove;
  let dx = z.pos.x - by.pos.x, dz = z.pos.z - by.pos.z; const l = hyp(dx, dz) || 1;
  dx = (dx / l) * 0.5 + fx * 0.5; dz = (dz / l) * 0.5 + fz * 0.5; const m = hyp(dx, dz) || 1; dx /= m; dz /= m;
  z.zShover = by; z.zShoveAt = MATCH.time; z.zFlinch = 1;
  if (Math.random() < 0.5) zombieGroan(z, 'hurt');
  if (z.zClimb > 0) {
    z.zStag = Math.max(z.zStag, S.climbStag); z.zWu = 0;
    // (son pas mène déjà loin du pousseur, renvoyé par une bourrade d'avant : il continue. Repris vers son point de départ, il revenait vers le
    // pousseur, et la seconde bourrade d'un équipier le faisait entrer)
    if (hyp(z.zClimbB.x - by.pos.x, z.zClimbB.z - by.pos.z) > hyp(z.zClimbA.x - by.pos.x, z.zClimbA.z - by.pos.z)) return;
    const B = _zmA.copy(z.zClimbA), A = _zmB.copy(z.pos), yaw = z.yaw;
    zombieClimbStart(z, A, B, 0.25, 0.45); z.yaw = yaw;
    return;
  }
  // (repoussé loin de la barricade qu'il frappait, il y retourne : resté en brèche, il la frappait encore de 2 m)
  if (z.zs === 'breach') z.zs = 'toObs';
  if (z.zk === 'brute') { z.zPx += dx * ZMEL.push * S.brute; z.zPz += dz * ZMEL.push * S.brute; zombiePoiseHit(z, S.poise * S.brute); return; }
  z.zWu = 0; z.zPoise = ZMEL.poise[z.zk] || 45; z.zPoiseT = 0; z.zSlot = null;
  if (z.zAtkS === 3) { z.zAtkS = 0; z.zAtkST = 0; }
  z.zPx = dx * ZMEL.push; z.zPz = dz * ZMEL.push;
  if (z.zk === 'crawler') { z.zDown = ZMEL.flip; z.zStag = Math.max(z.zStag, ZMEL.flip); } else z.zStag = Math.max(z.zStag, S.stag);
}
/* La bourrade d'un invité, chez l'hôte : chaque mort à 2,6 m au plus de sa place publiée, l'attente la plus courte respectée */
function survShoveIn(e, ev) {
  const now = MATCH.time;
  if (!e || !e.alive || e.downed) return;
  if (e.zvT !== undefined && now - e.zvT < ZMEL.shove.cd[0] * 0.8 && now >= e.zvT) { ZMSTAT.zvCd++; return; }
  let fx = clamp(+ev.x || 0, -1, 1), fz = clamp(+ev.zz || 0, -1, 1); const l = hyp(fx, fz);
  if (l < 0.1) { fx = -Math.sin(e.yaw); fz = -Math.cos(e.yaw); } else { fx /= l; fz /= l; }
  let n = 0;
  for (const i of Array.isArray(ev.z) ? ev.z.slice(0, 6) : []) {
    // (un mort nommé deux fois dans la même bourrade n'est poussé qu'une fois : la poussée de la brute s'additionne)
    const z = ZOMBIES[i | 0]; if (!z || !z.alive || z.off || (z.zShover === e && z.zShoveAt === now)) continue;
    if (hyp(z.pos.x - e.pos.x, z.pos.z - e.pos.z) > ZMEL.netReach || Math.abs(z.pos.y - e.pos.y) > 1.6) { ZMSTAT.zvFar++; continue; }
    zombieShoved(z, e, fx, fz); n++;
  }
  if (n) { e.zvT = now; ZMSTAT.zvOk += n; }
}

/* ---------- La bascule ---------- */
/* Poussé : contre un garde-corps ou un rebord plus bas que 1,2 m, avec plus de 2,5 m de vide derrière, il passe par-dessus ; contre la
   margelle d'un puits (surv.pits : [x, z, rayon, hauteur de la margelle]), il y tombe. Jamais sur un escalier ni à son sommet (une rampe à
   moins de 0,8 m, à sa hauteur), ni vers un escalier (le point de chute sur une rampe). Jamais la brute : la bourrade la pousse à peine et
   c'est le joueur qui recule (elle basculait comme un autre, 460 points de vie emportés d'un coup de crosse) */
function zombieTipCheck(e) {
  const pv = hyp(e.zPx, e.zPz); if (pv < 0.6 || e.zClimb > 0 || e.zTip || e.zk === 'brute') return false;
  const ux = e.zPx / pv, uz = e.zPz / pv, x = e.pos.x, y = e.pos.y, z = e.pos.z;
  if (zombieNearRamp(x, z, y, ZMEL.tip.ramp)) return false;
  const pits = survDef().pits;
  if (pits) for (const P of pits) {
    const dx = P[0] - x, dz = P[1] - z, d = hyp(dx, dz);
    if (d > 0.05 && d < P[2] + ZOMBIE.r + 0.45 && (dx * ux + dz * uz) / d > 0.4 && Math.abs(y) < 0.6) { zombieTipStart(e, 2, P[0], P[3] || 0.85, P[1], 0.7); return true; }
  }
  const L = ZOMBIE.r + 0.45, x1 = x + ux * L, z1 = z + uz * L;
  let rail = null, t0 = 1e9, t1 = 0;
  for (const c of queryBoxes(Math.min(x, x1) - 0.05, Math.min(z, z1) - 0.05, Math.max(x, x1) + 0.05, Math.max(z, z1) + 0.05)) {
    if (c.ray || c.inv || c.prop || c.y1 <= y + 0.3 || c.y1 > y + ZMEL.tip.rail || c.y0 > y + 0.5) continue;
    const t = zombieRayBox(x, z, ux, uz, L, c); if (t < 0 || t >= t0) continue;
    rail = c; t0 = t; t1 = ZMQ.t1;
  }
  if (!rail) return false;
  const top = rail.y1, lx = x + ux * (t1 + 0.45), lz = z + uz * (t1 + 0.45);
  if (zombieSegSolid(x, z, lx, lz, top + 0.05, y + 1.8)) return false; // (au-dessus du garde-corps, la place pour un corps)
  if (zombieRampAt(lx, lz)) return false;
  if (y - groundHeight(lx, lz, top + 0.2, 0.25, true) < ZMEL.tip.drop) return false;
  zombieTipStart(e, 1, lx, top + 0.15, lz, (top - y) * 0.75 + 0.05);
  return true;
}
/* Entrée du segment (x, z) + t (ux, uz), t de 0 à L, dans la boîte c (plan) : t, ou -1 ; la sortie dans ZMQ.t1 */
function zombieRayBox(x, z, ux, uz, L, c) {
  let a = 0, b = L;
  for (let k = 0; k < 2; k++) {
    const o = k ? z : x, d = k ? uz : ux, lo = k ? c.z0 : c.x0, hi = k ? c.z1 : c.x1;
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
    const u = (lo - o) / d, v = (hi - o) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v));
  }
  if (a > b) return -1;
  ZMQ.t1 = b; return a;
}
/* Quelque chose de solide coupe-t-il le segment entre y0 et y1 (les garde-corps invisibles, les boîtes des seules balles et les props ne comptent pas) */
function zombieSegSolid(ax, az, bx, bz, y0, y1) {
  const dx = bx - ax, dz = bz - az, l = hyp(dx, dz) || 1;
  for (const c of queryBoxes(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))) {
    if (c.ray || c.inv || c.prop || c.y1 <= y0 || c.y0 >= y1) continue;
    if (zombieRayBox(ax, az, dx / l, dz / l, l, c) >= 0) return true;
  }
  return false;
}
function zombieNearRamp(x, z, y, m) {
  for (const rp of RAMPS) {
    if (x < rp.x0 - m || x > rp.x1 + m || z < rp.z0 - m || z > rp.z1 + m) continue;
    if (Math.max(rp.h0, rp.h1) < y - 0.6 || Math.min(rp.h0, rp.h1) > y + 0.6) continue;
    return true;
  }
  return false;
}
function zombieRampAt(x, z) { for (const rp of RAMPS) if (x >= rp.x0 && x <= rp.x1 && z >= rp.z0 && z <= rp.z1) return true; return false; }
function zombiePitAt(x, z, m) { const pits = survDef().pits; if (pits) for (const P of pits) if (hyp(x - P[0], z - P[1]) < P[2] + m) return P; return null; }
/* La bascule commence : de dos au vide, il passe par-dessus (h : la hauteur à franchir) jusqu'en (bx, by, bz) */
function zombieTipStart(e, k, bx, by, bz, h) {
  e.zTip = k; e.zTipT = 0; e.zTipH = h; e.zTipA.copy(e.pos); e.zTipB.set(bx, by, bz); e.zTipBy = e.zShover;
  e.zWu = 0; e.zSlot = null; e.zPx = 0; e.zPz = 0; e.vel.set(0, 0, 0); e.zAtkS = 0; e.zAtkST = 0;
  e.yaw = Math.atan2(bx - e.pos.x, bz - e.pos.z);
  zombieGroan(e, 'die'); ZMSTAT.tips++;
}
function zombieTipStep(e, dt) {
  const A = e.zTipA, B = e.zTipB, D = ZMEL.tip.dur;
  e.zTipT += dt;
  if (e.zTipT <= D) {
    const k = smoothstep(0, 1, e.zTipT / D);
    e.pos.x = lerp(A.x, B.x, k); e.pos.z = lerp(A.z, B.z, k); e.pos.y = lerp(A.y, B.y, k) + Math.sin(k * Math.PI) * e.zTipH;
    return;
  }
  // le puits : il s'enfonce dans le conduit avant de disparaître
  if (e.zTip === 2) { e.pos.x = B.x; e.pos.z = B.z; e.pos.y -= dt * 5; if (e.pos.y > B.y - 1.8) return; }
  zombieFallKill(e);
}
/* Mort par chute, créditée au pousseur ; par-dessus un garde-corps, le ragdoll tombe ; dans le puits, le corps n'en ressort pas */
function zombieFallKill(e) {
  const by = e.zTipBy || e, pit = e.zTip === 2, A = e.zTipA, B = e.zTipB;
  const dir = new V3(B.x - A.x, 0, B.z - A.z); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
  e.lastForce = { dir: dir.clone(), mag: pit ? 0.3 : 1.6, lift: 0.2, part: 'body' };
  applyDamage(e, e.health + 999, by, NET_WSPECIAL.fall, false, dir, null);
  const dead = !e.alive; e.zTip = 0;
  // (le corps du puits est caché comme un corps tombé dans le vide, puis rangé dans un instant. Rangé tout de suite, une apparition pouvait le
  // reprendre avant que le paquet de l'hôte ait dit sa mort : l'invité qui l'avait poussé n'avait ni la mort ni ses points)
  if (dead && pit) { e.voidDead = true; e.model.root.visible = false; e.respawnT = Math.min(e.respawnT, 0.6); }
}
/* Mort (zombieDie) : sa cause pour le paquet de l'hôte (a[9]), sa place et sa prise rendues ; la chute vaut 50 points de plus au pousseur */
function zombieMeleeDie(e, a, head) {
  // (la chute : la bascule l'a tué, ou son pousseur l'a achevé en chemin ; abattu par un autre pendant qu'il bascule, c'est sa touche qui compte)
  e.zCause = e.zTip && (a === e.zTipBy || a === e) ? 2 : e.zHitM & 1 ? 4 : e.zHitM & 4 ? 3 : head ? 1 : 0;
  e.zWu = 0; e.zSlot = null; e.zAtkS = 0; e.zAtkST = 0; e.zDown = 0; e.zPx = 0; e.zPz = 0;
  if (e.zCause === 2 && a === PL.ent) survPoints(ZMEL.tip.pts, _t('Chute'));
}

/* ---------- Réseau (09ia-survie.js) ---------- */
const zombieNetAtk = (z) => (z.zAtkS === 6 ? 6 : z.zTip || z.zDown > 0 ? 5 : z.zWu > 0 ? 1 : z.zAtkS || (z.zAtk > 0.45 ? 2 : 0));
// bits 2 à 4 : dormeur (zSleep), élite (zElite), en feu (zBurn, secondes) ; chez l'invité, zombieNetIn les remet dans ces mêmes champs
const zombieNetFlags = (z) => (z.zStag > 0 ? 1 : 0) | (z.zWu > 0 ? 2 : 0) | (z.zSleep ? 4 : 0) | (z.zElite ? 8 : 0) | (z.zBurn > 0 ? 16 : 0);
const zombieNetWu = (z) => (z.zWu > 0 && z.zWuT > 0 ? Math.round((1 - z.zWu / z.zWuT) * 10) : 0);
/* Chez l'invité, un mort du paquet : l'état de son coup, ses drapeaux, l'avancée de son élan ; le coup qui part, le souffle d'un coup dans le
   vide, le coup de la brute (son, secousse) */
function zombieNetIn(z, a) {
  const N = z.zNet, as = a[7] | 0, fl = a[11] | 0, wu = clamp(a[12] | 0, 0, 10), ps = N.as | 0, pf = N.fl | 0;
  if (as !== ps && (as === 2 || as === 3 || as === 4 || as === 6)) N.atk = 1;
  if (as === 4 && ps !== 4) { sfxZombieSlam(z.pos); zombieSlamShake(z.pos); }
  if (fl & 2 && !(pf & 2)) zombieGroan(z, 'attack');
  if (as === 6 && ps !== 6) sfxZombieWhoosh(z.pos);
  N.as = as; N.fl = fl; N.wu = wu;
  z.zWuT = zombieWuDur(z); z.zWu = fl & 2 ? Math.max(0.02, (1 - wu / 10) * z.zWuT) : 0;
  z.zStag = fl & 1 ? 0.25 : 0; z.zDown = as === 5 ? 0.25 : 0; z.zAtkS = as === 3 ? 3 : 0;
  z.zSleep = fl & 4 ? 1 : 0; z.zElite = fl & 8 ? 1 : 0; z.zBurn = fl & 16 ? 0.25 : 0;
  // (la prise a une fin : cet invité devenu l'hôte la reprend sans elle, et le mort tenait sa proie sans plus jamais frapper)
  z.zAtkST = z.zAtkS ? 0.3 : 0;
}
/* Entre deux paquets, l'élan avance (zombieRemote) */
function zombieNetTick(e, dt) { if (e.zWu > 0) e.zWu = Math.max(0.02, e.zWu - dt); }
/* Chez l'invité, un mort tombé : sa cause ; la chute vaut 50 points de plus à son pousseur ; par-dessus un garde-corps il tombe sans être
   projeté, dans le puits il disparaît */
function zombieNetDeath(z, a) {
  const c = a[9] | 0; z.zCause = c;
  if (c !== 2) return;
  if (a[8] && a[8] === NET.me) survPoints(ZMEL.tip.pts, _t('Chute'));
  if (z.lastForce) { z.lastForce.dir.negate(); z.lastForce.mag = 1.5; z.lastForce.lift = 0.3; }
  if (zombiePitAt(z.pos.x, z.pos.z, 0.5)) zombieStow(z);
}
/* La touche d'un invité ('zh') : couteau (1), jambes (2), explosion (4), lanterne de l'élite (8, 09ib-survie-elite.js) */
function zombieHitBits(z) {
  const f = z.lastForce, fresh = !!f && !f.zU; if (f) f.zU = 1;
  return (ZMQ.knife ? 1 : 0) | (fresh && f.part === 'legs' ? 2 : 0) | (fresh && f.radial ? 4 : 0) | (fresh && f.part === 'lantern' ? 8 : 0);
}
/* Chez l'hôte : la touche d'un invité, avec ce qu'elle était (pour l'équilibre et la cause de la mort) */
function zombieHitIn(e, ev) {
  const z = ZOMBIES[ev.z | 0]; if (!z || !z.alive) return;
  const m = ev.m | 0, dir = new V3(+ev.x || 0, +ev.y || 0, +ev.zz || 0);
  z.lastForce = { dir: dir.lengthSq() > 1e-4 ? dir.clone().normalize() : new V3(0, 0, -1), mag: m & 4 ? 6 : 3, lift: m & 4 ? 4 : 1, part: ev.h ? 'head' : m & 2 ? 'legs' : m & 8 ? 'lantern' : 'body', radial: !!(m & 4) };
  ZMQ.knife = m & 1;
  applyDamage(z, clamp(+ev.d || 0, 0, 400), e, 'net', !!ev.h, dir, null);
  ZMQ.knife = 0;
}
/* Chez l'invité : le coup d'un mort de l'hôte ('zb'), avec la prise et le recul */
function zombieBiteIn(ev) {
  const z = ZOMBIES[ev.z | 0] || PL.ent, d = clamp(+ev.d || 0, 0, 80), x = +ev.x || 0, zz = +ev.zz || 0;
  if (d > 0) applyDamage(PL.ent, d, z, 'Zombie', false, new V3(x, 0.2, zz), z.pos.clone());
  if (PL.ent.alive) zombieBiteApply(PL.ent, z === PL.ent ? null : z, clamp(+ev.g || 0, 0, 3), clamp(+ev.kb || 0, 0, 12), x, zz);
}

/* ---------- Le corps (zombiePose) ---------- */
/* Le coureur étalé prend la posture basse du rampant */
const zombieLow = (e, K) => !!K.low || (e.zDown > 0 && e.zk === 'runner');
/* Le buste : rejeté en arrière pendant l'élan (le coureur se ramasse), à la renverse en basculant, sur le dos (rampant), face au sol (coureur) */
function zombieLeanAdd(e) {
  // (6.4.0) le dormeur se tient droit (07gb-dormeurs.js)
  if (e.zSleep) return zombieSleepLean(e);
  if (e.zTip || (e.zDown > 0 && e.zk !== 'runner' && e.zk !== 'crawler')) return -0.85;
  if (e.zDown > 0) return e.zk === 'crawler' ? -2.7 : 0.85;
  if (e.zWu > 0) { const s = e.zWuT > 0 ? smoothstep(0, 1, 1 - e.zWu / e.zWuT) : 0; return (e.zk === 'runner' ? 0.3 : e.zk === 'crawler' ? -0.35 : -0.22) * s; }
  return 0;
}
/* Les mains (cible de l'épaule sh, côté sx) : levées et ramenées pendant l'élan (au-dessus de la tête chez la brute), tendues et serrées dans
   la prise, qui battent l'air à la renverse */
function zombieArmPose(e, sh, sx, t, out) {
  if (e.zTip || (e.zDown > 0 && e.zk !== 'runner')) { out.set(sh.x + sx * 0.25, sh.y + 0.3 + Math.sin(t * 13 + sx) * 0.12, sh.z + 0.1); return; }
  if (e.zDown > 0) return;
  if (e.zWu > 0) {
    const s = smoothstep(0, 1, e.zWuT > 0 ? 1 - e.zWu / e.zWuT : 0);
    if (e.zk === 'brute') out.set(sh.x + sx * 0.12, sh.y + 0.25 + s * 0.45, sh.z + 0.05 - s * 0.1);
    else if (e.zk === 'runner') out.set(sh.x + sx * 0.22, sh.y - 0.1 + s * 0.1, sh.z + 0.15 * s);
    else if (e.zk === 'crawler') out.set(sh.x + sx * 0.1, 0.25 + s * 0.3, sh.z - 0.35);
    else out.set(sh.x + sx * (0.1 + 0.08 * s), sh.y + s * 0.35, sh.z - 0.2 + s * 0.12);
    return;
  }
  if (e.zAtkS === 3) out.set(sh.x + sx * 0.06, sh.y - 0.1, sh.z - 0.55);
}
/* Les pieds (cible de la hanche hip) : le rampant sur le dos et le mort qui bascule ruent en l'air */
function zombieLegPose(e, hip, sx, t, out) {
  if (e.zTip || (e.zDown > 0 && e.zk === 'crawler')) out.set(hip.x + sx * 0.2, Math.max(0.1, hip.y - 0.35) + Math.sin(t * 11 + sx * 2) * 0.15, hip.z - 0.45);
}

/* ---------- Sons (synthèse) ---------- */
function sfxZombieWhoosh(p) {
  if (!AU.ready || !p) return;
  const d = p.distanceTo(camera.position); if (d > 25 || !auAfford(2, d)) return;
  const t = AU.ctx.currentTime, o = auOut(_zmS.set(p.x, p.y + 1.2, p.z), 0.12, 0.7, 1, 3);
  nz(o, t, 0.26, 'bandpass', 500, 2200, 1.4, 0.2, 0.05);
}
function sfxZombieSlam(p) {
  if (!AU.ready || !p) return;
  const d = p.distanceTo(camera.position); if (d > 40 || !auAfford(3, d)) return;
  const t = AU.ctx.currentTime, o = auOut(_zmS.set(p.x, p.y + 0.2, p.z), 0.3, 1.3, 1, 5);
  tn(o, t, 0.4, 95, 32, 'sine', 0.55, 0.003); nz(o, t, 0.35, 'lowpass', 700, 120, 1, 0.4, 0.002); nz(o, t + 0.03, 0.5, 'bandpass', 300, 160, 0.8, 0.12, 0.02);
}
/* La bourrade : le geste, et la crosse sur un corps */
function sfxShove(hit) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime, o = auOut(_zmS.copy(camera.position), 0.05, 0.8, 1, 2);
  nz(o, t, 0.16, 'bandpass', 900, 2600, 1.2, 0.07, 0.03);
  if (hit) { nz(o, t + 0.07, 0.12, 'lowpass', 1100, 300, 1, 0.3, 0.002); tn(o, t + 0.07, 0.12, 150, 75, 'sine', 0.28, 0.002); }
}
