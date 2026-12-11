/* La nuit s'entend (Breachline 6.4.0 : src/09ib-survie-son.js) : node survie-son.js   (MAP=ferme par défaut, MAP=galerie ; PAGE=autre version ;
   SON_MIN=durée en minutes de la longue partie, 5 par défaut ; NODE_CAP=plafond des nœuds audio vivants)
   Dans la vraie boucle de partie (matchTick), en solo sans compagnon, sur un coin dégagé de la carte trouvé au départ (la boucle de rendu
   arrêtée : le banc mène seul la partie) :
   - PAS : un coureur qui chasse le joueur pendant 3 s fait au moins 8 appels de sfxStep ; vingt morts autour de lui ne font jamais plus de
     12 pas dans une seconde (fenêtre glissante), et aucun pas ne vient d'un mort hors des six plus proches ou au-delà de 22 m ;
   - SORTES : un pas de brute à moins de 10 m fait trembler la vue, pas au-delà ; le rampant racle (z_scrape) et ne marche pas ; le coureur
     hurle en prenant sa proie (une fois : la reprise de la même proie, 1,5 s après, n'est qu'un grognement), le marcheur ne hurle pas ;
   - MENACE : un marcheur qui arme son coup dans le dos du joueur ajoute exactement une entrée ambre (th) à PL.dmgInd et coupe le souffle une
     fois, et la première fois de la partie le dit (« Dans votre dos ! ») ; le même devant lui, aucune, et aucun mot ;
   - BOURDON : au-dessus de 0,5 avec 8 morts en chasse à moins de 25 m (et la nappe entendue : gain réel dans le graphe audio), sous 0,1 cinq
     secondes après la fin de la vague, 0 et éteint avec la musique à 0 ;
   - NUIT (ferme) : quatre grillons sur les champs et des grenouilles à l'abreuvoir ; ils se taisent en moins d'une seconde quand un mort
     vient à moins de 12 m, puis reprennent après son départ (le niveau, et le gain réel du groupe 'cri') ; le premier silence de la partie
     se dit, le second non ; le lit et les ponctuels de Holloway sont restés ;
   - GALERIE : aucun oiseau (ni ponctuel, ni boucle, ni banque gardée), le lit est le ronflement a_hum, la fontaine au centre de l'atrium, des
     néons qui grésillent (groupe 'buzz' : 1 avec le courant, 0,25 sur le secours, 0 dans le noir), le carillon de la sono (z_chime, toutes
     les 90 à 180 s, de trois endroits) ;
   - NŒUDS : une partie de SON_MIN minutes menée en temps réel, par cycles d'une minute (40 s d'une foule tenue à 16 morts debout, abattus
     au contact un par seconde ; 20 s où elle s'épuise, la vague finit, la suivante vient ; ambiance et carillon compris) : les nœuds audio
     vivants (comptés par une instrumentation du contexte audio posée avant la page : tout nœud en aval d'une source qui joue) restent sous
     NODE_CAP, l'ambiance garde ses boucles, la partie passe plusieurs vagues, et la sono de la galerie sonne au moins une fois ;
   - CHARGEMENT : le contexte audio créé avant (comme au clic sur Jouer), les banques calculées de la carte (grillons, grenouilles et
     raclement ; néon, carillon et raclement) sont prêtes dès la fin du chargement, avant le départ de l'ambiance (leur calcul, mesuré
     pour mémoire, se fait sous l'écran de chargement) ;
   - TOUT : aucune erreur dans la page. */
const { openGame } = require('./common');
const MAP = process.env.MAP || 'ferme';
const SON_MIN = +(process.env.SON_MIN || 5), NODE_CAP = +(process.env.NODE_CAP || 300);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* Instrumentation du contexte audio, avant la page : chaque nœud créé (hors contextes de décodage) garde la liste de ses sorties (connect,
   disconnect ; une sortie vers un AudioParam compte pour le nœud qui le porte), chaque source lancée est vivante jusqu'à son évènement
   « ended ». count() : les nœuds atteints depuis les sources vivantes, sources comprises. Rien ne retient un nœud que le jeu a lâché. */
const AUDIO_SPY = `
(() => {
  if (!window.BaseAudioContext) return;
  const out = new WeakMap(), owner = new WeakMap(), live = new Set();
  const S = window.__aspy = { live, made: 0, started: 0, ended: 0 };
  const reg = (n) => {
    out.set(n, new Set()); S.made++;
    for (const k in n) { let v; try { v = n[k]; } catch (e) { continue; } if (v instanceof AudioParam) owner.set(v, n); }
    return n;
  };
  const P = BaseAudioContext.prototype;
  for (const m of ['createGain', 'createBiquadFilter', 'createPanner', 'createStereoPanner', 'createConvolver', 'createDelay', 'createDynamicsCompressor', 'createWaveShaper', 'createChannelSplitter', 'createChannelMerger', 'createAnalyser', 'createIIRFilter', 'createBufferSource', 'createOscillator', 'createConstantSource']) {
    const f = P[m]; if (typeof f !== 'function') continue;
    P[m] = function (...a) { const n = f.apply(this, a); return window.OfflineAudioContext && this instanceof OfflineAudioContext ? n : reg(n); };
  }
  for (const C of [window.AudioScheduledSourceNode, window.AudioBufferSourceNode, window.OscillatorNode, window.ConstantSourceNode]) {
    if (!C || !Object.prototype.hasOwnProperty.call(C.prototype, 'start')) continue;
    const st = C.prototype.start;
    C.prototype.start = function (...a) {
      if (out.has(this) && !this.__spy) { this.__spy = 1; live.add(this); S.started++; this.addEventListener('ended', () => { if (live.delete(this)) S.ended++; }); }
      return st.apply(this, a);
    };
  }
  const cn = AudioNode.prototype.connect, dc = AudioNode.prototype.disconnect;
  AudioNode.prototype.connect = function (d, ...a) {
    const r = cn.call(this, d, ...a), o = out.get(this);
    if (o) { const t = d instanceof AudioParam ? owner.get(d) : d; if (t) o.add(t); }
    return r;
  };
  AudioNode.prototype.disconnect = function (...a) {
    const o = out.get(this);
    if (o) { if (!a.length || typeof a[0] === 'number') o.clear(); else { const t = a[0] instanceof AudioParam ? owner.get(a[0]) : a[0]; o.delete(t); } }
    return dc.apply(this, a);
  };
  S.count = () => {
    const seen = new Set(), q = [];
    for (const n of live) { seen.add(n); q.push(n); }
    while (q.length) { const n = q.pop(), o = out.get(n); if (o) for (const m of o) if (!seen.has(m) && out.has(m)) { seen.add(m); q.push(m); } }
    return seen.size;
  };
})();
`;
(async () => {
  const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, music: 0.5 }, noHdri: true, init: AUDIO_SPY, page: process.env.PAGE, noMap: true });
  const fails = [], out = { carte: MAP };
  // comme en jeu : le contexte audio existe déjà (le clic sur Jouer) quand la carte se charge ; ses banques calculées sont prêtes à la fin du
  // chargement, avant le départ de l'ambiance
  out.chargement = await page.evaluate(async () => {
    initAudio(); await mapEnsure(Settings.map);
    const S = CURMAP.def.sound || {}, ids = Object.keys(S.synth || {});
    return { banques: ids, pretes: ids.filter((id) => sfxHas(id)), ambiance: !!AMB.out };
  });
  {
    const C = out.chargement, want = MAP === 'ferme' ? ['z_cricket', 'z_frog', 'z_scrape'] : ['z_buzz', 'z_chime', 'z_scrape'];
    if (want.some((id) => !C.banques.includes(id))) fails.push('chargement : la carte ne calcule pas ' + JSON.stringify(want) + ' (' + JSON.stringify(C.banques) + ')');
    if (C.pretes.length !== C.banques.length) fails.push('chargement : banques calculées prêtes ' + JSON.stringify(C.pretes) + ' sur ' + JSON.stringify(C.banques));
  }
  const step = async (name, fn, arg) => {
    try { const r = await page.evaluate(fn, arg); out[name] = r.out; for (const f of r.fails) fails.push(name + ' : ' + f); return r.out; }
    catch (e) { fails.push(name + ' : exception ' + String((e && e.message) || e).slice(0, 400)); return null; }
  };
  // attendre que le son ait avancé de sec secondes, 30 s au plus (le gain réel d'un nœud ne bouge qu'avec le temps du son, qu'une machine
  // chargée rend parfois moins vite que le temps réel) ; renvoie le temps du son passé
  const audioWait = async (sec) => {
    const a0 = await page.evaluate(() => AU.ctx.currentTime), t0 = Date.now(); let a = 0;
    while (Date.now() - t0 < 30000 && (a = (await page.evaluate(() => AU.ctx.currentTime)) - a0) < sec) await sleep(50);
    return +a.toFixed(2);
  };
  // outils dans la page : boucle, remise à zéro, placement, apparition, coin dégagé, ligne dégagée, pas et grognements comptés
  await page.evaluate(() => {
    LOCK.fallback = true; startMatch({});
    GPUX.halt = true; // (la boucle de rendu ne fait plus rien : le banc mène seul la partie, la longue partie en temps réel)
    const E = PL.ent, T = (window.__T = {});
    T.run = (sec, f) => { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { if (f && f(i) === false) return i; matchTick(1 / 30, true); } return n; };
    T.steps = []; T.groans = [];
    const L3 = (z) => { const L = camera.position; return Math.hypot(z.pos.x - L.x, z.pos.y + 0.9 - L.y, z.pos.z - L.z); };
    // un appel de sfxStep avec une position : le mort qui le fait (son pied est sa position), son rang parmi les plus proches de l'auditeur
    const os = sfxStep;
    sfxStep = function (pos) {
      if (pos) {
        const i = ZOMBIES.findIndex((z) => z.alive && !z.off && z.pos.x === pos.x && z.pos.z === pos.z);
        let rank = -1, d = -1;
        if (i >= 0) { d = L3(ZOMBIES[i]); rank = 0; for (const z of ZOMBIES) if (z.alive && !z.off && L3(z) < d) rank++; }
        T.steps.push({ t: MATCH.time, i, rank, d });
      }
      return os.apply(this, arguments);
    };
    const og = zombieGroan;
    zombieGroan = function (e, k) { T.groans.push({ t: MATCH.time, i: ZOMBIES.indexOf(e), k, zk: e.zk }); return og.apply(this, arguments); };
    T.reset = () => {
      for (const z of ZOMBIES) zombieStow(z);
      for (const k in KEYS) KEYS[k] = false;
      Object.assign(E, { zGrabT: 0, zGrabBy: null, kbx: 0, kbz: 0, vy: 0, downed: false, health: 1e6, zWuAt: undefined, crouch: false }); E.vel.set(0, 0, 0);
      PL.shoveCd = 0; PL.shoveT = 0; PL.knifeT = 0; PL.held = false; PL.queued = false; PL.crouchToggle = false; PL.shake = 0; PL.dmgInd = [];
      SV.phase = 'prep'; SV.t = 1e9; SV.horde = null; SURV_DOWN.me = false; SON.thT = -9; T.steps.length = 0; T.groans.length = 0;
    };
    T.yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
    T.place = (x, y, z, yaw) => { E.pos.set(x, y, z); E.vel.set(0, 0, 0); E.vy = 0; PL.yaw = E.yaw = yaw; PL.pitch = E.pitch = -0.08; T.run(2 / 30); E.pos.x = x; E.pos.z = z; };
    T.spawn = (kind, x, z, hunt = true) => {
      const zb = zombieSpawn(kind, x, z, T.yawTo(x, z, E.pos.x, E.pos.z)); if (!zb) return null;
      if (hunt) { zb.zTgt = E; zb.zLostT = MATCH.time; zb.zs = 'hunt'; }
      zb.zProg.copy(zb.pos);
      return zb;
    };
    T.hit = (z, d) => { const dir = new V3(z.pos.x - E.pos.x, 0, z.pos.z - E.pos.z).normalize(); z.lastForce = { dir: dir.clone(), mag: 4, lift: 1, part: 'body' }; applyDamage(z, d, E, 'M4A1', false, dir); };
    T.d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    // un coin plat et dégagé de rayon r autour de (x, z) au niveau y0 : ni boîte de collision, ni rampe, ni prop, ni meuble, ni maïs (il
    // arrête le regard des morts : cornBlocks)
    T.flat = (x, z, y0, r) => {
      const C = CURMAP.def.corn; if (C && x > C.x0 - r - 1 && x < C.x1 + r + 1 && z > C.z0 - r - 1 && z < C.z1 + r + 1) return false;
      for (let a = 0; a < 12; a++) for (const rr of [0.01, r * 0.5, r]) {
        const px = x + Math.cos((a * Math.PI) / 6) * rr, pz = z + Math.sin((a * Math.PI) / 6) * rr;
        if (Math.abs(groundHeight(px, pz, y0 + 0.4, 0.3) - y0) > 0.06) return false;
      }
      for (const c of queryBoxes(x - r, z - r, x + r, z + r)) { if (c.ray || c.y1 <= y0 + 0.12 || c.y0 >= y0 + 1.9) continue; if (Math.hypot(clamp(x, c.x0, c.x1) - x, clamp(z, c.z0, c.z1) - z) < r) return false; }
      for (const rp of RAMPS) if (Math.hypot(clamp(x, rp.x0, rp.x1) - x, clamp(z, rp.z0, rp.z1) - z) < r + 1) return false;
      for (const b of PHYS.bodies || []) if (b.state !== 0 && Math.abs(b.p.y - y0) < 2.5 && Math.hypot(b.p.x - x, b.p.z - z) < r + 0.6) return false;
      for (const p of SURV.props) if (p.hp > 0 && survPropDist(p, { x, z }) < r) return false;
      return true;
    };
    // le coin dégagé le plus proche du départ des survivants, d'où part une ligne dégagée de 22 m
    T.lane = (x, z, len) => {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2; let ok = true;
        for (let s = 2; s <= len && ok; s += 1) ok = T.flat(x + Math.cos(a) * s, z + Math.sin(a) * s, 0, 0.5);
        if (ok) return a;
      }
      return null;
    };
    T.spot = (r) => {
      const sp = CURMAP.def.spawns[0], C = [];
      for (let x = Math.ceil(MAP.x0 + r + 2); x <= MAP.x1 - r - 2; x += 1.5) for (let z = Math.ceil(MAP.z0 + r + 2); z <= MAP.z1 - r - 2; z += 1.5) C.push([x, z, Math.hypot(x - sp[0], z - sp[1])]);
      C.sort((a, b) => a[2] - b[2]);
      for (const [x, z] of C) { if (!T.flat(x, z, 0, r)) continue; const a = T.lane(x, z, 22); if (a !== null) return [x, z, a]; }
      return null;
    };
  });

  // l'ambiance démarre quand ses paquets sont décodés (lents sans interface : jusqu'à trois minutes)
  const t0 = Date.now();
  while (Date.now() - t0 < 180000 && !(await page.evaluate(() => !!AMB.out))) await sleep(500);
  out.ambiance = await page.evaluate(() => ({ demarree: !!AMB.out, paquets: AMB.pack, attente: 0 }));
  out.ambiance.attente = Math.round((Date.now() - t0) / 1000);
  if (!out.ambiance.demarree) fails.push('l’ambiance de la carte ne démarre pas (paquets ' + JSON.stringify(out.ambiance.paquets) + ')');
  // le calcul des banques (au chargement de la carte, sur le fil principal) : en ms, trois fois, le plus court et le plus long, pour mémoire
  // (le plus court : le calcul seul ; le plus long peut porter un ramassage de la mémoire de la page ; la machine des bancs est partagée :
  // rien n'échoue là-dessus)
  out.banquesMs = await page.evaluate(() => {
    const B = {};
    for (const [k, f] of [['z_scrape', sonScrapeBank], ['z_cricket', sonCricketBank], ['z_frog', sonFrogBank], ['z_buzz', sonBuzzBank], ['z_chime', sonChimeBank]]) {
      let lo = 1e9, hi = 0;
      for (let r = 0; r < 3; r++) { const t = performance.now(); f(); const ms = performance.now() - t; lo = Math.min(lo, ms); hi = Math.max(hi, ms); }
      B[k] = [+lo.toFixed(1), +hi.toFixed(1)];
    }
    return B;
  });

  const S = await page.evaluate(() => __T.spot(4.5));
  out.coin = S;
  if (!S) fails.push('aucun coin dégagé de 4,5 m avec une ligne dégagée de 22 m');
  else {
    // ---------- PAS ----------
    await step('pasCoureur', ([x, z, a]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, T.yawTo(x, z, x + Math.cos(a), z + Math.sin(a)));
      const r = T.spawn('runner', x + Math.cos(a) * 21, z + Math.sin(a) * 21);
      const s0 = SON.steps; let minD = 1e9;
      T.run(3, () => { E.health = 1e6; minD = Math.min(minD, T.d2(r.pos, E.pos)); });
      const n = T.steps.filter((s) => s.i === ZOMBIES.indexOf(r)).length;
      if (n < 8) F.push('un coureur qui chasse 3 s ne fait que ' + n + ' appels de sfxStep (au moins 8)');
      if (!(minD > 1.5)) F.push('mise en place : le coureur arrive au contact avant la fin (' + minD.toFixed(1) + ' m)');
      return { out: { appels: n, joues: SON.steps - s0, plusPres: +minD.toFixed(1), sol: surfaceAt(r.pos) }, fails: F };
    }, S);
    await step('pasVingt', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      let n = 0;
      for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2 + 0.1, r = 5 + (k % 5) * 2.2; if (T.spawn(k % 3 === 0 ? 'runner' : 'shambler', x + Math.cos(a) * r, z + Math.sin(a) * r)) n++; }
      T.run(5, () => { E.health = 1e6; });
      const ts = T.steps.map((s) => s.t); let worst = 0;
      for (let i = 0; i < ts.length; i++) { let c = 0; for (let j = i; j < ts.length && ts[j] - ts[i] < 1 - 1e-6; j++) c++; worst = Math.max(worst, c); }
      const loin = T.steps.filter((s) => s.i < 0 || s.rank >= 6 || s.d >= 22).length, auteurs = new Set(T.steps.map((s) => s.i)).size;
      if (n < 20) F.push('mise en place : ' + n + ' morts seulement');
      if (ts.length < 20) F.push('vingt morts autour du joueur ne font que ' + ts.length + ' pas en 5 s');
      if (worst > 12) F.push(worst + ' pas dans une même seconde (au plus 12)');
      if (loin) F.push(loin + ' pas d’un mort hors des six plus proches ou au-delà de 22 m');
      return { out: { morts: n, pas: ts.length, parSecondeAuPlus: worst, auteurs, horsDesSix: loin }, fails: F };
    }, S);

    // ---------- SORTES ----------
    await step('brute', ([x, z, a]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      const b = T.spawn('brute', x + Math.cos(a) * 7, z + Math.sin(a) * 7);
      PL.shake = 0; const th0 = SON.thump; let at = null, d = null;
      T.run(2, () => { E.health = 1e6; if (at === null && SON.thump > th0) { at = PL.shake; d = T.d2(b.pos, E.pos); return false; } });
      if (at === null) F.push('la brute ne pose pas le pied en 2 s');
      else if (!(at > 0)) F.push('un pas de brute à ' + d.toFixed(1) + ' m ne fait pas trembler la vue');
      // loin : à 16 m, des pas, mais pas de tremblement
      T.reset(); T.place(x, 0, z, 0);
      const b2 = T.spawn('brute', x + Math.cos(a) * 16, z + Math.sin(a) * 16);
      PL.shake = 0; const th1 = SON.thump; let maxS = 0, minD = 1e9;
      T.run(1.5, () => { E.health = 1e6; maxS = Math.max(maxS, PL.shake); minD = Math.min(minD, T.d2(b2.pos, E.pos)); });
      if (SON.thump === th1) F.push('la brute à 16 m ne pose pas le pied');
      if (maxS > 0 && minD > 10.5) F.push('un pas de brute à plus de 10 m fait trembler la vue (' + maxS.toFixed(2) + ')');
      return { out: { tremblementPres: at, distance: d && +d.toFixed(1), coupsLoin: SON.thump - th1, tremblementLoin: maxS, plusPresLoin: +minD.toFixed(1) }, fails: F };
    }, S);
    await step('rampant', ([x, z, a]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      const c = T.spawn('crawler', x + Math.cos(a) * 6, z + Math.sin(a) * 6);
      const s0 = SON.scr;
      T.run(3, () => { E.health = 1e6; });
      const pas = T.steps.filter((s) => s.i === ZOMBIES.indexOf(c)).length;
      if (SON.scr - s0 < 2) F.push('le rampant ne racle que ' + (SON.scr - s0) + ' fois en 3 s');
      if (pas) F.push('le rampant fait ' + pas + ' pas (sfxStep) au lieu de racler');
      return { out: { raclements: SON.scr - s0, pas, banque: sfxHas('z_scrape') }, fails: F };
    }, S);
    await step('hurlement', ([x, z, a]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      const r = T.spawn('runner', x + Math.cos(a) * 6, z + Math.sin(a) * 6, false); r.zSenseT = 0;
      T.run(1.5, () => { E.health = 1e6; });
      const ri = ZOMBIES.indexOf(r), hr = T.groans.filter((g) => g.i === ri && g.k === 'howl').length, prise = r.zTgt === E;
      // il perd sa proie et la reprend aussitôt (deux vivants côte à côte) : moins de 8 s après, il grogne sans hurler
      r.zTgt = null; r.zSenseT = 0;
      T.run(0.5, () => { E.health = 1e6; });
      const hr2 = T.groans.filter((g) => g.i === ri && g.k === 'howl').length - hr, rs2 = T.groans.filter((g) => g.i === ri && g.k === 'spot').length, reprise = r.zTgt === E;
      T.reset(); T.place(x, 0, z, 0);
      const s = T.spawn('shambler', x + Math.cos(a) * 6, z + Math.sin(a) * 6, false); s.zSenseT = 0;
      T.run(1.5, () => { E.health = 1e6; });
      const si = ZOMBIES.indexOf(s), hs = T.groans.filter((g) => g.i === si && g.k === 'howl').length, vs = T.groans.filter((g) => g.i === si && g.k === 'spot').length;
      if (!prise) F.push('mise en place : le coureur ne prend pas le joueur pour proie');
      else if (hr !== 1) F.push('le coureur qui prend sa proie hurle ' + hr + ' fois (une attendue)');
      if (!reprise) F.push('mise en place : le coureur ne reprend pas sa proie');
      else if (hr2 || rs2 !== 1) F.push('le coureur qui reprend sa proie 1,5 s après hurle ' + hr2 + ' fois et grogne ' + rs2 + ' fois (un grognement attendu)');
      if (hs) F.push('le marcheur hurle comme un coureur');
      return { out: { coureur: hr, proie: prise, repriseHurle: hr2, repriseGrogne: rs2, marcheurHurle: hs, marcheurGrogne: vs }, fails: F };
    }, S);

    // ---------- MENACE ----------
    // (le mot de la première fois, « Dans votre dos ! » : remis à zéro avant chaque mesure, il doit venir avec l'entrée ambre, et seulement
    // avec elle ; les vingt morts de pasVingt l'ont déjà dit une fois)
    const menace = ([x, z, , dz]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      // (cap 0 : le joueur regarde vers -z ; dz > 0 : le mort est dans son dos)
      const m = T.spawn('shambler', x, z + dz); m.zSpd = 1.1;
      const th0 = SON.th, g0 = SON.gasp; let wu = 0;
      SON.tipTh = 0; $('msg').textContent = '';
      T.run(2.5, () => { E.health = 1e6; PL.yaw = E.yaw = 0; if (m.zWu > 0) wu++; });
      const th = PL.dmgInd.filter((k) => k.th).length, A = PL.dmgInd.find((k) => k.th);
      return { out: { entreesAmbre: th, compteur: SON.th - th0, souffles: SON.gasp - g0, imagesEnElan: wu, mot: $('msg').textContent, motAttendu: _t('Dans votre dos !'), motDit: SON.tipTh, arc: A ? +A.t.toFixed(2) : null }, fails: F };
    };
    const dos = await step('menaceDos', menace, S.concat([1.0]));
    if (dos) {
      if (!dos.imagesEnElan) fails.push('menaceDos : mise en place, le marcheur n’arme pas son coup');
      else if (dos.entreesAmbre !== 1 || dos.souffles !== 1) fails.push('menaceDos : ' + dos.entreesAmbre + ' entrées ambre et ' + dos.souffles + ' souffles (une et un attendus)');
      else if (dos.mot !== dos.motAttendu || dos.motDit !== 1) fails.push('menaceDos : la première menace ne le dit pas (« ' + dos.mot + ' »)');
    }
    const face = await step('menaceFace', menace, S.concat([-1.0]));
    if (face) {
      if (!face.imagesEnElan) fails.push('menaceFace : mise en place, le marcheur n’arme pas son coup');
      else if (face.entreesAmbre || face.souffles) fails.push('menaceFace : ' + face.entreesAmbre + ' entrées ambre devant le joueur (aucune attendue)');
      else if (face.mot || face.motDit) fails.push('menaceFace : un mot sans menace (« ' + face.mot + ' »)');
    }

    // ---------- BOURDON ----------
    await step('bourdon', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0); Settings.music = 0.5;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2, r = 13 + (k % 3) * 2.5; T.spawn('shambler', x + Math.cos(a) * r, z + Math.sin(a) * r); }
      T.run(3, () => { E.health = 1e6; });
      const R = { niveau: +SON.dl.toFixed(3), enChasse: SON.dn, noeuds: !!SON.dr };
      if (!(SON.dl > 0.5)) F.push('8 morts en chasse à moins de 25 m : niveau ' + SON.dl.toFixed(2) + ' (plus de 0,5 attendu)');
      if (SON.dn < 8) F.push('mise en place : ' + SON.dn + ' morts en chasse comptés');
      return { out: R, fails: F };
    }, S);
    // le gain réel de la nappe, la partie menée dans la page au rythme de ses minuteries (une image toutes les 33 ms environ, comme en
    // partie ; un aller-retour du banc par image, sur une machine chargée, les espaçait parfois de plus d'une seconde) jusqu'à ce que le
    // son ait avancé de 1,2 s : le gain d'un nœud ne bouge qu'avec le temps du son, et les mesures d'avant ont lancé en un instant de ce
    // temps des centaines de sons, qu'une machine chargée rend moins vite que le temps réel (la galerie, deux fois de suite : rien rendu
    // en une seconde, le gain lu à 0). 40 s au plus ; l'écart le plus long entre deux images, le temps du son et le temps réel passés sont
    // notés (la veille de sonDroneSet compte en temps du son : la nappe que plus rien ne tient se tait 1,5 s de son plus tard)
    await page.evaluate(async () => {
      const a0 = AU.ctx.currentTime, w0 = performance.now(); let last = w0, gap = 0, n = 0;
      while (AU.ctx.currentTime - a0 < 1.2 && performance.now() - w0 < 40000) {
        __T.run(1 / 30, () => { PL.ent.health = 1e6; }); n++;
        await new Promise((r) => setTimeout(r, 33));
        const t = performance.now(); gap = Math.max(gap, t - last); last = t;
      }
      __T.gain = { images: n, ecartMaxMs: Math.round(gap), sonS: +(AU.ctx.currentTime - a0).toFixed(2), reelS: +((performance.now() - w0) / 1000).toFixed(1) };
    });
    await step('bourdonGain', () => {
      const F = [], g = SON.dr ? SON.dr.out.gain.value : -1, R = Object.assign({ gain: +g.toFixed(3), contexte: AU.ctx && AU.ctx.state }, __T.gain);
      if (R.sonS < 1.2) F.push('le son n’a avancé que de ' + R.sonS + ' s en ' + R.reelS + ' s (contexte audio ' + R.contexte + ')');
      else if (!(g > 0.05)) F.push('la nappe ne s’entend pas (gain ' + g + ', ' + JSON.stringify(R) + ')');
      return { out: R, fails: F };
    });
    await step('bourdonFin', ([x, z]) => {
      const T = __T, E = PL.ent, F = [];
      SV.phase = 'wave'; SV.toSpawn = 0; SV.horde = null; SV.wave = Math.max(1, SV.wave);
      for (const zb of zombiesUp()) T.hit(zb, 5000);
      let clearT = null;
      T.run(2, () => { E.health = 1e6; if (SV.phase === 'prep') { clearT = MATCH.time; return false; } });
      if (clearT === null) { F.push('mise en place : la vague ne finit pas'); return { out: {}, fails: F }; }
      T.run(6, () => { E.health = 1e6; if (MATCH.time >= clearT + 5) return false; });
      const lv = SON.dl;
      if (!(lv < 0.1)) F.push('5 s après la fin de la vague, niveau ' + lv.toFixed(3) + ' (moins de 0,1 attendu)');
      // la musique à 0 : rien, et la nappe s'éteint
      Settings.music = 0; T.reset(); T.place(x, 0, z, 0);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2, r = 13 + (k % 3) * 2.5; T.spawn('shambler', x + Math.cos(a) * r, z + Math.sin(a) * r); }
      let maxL = 0;
      T.run(3.5, () => { E.health = 1e6; maxL = Math.max(maxL, SON.dl); });
      const R = { apresFin: +lv.toFixed(3), musiqueZero: maxL, enChasse: SON.dn, nappe: !!SON.dr };
      if (maxL !== 0) F.push('musique à 0 : niveau ' + maxL);
      if (SON.dr) F.push('musique à 0 : la nappe joue encore');
      Settings.music = 0.5; T.reset();
      return { out: R, fails: F };
    }, S);

    // ---------- AMBIANCES ----------
    if (MAP === 'ferme') {
      await step('nuit', ([x, z, a]) => {
        const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
        const bank = (id) => SFX.bank.get(id) || [], ofBank = (id) => AMB.loops.filter((L) => bank(id).includes(L.v.e)).length;
        const R = { grillons: ofBank('z_cricket'), grenouilles: ofBank('z_frog'), groupe: !!(AMB.grp && AMB.grp.cri), lit: !!AMB.bed && bank('a_bed').includes(AMB.bed.e), ponctuels: (AMB.def.spots || []).map((s) => s.id) };
        T.run(8, () => { E.health = 1e6; });
        R.calme = +SON.cri.toFixed(3);
        // un mort, immobile, à 10 m (le mot de la première fois remis à zéro : il doit venir avec le silence)
        SON.tipCri = 0; $('msg').textContent = '';
        const m = T.spawn('shambler', x + Math.cos(a) * 10, z + Math.sin(a) * 10); m.zSpd = 0;
        const t0 = MATCH.time; let tq = null;
        T.run(2, () => { E.health = 1e6; if (tq === null && SON.cri < 0.05) tq = MATCH.time - t0; });
        R.seTaisentEn = tq === null ? null : +tq.toFixed(2); R.distance = +T.d2(m.pos, E.pos).toFixed(1);
        R.mot = $('msg').textContent; R.motDit = SON.tipCri;
        if (R.mot !== _t('Les grillons se sont tus. Un mort approche.') || R.motDit !== 1) F.push('le premier silence des grillons ne se dit pas (« ' + R.mot + ' »)');
        if (R.grillons < 4) F.push(R.grillons + ' grillons sur les champs (4 attendus)');
        if (R.grenouilles < 1) F.push('pas de grenouilles à l’abreuvoir');
        if (!R.groupe) F.push('pas de groupe « cri » dans l’ambiance');
        if (!R.lit) F.push('le lit de Holloway n’est plus a_bed');
        if (R.ponctuels.length !== 4) F.push('les ponctuels de Holloway ont changé ' + JSON.stringify(R.ponctuels));
        if (!(R.calme > 0.9)) F.push('sans mort autour, les grillons sont à ' + R.calme);
        if (tq === null || tq > 1) F.push('les grillons ne se taisent pas en 1 s (' + tq + ')');
        return { out: R, fails: F };
      }, S);
      await audioWait(0.7);
      await step('nuitRetour', () => {
        const T = __T, E = PL.ent, F = [], g0 = AMB.grp && AMB.grp.cri ? AMB.grp.cri.gain.value : -1;
        if (!(g0 >= 0 && g0 < 0.05)) F.push('le gain réel du groupe des grillons reste à ' + g0);
        for (const z of ZOMBIES) zombieStow(z);
        const t0 = MATCH.time; let tr = null;
        T.run(10, () => { E.health = 1e6; if (SON.cri > 0.8) { tr = MATCH.time - t0; return false; } });
        if (tr === null) F.push('les grillons ne reprennent pas 10 s après le départ du mort');
        return { out: { gainTus: +g0.toFixed(4), reprennentEn: tr === null ? null : +tr.toFixed(2) }, fails: F };
      });
      await audioWait(1.5);
      await step('nuitGain', () => {
        const F = [], g = AMB.grp && AMB.grp.cri ? AMB.grp.cri.gain.value : -1;
        if (!(g > 0.5)) F.push('le gain réel du groupe des grillons reste à ' + g + ' après leur retour');
        return { out: { gain: +g.toFixed(3) }, fails: F };
      });
      // un second silence : les grillons se taisent encore, le mot ne revient pas (une fois par partie)
      await step('nuitUneFois', ([x, z, a]) => {
        const T = __T, E = PL.ent, F = []; $('msg').textContent = '';
        const m = T.spawn('shambler', x + Math.cos(a) * 10, z + Math.sin(a) * 10); m.zSpd = 0;
        let tq = null; const t0 = MATCH.time;
        T.run(2, () => { E.health = 1e6; if (tq === null && SON.cri < 0.05) tq = MATCH.time - t0; });
        const R = { seTaisentEn: tq === null ? null : +tq.toFixed(2), mot: $('msg').textContent };
        if (tq === null || tq > 1) F.push('au second mort, les grillons ne se taisent pas en 1 s (' + tq + ')');
        if (R.mot) F.push('le mot des grillons revient au second silence (« ' + R.mot + ' »)');
        T.reset();
        return { out: R, fails: F };
      }, S);
    } else {
      await step('galerie', () => {
        const F = [], S = AMB.def, bank = (id) => SFX.bank.get(id) || [], ofBank = (id) => AMB.loops.filter((L) => bank(id).includes(L.v.e));
        const spots = (S.spots || []).map((s) => s.id), loops = (typeof S.loops === 'function' ? S.loops() : S.loops || []).map((l) => l.id);
        const fontaine = ofBank('a_fountain').map((L) => [+L.p.x.toFixed(2), +L.p.y.toFixed(2), +L.p.z.toFixed(2)]);
        const chime = (S.spots || []).find((s) => s.id === 'z_chime'), at = chime && chime.at ? chime.at() : null;
        const R = { paquets: AMB.pack, ponctuels: spots, boucles: loops, oiseauxGardes: sfxHas('a_bird'), litHum: !!AMB.bed && bank('a_hum').includes(AMB.bed.e), fontaine, neons: ofBank('z_buzz').length, groupeNeons: !!(AMB.grp && AMB.grp.buzz), carillon: chime ? { every: chime.every, sources: Array.isArray(at) ? at.length : 0, banque: sfxHas('z_chime') } : null };
        if (spots.concat(loops).some((id) => /bird/.test(id))) F.push('un oiseau dans l’ambiance de la galerie ' + JSON.stringify(spots.concat(loops)));
        if (R.oiseauxGardes) F.push('la banque a_bird reste en mémoire');
        if (!R.litHum) F.push('le lit de la galerie n’est pas a_hum');
        if (fontaine.length !== 1 || Math.hypot(fontaine[0][0] + 4.5, fontaine[0][2]) > 0.5) F.push('la fontaine n’est pas une source au centre de l’atrium ' + JSON.stringify(fontaine));
        if (R.neons < 3 || !R.groupeNeons) F.push('néons : ' + R.neons + ' sources, groupe ' + R.groupeNeons);
        if (!chime || chime.every[0] !== 90 || chime.every[1] !== 180 || !R.carillon.banque || R.carillon.sources < 2) F.push('le carillon de la sono ' + JSON.stringify(R.carillon));
        return { out: R, fails: F };
      });
      // les néons suivent le courant : 1 avec le groupe électrogène, 0,25 sur l'éclairage de secours, 0 dans le noir (le groupe qui cale)
      await step('neons', () => {
        const T = __T, F = [], R = {}, was = [SV.power, SV.blackT];
        SV.power = true; SV.blackT = 0; T.run(0.3); R.courant = AMB.gv.buzz;
        SV.power = false; T.run(0.3); R.secours = AMB.gv.buzz;
        SV.blackT = 5; T.run(0.3); R.noir = AMB.gv.buzz;
        SV.power = was[0]; SV.blackT = was[1]; T.run(0.3); R.ensuite = AMB.gv.buzz;
        if (R.courant !== 1 || R.secours !== 0.25 || R.noir !== 0) F.push('néons : ' + JSON.stringify(R) + ' (1 avec le courant, 0,25 sur le secours, 0 dans le noir)');
        return { out: R, fails: F };
      });
    }

    // ---------- NŒUDS : une longue partie, en temps réel ----------
    // (les mesures d'avant ont couru le temps de la partie sans que celui du son avance : leurs sons, lancés au même instant, jouent encore ;
    // on les laisse finir : trois secondes du temps du son)
    out.attenteSon = await audioWait(3);
    await page.evaluate(([x, z, a]) => {
      const T = __T; T.reset(); T.place(x, 0, z, 0);
      SV.t = 2; SV.wave = 0; SV.toSpawn = 0; SVSTAT.bestWave = 0;
      T.long = { samples: [], kills: 0, killT: 0, sT: MATCH.time, t0: MATCH.time, chimes: 0, loops0: AMB.loops.length, made0: __aspy.made, addT: 0, added: 0, maxUp: 0 };
      const KINDS = ['shambler', 'runner', 'shambler', 'crawler', 'brute', 'shambler', 'runner'];
      const oc = sfxEmitter;
      sfxEmitter = function (id) { if (id === 'z_chime') T.long.chimes++; return oc.apply(this, arguments); };
      T.tick = (n) => {
        const E = PL.ent, L = T.long;
        for (let i = 0; i < n; i++) {
          E.health = 1e6; E.downed = false;
          // une préparation courte ; au contact, un mort par seconde tombe : les vagues avancent, la foule reste
          if (SV.phase === 'prep' && SV.t > 3) SV.t = 3;
          // des cycles d'une minute : 40 s de foule, puis 20 s où elle s'épuise (le plus proche abattu toutes les 0,5 s, où qu'il soit) :
          // la vague finit, la préparation, la suivante
          const crowd = (MATCH.time - L.t0) % 60 < 40;
          if (MATCH.time - L.killT > (crowd ? 1 : 0.5)) {
            let z = null, bd = crowd ? 1.6 : 1e9;
            for (const q of zombiesUp()) { const d = T.d2(q.pos, E.pos); if (d < bd) { bd = d; z = q; } }
            if (z) { T.hit(z, 5000); L.kills++; L.killT = MATCH.time; }
          }
          // la foule, en plus des vagues : jusqu'à 16 morts debout, un de plus toutes les 2 s, le long de la ligne dégagée, à 12 à 21 m
          if (crowd && MATCH.time - L.addT > 2 && zombiesUp().length < 16) {
            const b = a + rand(-0.35, 0.35), r = rand(12, 21);
            if (T.spawn(KINDS[L.added % KINDS.length], x + Math.cos(b) * r, z + Math.sin(b) * r)) L.added++;
            L.addT = MATCH.time;
          }
          L.maxUp = Math.max(L.maxUp, zombiesUp().length);
          matchTick(1 / 30, true); sfxTick(1 / 30);
          if (MATCH.time - L.sT >= 1) { L.sT = MATCH.time; L.samples.push([Math.round(MATCH.time - L.t0), __aspy.count(), __aspy.live.size, zombiesUp().length, SON.steps, +SON.dl.toFixed(2), AMB.loops.length, SV.wave, +AU.ctx.currentTime.toFixed(2)]); }
        }
      };
    }, S);
    // (les sons d'une salve d'images partent tous au même instant du contexte audio : des salves de 6 images au plus les étalent comme en
    // partie ; une machine trop chargée pour suivre allonge la partie en temps réel, sans entasser ses sons. Comme en partie, dont le pas
    // est borné, un retard de plus de 0,2 s ne se rattrape pas : il est oublié. Rattrapé en salves serrées, après une page figée un moment,
    // il lance en une fraction de seconde du temps du son les sons de plusieurs secondes de partie, ce que la partie ne fait jamais (sur
    // une machine très chargée, la galerie a passé une fois 324 nœuds). Le retard oublié et la plus grande avance de la partie sur le son
    // sont notés)
    const DUR = SON_MIN * 60, w0 = Date.now(); let sim = 0, lag = 0;
    while (sim < DUR) {
      let want = (Date.now() - w0) / 1000 - lag;
      if (want - sim > 0.2) { lag += want - sim - 0.2; want = sim + 0.2; }
      if (sim < want) { const n = Math.max(1, Math.min(6, Math.round((want - sim) * 30))); await page.evaluate((n) => __T.tick(n), n); sim += n / 30; }
      else await sleep(Math.min(50, (sim - want) * 1000 + 5));
    }
    const real = (Date.now() - w0) / 1000;
    const L = await page.evaluate(() => { const L = __T.long; return { samples: L.samples, kills: L.kills, chimes: L.chimes, loops0: L.loops0, loops: AMB.loops.length, ambiance: !!AMB.out, made: __aspy.made - L.made0, wave: SV.wave, added: L.added, maxUp: L.maxUp, steps: SON.steps }; });
    const C = L.samples.map((s) => s[1]), max = Math.max(...C), mean = C.reduce((a, b) => a + b, 0) / Math.max(1, C.length);
    const m1 = C.slice(0, 60), mN = C.slice(-60), avg = (a) => Math.round(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length));
    const top = L.samples.reduce((a, s) => (s[1] > a[1] ? s : a), [0, -1]);
    // l'avance de la partie sur le son : sur trois secondes de partie, le plus grand rapport du temps de la partie à celui du son (1 : la
    // partie suit le son ; au-dessus, ses sons s'entassent)
    let avance = 0;
    for (let k = 3; k < L.samples.length; k++) { const da = L.samples[k][8] - L.samples[k - 3][8], dg = L.samples[k][0] - L.samples[k - 3][0]; if (da > 0) avance = Math.max(avance, dg / da); }
    out.noeuds = { minutes: SON_MIN, tempsReel: Math.round(real), retardOublie: +lag.toFixed(1), avanceSurLeSon: +avance.toFixed(2), plafond: NODE_CAP, max, moyenne: Math.round(mean), premiereMinute: avg(m1), derniereMinute: avg(mN), auMax: { t: top[0], sources: top[2], morts: top[3], bourdon: top[5] }, creesParSeconde: Math.round(L.made / Math.max(1, real)), abattus: L.kills, ajoutes: L.added, deboutAuPlus: L.maxUp, vague: L.wave, carillons: L.chimes / 3, boucles: [L.loops0, L.loops], echantillons: C.length };
    if (!(max < NODE_CAP)) fails.push('noeuds : ' + max + ' nœuds audio vivants (plafond ' + NODE_CAP + ')');
    if (C.length < DUR * 0.9) fails.push('noeuds : ' + C.length + ' mesures sur ' + DUR + ' s');
    if (L.loops !== L.loops0 || !L.ambiance) fails.push('noeuds : l’ambiance a perdu ses boucles (' + L.loops0 + ' puis ' + L.loops + ')');
    if (L.wave < Math.min(3, SON_MIN)) fails.push('noeuds : mise en place, la partie ne dépasse pas la vague ' + L.wave);
    // (le premier carillon sonne de 18 à 126 s après le départ de l'ambiance, le temps de l'ambiance ne court que dans la longue partie)
    if (MAP === 'galerie' && DUR >= 130 && L.chimes < 3) fails.push('noeuds : le carillon de la sono ne sonne pas en ' + SON_MIN + ' minutes');
  }

  console.log(JSON.stringify(out, null, 1));
  const errs = logs.filter((l) => l.includes('pageerror'));
  if (errs.length) { console.log(errs.slice(0, 10).join('\n')); fails.push('erreurs dans la page'); }
  await browser.close();
  if (fails.length) { console.log('ÉCHEC (' + MAP + ') :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS survie-son (' + MAP + ') : rien à signaler');
})();
