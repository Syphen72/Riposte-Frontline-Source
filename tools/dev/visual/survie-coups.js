/* Corps à corps de la survie (Breachline 6.4 : src/07ga-corps-a-corps.js) : node survie-coups.js   (MAP=ferme par défaut, MAP=galerie ; PAGE=autre version)
   Dans la vraie boucle de partie (matchTick), en solo sans compagnon, sur un coin dégagé de la carte trouvé au départ :
   - ÉLAN : un marcheur à 1 m ne mord pas avant 0,45 s, après au moins 12 images où le paquet de l'hôte porte le bit d'élan (a[11] bit 1) ;
   - RECUL : reculer au pas pendant l'élan le fait frapper dans le vide (pas de morsure, un coup dans le vide compté) ;
   - CONTRE : 40 points de dégâts pendant l'élan d'un marcheur l'annulent (il vacille, pas de morsure) ;
   - ANNEAU : dix morts autour du joueur mettent au moins 1 s à passer de la première morsure à 100 points de dégâts, jamais plus de quatre
     en élan à la fois ;
   - PRISE : tenu par un marcheur, le joueur (course et saut demandés) fait au plus 40 % de la distance qu'il ferait au pas, sans courir ni sauter ;
   - BRUTE : son coup repousse le joueur d'au moins 1 m (et la vue tremble) ;
   - FEU : sous le feu continu d'un AK-47 comme d'un M4A1, une brute vacille avant 3 s ; sous l'AK, elle couvre au moins 2,5 m en 1,2 s ;
   - PLOMBS : quatre plombs de 20 d'une même décharge font vaciller un marcheur (un seul, non) ;
   - BOURRADE : un appui bref sur le bouton couteau repousse d'au moins 1 m chacun trois marcheurs dans le cône ; une brute recule à peine et
     c'est le joueur qui recule ; un rampant finit sur le dos (a[7] = 5) ;
   - COUTEAU : la bourrade puis le couteau tuent un marcheur (cause 4) ; de face, sans vaciller, le couteau ne fait que 75 et le fait vaciller ;
   - FENÊTRE : un mort qui enjambe une fenêtre finit dehors après une bourrade (ferme ; la galerie n'a pas de fenêtre : un pas scripté) ;
   - BASCULE : poussé contre le garde-corps de la galerie, la margelle du puits ou le garde-corps du fenil, un mort meurt d'une chute (a[9] = 2)
     et rapporte 50 points de plus ; en haut d'un escalier mécanique, rien ne bascule ;
   - TOUT : aucune erreur dans la page. */
const { openGame } = require('./common');
const MAP = process.env.MAP || 'ferme';
(async () => {
  const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1 }, noHdri: true, page: process.env.PAGE });
  const fails = [], out = {};
  // outils dans la page : boucle, remise à zéro, placement, apparition, paquet de l'hôte, coin dégagé
  await page.evaluate(() => {
    LOCK.fallback = true; startMatch({});
    const E = PL.ent, T = (window.__T = {});
    T.run = (sec, f) => { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { if (f && f(i) === false) return i; matchTick(1 / 30, true); } return n; };
    T.bites = [];
    const oh = zombieHit; zombieHit = (z, V) => { const h0 = V.health; oh(z, V); T.bites.push({ t: MATCH.time, z: ZOMBIES.indexOf(z), k: z.zAtkK, dmg: h0 - V.health, me: V === E }); };
    T.reset = () => {
      for (const z of ZOMBIES) zombieStow(z);
      for (const k in KEYS) KEYS[k] = false;
      Object.assign(E, { zGrabT: 0, zGrabBy: null, kbx: 0, kbz: 0, vy: 0, downed: false, health: 1e6, zWuAt: undefined, crouch: false }); E.vel.set(0, 0, 0);
      PL.shoveCd = 0; PL.shoveT = 0; PL.knifeT = 0; PL.knifeBtn = null; PL.knifeOut = false; PL.held = false; PL.queued = false; PL.knifeTarget = null; PL.crouchToggle = false; PL.shake = 0;
      SV.phase = 'prep'; SV.t = 1e9; SURV_DOWN.me = false; T.bites.length = 0;
    };
    T.yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
    T.place = (x, y, z, yaw) => { E.pos.set(x, y, z); E.vel.set(0, 0, 0); E.vy = 0; PL.yaw = E.yaw = yaw; PL.pitch = E.pitch = -0.08; T.run(2 / 30); E.pos.x = x; E.pos.z = z; };
    T.spawn = (kind, x, z, y) => {
      const zb = zombieSpawn(kind, x, z, T.yawTo(x, z, E.pos.x, E.pos.z));
      if (y !== undefined) zb.pos.y = groundHeight(x, z, y + 0.5, 0.3);
      zb.zTgt = E; zb.zLostT = MATCH.time; zb.zs = 'hunt'; zb.zProg.copy(zb.pos);
      return zb;
    };
    T.snap = (z) => { SV.zT = 0; const s = survNetSnap(performance.now()); const i = ZOMBIES.indexOf(z); return s && s.z ? s.z.find((a) => a[0] === i) || null : null; };
    T.hit = (z, d, w) => { const dir = new V3(z.pos.x - E.pos.x, 0, z.pos.z - E.pos.z).normalize(); z.lastForce = { dir: dir.clone(), mag: 4, lift: 1, part: 'body' }; applyDamage(z, d, E, w || 'M4A1', false, dir); };
    T.press = () => { knifeButton(true); knifeButton(false); };
    T.d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    // un coin plat et dégagé de rayon r autour de (x, z) au niveau y0 : ni boîte de collision, ni rampe, ni prop, ni meuble
    T.flat = (x, z, y0, r) => {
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
    T.spot = (r) => {
      const sp = CURMAP.def.spawns[0], C = [];
      for (let x = Math.ceil(MAP.x0 + r + 2); x <= MAP.x1 - r - 2; x += 1.5) for (let z = Math.ceil(MAP.z0 + r + 2); z <= MAP.z1 - r - 2; z += 1.5) C.push([x, z, Math.hypot(x - sp[0], z - sp[1])]);
      C.sort((a, b) => a[2] - b[2]);
      for (const [x, z] of C) if (T.flat(x, z, 0, r)) return [x, z];
      return null;
    };
  });
  const step = async (name, fn, arg) => {
    try { const r = await page.evaluate(fn, arg); out[name] = r.out; for (const f of r.fails) fails.push(name + ' : ' + f); }
    catch (e) { fails.push(name + ' : exception ' + String(e && e.message || e).slice(0, 400)); }
  };
  const S = await page.evaluate(() => { const s = __T.spot(4.5); return s; });
  out.coin = S;
  if (!S) { fails.push('aucun coin dégagé de 4,5 m sur la carte'); }
  else {
    // ÉLAN : un marcheur à 1 m
    await step('elan', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      const zb = T.spawn('shambler', x, z - 1.0), t0 = MATCH.time; let wu = 0, first = null;
      T.run(1.5, () => { if (T.bites.length) { if (first === null) first = T.bites[0].t - t0; return; } const a = T.snap(zb); if (a && a[11] & 2) wu++; });
      if (first === null) F.push('le marcheur ne mord pas en 1,5 s');
      else if (first < 0.45) F.push('morsure à ' + first.toFixed(2) + ' s (avant 0,45 s)');
      if (wu < 12) F.push('bit d\'élan (a[11] bit 1) vu ' + wu + ' images avant la morsure (au moins 12)');
      return { out: { morsure: first && +first.toFixed(3), imagesElan: wu, sorte: T.bites[0] && T.bites[0].k }, fails: F };
    }, S);
    // RECUL : reculer au pas pendant l'élan
    await step('recul', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      const zb = T.spawn('shambler', x, z - 1.0), w0 = ZMSTAT.whiffs; T.run(2 / 30);
      const wu = zb.zWu > 0; KEYS.KeyS = true; T.run(0.7); KEYS.KeyS = false;
      if (!wu) F.push('pas d\'élan au départ');
      if (T.bites.length) F.push('le marcheur mord le joueur qui recule');
      if (ZMSTAT.whiffs - w0 < 1) F.push('aucun coup dans le vide compté');
      return { out: { elan: wu, morsures: T.bites.length, coupsDansLeVide: ZMSTAT.whiffs - w0, ecart: +T.d2(E.pos, zb.pos).toFixed(2) }, fails: F };
    }, S);
    // CONTRE : 40 points pendant l'élan
    await step('contre', ([x, z]) => {
      const T = __T, F = []; T.reset(); T.place(x, 0, z, 0);
      const zb = T.spawn('shambler', x, z - 1.0); T.run(3 / 30);
      const wu = zb.zWu > 0; T.hit(zb, 40); const after = { elan: +zb.zWu.toFixed(2), vacille: +zb.zStag.toFixed(2) };
      T.run(0.6);
      if (!wu) F.push('pas d\'élan avant la touche');
      if (after.elan > 0 || !(after.vacille > 0)) F.push('40 points pendant l\'élan ne l\'annulent pas : ' + JSON.stringify(after));
      if (T.bites.length) F.push('le marcheur mord quand même');
      return { out: { elanAvant: wu, apres: after, morsures: T.bites.length }, fails: F };
    }, S);
    // ANNEAU : dix marcheurs autour du joueur
    await step('anneau', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z, 0);
      const L = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; L.push(T.spawn('shambler', x + Math.cos(a) * 1.1, z + Math.sin(a) * 1.1)); }
      let maxWu = 0, maxBits = 0;
      T.run(5, () => { maxWu = Math.max(maxWu, L.filter((q) => q.alive && q.zWu > 0).length); SV.zT = 0; const s = survNetSnap(performance.now()); maxBits = Math.max(maxBits, s.z.filter((a) => a[6] && a[11] & 2).length); });
      const B = T.bites.filter((b) => b.me).sort((a, b) => a.t - b.t); let cum = 0, t100 = null;
      for (const b of B) { cum += b.dmg; if (cum >= 100 && t100 === null) t100 = b.t; }
      const first = B.length ? B[0].t : null, span = t100 !== null ? t100 - first : null;
      const near = L.filter((q) => q.alive && T.d2(q.pos, E.pos) < 1.45).length, held = L.filter((q) => q.alive && T.d2(q.pos, E.pos) >= 1.5 && T.d2(q.pos, E.pos) <= 2.5).length;
      if (span === null) F.push('pas 100 points de dégâts en 5 s (' + cum + ')');
      else if (span < 1.0) F.push('100 points de dégâts en ' + span.toFixed(2) + ' s après la première morsure (au moins 1 s)');
      if (maxWu > 4 || maxBits > 4) F.push('jusqu\'à ' + Math.max(maxWu, maxBits) + ' morts en élan à la fois (au plus 4)');
      return { out: { morsures: B.length, degats: cum, de1a100: span && +span.toFixed(2), maxElan: maxWu, maxBitsPaquet: maxBits, auContact: near, enAttente: held, sortes: [...new Set(B.map((b) => b.k))] }, fails: F };
    }, S);
    // PRISE : le pas tenu par un marcheur
    await step('prise', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset();
      T.place(x, 0, z + 3.8, 0); const a0 = E.pos.clone(); KEYS.KeyW = true; T.run(1.5); KEYS.KeyW = false; const free = T.d2(E.pos, a0);
      T.reset(); T.place(x, 0, z + 3.8, 0);
      const zb = T.spawn('shambler', x + 1.0, z + 3.8); const R0 = Math.random; Math.random = () => 0.1; T.run(2 / 30); Math.random = R0;
      let n = 0; while (!T.bites.length && n++ < 60) T.run(1 / 30);
      const grab = T.bites.length && T.bites[0].k === 'grab', held = E.zGrabT > 0, b0 = E.pos.clone();
      KEYS.KeyW = true; KEYS.ShiftLeft = true; let sprint = false, jumped = false;
      T.run(1.5, (i) => { KEYS.Space = i === 3; if (E.sprinting) sprint = true; if (E.vy > 0.5 || !E.onGround) jumped = true; });
      for (const k in KEYS) KEYS[k] = false;
      const moved = T.d2(E.pos, b0), ratio = moved / Math.max(0.01, free);
      if (!grab || !held) F.push('le marcheur n\'empoigne pas le joueur (' + (T.bites[0] && T.bites[0].k) + ')');
      if (!(ratio <= 0.4)) F.push('tenu, le joueur fait ' + Math.round(ratio * 100) + ' % de la distance libre (au plus 40 %)');
      if (sprint) F.push('le joueur tenu court'); if (jumped) F.push('le joueur tenu saute');
      return { out: { libre: +free.toFixed(2), tenu: +moved.toFixed(2), part: +ratio.toFixed(2), course: sprint, saut: jumped }, fails: F };
    }, S);
    // BRUTE : son coup repousse le joueur
    await step('brute', ([x, z]) => {
      const T = __T, E = PL.ent, F = []; T.reset(); T.place(x, 0, z + 1.5, 0);
      const zb = T.spawn('brute', x, z + 0.2), s0 = ZMSTAT.slams, p0 = E.pos.clone(); let tS = null, shake = 0, far = 0;
      T.run(2.2, () => { if (tS === null && ZMSTAT.slams > s0) { tS = MATCH.time; shake = PL.shake; } if (tS !== null) far = Math.max(far, T.d2(E.pos, p0)); });
      if (tS === null) F.push('la brute ne frappe pas');
      else { if (far < 1) F.push('le coup de la brute repousse le joueur de ' + far.toFixed(2) + ' m (au moins 1 m)'); if (!(shake > 1)) F.push('la vue ne tremble pas au coup de la brute (secousse ' + shake.toFixed(2) + ', au moins 1 ; les pas des brutes en donnent 0,85 au plus)'); }
      return { out: { coup: tS !== null, recul: +far.toFixed(2), secousse: +shake.toFixed(2), morsures: T.bites.length }, fails: F };
    }, S);
    // FEU : AK-47 et M4A1 sur une brute qui charge
    await step('feu', ([x, z]) => {
      const T = __T, E = PL.ent, F = [], R = {};
      // une allée dégagée de 10 m depuis le coin
      let dir = null;
      for (let k = 0; k < 16 && !dir; k++) { const a = (k / 16) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a); let ok = true; for (let s = 1; s <= 10.5 && ok; s += 0.75) ok = T.flat(x - ux * 3 + ux * s, z - uz * 3 + uz * s, 0, 0.9); if (ok) dir = [ux, uz]; }
      if (!dir) return { out: null, fails: ['aucune allée dégagée de 10 m'] };
      const [ux, uz] = dir, px = x - ux * 3, pz = z - uz * 3;
      for (const wid of ['ak47', 'm4']) {
        const W = WEAPONS[wid]; T.reset(); T.place(px, 0, pz, T.yawTo(px, pz, px + ux, pz + uz));
        const zb = T.spawn('brute', px + ux * 9.6, pz + uz * 9.6); T.run(0.6);
        const P0 = zb.pos.clone(), t0 = MATCH.time; let acc = 0, tStag = null, d12 = null, shots = 0;
        T.run(3, () => {
          zb.health = zb.maxHp;
          acc += 1 / 30; while (acc >= 60 / W.rpm) { acc -= 60 / W.rpm; T.hit(zb, W.dmg[0], W.name); shots++; }
          if (tStag === null && zb.zStag > 0) tStag = MATCH.time - t0;
          if (d12 === null && MATCH.time - t0 >= 1.2) d12 = T.d2(zb.pos, P0);
        });
        R[wid] = { vacilleA: tStag && +tStag.toFixed(2), metresEn12: d12 && +d12.toFixed(2), tirs: shots };
        if (tStag === null || tStag > 3) F.push(W.name + ' : la brute ne vacille pas en 3 s');
        if (wid === 'ak47' && !(d12 >= 2.5)) F.push('AK-47 : la brute ne couvre que ' + (d12 || 0).toFixed(2) + ' m en 1,2 s (au moins 2,5 m)');
      }
      return { out: R, fails: F };
    }, S);
    // PLOMBS : quatre de 20 d'une décharge
    await step('plombs', ([x, z]) => {
      const T = __T, F = []; T.reset(); T.place(x, 0, z, 0);
      const a = T.spawn('shambler', x - 1.5, z - 3), b = T.spawn('shambler', x + 1.5, z - 3); T.run(1 / 30);
      T.hit(a, 20, 'M1014'); const one = a.zStag > 0;
      for (let k = 0; k < 4; k++) T.hit(b, 20, 'M1014'); const four = b.zStag > 0;
      if (one) F.push('un seul plomb de 20 fait vaciller'); if (!four) F.push('quatre plombs de 20 ne font pas vaciller');
      return { out: { unPlomb: one, quatrePlombs: four }, fails: F };
    }, S);
    // BOURRADE : trois marcheurs dans le cône, une brute, un rampant
    await step('bourrade', ([x, z]) => {
      const T = __T, E = PL.ent, F = [], R = {}; T.reset(); T.place(x, 0, z + 1.5, 0);
      const L = [-0.45, 0, 0.45].map((t) => T.spawn('shambler', x + Math.sin(t) * 1.3, z + 1.5 - Math.cos(t) * 1.3)); T.run(1 / 30);
      const P0 = L.map((q) => q.pos.clone()), s0 = ZMSTAT.shoves; T.press(); const stag = L.map((q) => q.zStag > 0);
      T.run(0.9); const d = L.map((q, i) => +T.d2(q.pos, P0[i]).toFixed(2));
      R.marcheurs = { distances: d, vacillent: stag, bourrades: ZMSTAT.shoves - s0 };
      if (ZMSTAT.shoves - s0 !== 1) F.push('l\'appui bref ne donne pas une bourrade');
      if (d.some((v) => v < 1)) F.push('marcheurs repoussés de ' + d.join(', ') + ' m (au moins 1 m chacun)');
      if (stag.some((v) => !v)) F.push('un marcheur poussé ne vacille pas');
      // la brute : 30 %, le joueur recule
      T.reset(); T.place(x, 0, z + 1.5, 0); const br = T.spawn('brute', x, z + 0.2); T.run(1 / 30);
      const b0 = br.pos.clone(), e0 = E.pos.clone(); T.press(); T.run(0.8);
      R.brute = { brute: +T.d2(br.pos, b0).toFixed(2), joueur: +T.d2(E.pos, e0).toFixed(2) };
      if (R.brute.joueur < 0.6) F.push('bourrade sur une brute : le joueur ne recule que de ' + R.brute.joueur + ' m');
      if (R.brute.brute > 0.9) F.push('bourrade sur une brute : elle recule de ' + R.brute.brute + ' m (30 % seulement)');
      // le rampant : sur le dos
      T.reset(); T.place(x, 0, z + 1.5, 0); const cr = T.spawn('crawler', x, z + 0.5); T.run(1 / 30); T.snap(cr);
      T.press(); T.run(2 / 30); const a = T.snap(cr); const down = cr.zDown > 0; T.run(2); const up = !(cr.zDown > 0);
      R.rampant = { surLeDos: down, a7: a && a[7], seReleve: up };
      if (!down || !a || a[7] !== 5) F.push('le rampant poussé n\'est pas sur le dos : ' + JSON.stringify(R.rampant));
      if (!up) F.push('le rampant reste sur le dos');
      return { out: R, fails: F };
    }, S);
    // COUTEAU : la bourrade puis le couteau ; le couteau de face
    await step('couteau', ([x, z]) => {
      const T = __T, E = PL.ent, F = [], R = {}; T.reset(); T.place(x, 0, z + 1.5, 0);
      const a = T.spawn('shambler', x, z + 0.2); T.run(1 / 30); T.snap(a); T.press(); T.run(0.25);
      const stag = a.zStag > 0; T.press(); let cause = null;
      T.run(0.6, () => { const s = T.snap(a); if (s && !s[6] && cause === null) cause = s[9]; });
      R.enchainement = { vacille: stag, mort: !a.alive, cause };
      if (a.alive || cause !== 4) F.push('la bourrade puis le couteau ne tuent pas le marcheur au couteau : ' + JSON.stringify(R.enchainement));
      T.reset(); T.place(x, 0, z + 1.5, 0); const b = T.spawn('shambler', x, z + 0.3); T.run(1 / 30);
      const h0 = b.health; knife(); T.run(0.4);
      R.deFace = { degats: Math.round(h0 - b.health), vivant: b.alive, vacille: b.zStag > 0 };
      if (!b.alive || Math.round(h0 - b.health) !== 75) F.push('le couteau de face ne fait pas 75 : ' + JSON.stringify(R.deFace));
      if (!(b.zStag > 0)) F.push('le couteau de face ne fait pas vaciller le marcheur');
      return { out: R, fails: F };
    }, S);
  }
  // FENÊTRE : un mort qui l'enjambe repart dehors
  await step('fenetre', (S) => {
    const T = __T, E = PL.ent, F = []; T.reset();
    const op = SURV.open.find((o) => o.kind === 'fenetre' && o.fl === 0 && survOpenClear(o) && !survOpenWalled(o));
    let A, B;
    if (op) { A = survOpenAnchor(op, 'out', new V3()); B = survOpenAnchor(op, 'in', new V3()); }
    else if (S) { A = new V3(S[0], 0, S[1] - 1.6); B = new V3(S[0], 0, S[1]); }
    else return { out: null, fails: ['ni fenêtre ni coin dégagé'] };
    const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), px = B.x + (dx / l) * 0.5, pz = B.z + (dz / l) * 0.5;
    T.place(px, B.y, pz, T.yawTo(px, pz, A.x, A.z));
    const zb = T.spawn('shambler', A.x, A.z); zombieClimbStart(zb, A.clone(), B.clone(), (op ? op.b0 : 0.8) + 0.1, 1.1);
    T.run(0.55); const mid = zb.zClimb > 0, side0 = op ? survOpenSide(op, zb.pos) : '';
    T.press(); T.run(0.7);
    const outside = op ? survOpenSide(op, zb.pos) === 'out' : T.d2(zb.pos, A) < T.d2(zb.pos, B);
    const R = { fenetre: op ? op.id : null, enjambe: mid, coteAvant: side0, dehors: outside, aDistanceDeLAncre: +T.d2(zb.pos, A).toFixed(2), vacille: zb.zStag > 0 };
    if (!mid) F.push('le mort n\'enjambe pas');
    if (!outside) F.push('après la bourrade, le mort n\'est pas dehors : ' + JSON.stringify(R));
    return { out: R, fails: F };
  }, S);
  // BASCULE : garde-corps, puits, escalier mécanique
  await step('bascule', (map) => {
    const T = __T, E = PL.ent, F = [], R = {};
    const tip = (name, px, py, pz, zx, zz, expect) => {
      T.reset(); T.place(px, py, pz, T.yawTo(px, pz, zx, zz));
      if (Math.abs(E.pos.y - py) > 0.1) { F.push(name + ' : le joueur n\'est pas au niveau ' + py + ' (' + E.pos.y.toFixed(2) + ')'); return; }
      const zb = T.spawn('shambler', zx, zz, py); T.run(1 / 30); T.snap(zb);
      const pts0 = SVSTAT.points, tips0 = ZMSTAT.tips; T.press(); let a9 = null;
      T.run(2.5, () => { const s = T.snap(zb); if (s && !s[6] && a9 === null) a9 = s[9]; });
      const r = R[name] = { mort: !zb.alive, cause: a9, points: SVSTAT.points - pts0, bascules: ZMSTAT.tips - tips0, y: +zb.pos.y.toFixed(2) };
      if (expect) {
        if (zb.alive || a9 !== 2) F.push(name + ' : pas de mort par chute : ' + JSON.stringify(r));
        if (r.points !== 50 + ZKIND.shambler.score) F.push(name + ' : ' + r.points + ' points (attendu ' + (50 + ZKIND.shambler.score) + ')');
      } else if (!zb.alive || r.bascules) F.push(name + ' : un mort bascule : ' + JSON.stringify(r));
    };
    if (map === 'galerie') {
      const SL = GL.SL;
      tip('gardeCorps', -5, SL, 5.9, -5, 4.55, true);
      tip('hautEscalator', -8.5, SL, -6.2, -8.5, -4.7, false);
      tip('flancEscalator', -10.6, SL, -6.0, -10.6, -4.6, false);
    } else {
      tip('puits', 9, 0, 6.0, 9, 7.55, true);
      // le fenil : un endroit du garde-corps au-dessus du vide (sous le bord, ni balles de foin ni étagère), le plancher libre devant
      let fx = null;
      for (let x = -26.2; x <= -18.8 && fx === null; x += 0.4) {
        if (groundHeight(x, -15.95, 4.25, 0.25, true) > 0.5) continue;
        if ([-17.0, -18.4].some((z) => Math.abs(groundHeight(x, z, 3.5, 0.3) - 3.05) > 0.05)) continue;
        if ([-0.35, 0, 0.35].some((o) => zombieSegBlocked(x + o, -18.4, x + o, -16.7, 3.15, 4.8))) continue;
        fx = x;
      }
      if (fx === null) F.push('fenil : aucun endroit du garde-corps au-dessus du vide');
      else tip('fenil', fx, 3.05, -18.4, fx, -17.0, true);
      R.fenilX = fx;
    }
    return { out: R, fails: F };
  }, MAP);
  console.log(JSON.stringify(out, null, 1));
  const errs = logs.filter((l) => l.includes('pageerror'));
  if (errs.length) { console.log(errs.slice(0, 10).join('\n')); fails.push('erreurs dans la page'); }
  await browser.close();
  if (fails.length) { console.log('ÉCHEC (' + MAP + ') :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS survie-coups (' + MAP + ') : rien à signaler');
})();
