/* Les cartes de la nuit et les dormeurs (src/09ib-survie-cartes.js, src/07gb-dormeurs.js, 6.4.0) : node survie-cartes.js
   (MAP=galerie : Halcyon ; sinon Holloway ; PAGE=autre version)
   Dans la vraie boucle de partie (matchTick), en solo sans compagnon, chaque carte du paquet de la carte imposée tour à tour :
   - TIRAGE : la fin de la vague 2 tire une carte du paquet (cachée), annoncée 5 s plus tard (bandeau, s.cd, le nom sous la vague) ; rien
     après la vague 3 ; 300 tirages : jamais deux fois la même de suite, tout le paquet sort ;
   HOLLOWAY
   - BRUME : brouillard de la carte x2,5 ; un marcheur à 15 m, la vue dégagée, ne voit pas le joueur en 3 s ; à 10 m il le voit ; sans la
     carte, à 15 m aussi ;
   - MOISSON : au moins 60 % des morts de la vague sortent dans le maïs (FRM.inCorn), au moins 40 % rampent ;
   - BATTUE : rien que des coureurs, d'une seule entrée (celle de l'annonce), tous sortis en moins de 3 s ; la meute hurle une fois, de son
     côté ; aucun autre pic pendant la vague ;
   - ÉPOUVANTAILS : un dormeur devant chaque croix (FRM.scare) ; ni la tourelle, ni le chien, ni l'aide à la visée ne le prennent pour cible
     (réveillé, si) ; de loin, il ne se trahit pas, à 8 m, le dos tourné, on l'entend en 7 s (et il dort encore) ;
   HALCYON
   - COUPURE : SV.blackT posé au début de la vague (le courant coupé) ;
   - SOLDES : tous les rideaux des boutiques levés au début de la vague (même baissés avant), on en entend de un à cinq ; 25 à 40 % des
     morts sortis du fond des boutiques, loin du joueur ;
   - VITRINES : 3 dormeurs plus un toutes les trois vagues, chacun à côté d'un mannequin ;
   LES DORMEURS (Épouvantails, Vitrines), chaque règle seule, sur des dormeurs neufs : ils ne bougent pas en 5 s ; à 5 m non, à 4,2 m oui ;
   regardés à 8 m : pas avant 1,4 s, oui à 1,75 s ; regardés à 10 m : non ; un bruit à 14 m non, à 10 m oui ; un leurre qui sonne à 14 m
   non, à 10 m oui ; une touche ; le courant qui revient (tous) ; deux traînards éveillés, loin, ont le joueur pour proie au bout de 15 s
   (les dormeurs ne comptent pas parmi les derniers, ils dorment encore) ; le dernier éveillé qui tombe (tous, pas avant, et l'annonce de la
   carte) ; réveillé à 1 m du joueur, il n'arme pas son coup avant 0,6 s (et l'arme) ;
   - RYTHME : une partie simulée de 12 vagues (directeur seul, morts abattus 1,5 s après leur sortie, évènements tirés sans cesse, la carte à
     pic imposée aux vagues 3 et 9) : jamais deux pics à moins de 40 s ;
   - CHAQUE CARTE : la carte retournée s'entend une fois à l'annonce (sfxCardSting), son signe au début de sa vague (sfxCardWave) ;
   - TOUT : aucune erreur dans la page. */
const { openGame } = require('./common');
const MAP = process.env.MAP === 'galerie' ? 'galerie' : 'ferme';
(async () => {
  const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 0, survMates: 0, difficulty: 1, lang: 'fr' }, noHdri: true, page: process.env.PAGE });
  const fails = [], out = {}, fail = (m) => { fails.push(m); console.log('ECHEC ' + m); };
  const step = async (name, f, arg) => { try { const r = await page.evaluate(f, arg); out[name] = r; for (const m of r.fails || []) fail(name + ' : ' + m); delete r.fails; console.log(name + ' : ' + JSON.stringify(r).slice(0, 900)); } catch (e) { fail(name + ' : exception ' + String(e && e.stack || e).slice(0, 400)); } };
  // ---------- mise en place : les aides du banc dans la page ----------
  await step('depart', (MAP) => {
    const fails = [], fail = (m) => fails.push(m);
    LOCK.fallback = true; startMatch({});
    const E = PL.ent, T = (window.T = { E });
    T.msgs = []; const hm = hudMsg; hudMsg = function (s, ...a) { T.msgs.push(String(s)); return hm(s, ...a); };
    // les sons des cartes et des dormeurs, comptés (la page n'a pas de son)
    T.snd = { sting: 0, wave: [], howl: [], tell: 0, roll: 0 };
    { const f = sfxCardSting; sfxCardSting = function () { T.snd.sting++; return f(); }; }
    { const f = sfxCardWave; sfxCardWave = function (id) { T.snd.wave.push(id); return f(id); }; }
    { const f = sfxCardHowl; sfxCardHowl = function (p) { T.snd.howl.push([p.x, p.z]); return f(p); }; }
    { const f = sfxSleepTell; sfxSleepTell = function (p, post) { T.snd.tell++; return f(p, post); }; }
    { const f = sfxBarr; sfxBarr = function (p, k) { if (k === 'roll') T.snd.roll++; return f(p, k); }; }
    T.at = null;
    // T.at : le joueur tenu à cette place et ce regard à chaque image
    T.run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { E.health = 1e9; E.alive = true; if (T.at) { E.pos.set(T.at.x, T.at.y, T.at.z); E.vel.set(0, 0, 0); PL.yaw = E.yaw = T.at.yaw; PL.pitch = T.at.pitch; } if (f && f(i) === false) return i; matchTick(1 / 30, true); } return -1; };
    T.hold = (x, y, z, yaw, pitch) => { T.at = { x, y, z, yaw: yaw || 0, pitch: pitch || 0 }; E.pos.set(x, y, z); E.vel.set(0, 0, 0); PL.yaw = E.yaw = yaw || 0; PL.pitch = pitch || 0; };
    T.clear = () => { for (const z of ZOMBIES) zombieStow(z); soundEvents.length = 0; };
    T.r2 = (v) => Math.round(v * 100) / 100;
    // loin des dormeurs, regard au nord : la cour de la ferme, le mail est de la galerie
    T.away = MAP === 'ferme' ? [0.5, 6.5] : [12, -5.5];
    T.home = () => { const [x, z] = T.away; T.hold(x, groundHeight(x, z, 2, 0.3), z, 0, 0); };
    T.home();
    T.expect = (id) => survSayText(SVCARDS[id].say, SVC.site >= 0 ? [{ h: SVC.site }] : []);
    // une vague à carte : la préparation de la vague w, la carte imposée, l'annonce, puis le départ (before : juste avant)
    T.card = (id, w, before) => {
      T.clear(); T.home(); Object.assign(SV, { phase: 'prep', wave: w - 1, t: 1e9, toSpawn: 0, horde: null, evT: 1e9, blackT: 0 }); SVC.spikeAt = -1e9;
      T.run(0.1); T.msgs.length = 0;
      T.snd.sting = 0; T.snd.wave.length = 0; T.snd.howl.length = 0; T.snd.roll = 0;
      survCardDraw(id);
      const r = { id: SVC.id, cacheeAvant: !SVC.show && survCardNetOut() === '' };
      T.run(5.3);
      r.annoncee = SVC.show; r.cd = survCardNetOut(); r.bandeau = T.msgs.includes(T.expect(id)); r.texte = T.expect(id);
      r.hud = (document.getElementById('svCard') || {}).textContent || '';
      r.hudAttendu = _t('Carte de la nuit : {0}', _t(SVCARDS[id].n));
      r.retournee = T.snd.sting;
      if (before) before();
      SV.t = 0.05; T.run(0.2); r.phase = SV.phase; r.vague = SV.wave; r.active = SVC.on; r.signe = T.snd.wave.join();
      const f = [];
      if (r.id !== id || !r.cacheeAvant) f.push('la carte imposée n’est pas tirée cachée : ' + JSON.stringify(r));
      if (!r.annoncee || r.cd !== id || !r.bandeau) f.push('annonce de la carte : ' + JSON.stringify({ annoncee: r.annoncee, cd: r.cd, bandeau: r.bandeau, texte: r.texte, msgs: T.msgs.slice(-4) }));
      if (r.hud !== r.hudAttendu) f.push('le nom sous la vague : ' + r.hud + ' (attendu ' + r.hudAttendu + ')');
      if (r.phase !== 'wave' || r.vague !== w || !r.active) f.push('la vague de la carte ne part pas : ' + JSON.stringify(r));
      if (r.retournee !== 1 || T.snd.sting !== 1) f.push('la carte retournée ne s’entend pas une fois à l’annonce : ' + r.retournee + ' puis ' + T.snd.sting);
      if (r.signe !== id) f.push('le signe du début de la vague : « ' + r.signe + ' »');
      r.f = f;
      return r;
    };
    T.end = () => { T.clear(); SV.toSpawn = 0; SV.horde = null; SVC.pack = 0; T.run(0.3); SV.t = 1e9; return SV.phase; };
    // ---------- dormeurs ----------
    T.sleepFresh = () => { T.clear(); T.home(); SV.toSpawn = 5; SV.spawnT = 1e9; SV.horde = null; survCardSleepers(); SV.toSpawn = 5; SV.spawnT = 1e9; return ZOMBIES.filter((z) => z.alive && z.zSleep); };
    T.walk = (x, y, z) => { const id = navNode(x, y, z); return id >= 0 && hyp(NAV.nx[id] - x, NAV.nz[id] - z) < 0.8 && Math.abs(NAV.ny[id] - y) < 0.5; };
    // une place à d m du dormeur A, au même étage (walk : où l'on tient debout ; los : la vue dégagée vers lui ; clear : les autres dormeurs au
    // moins à cette distance)
    T.spot = (A, d, L, o) => {
      for (let k = 0; k < 32; k++) {
        const a = (k / 32) * Math.PI * 2, x = A.pos.x + Math.cos(a) * d, z = A.pos.z + Math.sin(a) * d, y = groundHeight(x, z, A.pos.y + 1, 0.3);
        if (Math.abs(y - A.pos.y) > 0.3) continue;
        if (L.some((q) => q !== A && hyp(q.pos.x - x, q.pos.z - z) < (o.clear || 0))) continue;
        if (o.walk && !T.walk(x, y, z)) continue;
        if (o.los) { const eye = new V3(x, y + PL.eyeH, z), c = new V3(A.pos.x, A.pos.y + 1.3, A.pos.z); if (!lineClear(eye, c) || cornBlocks(eye, c)) continue; }
        return { x, y, z };
      }
      return null;
    };
    // le regard de P vers la poitrine de A ; le dos tourné
    T.toward = (P, A) => ({ yaw: Math.atan2(P.x - A.pos.x, P.z - A.pos.z), pitch: Math.atan2(A.pos.y + 1.3 - (P.y + PL.eyeH), hyp(A.pos.x - P.x, A.pos.z - P.z)) });
    T.awayFrom = (P, A) => Math.atan2(A.pos.x - P.x, A.pos.z - P.z);
    // le dormeur et la place qui conviennent (les plus isolés d'abord) ; one : les autres dormeurs rangés (la règle sur lui seul)
    T.pick = (L, d, o) => {
      const iso = L.map((A) => [A, Math.min(...L.filter((q) => q !== A).map((q) => q.pos.distanceTo(A.pos)), 1e9)]).sort((a, b) => b[1] - a[1]);
      for (const [A] of iso) { const P = T.spot(A, d, L, o); if (P) { if (o.one) for (const q of L) if (q !== A) zombieStow(q); return { A, P }; } }
      return null;
    };
    T.sleepTests = () => {
      const R = {}, f = [];
      const asleep = (L) => L.filter((z) => z.alive && z.zSleep).length;
      // immobiles, 5 s
      let L = T.sleepFresh(); const p0 = L.map((z) => z.pos.clone());
      T.run(5);
      R.immobiles = { n: L.length, endormis: asleep(L), bouge: T.r2(Math.max(0, ...L.map((z, i) => z.pos.distanceTo(p0[i])))) };
      if (!L.length) { f.push('aucun dormeur'); R.f = f; return R; }
      if (R.immobiles.endormis !== L.length || R.immobiles.bouge > 0.05) f.push('les dormeurs ne restent pas en place 5 s : ' + JSON.stringify(R.immobiles));
      // tout près
      L = T.sleepFresh(); let S = T.pick(L, 4.2, { one: true });
      if (!S) f.push('pas de place pour la règle de 4,5 m');
      else {
        const { A, P } = S, u = { x: (P.x - A.pos.x) / 4.2, z: (P.z - A.pos.z) / 4.2 }, P5 = { x: A.pos.x + u.x * 5, z: A.pos.z + u.z * 5 };
        T.hold(P5.x, groundHeight(P5.x, P5.z, A.pos.y + 1, 0.3), P5.z, T.awayFrom(P5, A), 0); T.run(1);
        const a5 = !A.zSleep;
        T.hold(P.x, P.y, P.z, T.awayFrom(P, A), 0); T.run(0.2);
        R.pres = { a5m: a5, a42m: !A.zSleep, pourquoi: A.zWoke, autresReveilles: L.filter((q) => q !== A && !q.zSleep).length };
        if (a5 || !R.pres.a42m || R.pres.pourquoi !== 'near' || R.pres.autresReveilles) f.push('règle de 4,5 m : ' + JSON.stringify(R.pres));
      }
      T.home();
      // regardé
      L = T.sleepFresh(); S = T.pick(L, 8, { one: true, los: true, walk: true });
      if (!S) f.push('pas de place dégagée à 8 m pour la règle du regard');
      else {
        const { A, P } = S, v = T.toward(P, A); T.hold(P.x, P.y, P.z, v.yaw, v.pitch);
        let at = -1; T.run(2.5, (i) => { if (at < 0 && !A.zSleep) at = i / 30; });
        R.regard = { a8m: T.r2(at), pourquoi: A.zWoke, autresReveilles: L.filter((q) => q !== A && !q.zSleep).length };
        if (!(at >= 1.4 && at <= 1.75) || A.zWoke !== 'look' || R.regard.autresReveilles) f.push('règle du regard à 8 m : ' + JSON.stringify(R.regard));
      }
      T.home();
      L = T.sleepFresh(); S = T.pick(L, 10, { one: true, los: true, walk: true });
      if (!S) f.push('pas de place dégagée à 10 m pour la règle du regard');
      else {
        const { A, P } = S, v = T.toward(P, A); T.hold(P.x, P.y, P.z, v.yaw, v.pitch); T.run(2.5);
        R.regard.a10m = !A.zSleep;
        if (R.regard.a10m) f.push('regardé à 10 m, le dormeur se réveille');
      }
      T.home();
      // un bruit
      L = T.sleepFresh(); S = T.pick(L, 14, { one: true });
      const S10 = S && T.spot(S.A, 10, [S.A], {});
      if (!S || !S10) f.push('pas de place pour la règle du bruit');
      else {
        const { A, P } = S, bang = (Q) => soundEvents.push({ pos: new V3(Q.x, Q.y + 1, Q.z), team: 0, t: MATCH.time, loud: false, quiet: false });
        bang(P); T.run(0.4); const a14 = !A.zSleep;
        bang(S10); T.run(0.2);
        R.bruit = { a14m: a14, a10m: !A.zSleep, pourquoi: A.zWoke, autresReveilles: L.filter((q) => q !== A && !q.zSleep).length };
        if (a14 || !R.bruit.a10m || A.zWoke !== 'sound' || R.bruit.autresReveilles) f.push('règle du bruit : ' + JSON.stringify(R.bruit));
      }
      // un leurre qui sonne (cloche, sono, alarme : hors de soundEvents) : à 14 m non, à 10 m oui
      L = T.sleepFresh(); S = T.pick(L, 14, { one: true });
      { const S10 = S && T.spot(S.A, 10, [S.A], {});
        if (!S || !S10) f.push('pas de place pour la règle du leurre');
        else {
          const { A, P } = S, ring = (Q) => lureAdd('banc', Q.x, Q.y + 1, Q.z, 30, 0.6);
          const l14 = ring(P); T.run(0.3); const a14 = !A.zSleep;
          const l10 = ring(S10); T.run(0.2);
          R.leurre = { a14m: a14, a10m: !A.zSleep, pourquoi: A.zWoke };
          for (const q of [l14, l10]) { const i = LURE.list.indexOf(q); if (i >= 0) LURE.list.splice(i, 1); }
          if (a14 || !R.leurre.a10m || A.zWoke !== 'sound') f.push('règle du leurre : ' + JSON.stringify(R.leurre));
        }
      }
      // une touche
      L = T.sleepFresh(); { const A = L[0]; applyDamage(A, 1, E, 'Banc', false, new V3(1, 0, 0)); T.run(0.1); R.touche = { reveille: !A.zSleep, pourquoi: A.zWoke, autresReveilles: L.filter((q) => q !== A && !q.zSleep).length }; if (!R.touche.reveille || A.zWoke !== 'hit' || R.touche.autresReveilles) f.push('règle de la touche : ' + JSON.stringify(R.touche)); }
      // le courant qui revient
      L = T.sleepFresh();
      { const pi = SURV.objs.findIndex((o) => o.kind === 'power'); if (pi < 0) f.push('pas de groupe électrogène'); else { SURV.objs[pi].done = false; SV.power = false; survObjDone(pi, E); T.run(0.1); R.courant = { n: L.length, reveilles: L.filter((q) => !q.zSleep).length, pourquoi: [...new Set(L.map((q) => q.zWoke))] }; if (R.courant.reveilles !== L.length || R.courant.pourquoi.join() !== 'power') f.push('le courant qui revient : ' + JSON.stringify(R.courant)); } }
      // les traînards (survStragglers) : deux éveillés loin, sans proie, avec les dormeurs ; au bout de 15 s, les éveillés savent où est le
      // joueur (les dormeurs ne comptent pas parmi les derniers morts de la vague), les dormeurs dorment encore
      L = T.sleepFresh();
      { const zs = CURMAP.def.zspawns[0], comp = SV.comp, Q = [0, 1.2].map((dx) => { const q = zombieSpawn('shambler', zs[0] + dx, zs[1], 0); q.zSpd = 0; q.zTgt = null; return q; });
        SV.toSpawn = 0; SV.horde = null; SV.comp = { n: 10, brutes: 0, mix: comp.mix }; SV.fewT = 0;
        T.run(16);
        R.trainards = { dormeurs: L.length, endormis: asleep(L), proie: Q.filter((q) => q.alive && q.zTgt === E).length };
        if (R.trainards.proie !== 2 || R.trainards.endormis !== L.length) f.push('les traînards d’une vague à dormeurs : ' + JSON.stringify(R.trainards));
        for (const q of Q) zombieStow(q); SV.comp = comp; }
      // le dernier éveillé : tous se réveillent, et c'est annoncé
      L = T.sleepFresh();
      { const zs = CURMAP.def.zspawns[0], q = zombieSpawn('shambler', zs[0], zs[1], 0); q.zSpd = 0; SV.toSpawn = 0; SV.horde = null; T.run(0.5);
        const avant = asleep(L); T.msgs.length = 0; applyDamage(q, 1e5, E, 'Banc', false, new V3(0, 0, 1)); T.run(0.1);
        R.dernier = { n: L.length, endormisAvant: avant, endormisApres: asleep(L), pourquoi: [...new Set(L.map((z) => z.zWoke))], bandeau: T.msgs.includes(_t(SVCARDS[SVC.id].wake)) };
        if (avant !== L.length || R.dernier.endormisApres || R.dernier.pourquoi.join() !== 'last' || !R.dernier.bandeau) f.push('le dernier éveillé qui tombe : ' + JSON.stringify(R.dernier) + ' ' + JSON.stringify(T.msgs.slice(-3))); }
      // réveillé à 1 m : pas de coup armé avant 0,6 s
      L = T.sleepFresh(); S = T.pick(L, 1.1, { one: true, walk: true });
      if (!S) f.push('pas de place à 1 m d’un dormeur');
      else {
        const { A, P } = S, v = T.toward(P, A); T.hold(P.x, P.y, P.z, v.yaw, v.pitch);
        let t1 = -1; T.run(3, () => { if (t1 < 0 && !A.zSleep && (A.zWu > 0 || A.zAtk > 0)) t1 = MATCH.time; });
        R.coup = { pourquoi: A.zWoke, delai: t1 > 0 ? T.r2(t1 - A.zWokeAt) : null };
        if (A.zWoke !== 'near' || t1 < 0 || t1 - A.zWokeAt < 0.6 - 1e-6) f.push('réveillé à 1 m, son coup : ' + JSON.stringify(R.coup));
      }
      T.home(); T.clear();
      R.f = f;
      return R;
    };
    return { carte: CURMAP.id, paquet: survDef().cards, place: [T.r2(E.pos.x), T.r2(E.pos.y), T.r2(E.pos.z)], fails };
  }, MAP);

  // ---------- tirage ----------
  await step('tirage', () => {
    const fails = [], fail = (m) => fails.push(m), E = T.E;
    T.clear(); T.home(); survCardReset();
    // la fin de la vague 2 : une carte tirée, cachée ; annoncée 5 s plus tard
    Object.assign(SV, { phase: 'wave', wave: 2, toSpawn: 0, horde: null, evT: 1e9 }); T.msgs.length = 0;
    T.run(0.3);
    const r = { phase: SV.phase, carte: SVC.id, cachee: !SVC.show && survCardNetOut() === '' };
    if (SV.phase !== 'prep' || !survDef().cards.includes(SVC.id) || !r.cachee) fail('la fin de la vague 2 ne tire pas de carte cachée : ' + JSON.stringify(r));
    T.run(5);
    r.annonce = SVC.show && survCardNetOut() === SVC.id && T.msgs.includes(T.expect(SVC.id));
    if (!r.annonce) fail('la carte tirée n’est pas annoncée 5 s plus tard : ' + JSON.stringify({ msgs: T.msgs.slice(-3), show: SVC.show }));
    // la vague 3 (la carte), puis sa fin : plus de carte
    SV.t = 0.05; SV.toSpawn = 0; T.run(0.2); r.vague3 = SV.wave + '/' + SV.phase + '/' + (SVC.on ? 'active' : 'inactive');
    T.end(); r.apres3 = { phase: SV.phase, carte: SVC.id, cd: survCardNetOut(), hud: (document.getElementById('svCard') || {}).textContent || '' };
    if (SV.phase !== 'prep' || SVC.id || r.apres3.cd || r.apres3.hud) fail('après la vague 3, la carte reste : ' + JSON.stringify(r.apres3));
    // 300 tirages
    SVC.last = ''; let prev = '', twice = 0; const seen = {};
    for (let i = 0; i < 300; i++) { const id = survCardDraw(); if (id === prev) twice++; prev = id; seen[id] = (seen[id] || 0) + 1; }
    r.tirages = seen; r.deuxFois = twice;
    if (twice) fail(twice + ' fois la même carte deux fois de suite');
    if (Object.keys(seen).sort().join() !== survDef().cards.slice().sort().join()) fail('le paquet ne sort pas en entier : ' + JSON.stringify(seen));
    survCardReset(); Object.assign(SV, { phase: 'prep', wave: 0, t: 1e9, toSpawn: 0 }); T.run(0.1);
    r.fails = fails; return r;
  });

  if (MAP === 'ferme') {
    // ---------- Brume ----------
    await step('brume', () => {
      const fails = [], E = T.E;
      const r = T.card('brume', 3, () => T.run(10)); fails.push(...r.f); delete r.f;
      r.brouillard = T.r2(scene.fog.density / survCardFogBase());
      if (Math.abs(r.brouillard - 2.5) > 0.03) fails.push('le brouillard n’est pas x2,5 : x' + r.brouillard);
      // la vue : un marcheur immobile, la vue dégagée, sur les chaumes
      T.clear(); SV.toSpawn = 5; SV.spawnT = 1e9; SV.horde = null;
      let pair = null;
      for (let pz = -2; pz <= 26 && !pair; pz += 2) for (let k = 0; k < 24 && !pair; k++) {
        const px = 16.5, a = (k / 24) * Math.PI * 2, py = groundHeight(px, pz, 2, 0.3), ok = (d) => { const x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d; if (Math.abs(x) > 29 || Math.abs(z) > 29 || Math.abs(groundHeight(x, z, 2, 0.3) - py) > 0.3 || survRoomAt(new V3(x, 0.5, z))) return null; const eye = new V3(x, py + 1.55, z), c = new V3(px, py + 1.2, pz); return lineClear(eye, c) && !cornBlocks(eye, c) ? [x, z] : null; };
        const z15 = ok(15), z10 = ok(10); if (z15 && z10 && !survRoomAt(new V3(px, 0.5, pz))) pair = { p: [px, py, pz], z15, z10 };
      }
      if (!pair) { fails.push('pas de place dégagée à 15 m sur les chaumes'); r.fails = fails; return r; }
      T.hold(pair.p[0], pair.p[1], pair.p[2], 0, 0);
      const seenIn = (at, sec) => { T.clear(); const q = zombieSpawn('shambler', at[0], at[1], 0); q.zSpd = 0; q.zTgt = null; q.zHeard = null; q.zSenseT = 0; let s = -1; T.run(sec, (i) => { if (s < 0 && q.zTgt === E) s = i / 30; }); T.clear(); return s; };
      r.vue = { brume15m: seenIn(pair.z15, 3), brume10m: seenIn(pair.z10, 1.5) };
      SVC.on = false; r.vue.sans15m = seenIn(pair.z15, 1.5); SVC.on = true;
      if (r.vue.brume15m >= 0) fails.push('dans la brume, un marcheur voit le joueur à 15 m (' + r.vue.brume15m + ' s)');
      if (r.vue.brume10m < 0) fails.push('dans la brume, un marcheur ne voit pas le joueur à 10 m');
      if (r.vue.sans15m < 0) fails.push('sans la brume, un marcheur ne voit pas le joueur à 15 m (mise en place)');
      T.end(); T.run(1);
      r.brouillardApres = T.r2(scene.fog.density / survCardFogBase());
      T.run(25); r.brouillardRendu = scene.fog.density === survCardFogBase();
      if (!r.brouillardRendu) fails.push('le brouillard n’est pas rendu après la vague : x' + T.r2(scene.fog.density / survCardFogBase()));
      r.fails = fails; return r;
    });
    // ---------- Moisson ----------
    await step('moisson', () => {
      const fails = [];
      const r = T.card('moisson', 6); fails.push(...r.f); delete r.f;
      let g = 0; while ((SV.toSpawn > 0 || SV.horde) && g++ < 4000) { for (const z of ZOMBIES) if (z.alive && MATCH.time - z.spawnAt > 0.4) zombieStow(z); T.run(1 / 30); }
      const L = SVC.log.slice(), n = L.length, corn = L.filter((e) => e.c && FRM.inCorn(e.x, e.z)).length, crawl = L.filter((e) => e.k === 'crawler').length;
      r.sortis = n; r.mais = T.r2(corn / n); r.rampants = T.r2(crawl / n); r.sortes = [...new Set(L.map((e) => e.k))];
      r.maisLoin = T.r2(Math.min(...L.filter((e) => e.c).map((e) => hyp(e.x - T.at.x, e.z - T.at.z))));
      if (n < 20) fails.push('trop peu de morts sortis : ' + n);
      if (!(corn / n >= 0.6)) fails.push('moins de 60 % des morts sortent du maïs : ' + r.mais);
      if (!(crawl / n >= 0.4)) fails.push('moins de 40 % de rampants : ' + r.rampants);
      if (r.maisLoin < 11.9) fails.push('un mort sort du maïs à ' + r.maisLoin + ' m du joueur');
      T.end(); r.fails = fails; return r;
    });
    // ---------- Battue ----------
    await step('battue', () => {
      const fails = [];
      const r = T.card('battue', 6); fails.push(...r.f); delete r.f;
      const site = SVC.site; T.run(4);
      const L = SVC.log.slice(), D = survDef(), H = D.hordes, t0 = Math.min(...L.map((e) => e.t)), t1 = Math.max(...L.map((e) => e.t));
      const near = L.map((e) => { let b = -1, bd = 1e9; H.forEach((h, i) => { const d = hyp(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; b = i; } }); return [b, bd]; });
      r.entree = site; r.sortis = L.length; r.debout = ZOMBIES.filter((z) => z.alive).length; r.sortes = [...new Set(L.map((e) => e.k))]; r.duree = T.r2(t1 - t0);
      r.autresEntrees = near.filter(([b]) => b !== site).length; r.loinMax = T.r2(Math.max(...near.map(([, d]) => d))); r.reste = SV.toSpawn;
      if (L.length < 12 || r.debout !== L.length || r.reste) fails.push('la meute : ' + JSON.stringify({ sortis: L.length, debout: r.debout, reste: r.reste }));
      if (r.sortes.join() !== 'runner') fails.push('pas rien que des coureurs : ' + r.sortes.join());
      if (r.duree > 3) fails.push('la meute sort en ' + r.duree + ' s');
      if (r.autresEntrees || r.loinMax > (D.hordeR || 34) + 6) fails.push('des coureurs sortent d’ailleurs : ' + JSON.stringify({ autres: r.autresEntrees, loin: r.loinMax }));
      r.hurlements = T.snd.howl.map(([x, z]) => T.r2(hyp(x - H[site].x, z - H[site].z)));
      if (r.hurlements.length !== 1 || r.hurlements[0] > (D.hordeR || 34) + 6) fails.push('la meute ne hurle pas une fois de son côté (m de l’entrée) : ' + JSON.stringify(r.hurlements));
      // aucun autre pic pendant la Battue
      const sp = SVC.spikes.length; SV.evT = 0; T.run(1);
      r.pendant = { pics: SVC.spikes.length - sp, horde: !!SV.horde, attente: Math.round(SV.evT) };
      if (r.pendant.pics || r.pendant.horde) fails.push('un pic pendant la Battue : ' + JSON.stringify(r.pendant));
      T.end(); r.fails = fails; return r;
    });
    // ---------- Épouvantails ----------
    await step('epouvantails', () => {
      const fails = [];
      const r = T.card('epouv', 3); fails.push(...r.f); delete r.f;
      const L = ZOMBIES.filter((z) => z.alive && z.zSleep);
      r.dormeurs = L.length; r.reste = SV.toSpawn;
      r.places = FRM.scare.map(([x, z, a]) => { const px = x - Math.sin(a) * ZSLEEP.post, pz = z - Math.cos(a) * ZSLEEP.post; const q = L.find((s) => hyp(s.pos.x - px, s.pos.z - pz) < 0.05); return q ? (zombieSleepPost(q) && Math.abs(Math.atan2(Math.sin(q.yaw - a), Math.cos(q.yaw - a))) < 0.01 ? 'ok' : 'pose') : 'vide'; });
      if (L.length !== 4 || r.places.some((p) => p !== 'ok')) fails.push('un dormeur par croix : ' + JSON.stringify(r.places));
      // (au pied de sa croix, pas sur le haut du poteau)
      r.hauteur = T.r2(Math.max(...L.map((q) => q.pos.y)));
      if (r.hauteur > 0.3) fails.push('un dormeur n’est pas au pied de sa croix : y = ' + r.hauteur);
      if (L.length) {
        // les cibles : une tourelle, un chien, à 4 m devant lui ; le regard du joueur de là, sur lui (sans laisser passer d'image) ; une croix
        // de l'est, hors du maïs (qui cache)
        const A = L.find((q) => q.pos.x > 0) || L[0], u = { owner: T.E, pos: new V3(A.pos.x - Math.sin(A.yaw) * 4, A.pos.y, A.pos.z - Math.cos(A.yaw) * 4) }, eye = new V3(u.pos.x, u.pos.y + 1, u.pos.z), v = T.toward(u.pos, A);
        const aim = () => { PL.yaw = v.yaw; PL.pitch = v.pitch; camera.position.set(u.pos.x, u.pos.y + PL.eyeH, u.pos.z); const t = aimTarget(0.35); return { tourelle: sentryCanSee(u, A, eye), chien: dogCanSee(u, A, eye), visee: !!(t && t.e === A) }; };
        r.cibles = { endormi: aim() }; zombieWake(A, 'hit'); r.cibles.reveille = aim(); zombieStow(A);
        if (r.cibles.endormi.tourelle || r.cibles.endormi.chien || r.cibles.endormi.visee) fails.push('un dormeur est pris pour cible : ' + JSON.stringify(r.cibles));
        if (!r.cibles.reveille.tourelle || !r.cibles.reveille.chien || !r.cibles.reveille.visee) fails.push('réveillé, il n’est pas pris pour cible (mise en place) : ' + JSON.stringify(r.cibles));
        // ses signes : rien de loin ; à 8 m, le dos tourné, un grincement en 7 s
        const B = L.find((q) => q.alive && q.zSleep);
        T.snd.tell = 0; T.home(); T.run(7, () => { camera.position.set(T.at.x, T.at.y + 1.6, T.at.z); }); r.signes = { loin: T.snd.tell };
        if (B) {
          const P = { x: B.pos.x - Math.sin(B.yaw) * 8, z: B.pos.z - Math.cos(B.yaw) * 8 }; P.y = groundHeight(P.x, P.z, B.pos.y + 1, 0.3);
          T.hold(P.x, P.y, P.z, T.awayFrom(P, B), 0); T.snd.tell = 0;
          T.run(7, () => { camera.position.set(P.x, P.y + 1.6, P.z); }); r.signes.a8m = T.snd.tell; r.signes.dortEncore = !!B.zSleep;
        }
        if (r.signes.loin || !(r.signes.a8m >= 1) || !r.signes.dortEncore) fails.push('les signes d’un dormeur : ' + JSON.stringify(r.signes));
        T.home();
      }
      const R = T.sleepTests(); fails.push(...R.f); delete R.f; r.regles = R;
      T.end(); r.fails = fails; return r;
    });
  } else {
    // ---------- Coupure ----------
    await step('coupure', () => {
      const fails = [];
      const r = T.card('coupure', 3, () => { SV.power = true; SV.blackT = 0; const g = SURV.objs.find((o) => o.kind === 'power'); if (g) g.done = true; survLights(true); });
      fails.push(...r.f); delete r.f;
      r.noir = T.r2(SV.blackT); r.courant = SV.power; r.pic = SVC.spikes.length ? SVC.spikes[SVC.spikes.length - 1].k : '';
      if (!(SV.blackT > 40) || SV.power || r.pic !== 'coupure') fails.push('la Coupure ne pose pas le noir au début de la vague : ' + JSON.stringify(r));
      T.end(); r.fails = fails; return r;
    });
    // ---------- Soldes ----------
    await step('soldes', () => {
      const fails = [];
      const G = survCardShopGates();
      const r = T.card('soldes', 6, () => { G.slice(0, 8).forEach((op) => survGateSet(op, true)); });
      fails.push(...r.f); delete r.f;
      r.rideaux = G.length; r.baissesAvant = 8; r.encoreBaisses = G.filter((op) => op.gate.down && op.gate.hp > 0).map((op) => op.room);
      if (G.length < 20 || r.encoreBaisses.length) fails.push('des rideaux de boutique restent baissés : ' + JSON.stringify(r.encoreBaisses) + ' sur ' + G.length);
      T.run(4); r.rideauxEntendus = T.snd.roll;
      if (!(r.rideauxEntendus >= 1 && r.rideauxEntendus <= 5)) fails.push('rideaux qu’on entend se lever : ' + r.rideauxEntendus + ' (de 1 à 5)');
      let g = 0; while ((SV.toSpawn > 0 || SV.horde) && g++ < 6000) { for (const z of ZOMBIES) if (z.alive && MATCH.time - z.spawnAt > 0.4) zombieStow(z); T.run(1 / 30); }
      const L = SVC.log.slice(), back = L.filter((e) => e.b), bad = back.filter((e) => !survCardBack(e.x, e.y, e.z));
      r.sortis = L.length; r.fond = T.r2(back.length / L.length); r.horsDuFond = bad.length; r.fondLoin = T.r2(Math.min(...back.map((e) => Math.hypot(e.x - T.at.x, e.y - T.at.y, e.z - T.at.z))));
      if (L.length < 20) fails.push('trop peu de morts sortis : ' + L.length);
      if (!(r.fond >= 0.25 && r.fond <= 0.4)) fails.push('la part du fond des boutiques : ' + r.fond);
      if (bad.length) fails.push(bad.length + ' morts « du fond » hors des réserves');
      if (r.fondLoin < 11.9) fails.push('un mort sort du fond d’une boutique à ' + r.fondLoin + ' m du joueur');
      T.end(); r.fails = fails; return r;
    });
    // ---------- Vitrines ----------
    await step('vitrines', () => {
      const fails = [];
      const r = T.card('vitrines', 6); fails.push(...r.f); delete r.f;
      const L = ZOMBIES.filter((z) => z.alive && z.zSleep);
      r.mannequins = GAL.manq.length; r.places = survCardSleepSlots().length; r.dormeurs = L.length; r.reste = SV.toSpawn;
      r.loinDuMannequin = T.r2(Math.max(...L.map((z) => Math.min(...GAL.manq.map((m) => Math.hypot(z.pos.x - m[0], (z.pos.y - m[1]) * 3, z.pos.z - m[2]))))));
      if (r.mannequins !== 7 || L.length !== Math.min(r.places, 5) || L.length < 4) fails.push('les dormeurs des vitrines : ' + JSON.stringify(r));
      if (r.loinDuMannequin > 1.85) fails.push('un dormeur à ' + r.loinDuMannequin + ' m du premier mannequin');
      const R = T.sleepTests(); fails.push(...R.f); delete R.f; r.regles = R;
      T.end(); r.fails = fails; return r;
    });
  }
  // ---------- Rythme : la vague d'une carte à pic attend que le pic d'avant ait 40 s (préparation allongée, puis départ avancé à 3 s) ----------
  await step('attente', (MAP) => {
    const fails = [], E = T.E, spike = MAP === 'ferme' ? 'battue' : 'coupure', dt = 1 / 30, tick = () => { MATCH.time += dt; E.health = 1e9; E.alive = true; survTick(dt); };
    T.clear(); T.home(); survCardReset(); T.at = null;
    Object.assign(SV, { phase: 'prep', wave: 2, t: 1e9, toSpawn: 0, horde: null, evT: 1e9, blackT: 0 });
    for (let i = 0; i < 3; i++) tick();
    survSpikeMark('ev'); const t0 = MATCH.time;
    SV.t = 25; survCardDraw(spike); const ext = SV.t;
    SV.t = 3; let tw = -1;
    for (let i = 0; i < 60 * 30 && tw < 0; i++) { tick(); if (SV.phase === 'wave') tw = MATCH.time; }
    // (survCardTick voit le départ de la vague à l'image suivante)
    for (let i = 0; i < 3; i++) tick();
    const r = { carte: spike, preparation: T.r2(ext), departApres: T.r2(tw - t0), pic: SVC.spikes.length ? SVC.spikes[SVC.spikes.length - 1].k : '' };
    if (!(ext >= 40)) fails.push('la préparation de la carte à pic n’est pas allongée : ' + r.preparation + ' s');
    if (tw < 0 || tw - t0 < 40 - 1e-3) fails.push('la vague de la carte à pic part ' + r.departApres + ' s après le pic d’avant');
    if (r.pic !== spike) fails.push('le départ de la carte à pic n’est pas compté comme un pic : ' + r.pic);
    for (let i = 0; i < 90; i++) { T.clear(); SV.toSpawn = 0; SV.horde = null; SVC.pack = 0; tick(); }
    survCardReset(); Object.assign(SV, { phase: 'prep', wave: 0, t: 1e9, toSpawn: 0, horde: null, evT: 1e9, blackT: 0 });
    r.fails = fails; return r;
  }, MAP);
  // ---------- Rythme : 12 vagues simulées ----------
  await step('rythme', (MAP) => {
    const fails = [], E = T.E, spike = MAP === 'ferme' ? 'battue' : 'coupure';
    T.clear(); T.home(); survCardReset(); T.at = null;
    // (sans élite : rangée 1,5 s après sa sortie comme les autres morts, elle reviendrait du bois sans fin et la vague 5 ne finirait pas,
    // eliteTick dans 09ib-survie-elite.js)
    const every0 = ELITE_K.every; ELITE_K.every = 1e9; eliteClear();
    Object.assign(SV, { phase: 'prep', wave: 0, t: 3, toSpawn: 0, horde: null, evT: 0, blackT: 0, drop: null });
    const dt = 1 / 30, g = SURV.objs.find((o) => o.kind === 'power');
    let steps = 0, forced = 0, longPrep = 0, prepT = 0;
    while (steps++ < 120000 && !(SV.phase === 'prep' && SV.wave >= 12) && SV.phase !== 'over') {
      MATCH.time += dt; E.health = 1e9; E.alive = true;
      if (SV.phase === 'prep') {
        prepT += dt;
        // (les survivants relancent le courant pendant la préparation : le noir peut tomber de nouveau)
        if (!SV.power) { SV.power = true; SV.blackT = 0; if (g) g.done = true; survLights(true); }
        if (SVC.id && !SVC.show && SVC.id !== spike && (SV.wave + 1) % 6 === 3) { survCardDraw(spike); forced++; }
      } else { if (prepT > 26) longPrep++; prepT = 0; }
      if (SV.phase === 'wave') SV.evT = Math.min(SV.evT, 0.5);
      survTick(dt);
      for (const z of ZOMBIES) if (z.alive && MATCH.time - z.spawnAt > 1.5) zombieStow(z);
    }
    const S = SVC.spikes.slice().sort((a, b) => a.t - b.t), gaps = S.slice(1).map((s, i) => s.t - S[i].t), minGap = gaps.length ? Math.min(...gaps) : null;
    const r = { vagues: SV.wave, phase: SV.phase, secondes: Math.round(steps * dt), pics: S.length, sortes: S.reduce((o, s) => ((o[s.k] = (o[s.k] || 0) + 1), o), {}), ecartMin: minGap === null ? null : T.r2(minGap), imposees: forced, preparationsAllongees: longPrep };
    r.liste = S.map((s) => s.k + '@' + Math.round(s.t - S[0].t) + '/v' + s.w).join(' ');
    if (SV.wave < 12 || SV.phase === 'over') fails.push('la partie simulée n’atteint pas la fin de la vague 12 : ' + JSON.stringify({ vague: SV.wave, phase: SV.phase, pas: steps }));
    if (S.length < 8) fails.push('trop peu de pics pour juger : ' + S.length);
    if (!(r.sortes[spike] >= 2)) fails.push('la carte à pic n’a pas joué deux fois : ' + JSON.stringify(r.sortes));
    if (minGap !== null && minGap < 40 - 1e-3) fails.push('deux pics à ' + r.ecartMin + ' s : ' + r.liste);
    T.clear(); survCardReset(); Object.assign(SV, { phase: 'prep', wave: 0, t: 1e9, toSpawn: 0, horde: null, evT: 1e9 }); ELITE_K.every = every0;
    r.fails = fails; return r;
  }, MAP);
  const errs = logs.filter((l) => l.includes('pageerror') || l.includes('clé non déclarée'));
  if (errs.length) { fail('erreurs dans la page'); for (const e of errs.slice(0, 8)) console.log('  ' + e); }
  await browser.close();
  if (fails.length) { console.log('ECHEC :'); for (const f of fails) console.log('  ' + f); process.exit(1); }
  console.log('PASS : cartes de la nuit (' + MAP + '), rien à signaler');
})();
