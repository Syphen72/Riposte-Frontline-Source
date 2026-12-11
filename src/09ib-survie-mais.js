/* ==========================================================================
   LE MAÏS DE HOLLOWAY (Breachline 6.4.0, survie) : un couvert pour les deux camps.
   Le maïs sec à l'ouest de la cour (02yo-ferme.js : fermeFields, FRM.inCorn) n'a pas de collision : balles et corps le traversent, et jusqu'ici
   les regards aussi (lineClear l'ignore). La carte le déclare (corn de sa définition : où il est, l'emprise de sa grille, sa hauteur) ;
   - la vue : cornBlocks(a, b) prend un point du segment par mètre (à plat, au milieu de chaque mètre) et le dit coupé dès que deux de ces
     points sont dans le maïs debout, sous sa hauteur. Les morts (zombieSense, 07g-zombies.js), les compagnons (botSense, 07-bots.js) et l'aide
     à la visée (aimTarget, 09qd-visee.js) ne voient plus au travers. L'odeur (7 m) et l'ouïe ne changent pas : le maïs ne cache un vivant
     qu'au-delà de 7 m ;
   - le bruit : un survivant qui court (sprint, glissade) dans le maïs debout fait un bruit discret (soundEvents, quiet : les morts l'entendent à
     15 m) dès son premier pas, puis toutes les 0,5 s ; marcher n'en fait aucun. Chez l'hôte, pour tous : joueur, compagnons, invités (leur
     sprint arrive dans leur état, 09c-net.js) ;
   - le froissement : un mort qui avance dans le maïs à moins de 18 m de l'auditeur (la caméra) froisse les tiges sèches, une fois par pas de
     maïs (selon sa sorte), quatre fois par seconde au plus en tout, plus fort pour un coureur (bruit filtré synthétisé, banque z_mais jouée
     par sfxAt). Calculé chez chacun : les morts de l'hôte, ou ceux que l'invité reçoit dans le paquet d'état.
   Rien de neuf sur le réseau. Le champ de souplesse (BEND, 02n-flore.js) suit déjà toutes les entités, morts compris : le maïs s'écarte aussi
   à leur passage.
   Coût : la grille du maïs (une case de 50 cm) est faite une fois par carte ; une ligne de vue ne lit que les points de sa part dans l'emprise
   du champ (une case par mètre), rien hors de cette emprise.
   Bancs : tools/dev/visual/survie-mais.js, et survie-mais-reseau.js (un hôte et un invité).
   ========================================================================== */
const MAIS = { src: null, g: null, w: 0, h: 0, next: 0, zx: [], zz: [], zd: [], zj: [], zs: [], quiet: 0, n: 0, played: 0 };
/* Froissement, par sorte de mort : pas de maïs entre deux froissements (m, à 20 % près), gain, vitesse de lecture */
const MAIS_K = { shambler: [1.1, 0.5, 1], crawler: [0.7, 0.35, 0.9], runner: [1.8, 1, 1.15], brute: [1.3, 0.75, 0.85], screamer: [1.4, 0.55, 1.05] };
/* Intervalle du bruit de la course (s), portée du froissement (m), écart minimal entre deux froissements (s) */
const MAIS_RUN = 0.5, MAIS_EAR = 18, MAIS_GAP = 0.25;
const _msA = new V3();

/* ---------- La vue ---------- */
/* Grille du maïs debout de la carte (C : corn de sa définition), deux cases par mètre : vraie si son centre est dans le maïs */
function maisGrid(C) {
  const w = Math.ceil((C.x1 - C.x0) * 2), h = Math.ceil((C.z1 - C.z0) * 2), g = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = C.at(C.x0 + (i + 0.5) / 2, C.z0 + (j + 0.5) / 2) ? 1 : 0;
  MAIS.src = C; MAIS.g = g; MAIS.w = w; MAIS.h = h;
}
/* Vrai si le maïs debout coupe le regard de a à b : un point au milieu de chaque mètre du segment (à plat), coupé dès que deux sont dans le
   maïs et sous sa hauteur (à moins de 1,5 m, jamais). Rien sur une carte sans maïs */
function cornBlocks(a, b) {
  const C = CURMAP.def && CURMAP.def.corn; if (!C) return false;
  if (a.y > C.top && b.y > C.top) return false;
  const ax = a.x, az = a.z, dx = b.x - ax, dz = b.z - az;
  if ((ax < C.x0 && b.x < C.x0) || (ax > C.x1 && b.x > C.x1) || (az < C.z0 && b.z < C.z0) || (az > C.z1 && b.z > C.z1)) return false;
  const L = Math.sqrt(dx * dx + dz * dz); if (L < 1.5) return false;
  if (MAIS.src !== C) maisGrid(C);
  // la part du segment dans l'emprise de la grille : de t0 à t1
  let t0 = 0, t1 = 1, u, v, s;
  if (Math.abs(dx) > 1e-9) { u = (C.x0 - ax) / dx; v = (C.x1 - ax) / dx; if (u > v) { s = u; u = v; v = s; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
  if (Math.abs(dz) > 1e-9) { u = (C.z0 - az) / dz; v = (C.z1 - az) / dz; if (u > v) { s = u; u = v; v = s; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
  if (t0 >= t1) return false;
  const G = MAIS.g, W = MAIS.w, H = MAIS.h, dy = b.y - a.y, k1 = Math.min(Math.floor(t1 * L - 0.5), Math.ceil(L - 0.5) - 1);
  let n = 0;
  for (let k = Math.max(0, Math.ceil(t0 * L - 0.5)); k <= k1; k++) {
    const t = (k + 0.5) / L; if (a.y + dy * t > C.top) continue;
    const i = Math.floor((ax + dx * t - C.x0) * 2), j = Math.floor((az + dz * t - C.z0) * 2);
    if (i < 0 || j < 0 || i >= W || j >= H || !G[j * W + i]) continue;
    if (++n >= 2) return true;
  }
  return false;
}

/* ---------- Bruits ---------- */
/* À chaque image de la survie (survTick, chez tous) : le bruit de la course (chez l'hôte), le froissement des morts (chez chacun) */
function survMaisTick(dt) {
  const C = CURMAP.def && CURMAP.def.corn; if (!C) return;
  // la banque du froissement (des dizaines de ms de calcul d'un coup) : dès que le son est prêt, au départ de la partie, et non au premier
  // froissement, en pleine vague
  if (AU.ready && !sfxHas('z_mais')) maisSfxBuild();
  const now = MATCH.time;
  if (survLocal()) maisRun(C, dt, now);
  maisRustles(C, now);
}
/* Chez l'hôte, dont les morts écoutent : chaque survivant qui court dans le maïs debout fait un bruit discret dès son premier pas, puis toutes
   les MAIS_RUN s (e.maisT : le temps depuis le dernier, -1 hors d'une course). Le joueur, ses compagnons et les invités (sprinting et slide
   viennent de leur état) */
function maisRun(C, dt, now) {
  for (const e of entities) {
    if (e.isZombie || e.team === 2) continue;
    const fast = e.alive && !e.off && !e.downed && (e.sprinting || e.slideT > 0 || e.slide) && e.pos.y < 1.5 && C.at(e.pos.x, e.pos.z);
    if (!fast) { e.maisT = -1; continue; }
    let t = e.maisT >= 0 ? e.maisT + dt : MAIS_RUN;
    if (t >= MAIS_RUN) {
      t -= MAIS_RUN; MAIS.quiet++;
      soundEvents.push({ pos: e.pos.clone(), team: e.team, who: e, t: now, loud: false, quiet: true }); while (soundEvents.length > 60) soundEvents.shift();
    }
    e.maisT = t;
  }
}
/* Un mort qui avance dans le maïs debout froisse les tiges tous les MAIS_K[sorte][0] m (à 20 % près ; son premier pas dedans, à mi-chemin) ;
   à moins de MAIS_EAR m de l'auditeur, on l'entend, MAIS_GAP s au moins entre deux (le plus fort d'abord, les autres attendent leur tour).
   Les positions sont celles que l'on a : morts simulés chez l'hôte, reçus chez l'invité (un saut de plus de 2 m n'est pas un pas) */
function maisRustles(C, now) {
  // (une nouvelle partie : MATCH.time repart de zéro)
  if (MAIS.next > now + 1) MAIS.next = now;
  const L = camera.position; let best = -1, bs = 0, bd = 0;
  for (let i = 0; i < ZOMBIES.length; i++) {
    const z = ZOMBIES[i], K = MAIS_K[z.zk] || MAIS_K.shambler;
    if (!z.alive || z.off) { MAIS.zs[i] = -1; continue; }
    if (MAIS.zs[i] !== z.spawnAt) { MAIS.zs[i] = z.spawnAt; MAIS.zx[i] = z.pos.x; MAIS.zz[i] = z.pos.z; MAIS.zd[i] = K[0] * 0.5; MAIS.zj[i] = rand(0.8, 1.2); continue; }
    const m = hyp(z.pos.x - MAIS.zx[i], z.pos.z - MAIS.zz[i]); MAIS.zx[i] = z.pos.x; MAIS.zz[i] = z.pos.z;
    if (m > 2 || z.pos.y > 1.5 || !C.at(z.pos.x, z.pos.z)) { MAIS.zd[i] = K[0] * 0.5; continue; }
    const step = K[0] * MAIS.zj[i]; MAIS.zd[i] = Math.min(MAIS.zd[i] + m, step * 1.5);
    if (MAIS.zd[i] < step) continue;
    const d = hyp3(z.pos.x - L.x, z.pos.y + 1 - L.y, z.pos.z - L.z);
    // trop loin : personne ne l'entend, le pas est passé
    if (d > MAIS_EAR) { MAIS.zd[i] -= step; MAIS.zj[i] = rand(0.8, 1.2); continue; }
    const sc = K[1] / Math.max(1, d); if (sc > bs) { bs = sc; best = i; bd = d; }
  }
  if (best < 0 || now < MAIS.next) return;
  const z = ZOMBIES[best], K = MAIS_K[z.zk] || MAIS_K.shambler;
  MAIS.zd[best] -= K[0] * MAIS.zj[best]; MAIS.zj[best] = rand(0.8, 1.2); MAIS.next = now + MAIS_GAP;
  maisRustle(z, K, bd);
}
/* Un froissement (compté même sans son : le banc les compte) ; la banque, calculée au départ (survMaisTick), sinon au premier */
function maisRustle(z, K, d) {
  MAIS.n++;
  if (!AU.ready || !auAfford(3, d)) return;
  if (!sfxHas('z_mais')) maisSfxBuild();
  if (sfxAt('z_mais', _msA.set(z.pos.x, z.pos.y + 0.9, z.pos.z), K[1] * rand(0.85, 1.15), { rate: K[2] * rand(0.92, 1.08), ref: 3, roll: 1.2, verb: 0.05 })) MAIS.played++;
}
/* Quatre prises de tiges sèches froissées, calculées une fois : un souffle de bruit passe-bande (1,2 à 6 kHz) en trois à cinq bouffées, des
   craquements secs (bruit au-dessus de 6 kHz, 2,5 ms) par-dessus ; rangées dans la banque z_mais des échantillons (05a-sfx.js) */
function maisSfxBuild() {
  const ctx = AU.ctx, sr = ctx.sampleRate, A = [];
  let seed = 4421;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const aL = 1 - Math.exp(-TAU * 6000 / sr), aH = 1 - Math.exp(-TAU * 1200 / sr), kc = Math.exp(-1 / (0.0025 * sr));
  for (let v = 0; v < 4; v++) {
    const dur = 0.42 + v * 0.07, n = Math.round(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), nb = 3 + (v % 3), P = new Float64Array(nb * 3);
    for (let k = 0; k < nb; k++) { P[k * 3] = rnd() * dur * 0.6; P[k * 3 + 1] = 0.06 + rnd() * 0.16; P[k * 3 + 2] = 0.45 + rnd() * 0.55; }
    let l1 = 0, l2 = 0, ck = 0, pk = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; let env = 0;
      for (let k = 0; k < nb; k++) { const x = (t - P[k * 3]) / P[k * 3 + 1]; if (x > 0 && x < 1) { const s = Math.sin(Math.PI * x); env += P[k * 3 + 2] * s * s; } }
      env *= 1 - smoothstep(dur - 0.06, dur, t);
      const w = rnd() * 2 - 1; l1 += aL * (w - l1); l2 += aH * (l1 - l2);
      ck *= kc; if (rnd() < (40 / sr) * env) ck = 0.5 + rnd() * 0.5;
      d[i] = (l1 - l2) * env * 1.6 + (w - l1) * ck * 0.55;
      pk = Math.max(pk, Math.abs(d[i]));
    }
    for (let i = 0; i < n; i++) d[i] *= 0.8 / (pk || 1);
    A.push({ b, o: 0, d: dur, pk: 0 });
  }
  SFX.bank.set('z_mais', A);
}
