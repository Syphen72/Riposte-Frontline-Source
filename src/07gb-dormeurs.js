/* ==========================================================================
   LES DORMEURS (Breachline 6.4, survie : 07g-zombies.js, les cartes de la nuit : 09ib-survie-cartes.js) : un mort posé là qui ne fait rien
   tant qu'on ne le réveille pas. Attaché à une croix des champs de Holloway (FRM.scare, bras en croix) ou debout parmi les mannequins des
   vitrines de Halcyon (bras le long du corps, le buste droit).
   L'hôte (ou le solo) l'endort juste après zombieSpawn (zombieSleep) ; zombieTick le laisse alors à zombieSleepTick, qui ne fait que le
   tenir en place et guetter ce qui le réveille :
     - un survivant (joueur ou compagnon) à moins de 4,5 m ;
     - un joueur qui le regarde (à 10° de son regard, la vue dégagée) à moins de 9 m, 1,5 s durant (le compte retombe deux fois plus vite
       quand le regard s'en va) ;
     - un bruit à moins de 12 m (soundEvents : un tir, une explosion, une caisse qui tombe, une course dans le maïs ; un leurre qui sonne :
       la cloche, la sono, une alarme), venu après qu'il s'est endormi ;
     - un coup (zombieHurt), une bourrade (zShoveAt) ;
     - le courant qui revient (survObjDone, 09ia-survie.js), le dernier mort éveillé de la vague qui tombe (09ib-survie-cartes.js, annoncé
       à tous) : zombieWakeAll.
   Réveillé : il tressaille 0,6 s (il vacille, zStag, et ne peut pas armer de coup avant : zAtkT), prend pour proie le vivant le plus proche
   s'il est à moins de 20 m (où qu'il soit quand c'est le dernier éveillé qui tombe : la vague doit finir), et redevient un mort comme les
   autres. Chez chacun (l'invité aussi, par le bit 2 de a[11]), le réveil se voit et s'entend : un sursaut, un hoquet rauque, la corde et le
   bois qui craquent pour celui de la croix (zombieSleepFxTick).
   Endormi, il se trahit à qui tend l'oreille : de loin en loin, à moins de 14 m, la corde de sa croix grince, ou il exhale un râle parmi les
   mannequins (sfxSleepTell). Ni les compagnons, ni la tourelle, ni le chien, ni l'aide à la visée ne le prennent pour cible : c'est aux joueurs
   de décider s'ils le réveillent.
   Réseau : rien de neuf ; l'état est le bit 2 des drapeaux du mort (zombieNetFlags, 07ga-corps-a-corps.js).
   ========================================================================== */
// post : sa place devant le poteau de sa croix (m) ; arm : ses mains sur la traverse ([x, hauteur], dans le repère du corps) ; tell : un signe
// toutes les tell[0] à tell[1] s, d'un dormeur à moins de tellR m
const ZSLEEP = { near: 4.5, look: 9, lookCos: Math.cos((10 * Math.PI) / 180), lookT: 1.5, hear: 12, hearAge: 0.5, twitch: 0.6, aim: 20, n: 0, why: '', post: 0.2, arm: [0.56, 1.6], tell: [2.5, 5.5], tellR: 14, tellT: 3 };
const _zsA = new V3(), _zsB = new V3();

/* L'endormir (chez l'hôte, juste après zombieSpawn) ; post : attaché à une croix */
function zombieSleep(e, post) {
  e.zSleep = 1; e.zSlPost = post ? 1 : 0; e.zLook = 0; e.zSleepAt = MATCH.time; e.zWoke = ''; e.zWokeAt = -1;
  e.vel.set(0, 0, 0); e.zTgt = null; e.zHeard = null; e.zs = 'wander'; e.zWu = 0; e.zAtk = 0;
  zombiePose(e, 0); layoutSoldier(e.model, true);
}
/* zombieTick, chez l'hôte : vrai tant qu'il dort (l'image est prise) ; réveillé, il repart dans la même image */
function zombieSleepTick(e, dt, now) {
  // (un hôte qui en remplace un autre reprend des dormeurs qu'il n'a pas endormis : leur sommeil commence ici, sans regard compté)
  if (e.zSleepAt === undefined || e.zSleepAt < e.spawnAt) e.zSleepAt = MATCH.time;
  if (!(e.zLook >= 0)) e.zLook = 0;
  const why = zombieSleepWhy(e, dt, now);
  if (why) { zombieWake(e, why); return false; }
  e.vel.set(0, 0, 0); e.zTgt = null; e.zWu = 0;
  zombieAnimate(e, dt);
  return true;
}
/* Ce qui le réveille cette image ('' : rien) */
function zombieSleepWhy(e, dt, now) {
  if (e.zShoveAt > e.zSleepAt) return 'hit';
  // un survivant tout près (les compagnons aussi)
  let dmin = 1e9;
  for (const p of entities) { if (!p.alive || p.isZombie || p.off || p.team === 2) continue; const d = p.pos.distanceTo(e.pos); if (d < dmin) dmin = d; }
  e.zFar = dmin > ZOMBIE.far;
  if (dmin < ZSLEEP.near) return 'near';
  // regardé
  if (dmin < ZSLEEP.look + 1 && zombieLookedAt(e)) { if ((e.zLook += dt) >= ZSLEEP.lookT) return 'look'; }
  else if (e.zLook > 0) e.zLook = Math.max(0, e.zLook - dt * 2);
  return zombieSleepHeard(e, now) ? 'sound' : '';
}
/* Un joueur le regarde-t-il (à moins de 9 m, à 10° de son regard, rien entre eux) */
function zombieLookedAt(e) {
  const c = _zsA.set(e.pos.x, e.pos.y + 1.3, e.pos.z);
  for (const p of entities) {
    if (!(p.isPlayer || p.isRemote) || p.off || !p.alive || p.downed) continue;
    const me = p === PL.ent, yaw = me ? PL.yaw : p.yaw || 0, pit = me ? PL.pitch : p.pitch || 0;
    const ey = p.pos.y + (me ? PL.eyeH : 1.55), dx = c.x - p.pos.x, dy = c.y - ey, dz = c.z - p.pos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > ZSLEEP.look || d < 0.05) continue;
    const cp = Math.cos(pit);
    if ((-Math.sin(yaw) * cp * dx + Math.sin(pit) * dy - Math.cos(yaw) * cp * dz) / d < ZSLEEP.lookCos) continue;
    const eye = _zsB.set(p.pos.x, ey, p.pos.z);
    if (lineClear(eye, c) && !cornBlocks(eye, c)) return true;
  }
  return false;
}
/* Un bruit récent (0,5 s) des vivants à moins de 12 m, venu après qu'il s'est endormi (les seize derniers) ; un leurre qui sonne à moins de
   12 m (la cloche, la sono, une alarme : ils ne passent pas par soundEvents, 09ib-survie-leurres.js) */
function zombieSleepHeard(e, now) {
  const r2 = ZSLEEP.hear * ZSLEEP.hear;
  for (let i = soundEvents.length - 1, k = 0; i >= 0 && k < 16; i--, k++) {
    const s = soundEvents[i]; if (s.team === 2 || s.t < e.zSleepAt || now - s.t > ZSLEEP.hearAge) continue;
    if (s.pos.distanceToSquared(e.pos) < r2) return true;
  }
  for (const L of LURE.list) {
    if (now >= L.until || L.t0 < e.zSleepAt - 0.05) continue;
    const dx = L.x - e.pos.x, dy = L.y - e.pos.y, dz = L.z - e.pos.z;
    if (dx * dx + dy * dy + dz * dz < r2) return true;
  }
  return false;
}
/* Le réveil (chez l'hôte) : le tressaillement, pas de coup avant 0,6 s, une proie s'il y en a une à moins de 20 m. Vrai s'il dormait */
function zombieWake(e, why) {
  if (!e.zSleep || !e.alive || e.off || !survLocal()) return false;
  // (une image de plus : zombieTick décompte déjà cette image-ci)
  const t = ZSLEEP.twitch + 1 / 30;
  e.zSleep = 0; e.zLook = 0; e.zWoke = why; e.zWokeAt = MATCH.time;
  e.zStag = Math.max(e.zStag, t); e.zAtkT = Math.max(e.zAtkT, t); e.zWu = 0; e.zFlinch = 1;
  e.zProg.copy(e.pos); e.zProgT = 0; e.zRepT = 0; e.zSenseT = 0;
  const near = zombieNearest(e);
  if (near && (near.d < ZSLEEP.aim || why === 'last')) { e.zTgt = near.e; e.zLostT = MATCH.time; e.zs = 'hunt'; }
  ZSLEEP.n++; ZSLEEP.why = why;
  return true;
}
/* Tous les dormeurs se réveillent (le courant revient, le dernier éveillé tombe) : leur nombre */
function zombieWakeAll(why) { let n = 0; for (const z of ZOMBIES) if (z.alive && !z.off && z.zSleep && zombieWake(z, why)) n++; return n; }
/* Chez chacun, à chaque image : un dormeur qui se réveille sursaute et s'entend (chez l'invité, le bit 2 qui tombe) ; de loin en loin, un
   dormeur proche se trahit (sfxSleepTell) */
function zombieSleepFxTick(dt) {
  let tell = null, td = ZSLEEP.tellR;
  const due = (ZSLEEP.tellT -= dt || 0) <= 0;
  for (const z of ZOMBIES) {
    const s = z.alive && !z.off && z.zSleep ? 1 : 0;
    if (z.zSlW && !s && z.alive && !z.off) { z.zFlinch = 1; sfxZombieWake(z.pos, zombieSleepPost(z)); }
    z.zSlW = s;
    if (s && due) { const d = z.pos.distanceTo(camera.position); if (d < td) { td = d; tell = z; } }
  }
  if (due) { ZSLEEP.tellT = rand(ZSLEEP.tell[0], ZSLEEP.tell[1]); if (tell) sfxSleepTell(tell.pos, zombieSleepPost(tell)); }
}

/* ---------- Le corps (zombiePose : zombieLeanAdd, les bras) ---------- */
/* Attaché à une croix : un poteau des champs de la ferme juste derrière lui (chez l'invité aussi, d'après sa place) */
function zombieSleepPost(e) {
  if (CURMAP.id !== 'ferme' || !FRM.scare) return false;
  for (const s of FRM.scare) if (hyp(s[0] - e.pos.x, s[1] - e.pos.z) < 0.9) return true;
  return false;
}
/* Le buste : droit, un peu affaissé sur la croix ; raide parmi les mannequins */
function zombieSleepLean(e) { e.zSlPost = zombieSleepPost(e) ? 1 : 0; return (e.zSlPost ? 0.12 : 0.08) - ZKIND[e.zk].lean; }
/* Les mains (cible de l'épaule sh, côté sx, dans le repère du corps : y depuis ses pieds, z vers l'arrière) : liées aux tours de corde de la
   traverse, juste derrière lui (il a les pieds au pied de la croix) ; le long du corps parmi les mannequins */
function zombieSleepArm(e, sh, sx, t, out) {
  if (e.zSlPost) out.set(sx * ZSLEEP.arm[0], ZSLEEP.arm[1], ZSLEEP.post);
  else out.set(sh.x + sx * 0.13, sh.y - 0.54, sh.z + 0.03);
}
/* Le réveil : un hoquet, une inspiration rauque qui monte ; la corde et le bois qui craquent sur la croix (synthèse) */
function sfxZombieWake(p, post) {
  if (!AU.ready || !p) return;
  const d = p.distanceTo(camera.position); if (d > 35 || !auAfford(3, d)) return;
  const t = AU.ctx.currentTime, o = auOut(_zsA.set(p.x, p.y + 1.5, p.z), 0.25, 1.1, 1, 3);
  nz(o, t, 0.12, 'bandpass', 1400, 700, 3, 0.25, 0.002);
  nz(o, t + 0.08, 0.55, 'bandpass', 500, 1700, 2.5, 0.2, 0.06);
  tn(o, t + 0.1, 0.6, 85, 150, 'sawtooth', 0.09, 0.05);
  if (post) { nz(o, t, 0.22, 'bandpass', 900, 380, 5, 0.3, 0.002); tn(o, t, 0.28, 210, 120, 'square', 0.05, 0.002); }
}
/* Un dormeur qui se trahit, tout bas : la corde de sa croix qui grince sous le poids ; parmi les mannequins, un râle lent qui s'échappe */
function sfxSleepTell(p, post) {
  if (!AU.ready || !p) return;
  const d = p.distanceTo(camera.position); if (d > ZSLEEP.tellR || !auAfford(2, d)) return;
  const t = AU.ctx.currentTime, o = auOut(_zsA.set(p.x, p.y + (post ? 1.6 : 1.5), p.z), 0.2, 0.55, 1, 2.5);
  if (post) {
    // le grincement : des à-coups de la corde (une quarantaine par seconde, qui ralentissent) qui font sonner le bois de la traverse
    const f = AU.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(650, 950); f.Q.value = 6; f.connect(o);
    for (let i = 0; i < 2; i++) { const s = t + i * rand(0.4, 0.65); tn(f, s, 0.38, rand(40, 50), rand(22, 28), 'sawtooth', 0.9, 0.06); }
  } else { nz(o, t, 1.3, 'bandpass', 520, 300, 2, 0.09, 0.35); tn(o, t + 0.1, 1.1, 92, 70, 'sawtooth', 0.03, 0.3); }
}
