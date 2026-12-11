/* ==========================================================================
   LA NUIT S'ENTEND (Breachline 6.4.0, survie) : on entend les morts venir.
   Rien de neuf sur le réseau : chaque machine fait ses sons d'après les morts qu'elle a (simulés chez l'hôte, reçus chez l'invité).
   - Les pas : les six morts les plus proches de l'auditeur (la caméra), à moins de 22 m, font leurs pas quand leur démarche pose un pied
     (la phase zPh de zombiePose passe un quart ou trois quarts de tour) : sfxStep, sur le sol de la carte (surfaceAt, qui lit
     CURMAP.def.surface au pied du mort), sous le budget de voix des téléphones (auAfford). Douze pas par seconde au plus en tout : les instants
     des douze derniers sont gardés, un pas de plus attend qu'une seconde ait passé depuis le plus ancien (sinon il est perdu). Le marcheur
     traîne sa jambe morte (un pas plus faible), le rampant racle le sol (banque z_scrape), la brute frappe le sol (un coup sourd de plus) et
     fait trembler la vue à moins de 10 m (à chaque pied posé, même quand le plafond le fait taire). Ni tri ni allocation par image : un
     parcours des morts, les six plus proches rangés par insertion.
   - Le hurlement : un coureur qui prend une proie hurle (zombieGroan 'howl', dans zombieSense chez l'hôte : sonSpotKind), au plus une fois
     toutes les 8 s (deux vivants côte à côte : sa proie passe de l'un à l'autre, il grogne alors comme les autres) ; chez l'invité, qui ne sait pas
     qui chasse qui, un coureur qui se met à foncer sur lui à moins de 30 m : sa vitesse de rapprochement, lissée sur 0,3 s (la vitesse d'un
     mort reçu va de 0,6 à 1,6 fois la vraie d'un paquet à l'autre), passe 3,9 m/s (12 s au moins entre deux hurlements d'un même mort).
   - La menace dans le dos : un mort qui commence à armer son coup (zWu, 07ga-corps-a-corps.js) contre le joueur, hors du cône de 100 degrés
     devant lui, ajoute un arc ambre à PL.dmgInd (th, affiché par updateHud) et lui coupe le souffle (sfxGasp), une fois par 3 s au plus. Chez
     l'hôte, la cible de l'élan (zWuTgt) ; chez l'invité, qui ne la reçoit pas, un mort en élan à moins de 2,5 m tourné vers le joueur, au même
     étage. La première fois de la partie, un mot le dit (« Dans votre dos ! »).
   - Le bourdon : une nappe grave (deux scies en quinte sous un passe-bas, un battement lent, une seconde mineure aiguë quand ça presse),
     au volume de la musique (Settings.music). Son niveau (SON.dl, de 0 à 1) suit le nombre de morts en chasse à moins de 25 m de l'auditeur
     (huit : le plein) : il monte en 1,2 s, retombe en 1,5 s ; 0 et la nappe éteinte quand la musique est à 0. Une veille le fait taire
     si la survie cesse de le tenir (fin de partie) ; le retour aux menus l'arrête (sonStop, setAmbience).
   - La nuit de Holloway : les grillons des champs et les grenouilles de l'abreuvoir (groupe 'cri' de l'ambiance, 05c-ambiance.js) se taisent
     d'un coup tant qu'un mort éveillé est à moins de 12 m de l'auditeur, et reprennent 2,5 s après son départ ; la première fois de la partie, un mot
     le fait remarquer. Les néons de Halcyon (groupe 'buzz') grésillent avec le courant, à peine sur l'éclairage de secours, plus du tout dans
     le noir (le groupe électrogène qui cale).
   Banques calculées (rien d'enregistré, aucun fichier) : z_scrape, z_cricket, z_frog, z_buzz et z_chime, au chargement de la carte (synth de
   son ambiance : 02yo-ferme.js, 02yp-galerie.js ; l'écran de chargement couvre leur calcul, jusqu'à une centaine de ms sur un ordinateur) ;
   z_scrape, à défaut, à la première image de la survie.
   Bancs : tools/dev/visual/survie-son.js ; en ligne, survie-son-reseau.js (l'invité, d'après les morts de l'hôte).
   ========================================================================== */
const SON = {
  // par case de ZOMBIES : apparition suivie (spawnAt), demi-pas de la démarche, pied posé à cette image (-1 gauche, 1 droit, 0 aucun),
  // élan vu à l'image d'avant ; chez l'invité, vitesse de rapprochement lissée, fonce sur le joueur, dernier hurlement, dernier instant
  // où il chassait (il avançait, armait son coup, frappait ou attendait tout près : sonHunts)
  zs: [], zq: [], zf: [], wu: [], cv: [], ch: [], hw: [], ht: [],
  // les mots de la première fois (grillons tus, menace dans le dos), une fois par partie
  tipCri: 0, tipTh: 0,
  // les six plus proches à moins de 22 m : case et distance, rangées de la plus proche à la plus lointaine
  ni: new Int16Array(6), nd: new Float32Array(6), nn: 0,
  // instants (temps de la partie) des douze derniers pas joués, le plus ancien en ri
  ring: new Float64Array(12).fill(-9), ri: 0, mt: 0,
  // compteurs (le banc les lit) : pas, raclements, coups de brute, menaces, souffles coupés
  steps: 0, scr: 0, thump: 0, th: 0, thT: -9, gasp: 0,
  // bourdon : niveau, morts en chasse, nœuds (et instants de la dernière consigne et du dernier contrôle, en temps du son), temps éteint
  dl: 0, dn: 0, dr: null, dOff: 0,
  // grillons : niveau, temps depuis le dernier mort proche ; consignes envoyées à l'ambiance
  cri: 1, calm: 9, amT: 0,
};
/* Portée des pas (m), nombre de morts entendus, pas par seconde au plus ; cône de face (cosinus de 50 degrés) ; gain du bourdon */
const SON_EAR = 22, SON_NEAR = 6, SON_CAP = 12, SON_CONE = Math.cos((50 * Math.PI) / 180), SON_DRONE_G = 0.35;
/* Chez l'invité : vitesse de rapprochement (m/s) d'un coureur qui fonce (le plus lent en chasse, à la difficulté facile : 4,2 m/s ; il erre
   à 3,2 à 4,3 m/s), et son lissage (s) */
const SON_HOWL_V = 3.9, SON_HOWL_TAU = 0.3;
/* Gain d'un pas, par sorte de mort */
const SON_PAS = { shambler: 0.26, runner: 0.4, crawler: 0.34, brute: 0.5, screamer: 0.28 };
const _snA = new V3();

/* ---------- À chaque image de la survie (survTick, chez tous) ---------- */
function survSonTick(dt) {
  const now = MATCH.time;
  // une nouvelle partie (MATCH.time repart de zéro) : les instants gardés sont ceux de la précédente
  if (now < SON.mt - 0.5) sonReset();
  SON.mt = now;
  // la banque du raclement, si la carte ne l'a pas calculée à son chargement : dès que le son est prêt, et non au premier rampant
  if (AU.ready && !sfxHas('z_scrape')) sonScrapeBuild();
  const L = camera.position, host = survLocal(), Z = ZOMBIES;
  let hunt = 0, quiet = false;
  SON.nn = 0;
  for (let i = 0; i < Z.length; i++) {
    const z = Z[i];
    if (!z.alive || z.off) { SON.zs[i] = -1; SON.zf[i] = 0; SON.wu[i] = 0; continue; }
    // démarche : un pied se pose quand zPh passe un quart (gauche) ou trois quarts (droit) de tour
    const q = Math.floor(z.zPh * 2 + 0.5);
    if (!sonSlot(z, i)) { SON.zf[i] = q !== SON.zq[i] ? (q & 1 ? -1 : 1) : 0; SON.zq[i] = q; }
    const dx = z.pos.x - L.x, dy = z.pos.y + 0.9 - L.y, dz = z.pos.z - L.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    // (un dormeur des cartes de la nuit, 07gb-dormeurs.js, ne fait pas taire les grillons : il n'approche pas, ses craquements le trahissent)
    if (d < 12 && !z.zSleep) quiet = true;
    // le pied d'une brute à moins de 10 m : la vue tremble, entendu ou non (le plafond des pas ne touche que le son) ; la proximité sous une
    // racine : la secousse (qui va comme son carré, applyCamera) se sent encore à 8 m
    if (SON.zf[i] && z.zk === 'brute' && d < 10 && PL.ent.alive) PL.shake = Math.max(PL.shake, Math.sqrt(1 - d / 10) * 0.85);
    if (d < 25 && sonHunts(z, i, now, d)) hunt++;
    if (d < SON_EAR) sonNear(i, d);
    sonThreat(z, i, now);
    if (!host && z.zNet && z.zk === 'runner') sonHowlGuest(z, i, now, d, dt);
  }
  for (let k = 0; k < SON.nn; k++) { const i = SON.ni[k]; if (SON.zf[i]) sonStep(Z[i], SON.zf[i], SON.nd[k], now); }
  sonDrone(dt, hunt);
  sonNight(dt, quiet);
}
function sonReset() {
  SON.ring.fill(-9); SON.ri = 0; SON.thT = -9; SON.dl = 0; SON.cri = 1; SON.calm = 9; SON.amT = 0; SON.tipCri = 0; SON.tipTh = 0;
  for (let i = 0; i < SON.zs.length; i++) SON.zs[i] = -1;
}
/* La case i suit-elle le mort z de cette apparition ? Sinon (un mort nouveau pour nous), elle repart de zéro : sa démarche, son élan (même
   s'il arrive en élan dans le paquet de l'hôte, chez l'invité), son hurlement. Vrai si elle vient d'être remise à zéro */
function sonSlot(z, i) {
  if (SON.zs[i] === z.spawnAt) return false;
  SON.zs[i] = z.spawnAt; SON.zq[i] = Math.floor(z.zPh * 2 + 0.5); SON.zf[i] = 0; SON.wu[i] = 0; SON.cv[i] = 0; SON.ch[i] = 0; SON.hw[i] = -99;
  SON.ht[i] = -99;
  return true;
}
/* Le cri d'un mort qui prend une proie (zombieSense, chez l'hôte) : le coureur hurle, au plus une fois toutes les 8 s (deux vivants côte à
   côte : sa proie passe de l'un à l'autre), sinon il grogne comme les autres */
function sonSpotKind(e) {
  if (e.zk !== 'runner') return 'spot';
  const i = ZOMBIES.indexOf(e); if (i < 0) return 'howl';
  sonSlot(e, i);
  if (MATCH.time - SON.hw[i] < 8) return 'spot';
  SON.hw[i] = MATCH.time;
  return 'howl';
}
/* En chasse (le mort z, case i, à d m de l'auditeur) : chez l'hôte, une proie vivante ; chez l'invité (rien de la proie n'arrive), un mort qui
   avance, qui arme son coup ou qui frappe (un vivant, des planches), qui attend son tour à moins de 3 m (un dormeur à part), ou l'a fait dans
   la dernière seconde (sa vitesse, lissée d'un paquet de l'hôte au suivant, retombe entre deux : sans cette mémoire, le compte battait d'une
   foule entière à rien, et le bourdon de l'invité restait bien en dessous de celui de l'hôte ; sans les coups et la proximité, la foule
   immobile qui défonce une fenêtre ou qui l'entoure ne comptait plus, et sa nappe baissait au pire moment) */
function sonHunts(z, i, now, d) {
  if (!z.zNet) return !!(z.zTgt && z.zTgt.alive);
  if (z.zWu > 0 || z.zAtk > 0 || (d < 3 && !z.zSleep) || hyp(z.vel.x, z.vel.z) > 0.5) SON.ht[i] = now;
  return now - SON.ht[i] < 1;
}
/* Range la case i (à d m) parmi les six plus proches */
function sonNear(i, d) {
  const I = SON.ni, D = SON.nd;
  let k;
  if (SON.nn < SON_NEAR) k = SON.nn++;
  else { if (d >= D[SON_NEAR - 1]) return; k = SON_NEAR - 1; }
  while (k > 0 && D[k - 1] > d) { D[k] = D[k - 1]; I[k] = I[k - 1]; k--; }
  D[k] = d; I[k] = i;
}

/* ---------- Les pas ---------- */
/* Un pied du mort z se pose (foot : -1 gauche, 1 droit) à d m de l'auditeur */
function sonStep(z, foot, d, now) {
  // douze pas par seconde au plus : le plus ancien des douze derniers doit dater d'une seconde
  const R = SON.ring;
  if (now - R[SON.ri] < 1) return;
  R[SON.ri] = now; SON.ri = (SON.ri + 1) % SON_CAP;
  const k = z.zk, p = _snA.set(z.pos.x, z.pos.y, z.pos.z);
  if (k === 'crawler') { sonScrape(p, d); return; }
  // (le marcheur traîne sa jambe morte, e.zLimb : ce pied-là se pose à peine)
  const g = (SON_PAS[k] || SON_PAS.shambler) * (k === 'shambler' && foot === z.zLimb ? 0.55 : 1);
  SON.steps++;
  sfxStep(p, g, surfaceAt(p));
  if (k === 'brute') sonThump(p, d);
}
/* Le rampant : le corps qui racle le sol, la main qui se pose */
function sonScrape(p, d) {
  SON.scr++;
  if (!AU.ready || !auAfford(3, d)) return;
  if (!sfxHas('z_scrape')) sonScrapeBuild();
  sfxAt('z_scrape', p.setY(p.y + 0.2), SON_PAS.crawler * rand(0.85, 1.15), { rate: rand(0.9, 1.1), ref: 3, roll: 1.2, verb: 0.05 });
}
/* La brute : un coup sourd dans le sol (la vue tremble à moins de 10 m : survSonTick) */
function sonThump(p, d) {
  SON.thump++;
  if (!AU.ready || !auAfford(3, d)) return;
  const t = AU.ctx.currentTime, o = auOut(p, 0.05, 1, 1, 5);
  tn(o, t, 0.26, 58, 33, 'sine', 0.42, 0.003); nz(o, t, 0.14, 'lowpass', 320, 90, 1, 0.3, 0.002);
}
/* Chez l'invité : un coureur qui se met à foncer sur le joueur à moins de 30 m hurle (sa vitesse de rapprochement, lissée, passe SON_HOWL_V) */
function sonHowlGuest(z, i, now, d, dt) {
  const E = PL.ent, dx = E.pos.x - z.pos.x, dz = E.pos.z - z.pos.z, l = hyp(dx, dz) || 1;
  SON.cv[i] += ((z.vel.x * dx + z.vel.z * dz) / l - SON.cv[i]) * (1 - Math.exp(-dt / SON_HOWL_TAU));
  const ch = E.alive && d < 30 && SON.cv[i] > SON_HOWL_V ? 1 : 0;
  if (ch && !SON.ch[i] && now - SON.hw[i] > 12) { SON.hw[i] = now; zombieGroan(z, 'howl'); }
  SON.ch[i] = ch;
}

/* ---------- La menace dans le dos ---------- */
/* Le mort z (case i) commence à armer son coup contre le joueur, hors du cône de face : un arc ambre et le souffle coupé, une fois par 3 s */
function sonThreat(z, i, now) {
  const wu = z.zWu > 0 ? 1 : 0, was = SON.wu[i]; SON.wu[i] = wu;
  if (!wu || was) return;
  const E = PL.ent; if (!E.alive || E.off) return;
  const dx = z.pos.x - E.pos.x, dz = z.pos.z - E.pos.z, l = hyp(dx, dz) || 1;
  // sa cible : celle de son élan chez l'hôte ; chez l'invité, le joueur s'il est à moins de 2,5 m devant le mort, à sa portée en hauteur
  // (celle de zombieMelee : un mort qui frappe à l'étage, au-dessus de l'invité, ne le vise pas)
  if (z.zNet) { const h = E.pos.y - z.pos.y; if (l > 2.5 || h > 1.9 || h < -1.3 || (Math.sin(z.yaw) * dx + Math.cos(z.yaw) * dz) / l < 0.7) return; }
  else if (z.zWuTgt !== E) return;
  // dans le cône de 100 degrés devant le joueur : il le voit venir
  if ((-Math.sin(PL.yaw) * dx - Math.cos(PL.yaw) * dz) / l > SON_CONE) return;
  if (now - SON.thT < 3) return;
  SON.thT = now; SON.th++; SON.gasp++;
  // (t 1,5 : l'arc grandit un peu, puis se pose, comme celui d'un coup reçu)
  PL.dmgInd.push({ x: z.pos.x, z: z.pos.z, t: 1.5, th: 1 });
  sfxGasp();
  if (!SON.tipTh) { SON.tipTh = 1; hudMsg(_t('Dans votre dos !'), 'enemy', 1.8); }
}

/* ---------- Le bourdon ---------- */
/* hunt : morts en chasse à moins de 25 m de l'auditeur */
function sonDrone(dt, hunt) {
  SON.dn = hunt;
  if (!(Settings.music > 0)) SON.dl = 0;
  else {
    const tg = Math.pow(Math.min(1, hunt / 8), 0.75);
    SON.dl += (tg - SON.dl) * (1 - Math.exp(-dt / (tg > SON.dl ? 1.2 : 1.5)));
    if (tg === 0 && SON.dl < 0.004) SON.dl = 0;
  }
  if (!AU.ready) return;
  const D = SON.dr, l = SON.dl;
  if (!D) { if (l > 0.01) sonDroneMake(); return; }
  if (l <= 0) { if (!D.off) { D.off = true; sonDroneSet(D, 0); } if ((SON.dOff += dt) > 3) sonDroneStop(); return; }
  D.off = false; SON.dOff = 0;
  // dix consignes par seconde au plus : quand le niveau a bougé, ou toutes les 0,5 s (la veille). En temps du son, pas de la partie : des
  // images lentes (une machine chargée, dt borné à 0,05 s) espaçaient les consignes au-delà des 1,5 s de la veille, et la nappe se taisait
  const at = AU.ctx.currentTime;
  if (at - D.chk < 0.1) return;
  D.chk = at;
  if (Math.abs(l - D.l) < 0.01 && at - D.at < 0.5) return;
  sonDroneSet(D, l);
}
function sonDroneMake() {
  const ctx = AU.ctx, t = ctx.currentTime;
  const out = ctx.createGain(); out.gain.value = 0; out.connect(AU.hud);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; lp.Q.value = 1.8;
  const body = ctx.createGain(); body.gain.value = 0.55; lp.connect(body); body.connect(out);
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'sawtooth';
  o1.frequency.value = 41.2; o2.frequency.value = 41.2 * 1.5 * 1.004; o1.connect(lp); o2.connect(lp);
  // le battement lent du corps de la nappe, qui presse avec le niveau
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.7; lfoG.gain.value = 0; lfo.connect(lfoG); lfoG.connect(body.gain);
  // la seconde mineure aiguë, quand ça presse
  const hi = ctx.createGain(); hi.gain.value = 0; hi.connect(out);
  const o3 = ctx.createOscillator(), o4 = ctx.createOscillator(); o3.frequency.value = 622.3; o4.frequency.value = 659.3; o3.connect(hi); o4.connect(hi);
  const osc = [o1, o2, o3, o4, lfo]; for (const o of osc) o.start(t);
  SON.dr = { out, lp, body, hi, lfo, lfoG, osc, l: -1, at: 0, chk: -1, off: false }; SON.dOff = 0;
}
/* Consigne du niveau l ; la veille : sans nouvelle consigne dans 1,5 s (la survie ne tourne plus), le bourdon se tait de lui-même */
function sonDroneSet(D, l) {
  const t = AU.ctx.currentTime, v = l * Settings.music * SON_DRONE_G, g = D.out.gain;
  g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.3);
  if (v > 0) g.setTargetAtTime(0, t + 1.5, 0.5);
  D.lp.frequency.setTargetAtTime(160 + 640 * l, t, 0.3);
  D.hi.gain.setTargetAtTime(0.05 * smoothstep(0.45, 1, l), t, 0.4);
  D.lfo.frequency.setTargetAtTime(0.7 + 1.5 * l, t, 0.5);
  D.lfoG.gain.setTargetAtTime(0.35 * l, t, 0.3);
  D.l = l; D.at = t;
}
function sonDroneStop() {
  const D = SON.dr; if (!D) return; SON.dr = null; SON.dOff = 0;
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime; D.out.gain.cancelScheduledValues(t); D.out.gain.setTargetAtTime(0, t, 0.08);
  for (const o of D.osc) { try { o.stop(t + 0.6); } catch (e) { /* déjà arrêté */ } }
  setTimeout(() => D.out.disconnect(), 900);
}
/* Retour aux menus (setAmbience) : le bourdon s'arrête */
function sonStop() { sonDroneStop(); SON.dl = 0; }

/* ---------- La nuit : grillons, néons ---------- */
function sonNight(dt, quiet) {
  // un mort à moins de 12 m : les grillons se taisent d'un coup ; 2,5 s après son départ, ils reprennent peu à peu
  // (la première fois de la partie, sur une carte qui a des grillons : un mot le fait remarquer)
  if (quiet && SON.calm > 0 && !SON.tipCri && AMB.grp && AMB.grp.cri && SON.cri > 0.9) { SON.tipCri = 1; hudMsg(_t('Les grillons se sont tus. Un mort approche.'), 'xp', 3.5); }
  SON.calm = quiet ? 0 : SON.calm + dt;
  const tg = SON.calm > 2.5 ? 1 : 0;
  SON.cri += (tg - SON.cri) * (1 - Math.exp(-dt / (tg > SON.cri ? 1.2 : 0.18)));
  if ((SON.amT -= dt) > 0) return;
  SON.amT = 0.1;
  sonLevel('cri', SON.cri < 0.02 ? 0 : SON.cri > 0.98 ? 1 : SON.cri);
  // les néons : le courant, l'éclairage de secours, le noir
  sonLevel('buzz', SV.blackT > 0 ? 0 : SV.power ? 1 : 0.25);
}
/* Un groupe de l'ambiance au niveau v : une consigne seulement s'il a bougé de 2 %, ou pour finir exactement à 0 ou à 1 */
function sonLevel(g, v) {
  const c = AMB.gv[g] === undefined ? 1 : AMB.gv[g];
  if (c === v || (Math.abs(c - v) < 0.02 && v !== 0 && v !== 1)) return;
  ambLevel(g, v, 0.08);
}

/* ---------- Banques calculées ---------- */
/* Tirage reproductible : les banques sont les mêmes d'une partie à l'autre */
function sonRng(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
/* Une prise de dur s : fill(d, sr, n) remplit le tampon mono, ramené ensuite à la crête peak ; rate : sa fréquence d'échantillonnage (celle
   du contexte par défaut ; plus basse pour un son sans aigus, deux fois moins de calcul : la lecture rééchantillonne) */
function sonBuf(dur, fill, peak, rate) {
  const ctx = AU.ctx, sr = rate || ctx.sampleRate, n = Math.round(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  fill(d, sr, n);
  let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) for (let i = 0; i < n; i++) d[i] *= peak / m;
  return { b, o: 0, d: n / sr, pk: 0 };
}
function sonScrapeBuild() { SFX.bank.set('z_scrape', sonScrapeBank()); }
/* Raclement du rampant : quatre prises de bruit filtré (320 Hz à 2 kHz), granuleux, et un choc sourd au début (la main qui se pose) */
function sonScrapeBank() {
  const rnd = sonRng(3313), A = [];
  for (let v = 0; v < 4; v++) A.push(sonBuf(0.38 + v * 0.05, (d, sr, n) => {
    const dur = n / sr, aL = 1 - Math.exp(-TAU * (1500 + v * 250) / sr), aH = 1 - Math.exp(-TAU * 320 / sr), aT = 1 - Math.exp(-TAU * 220 / sr);
    let l1 = 0, l2 = 0, th = 0, grit = 1, gT = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, w = rnd() * 2 - 1;
      l1 += aL * (w - l1); l2 += aH * (l1 - l2); th += aT * (w - th);
      if (--gT <= 0) { gT = Math.round(sr * (0.004 + rnd() * 0.01)); grit = 0.45 + rnd() * 0.55; }
      const env = smoothstep(0, 0.06, t) * (1 - smoothstep(dur - 0.12, dur, t));
      d[i] = (l1 - l2) * env * grit + th * (t < 0.035 ? (1 - t / 0.035) * 2.2 : 0);
    }
  }, 0.8));
  return A;
}
/* Grillons : trois boucles de 2,4 s, trois grillons chacune (4,3 à 5,2 kHz, des stridulations de trois ou quatre impulsions de 13 ms, cinq
   à sept par boucle) ; chaque motif se répète un nombre entier de fois par boucle, et ce qui déborde revient au début : pas de raccord */
function sonCricketBank() {
  const rnd = sonRng(9311), A = [];
  for (let v = 0; v < 3; v++) A.push(sonBuf(2.4, (d, sr, n) => {
    for (let c = 0; c < 3; c++) {
      const f = 4300 + rnd() * 900, m = 4 + Math.floor(rnd() * 3), P = n / m, np = rnd() < 0.5 ? 3 : 4, gap = Math.round(sr / (26 + rnd() * 8));
      const pl = Math.round(sr * 0.013), a = 0.35 + rnd() * 0.65, ph0 = rnd() * P, w = (TAU * f) / sr;
      for (let k = 0; k < m; k++) {
        const s0 = Math.round(ph0 + k * P + (rnd() - 0.5) * P * 0.12);
        for (let p = 0; p < np; p++) {
          const st = s0 + p * gap, ap = a * (p === np - 1 ? 0.7 : 1);
          for (let j = 0; j < pl; j++) { const e = Math.sin((Math.PI * j) / pl); d[(((st + j) % n) + n) % n] += ap * e * e * Math.sin(w * j); }
        }
      }
    }
  }, 0.8));
  return A;
}
/* Grenouilles : deux boucles de 4 s, deux ou trois grenouilles chacune, qui coassent en deux salves (« ri-bit » : un train d'impulsions de
   85 à 125 Hz sous un formant de 450 à 800 Hz), deux à quatre fois par boucle */
function sonFrogBank() {
  const rnd = sonRng(5521), A = [], W = new Float64Array(11);
  for (let v = 0; v < 2; v++) A.push(sonBuf(4.0, (d, sr, n) => {
    for (let c = 0; c < 2 + v; c++) {
      const f0 = 85 + rnd() * 40, F = 450 + rnd() * 350, m = 2 + Math.floor(rnd() * 3), P = n / m, ph0 = rnd() * P, a = 0.5 + rnd() * 0.5;
      for (let k = 0; k < m; k++) {
        const s0 = ph0 + k * P + (rnd() - 0.5) * P * 0.3;
        for (let b = 0; b < 2; b++) {
          const st = Math.round(s0 + b * sr * (0.13 + rnd() * 0.04)), L = Math.round(sr * (0.07 + rnd() * 0.03)), ff = f0 * (b ? 0.92 : 1);
          // (le poids de chaque harmonique sous le formant, une fois par salve)
          for (let h = 1; h <= 10; h++) W[h] = Math.exp(-(((h * ff - F) / 260) ** 2));
          for (let j = 0; j < L; j++) {
            const t = j / sr, x = j / L, e = Math.min(1, x * 12) * Math.pow(1 - x, 1.5);
            let s = 0;
            for (let h = 1; h <= 10; h++) if (W[h] > 0.01) s += W[h] * Math.sin(TAU * h * ff * t);
            d[(((st + j) % n) + n) % n] += a * e * s;
          }
        }
      }
    }
  }, 0.75, 22050));
  return A;
}
/* Néon : le ronflement du ballast (120 Hz et ses harmoniques, un peu saturé) et un grésillement aigu qui bat à 240 Hz ; une seconde juste,
   120 périodes : la boucle ne se voit pas */
function sonBuzzBank() {
  const rnd = sonRng(7177), A = [];
  for (let v = 0; v < 2; v++) A.push(sonBuf(1.0, (d, sr, n) => {
    const w = (TAU * 120) / sr, h2 = 0.5 + rnd() * 0.3, h3 = 0.25 + rnd() * 0.2, k = 1.6 + rnd();
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const s = Math.sin(w * i) + h2 * Math.sin(2 * w * i + 0.4) + h3 * Math.sin(3 * w * i + 1.1) + 0.12 * Math.sin(5 * w * i);
      const r = rnd() * 2 - 1; lp += 0.35 * (r - lp);
      d[i] = Math.tanh(k * s) * 0.8 + (r - lp) * Math.pow(0.5 + 0.5 * Math.sin(2 * w * i), 6) * 0.35;
    }
  }, 0.7));
  return A;
}
/* Carillon de Halcyon : quatre notes de cloche (mi, si, do dièse, fa dièse), passées par un pavillon de sono fatigué : un pleurage lent, la fin
   qui s'affaisse, ni graves ni aigus, un peu saturé, un souffle. Seize partiels : chacun est un phaseur (c, s) tourné d'un pas par échantillon
   (pas de sinus par échantillon : le calcul prenait 0,4 s au banc), pas recalculé avec le pleurage tous les 32 échantillons, la longueur du
   phaseur remise à 1 à chaque fois ; chaque partiel décroît d'un facteur fixe par échantillon, depuis son attaque */
function sonChimeBank() {
  return [sonBuf(4.6, (d, sr, n) => {
    const rnd = sonRng(2604), N = [659.3, 493.9, 554.4, 370.0], P = [1, 2.0, 3.01, 4.17], G = [1, 0.32, 0.16, 0.07], T = [1.5, 0.9, 0.55, 0.35];
    const B = 32, pc = new Float64Array(16).fill(1), ps = new Float64Array(16), en = new Float64Array(16), dk = new Float64Array(16), blk = new Float64Array(B);
    const aH = Math.exp((-TAU * 350) / sr), aL = 1 - Math.exp((-TAU * 3500) / sr), att = 0.006 * sr;
    for (let j = 0; j < 16; j++) { en[j] = G[j & 3]; dk[j] = Math.exp(-1 / (T[j & 3] * sr)); }
    let hp = 0, hx = 0, lp = 0;
    for (let i0 = 0; i0 < n; i0 += B) {
      const m = Math.min(B, n - i0), tm = (i0 + m / 2) / sr;
      const wow = 1 + 0.012 * Math.sin(TAU * 0.6 * tm) + 0.004 * Math.sin(TAU * 3.3 * tm + 1) - 0.04 * smoothstep(1.7, 4.2, tm);
      blk.fill(0);
      for (let k = 0; k < 4; k++) {
        const s0 = Math.ceil(k * 0.62 * sr); if (i0 + m <= s0) continue;
        for (let p = 0; p < 4; p++) {
          const j = k * 4 + p; if (en[j] < 2e-4) continue;
          const w = (TAU * N[k] * P[p] * wow) / sr, cw = Math.cos(w), sw = Math.sin(w), q = Math.hypot(pc[j], ps[j]);
          let c = pc[j] / q, s = ps[j] / q, e = en[j];
          for (let a = Math.max(0, s0 - i0); a < m; a++) {
            const c2 = c * cw - s * sw; s = s * cw + c * sw; c = c2;
            blk[a] += e * Math.min(1, (i0 + a - s0) / att) * s; e *= dk[j];
          }
          pc[j] = c; ps[j] = s; en[j] = e;
        }
      }
      for (let a = 0; a < m; a++) {
        const t = (i0 + a) / sr, x = blk[a] * (1 - smoothstep(4.1, 4.6, t)) + (rnd() * 2 - 1) * 0.012 * smoothstep(0, 0.05, t) * (1 - smoothstep(4.3, 4.6, t));
        hp = aH * (hp + x - hx); hx = x; lp += aL * (hp - lp);
        d[i0 + a] = Math.tanh(lp * 1.8);
      }
    }
  }, 0.8, 22050)];
}
