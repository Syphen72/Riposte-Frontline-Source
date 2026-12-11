/* Le maïs de Holloway, un couvert pour les deux camps (src/09ib-survie-mais.js, 6.4.0) : node survie-mais.js   (PAGE=autre version)
   Dans la vraie boucle de partie (matchTick), sur la ferme, en solo avec un compagnon (écarté du jeu sauf pour sa part) :
   - CHAMP : FRM.inCorn suit les rangs plantés (maïs dedans ; la coulée, les clairières, la cour, les chaumes dehors) ; cornBlocks coupe une
     ligne à travers le maïs, pas une ligne sur les chaumes, au-dessus du maïs ou de moins de 1,5 m ; son coût (3 µs au plus, code chaud) ;
   - VUE : un marcheur à 10 m (immobile), du maïs entre lui et le joueur, ne le voit pas en 3 s ; le même sur les chaumes le voit en moins de 1 s ;
   - ODEUR : à 5 m l'un de l'autre dans le maïs, le marcheur trouve le joueur quand même ;
   - TIR : un vrai coup de feu du joueur attire un mort caché dans le maïs à 12 m (il va vers le bruit) ;
   - COURSE : courir 2 s dans le maïs fait au moins 4 bruits discrets (dès le premier pas, puis toutes les 0,5 s ; 5 m de course ne durent
     que 0,7 s), qu'un mort caché à 9-11 m entend ; marcher 2 s n'en fait aucun ;
   - FROISSEMENT : un marcheur qui fait 5 m dans le maïs à 10 m du joueur froisse au moins 3 fois ; sur les chaumes, aucune ;
   - SOUPLESSE : un mort dans le maïs l'écarte (champ BEND) ;
   - COMPAGNON : il ne tire pas sur un marcheur à 5 m dans le maïs ; sur le même à découvert, il tire ;
   - SON : la banque z_mais (quatre prises synthétisées) se calcule à la première image de la partie (pas au premier froissement, en pleine
     vague) ; avec le son, un froissement joue ;
   - TOUT : aucune erreur dans la page. */
const { openGame } = require('./common');
(async () => {
  const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 1, difficulty: 1 }, noHdri: true, page: process.env.PAGE });
  const R = await page.evaluate(() => {
    const out = { fails: [] }, fail = (m) => out.fails.push(m), r2 = (v) => Math.round(v * 100) / 100;
    LOCK.fallback = true; startMatch({});
    const E = PL.ent, hold = () => { SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; };
    hold();
    const mate = entities.find((e) => !e.isPlayer && !e.isZombie && !e.isRemote && !e.off);
    const mateOff = () => { if (!mate) return; mate.off = true; mate.alive = false; mate.target = null; mate.model.root.visible = false; };
    mateOff();
    // le son démarre avec la partie (startMatch) : la banque z_mais se calcule à la première image, aucun mort debout (pas au premier froissement,
    // en pleine vague, où ses dizaines de ms de calcul feraient un à-coup)
    matchTick(1 / 30, true);
    out.banqueDepart = { son: !!AU.ready, prete: sfxHas('z_mais'), froissements: MAIS.n };
    if (AU.ready && (!out.banqueDepart.prete || MAIS.n)) fail('la banque z_mais ne se calcule pas au départ de la partie ' + JSON.stringify(out.banqueDepart));
    const keys = (w, run) => { KEYS.KeyW = !!w; KEYS.ShiftLeft = !!run; };
    const clear = () => { for (const z of ZOMBIES) zombieStow(z); soundEvents.length = 0; keys(false, false); PL.held = false; PL.queued = false; };
    const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { E.health = 1e9; E.alive = true; if (f && f(i) === false) return i; matchTick(1 / 30, true); } return -1; };
    const put = (x, z, yaw) => { E.pos.set(x, groundHeight(x, z, 2, 0.3), z); E.vel.set(0, 0, 0); PL.yaw = E.yaw = yaw || 0; PL.pitch = 0; run(0.1); };
    const spawnZ = (x, z, frozen) => { const q = zombieSpawn('shambler', x, z, 0); q.zTgt = null; q.zHeard = null; q.zSenseT = 0; q.zLostT = 0; if (frozen) q.zSpd = 0; return q; };
    const eyeZ = (q) => new V3(q.pos.x, q.pos.y + 1.55, q.pos.z), chestP = () => entChest(E, new V3());
    const inCorn = (x, z) => FRM.inCorn(x, z);

    // ---------- CHAMP ----------
    const C = CURMAP.def.corn;
    out.champ = { declare: !!C, inCorn: typeof FRM.inCorn === 'function', cornBlocks: typeof cornBlocks === 'function' };
    if (!C || !out.champ.inCorn || !out.champ.cornBlocks) { fail('le maïs n’est pas déclaré (corn, FRM.inCorn, cornBlocks)'); return out; }
    const pts = { dedans: [[-20, 5], [-25.2, 4], [-17, 23], [-21, 16], [-17.05, -3.2], [-16.4, 0]], dehors: [[-20, 10], [-19.5, -0.5], [-26, 22], [-14, 5], [20, 5], [-28.5, 0], [-17, 24.2], [-20, -4.5], [0, 0]] };
    const bad = pts.dedans.filter(([x, z]) => !inCorn(x, z)), bad2 = pts.dehors.filter(([x, z]) => inCorn(x, z));
    if (bad.length) fail('FRM.inCorn : hors du maïs en ' + JSON.stringify(bad));
    if (bad2.length) fail('FRM.inCorn : dans le maïs en ' + JSON.stringify(bad2));
    // les pieds plantés (même règle que fermeFields, l'écart en x de chaque pied compris) : tous dedans ; leur écart en z (10 cm) peut passer
    // le bord de la coulée, comme le veut la règle (elle se lit sur le rang, pas sur le pied)
    { let n = 0, out1 = 0; const F = FRM_CORN; for (let x = F.x0; x < F.x1; x += F.dx) { const rz = frmRow(x, F.z0, F.z1, F.k); if (!rz) continue; for (let z = rz[0] + 0.2; z < rz[1] - 0.2; z += 0.42) { if (frmTrampled(x, z)) continue; n++; if (!inCorn(x + 0.08, z) || !inCorn(x - 0.08, z)) out1++; } } out.champ.pieds = n; out.champ.piedsDehors = out1; if (!n || out1) fail('des pieds de maïs plantés sont hors de FRM.inCorn (' + out1 + ' sur ' + n + ')'); }
    const V = (x, y, z) => new V3(x, y, z);
    const lines = { maïs: cornBlocks(V(-26, 1.55, 3), V(-14.5, 1.2, 3)), chaumes: cornBlocks(V(24.5, 1.55, 0), V(14.5, 1.2, 0)), dessus: cornBlocks(V(-26, 2.6, 3), V(-14.5, 2.5, 3)), court: cornBlocks(V(-20, 1.55, 4), V(-21.2, 1.2, 4)), coulee: cornBlocks(V(-26, 1.55, 9.9), V(-14.5, 1.2, 9.9)), etage: cornBlocks(V(-22, 1.55, 3), V(0, 4.5, 2)) };
    out.champ.lignes = lines;
    if (!lines.maïs) fail('cornBlocks laisse passer un regard à travers 10 m de maïs');
    if (lines.chaumes) fail('cornBlocks coupe un regard sur les chaumes');
    if (lines.dessus) fail('cornBlocks coupe un regard au-dessus du maïs');
    if (lines.court) fail('cornBlocks coupe un regard de 1,2 m');
    if (lines.coulee) fail('cornBlocks coupe un regard le long de la coulée piétinée');
    // le coût, une fois le code chaud : le pire cas est une ligne qui traverse toute l'emprise sans être coupée (la coulée, 11,5 m) ;
    // lineClear sur la même ligne pour comparer. Le meilleur de quinze passes (une machine chargée interrompt une passe, pas toutes)
    {
      const segs = [[V(-30, 1.5, -2), V(-12, 1.3, 20)], [V(-26, 1.55, 9.9), V(-14.5, 1.2, 9.9)], [V(10, 1.5, -2), V(20, 1.3, 20)]];
      const best = (f, a, b) => { for (let i = 0; i < 20000; i++) f(a, b); let m = Infinity; for (let p = 0; p < 15; p++) { const t0 = performance.now(); for (let i = 0; i < 4000; i++) f(a, b); m = Math.min(m, ((performance.now() - t0) / 4000) * 1000); } return m; };
      const us = segs.map(([a, b]) => best(cornBlocks, a, b)), lc = best(lineClear, segs[1][0], segs[1][1]);
      out.champ.cout = { coupeeUs: r2(us[0]), couleeUs: r2(us[1]), horsChampUs: r2(us[2]), lineClearCouleeUs: r2(lc) };
      if (Math.max(us[0], us[1], us[2]) > 3) fail('cornBlocks coûte trop ' + JSON.stringify(out.champ.cout));
    }

    // ---------- VUE ----------
    clear(); put(-14.4, 3, Math.PI / 2);
    let z = spawnZ(-24.4, 3, true);
    out.vue = { maïs: { ligneLibre: lineClear(eyeZ(z), chestP()), coupee: cornBlocks(eyeZ(z), chestP()), distance: r2(hyp(z.pos.x - E.pos.x, z.pos.z - E.pos.z)) } };
    if (!out.vue.maïs.ligneLibre || !out.vue.maïs.coupee) fail('mise en place : la ligne de vue à travers le maïs ' + JSON.stringify(out.vue.maïs));
    let seenAt = -1; run(3, (i) => { if (z.zTgt === E && seenAt < 0) seenAt = i / 30; });
    out.vue.maïs.vuApres = seenAt;
    if (seenAt >= 0) fail('le marcheur voit le joueur à travers le maïs (' + seenAt.toFixed(2) + ' s)');
    clear(); put(14.4, 0, -Math.PI / 2);
    z = spawnZ(24.4, 0, true);
    out.vue.chaumes = { ligneLibre: lineClear(eyeZ(z), chestP()), coupee: cornBlocks(eyeZ(z), chestP()) };
    if (!out.vue.chaumes.ligneLibre || out.vue.chaumes.coupee) fail('mise en place : la ligne de vue sur les chaumes ' + JSON.stringify(out.vue.chaumes));
    seenAt = -1; run(1, (i) => { if (z.zTgt === E) { seenAt = i / 30; return false; } });
    out.vue.chaumes.vuApres = seenAt;
    if (seenAt < 0) fail('sur les chaumes, le marcheur ne voit pas le joueur en 1 s');

    // ---------- ODEUR ----------
    clear(); put(-20.6, 4, Math.PI / 2);
    z = spawnZ(-25.6, 4, false);
    out.odeur = { dansLeMais: inCorn(-20.6, 4) && inCorn(-25.6, 4), coupee: cornBlocks(eyeZ(z), chestP()), distance: r2(z.pos.distanceTo(E.pos)) };
    seenAt = -1; run(1.5, (i) => { if (z.zTgt === E) { seenAt = i / 30; return false; } });
    out.odeur.trouveApres = seenAt;
    if (!out.odeur.dansLeMais || !out.odeur.coupee) fail('mise en place : l’odeur dans le maïs ' + JSON.stringify(out.odeur));
    if (seenAt < 0) fail('à 5 m dans le maïs, le marcheur ne trouve pas le joueur (odeur)');

    // ---------- TIR ----------
    clear(); put(-9, 16, Math.PI / 2);
    z = spawnZ(-21, 16, false);
    out.tir = { cache: lineClear(eyeZ(z), chestP()) && cornBlocks(eyeZ(z), chestP()), distance: r2(hyp(z.pos.x - E.pos.x, z.pos.z - E.pos.z)) };
    run(1); out.tir.avant = { cible: z.zTgt === E, entendu: !!z.zHeard };
    if (!out.tir.cache) fail('mise en place : le mort du tir n’est pas caché par le maïs');
    if (z.zTgt === E || z.zHeard) fail('le mort caché trouve le joueur avant le tir');
    const shot0 = E.arms.shots, at = E.pos.clone(), d0 = hyp(z.pos.x - at.x, z.pos.z - at.z);
    PL.pitch = 1.1;
    run(3, () => { PL.held = true; PL.queued = true; if (E.arms.shots > shot0) return false; });
    PL.held = false; PL.queued = false;
    out.tir.coups = E.arms.shots - shot0;
    if (!(out.tir.coups > 0)) fail('le joueur ne tire pas (arme ' + (curW().def && curW().def.id) + ')');
    let heardAt = -1; run(1.5, (i) => { if (z.zHeard && heardAt < 0) heardAt = i / 30; PL.held = false; });
    run(5);
    const d1 = hyp(z.pos.x - at.x, z.pos.z - at.z);
    out.tir.apres = { entenduApres: heardAt, ecartBruit: z.zHeard ? r2(hyp(z.zHeard.x - at.x, z.zHeard.z - at.z)) : null, rapproche: r2(d0 - d1), cible: z.zTgt === E };
    if (heardAt < 0) fail('le coup de feu n’attire pas le mort caché dans le maïs');
    else if (!(d0 - d1 > 2)) fail('le mort caché entend le tir mais ne vient pas (' + r2(d0 - d1) + ' m)');

    // ---------- COURSE ----------
    clear(); put(-17.05, -3.2, Math.PI);
    z = spawnZ(-26, 2, true);
    const cntQ = () => soundEvents.filter((s) => s.quiet && s.who === E).length;
    let q0 = MAIS.quiet, maxV = 0, sprintT = 0, inT = 0;
    const lane = () => { if (E.pos.z > 7.8 && PL.yaw > 1) PL.yaw = 0; else if (E.pos.z < -2.8 && PL.yaw < 1) PL.yaw = Math.PI; };
    soundEvents.length = 0; keys(true, true);
    run(2.4, () => { lane(); keys(true, true); const v = hyp(E.vel.x, E.vel.z); maxV = Math.max(maxV, v); if (E.sprinting) sprintT += 1 / 30; if (inCorn(E.pos.x, E.pos.z)) inT += 1 / 30; });
    keys(false, false);
    const qs = cntQ();
    out.course = { bruits: qs, compteur: MAIS.quiet - q0, vitesseMax: r2(maxV), enSprint: r2(sprintT), dansLeMais: r2(inT), entenduParLeMort: !!z.zHeard, mortCache: cornBlocks(eyeZ(z), chestP()) };
    if (!(sprintT > 1.5)) fail('mise en place : le joueur ne court pas (' + r2(sprintT) + ' s en sprint)');
    if (qs < 4) fail('courir 2,4 s dans le maïs fait ' + qs + ' bruits discrets (au moins 4)');
    if (!z.zHeard) fail('le mort caché à 10 m n’entend pas la course dans le maïs');
    // marcher
    run(1); soundEvents.length = 0; q0 = MAIS.quiet; maxV = 0; let walkT = 0; PL.yaw = Math.PI; put(-17.05, -3.2, Math.PI);
    run(2, () => { lane(); keys(true, false); const v = hyp(E.vel.x, E.vel.z); maxV = Math.max(maxV, v); if (v > 2 && inCorn(E.pos.x, E.pos.z)) walkT += 1 / 30; });
    keys(false, false);
    out.marche = { bruits: cntQ(), compteur: MAIS.quiet - q0, vitesseMax: r2(maxV), enMarcheDansLeMais: r2(walkT) };
    if (!(walkT > 1.2)) fail('mise en place : le joueur ne marche pas dans le maïs');
    if (out.marche.bruits || out.marche.compteur) fail('marcher dans le maïs fait du bruit (' + out.marche.compteur + ')');

    // ---------- FROISSEMENT ----------
    const rustle = (x0, z0, x1, z1, px, pz) => {
      clear(); put(px, pz, 0);
      const q = spawnZ(x0, z0, false), goal = new V3(x1, 0, z1); q.zHeard = goal.clone(); q.zHeardT = MATCH.time;
      const n0 = MAIS.n; let walked = 0, last = q.pos.clone(), maxD = 0, inside = 0;
      run(14, () => { q.zHeard = goal.clone(); q.zHeardT = MATCH.time; const m = hyp(q.pos.x - last.x, q.pos.z - last.z); walked += m; if (inCorn(q.pos.x, q.pos.z)) inside += m; last.copy(q.pos); maxD = Math.max(maxD, q.pos.distanceTo(camera.position)); if (walked >= 5) return false; });
      return { froissements: MAIS.n - n0, marche: r2(walked), dansLeMais: r2(inside), auditeurMax: r2(maxD), cible: q.zTgt === E };
    };
    out.froissement = { maïs: rustle(-24.4, -1.5, -24.4, 8, -14.4, 2), chaumes: rustle(24.4, -1.5, 24.4, 8, 14.4, 2) };
    const FM = out.froissement.maïs, FC = out.froissement.chaumes;
    if (!(FM.marche >= 5 && FM.dansLeMais >= 4.5)) fail('mise en place : le marcheur ne fait pas 5 m dans le maïs ' + JSON.stringify(FM));
    if (FM.froissements < 3) fail('un marcheur qui fait 5 m dans le maïs ne froisse que ' + FM.froissements + ' fois');
    if (FM.auditeurMax > 12) fail('mise en place : le marcheur passe trop loin du joueur (' + FM.auditeurMax + ' m)');
    if (!(FC.marche >= 5)) fail('mise en place : le marcheur ne fait pas 5 m sur les chaumes ' + JSON.stringify(FC));
    if (FC.froissements) fail('un marcheur sur les chaumes froisse (' + FC.froissements + ')');

    // ---------- SOUPLESSE ----------
    clear(); put(-12, 5, Math.PI / 2);
    z = spawnZ(-22, 5, true); z.vel.set(0, 0, 1.2);
    {
      const B = BEND, c = B.on ? Math.floor((z.pos.z - B.z0) * B.ppm) * B.nx + Math.floor((z.pos.x - B.x0) * B.ppm) : -1, before = B.on ? B.flag[c] : null;
      bendUpdate(1 / 30);
      out.souplesse = { champ: B.on, caseAvant: before, caseApres: B.on ? B.flag[c] : null };
      if (!B.on || before || !B.flag[c]) fail('un mort dans le maïs ne l’écarte pas (champ de souplesse) ' + JSON.stringify(out.souplesse));
    }

    // ---------- COMPAGNON ----------
    if (!mate) fail('aucun compagnon en solo (survMates 1)');
    else {
      const mateTest = (mx, mz, yaw, zx, zz) => {
        clear(); put(0, 0, 0);
        mate.off = false; spawnEntity(mate); initTactics(mate); mate.health = 100;
        mate.pos.set(mx, groundHeight(mx, mz, 2, 0.3), mz); mate.yaw = mate.lookYaw = yaw;
        const q = spawnZ(zx, zz, true), s0 = mate.arms.shots || 0;
        let vis = false, eye = null, ch = null;
        run(4, (i) => { mate.pos.set(mx, mate.pos.y, mz); mate.vel.set(0, 0, 0); mate.yaw = yaw; mate.health = 100; if (mate.visible && mate.target === q) vis = true; if (i === 3) { eye = entEye(mate, new V3()); ch = entChest(q, new V3()); } });
        const r = { tirs: (mate.arms.shots || 0) - s0, vu: vis, ligneLibre: lineClear(eye, ch), coupee: cornBlocks(eye, ch), distance: r2(hyp(q.pos.x - mx, q.pos.z - mz)), arme: mate.weapon.id };
        mateOff(); return r;
      };
      out.compagnon = { maïs: mateTest(-9, 3, Math.PI / 2, -20.7, 3), decouvert: mateTest(14.4, 0, -Math.PI / 2, 26.1, 0) };
      const CM = out.compagnon.maïs, CD = out.compagnon.decouvert;
      if (!CM.ligneLibre || !CM.coupee) fail('mise en place : le compagnon et le marcheur dans le maïs ' + JSON.stringify(CM));
      if (CM.tirs || CM.vu) fail('le compagnon voit ou tire sur un marcheur à 5 m dans le maïs ' + JSON.stringify(CM));
      if (!CD.ligneLibre || CD.coupee) fail('mise en place : le compagnon et le marcheur à découvert ' + JSON.stringify(CD));
      if (!(CD.tirs > 0)) fail('le compagnon ne tire pas sur un marcheur à découvert (le banc ne prouve rien) ' + JSON.stringify(CD));
    }
    clear();
    return out;
  });
  // ---------- SON ----------
  {
    R.son = await page.evaluate(() => {
      try { initAudio(); } catch (e) { return { erreur: String(e) }; }
      if (!AU.ready) return { pret: false };
      const z = zombieSpawn('runner', PL.ent.pos.x - 6, PL.ent.pos.z, 0), p0 = MAIS.played;
      maisRustle(z, MAIS_K.runner, 6); maisRustle(z, MAIS_K.shambler, 6);
      const A = SFX.bank.get('z_mais') || [];
      const ok = A.length === 4 && A.every((e) => { const d = e.b.getChannelData(0); let pk = 0, nan = false; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (!(v === v)) nan = true; pk = Math.max(pk, v); } return !nan && pk > 0.5 && pk <= 1 && e.d > 0.3; });
      zombieStow(z);
      return { pret: true, etat: AU.ctx.state, prises: A.length, prisesSaines: ok, joues: MAIS.played - p0 };
    });
    if (R.son.erreur) R.fails.push('le son ne démarre pas : ' + R.son.erreur);
    else if (R.son.pret && (!R.son.prisesSaines || R.son.joues < 2)) R.fails.push('la banque z_mais du froissement : ' + JSON.stringify(R.son));
  }
  const errs = logs.filter((l) => l.includes('pageerror'));
  if (errs.length) { R.fails.push('erreurs dans la page'); console.log(errs.slice(0, 6).join('\n')); }
  console.log(JSON.stringify(R, null, 1));
  console.log(R.fails.length ? 'ÉCHEC :\n  ' + R.fails.join('\n  ') : 'maïs de Holloway : rien à signaler (OK)');
  await browser.close();
  process.exit(R.fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
