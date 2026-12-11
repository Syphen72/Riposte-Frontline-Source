/* Survie : des morts coincés au bout d'un obstacle mince (Holloway, les clôtures basses de la cour, src/02yo-ferme.js fermeYard ; leur
   marche : src/07g-zombies.js) : node survie-coins.js   (PAGE=autre version ; TOURS=n, 2 par défaut ; SOURDS=1, voir plus bas)
   Dans la vraie boucle de partie (matchTick), en solo sans compagnon, sur la ferme :
   - CLÔTURES : les six clôtures basses de la cour (1,15 m) sont trouvées dans les boîtes de collision, et leurs huit bouts libres (ceux qui
     ne touchent pas une autre clôture) ; les morts ne passent pas au travers ni par-dessus (ni le réseau des bots) ;
   - BOUTS : contre la face extérieure de chaque clôture, près de chacun de ses bouts libres, juste après le bout et un peu plus loin, des
     morts dont le but est de l'autre côté ; ils errent sans proie (vers les ouvertures de la maison, jusqu'à ce qu'ils voient, sentent
     ou entendent le vivant), errent vers des coups de feu tirés dans la maison, ou chassent le vivant ; le vivant est dans la salle (portes
     ouvertes) ou dans la cour ;
   - LISIÈRE EST : des morts qui sortent du bois à l'est, autour de (30, 12), (30, -8), (29, -30), et entre le bois et la clôture de l'est,
     de même ;
   - plusieurs tours de tout cela ; un mort qui, dix secondes durant, reste à moins de 1,5 m d'où il était sans être au contact d'un vivant
     (3,5 m), ni forcer une barricade, enjamber, basculer, vaciller ou être à terre, est coincé : son tour, son état, sa place, son chemin ;
   - TOUT : aucun mort coincé, aucun mort de l'autre côté d'une clôture qu'il n'a pas contournée (passé au travers), aucune erreur dans la page.
   (Les paliers de zombieUnstick sont comptés pour information, avec les morts remis sur un nœud ou rendus au bois.)
   SOURDS=1 : en errance, ils ne sentent jamais personne (ni vue, ni odeur, ni bruit) et font le tour de la maison de longues secondes ; deux
   morts qui se croisent le long d'un de ses murs s'y bloquent parfois l'un l'autre (6.4.0 : environ un tour d'errance sur quatre, contre les
   murs de la maison et à ses coins), ce que ce banc ne vise pas (il échoue alors sur eux aussi : leur place, loin des bouts, les distingue). */
const { openGame } = require('./common');
const TOURS = Math.max(1, +process.env.TOURS || 2), SOURDS = process.env.SOURDS === '1';
(async () => {
  const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1 }, noHdri: true, page: process.env.PAGE });
  const fails = [], out = { tours: [] };
  // outils dans la page : boucle, remise à zéro, clôtures et leurs bouts, guet des morts coincés
  const prep = await page.evaluate(() => {
    LOCK.fallback = true; startMatch({});
    const E = PL.ent, C = (window.__C = {}), r2 = (v) => Math.round(v * 100) / 100;
    C.r2 = r2;
    C.hold = () => { SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; };
    C.place = (x, z) => { E.pos.set(x, groundHeight(x, z, 0.5, 0.3), z); E.vel.set(0, 0, 0); E.vy = 0; C.home = E.pos.clone(); };
    // les clôtures basses : boîtes de 1,15 m de haut, 20 cm d'épaisseur, plus de 3 m de long, posées au sol
    C.haies = COL.filter((c) => !c.ray && !c.prop && !c.inv && Math.abs(c.y0) < 0.01 && Math.abs(c.y1 - 1.15) < 0.01 && Math.min(c.x1 - c.x0, c.z1 - c.z0) < 0.25 && Math.max(c.x1 - c.x0, c.z1 - c.z0) > 3);
    const cx = C.haies.reduce((a, c) => a + (c.x0 + c.x1) / 2, 0) / Math.max(1, C.haies.length), cz = C.haies.reduce((a, c) => a + (c.z0 + c.z1) / 2, 0) / Math.max(1, C.haies.length);
    // bouts libres : P (le bout, sur l'axe de la clôture), u (vers le reste de la clôture), n (vers le dehors de la cour)
    C.bouts = [];
    for (const c of C.haies) {
      const alongX = c.x1 - c.x0 > c.z1 - c.z0, mx = (c.x0 + c.x1) / 2, mz = (c.z0 + c.z1) / 2;
      for (const s of [-1, 1]) {
        const P = alongX ? [s < 0 ? c.x0 : c.x1, mz] : [mx, s < 0 ? c.z0 : c.z1], u = alongX ? [-s, 0] : [0, -s];
        const n = alongX ? [0, Math.sign(mz - cz) || 1] : [Math.sign(mx - cx) || 1, 0];
        const libre = !C.haies.some((o) => o !== c && P[0] > o.x0 - 0.3 && P[0] < o.x1 + 0.3 && P[1] > o.z0 - 0.3 && P[1] < o.z1 + 0.3);
        if (libre) C.bouts.push({ P, u, n, c });
      }
    }
    // une place libre pour un mort (rien ne le repousse, au sol de la cour)
    C.libre = (x, z) => { const q = new V3(x, 0, z); collideCircle(q, ZOMBIE.r + 0.02, 1.75); return hyp(q.x - x, q.z - z) < 0.01 && Math.abs(groundHeight(x, z, 0.5, 0.3)) < 0.3; };
    // places de départ près d'un bout : contre la face du dehors (à 15 cm, 60 cm, 1,2 m du bout), juste après le bout, un peu plus loin
    C.places = (b) => {
      const { P, u, n } = b, o = 0.1 + ZOMBIE.r + 0.05, L = [];
      for (const [a, d] of [[0.15, o], [0.6, o], [1.2, o], [-0.5, 0.7], [1.0, 2.2], [2.5, 1.2]]) L.push([P[0] + u[0] * a + n[0] * d, P[1] + u[1] * a + n[1] * d]);
      return L.filter(([x, z]) => C.libre(x, z));
    };
    // l'écart d'un point à l'axe d'une clôture (son signe : le côté), et s'il est dans son étendue
    C.ecart = (c, x, z) => (c.x1 - c.x0 > c.z1 - c.z0 ? z - (c.z0 + c.z1) / 2 : x - (c.x0 + c.x1) / 2);
    C.dans = (c, x, z) => (c.x1 - c.x0 > c.z1 - c.z0 ? x > c.x0 + 0.05 && x < c.x1 - 0.05 : z > c.z0 + 0.05 && z < c.z1 - 0.05);
    // paliers de zombieUnstick (pour information)
    C.paliers = {};
    const ou = zombieUnstick; zombieUnstick = (e) => { C.paliers[e.zStuck] = (C.paliers[e.zStuck] || 0) + 1; ou(e); };
    C.run = (sec, f) => { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { E.health = 1e9; if (f && f(i / 30) === false) return; matchTick(1 / 30, true); } };
    const navOk = navNode(-3, 0, 0.6) >= 0;
    return { haies: C.haies.map((c) => [r2(c.x0), r2(c.x1), r2(c.z0), r2(c.z1)]), bouts: C.bouts.map((b) => b.P.map(r2)), places: C.bouts.map((b) => C.places(b).length), navOk };
  });
  out.cloture = prep;
  if (prep.haies.length !== 6) fails.push('clôtures basses de la cour : ' + prep.haies.length + ' trouvées (6 attendues)');
  if (prep.bouts.length !== 8) fails.push('bouts libres des clôtures : ' + prep.bouts.length + ' trouvés (8 attendus)');
  if (!prep.navOk) fails.push('pas de réseau de navigation dans la salle de la maison');
  // (la barrière ouverte du chemin couvre la face du dehors au bout ouest de la clôture du sud-est : il y reste une place)
  if (prep.places.some((n) => n < 1)) fails.push('un bout de clôture sans place de départ libre (' + prep.places.join(', ') + ')');

  // un tour : le vivant à sa place, des morts à leurs places de départ, leur conduite ; dix secondes sans avancer hors du contact : coincé
  const tour = async (arg) => page.evaluate(({ nom, vivant, mode, sec, departs, sourds }) => {
    const C = __C, E = PL.ent, r2 = C.r2;
    for (const z of ZOMBIES) zombieStow(z);
    C.hold(); survBarrReset(); SV.stuckN = 0; SV.unstuck = 0; for (const k in C.paliers) delete C.paliers[k];
    C.place(vivant[0], vivant[1]); E.health = 1e9; E.downed = false;
    const kinds = ['shambler', 'shambler', 'shambler', 'runner', 'shambler', 'crawler', 'shambler', 'brute'];
    const Z = [];
    departs.forEach(([x, z], i) => {
      const zb = zombieSpawn(kinds[i % kinds.length], x, z, Math.atan2(-(E.pos.x - x), -(E.pos.z - z)));
      if (!zb) return;
      // (zSenseT : l'attente de sa prochaine perception ; un corps repris de la réserve garde celle du tour d'avant)
      zb.zRepT = Math.random() * 0.3; zb.zSenseT = 0;
      if (mode === 'chasse') { zb.zTgt = E; zb.zLostT = MATCH.time + 999; zb.zs = 'hunt'; }
      Z.push({ z: zb, x0: x, z0: z, k: { x, z, y: zb.pos.y, t: MATCH.time }, cotes: C.haies.map((c) => Math.sign(C.ecart(c, x, z))), vu: false, coince: null });
    });
    const t0 = MATCH.time, coinces = [], traverses = [];
    let tirT = 0;
    C.run(sec, () => {
      const t = MATCH.time;
      E.pos.copy(C.home); E.vel.set(0, 0, 0); E.zGrabT = 0; E.kbx = 0; E.kbz = 0;
      // errance : sans proie au départ (SOURDS=1 : ils ne sentent jamais personne) ; bruit : un coup de feu dans la maison toutes les 2 s
      if (mode === 'errance' && sourds) for (const q of Z) q.z.zSenseT = 1e9;
      if (mode === 'chasse') for (const q of Z) if (q.z.alive) { q.z.zTgt = E; q.z.zLostT = t + 999; }
      if (mode === 'bruit' && (tirT -= 1 / 30) <= 0) { tirT = 2; soundEvents.push({ pos: E.pos.clone(), team: E.team, who: E, t, loud: true, quiet: false }); if (soundEvents.length > 60) soundEvents.shift(); }
      for (const q of Z) {
        const z = q.z; if (!z.alive || z.off) continue;
        // passé au travers (ou par-dessus) d'une clôture : de l'autre côté de son axe, dans son étendue, sans l'avoir contournée par un bout
        C.haies.forEach((c, i) => {
          const d = C.ecart(c, z.pos.x, z.pos.z), s = Math.sign(d);
          if (s && s !== q.cotes[i] && C.dans(c, z.pos.x, z.pos.z) && Math.abs(d) < 1.0) traverses.push({ sorte: z.zk, etat: z.zs, p: [r2(z.pos.x), r2(z.pos.y), r2(z.pos.z)], depart: [r2(q.x0), r2(q.z0)] });
          if (s) q.cotes[i] = s;
        });
        const near = survHumans().some((h) => h.alive && hyp(h.pos.x - z.pos.x, h.pos.z - z.pos.z) < 3.5 && Math.abs(h.pos.y - z.pos.y) < 2.5);
        if (near) q.vu = true;
        const busy = near || z.zs === 'breach' || z.zClimb > 0 || z.zTip || z.zDown > 0 || z.zWu > 0 || z.zAtkS > 0 || z.zStag > 0;
        const k = q.k;
        if (busy || hyp(z.pos.x - k.x, z.pos.z - k.z) > 1.5 || Math.abs(z.pos.y - k.y) > 1) { k.x = z.pos.x; k.z = z.pos.z; k.y = z.pos.y; k.t = t; continue; }
        if (t - k.t >= 10 && !q.coince) {
          const P = z.zPath, w = P && P.length ? P[Math.min(z.zPathI, P.length - 1)] : null;
          let bout = null, bd = 1e9; for (const b of C.bouts) { const d = hyp(b.P[0] - z.pos.x, b.P[1] - z.pos.z); if (d < bd) { bd = d; bout = b; } }
          q.coince = { tour: nom, sorte: z.zk, etat: z.zs, p: [r2(z.pos.x), r2(z.pos.y), r2(z.pos.z)], v: [r2(z.vel.x), r2(z.vel.z)], depart: [r2(q.x0), r2(q.z0)], depuis: r2(k.t - t0), proie: !!z.zTgt, bruit: z.zHeard ? r2(t - z.zHeardT) : null, palier: z.zStuck, point: w ? [r2(w.x), r2(w.z)] : null, i: z.zPathI, n: P ? P.length : 0, detour: !!z.zDetour, ob: z.zOb ? z.zOb.t : null, bout: bout ? bout.P.map(r2) : null, aBout: r2(bd) };
          coinces.push(q.coince);
        }
      }
    });
    const debout = Z.filter((q) => q.z.alive && !q.z.off).length;
    return { tour: nom, morts: Z.length, debout, auContact: Z.filter((q) => q.vu).length, coinces, traverses, paliers: { ...C.paliers }, remis: SV.unstuck || 0 };
  }, { ...arg, sourds: SOURDS });

  // les départs : près des bouts (trois places par bout, tirées au hasard parmi les siennes), ou à la lisière de l'est
  const departsBouts = (k) => page.evaluate((k) => { const L = []; for (const b of __C.bouts) { const P = __C.places(b); for (let i = 0; i < 3 && P.length; i++) L.push(P.splice((i + k) % P.length, 1)[0]); } return L; }, k);
  const lisiere = () => { const L = []; for (const [x, z] of [[30, 12], [30, -8], [29, -30], [18, -6], [18, 1], [18, 8]]) for (let i = 0; i < 4; i++) L.push([x + (Math.random() * 3 - 1.5), z + (Math.random() * 3 - 1.5)]); return L; };
  const MAISON = [-3, 0.6], COUR = [4, 9.5], T0 = Date.now();
  const dire = (r) => console.log(JSON.stringify({ tour: r.tour, morts: r.morts, contact: r.auContact, coinces: r.coinces.length, traverses: r.traverses.length, paliers: r.paliers, remis: r.remis, s: Math.round((Date.now() - T0) / 1000) }));
  for (let k = 0; k < TOURS; k++) {
    for (const [mode, vivant, ou] of [['errance', MAISON, 'maison'], ['bruit', MAISON, 'maison'], ['chasse', MAISON, 'maison'], ['chasse', COUR, 'cour']]) {
      const r = await tour({ nom: 'bouts ' + mode + ' ' + ou + ' ' + (k + 1), vivant, mode, sec: 40, departs: await departsBouts(k) });
      out.tours.push(r); dire(r);
    }
    for (const mode of ['bruit', 'chasse']) {
      const r = await tour({ nom: 'lisière ' + mode + ' ' + (k + 1), vivant: MAISON, mode, sec: 60, departs: lisiere() });
      out.tours.push(r); dire(r);
    }
  }
  const coinces = out.tours.flatMap((r) => r.coinces), traverses = out.tours.flatMap((r) => r.traverses.map((q) => Object.assign({ tour: r.tour }, q)));
  out.bilan = { tours: out.tours.length, morts: out.tours.reduce((a, r) => a + r.morts, 0), coinces: coinces.length, traverses: traverses.length, remis: out.tours.reduce((a, r) => a + r.remis, 0) };
  console.log(JSON.stringify({ cloture: out.cloture, bilan: out.bilan }, null, 1));
  if (coinces.length) { console.log('morts coincés :'); for (const c of coinces) console.log('  ' + JSON.stringify(c)); fails.push(coinces.length + ' mort(s) coincé(s) dix secondes hors du contact (premier : ' + coinces[0].tour + ', ' + coinces[0].etat + ' en ' + coinces[0].p.join(', ') + ')'); }
  if (traverses.length) { console.log('passés au travers d\'une clôture :'); for (const c of traverses.slice(0, 10)) console.log('  ' + JSON.stringify(c)); fails.push(traverses.length + ' mort(s) passé(s) au travers d\'une clôture basse'); }
  const errs = logs.filter((l) => l.includes('pageerror'));
  if (errs.length) { console.log(errs.slice(0, 10).join('\n')); fails.push('erreurs dans la page'); }
  await browser.close();
  if (fails.length) { console.log('ÉCHEC survie-coins :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS survie-coins : aucun mort coincé au bout d\'une clôture (' + out.bilan.morts + ' morts, ' + out.bilan.tours + ' tours)');
})();
