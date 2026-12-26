/* Ordres aux bots alliés (src/07db-ordres.js), en vraie boucle de partie (matchTick) : node ordres.js [suivre,prendre,tenir,arrivee,regles,lieux | tout]
   - SUIVRE (Khamsin, match à mort par équipe, trois fois 75 s, mesures réunies) : le joueur marche d'un lieu à l'autre et tire, trois bots le
     suivent ; distance médiane 14 m au plus, un allié à moins de 12 m au moins 55 % du temps (sans ordre, 6.4.0 : environ 25 m et 37 % ; mesuré à
     côté) ; puis il s'arrête, sans adversaire, regarde devant lui, à droite, derrière : les suiveurs à 1,5 à 7 m, aucun dans sa ligne de tir ;
   - PRENDRE (Khamsin, domination, douze essais) : « Prenez B » dès le départ ; pris en moins de 60 s neuf fois au moins, délai médian 20 s au
     plus (les mêmes essais sans ordre à côté) ;
   - TENIR (Khamsin) : « Tenez ici » à moins de 15 m de deux bots, six fois, 60 s chacun ; une fois arrivés, à moins de 7 m au moins 60 % du
     temps ; un adversaire paraît devant l'un d'eux : il tire ; un coup de feu dans son dos : il tourne la tête sans quitter sa place ;
   - ARRIVÉE (Khamsin) : posté à son couvert, à plus de 4 m de l'endroit, il compte comme arrivé et le reste ; arrêté en chemin (un soin, un ouvrage),
     non ; il lance une grenade aveuglante sans courir derrière ;
   - RÈGLES : « Reprenez votre route » (plus aucun ordre, le chevron redevient vert), un ordre remplace l'autre, il survit à une réapparition, il
     finit à son heure ; rien ne reste après la fin de la partie, un changement de carte, le retour au menu ; ce que coûtent les ordres par image,
     dix bots en jeu : 0,1 ms au plus ;
   - LIEUX (French Dream, Khamsin, Holloway) : le joueur s'arrête dans les pièces, les couloirs et les ruelles ; aucun suiveur dans l'embrasure
     d'une porte ni dans sa ligne de tir quand une autre place existe, aucun resté en arrière ; et le choix seul, le joueur à moins de 4 m d'une
     porte, plusieurs centaines de fois : jamais une place dans l'embrasure (sans la règle, 2 à 24 %) ;
   - TOUT : aucune erreur dans la page. */
const { openGame } = require('./common');
(async () => {
  const want = (process.argv[2] || 'tout').split(','), on = (k) => want.includes('tout') || want.includes(k);
  const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: 'sable', mode: 'tdm', limit: 75, limitDom: 250, minutes: 10, difficulty: 2 }, noHdri: true, page: process.env.PAGE });
  const R = {}, fails = [];
  const go = async (map, mode) => page.evaluate(async ([map, mode]) => { Settings.map = map; Settings.mode = mode; await mapEnsure(map); }, [map, mode]);
  await page.evaluate(() => {
    LOCK.fallback = true; GPUX.halt = true;
    const E = PL.ent, T = window.__O = { seed: 7 };
    T.R = () => { T.seed = (T.seed * 16807) % 2147483647; return T.seed / 2147483647; };
    T.dist = (a, b) => hyp(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
    T.med = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length ? +s[s.length >> 1].toFixed(1) : null; };
    T.pct = (k, n) => Math.round(k / Math.max(1, n) * 100);
    T.run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f && f(i) === false) return i / 30; matchTick(1 / 30, true); } return -1; };
    T.team = () => entities.filter((e) => !e.isPlayer && !e.off && !e.isZombie && e.team === E.team); T.foes = () => entities.filter((e) => !e.isPlayer && !e.off && e.team !== E.team);
    T.put = (e, p) => { e.pos.copy(p); e.vel.set(0, 0, 0); e.vy = 0; };
    T.node = (f) => { for (let k = 0; k < 20000; k++) { const id = Math.floor(T.R() * NAV.count); if (NAV.comp[id] !== NAV.mainComp || (NAV.gate && navGated(id))) continue; const p = new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]); if (f(p)) return p; } return null; };
    // les adversaires hors jeu, ou de retour
    T.peace = (off) => { for (const f of entities) if (!f.isPlayer && !f.isZombie && f.team !== E.team) { if (off) { f.off = true; f.alive = false; f.respawnT = Infinity; f.model.root.visible = false; } else { f.off = false; f.respawnT = 0; } } };
    // le joueur marche (touches réelles) d'un lieu à l'autre ; arrêté une seconde par un obstacle, il est posé au point suivant de son chemin
    const W = { P: null, i: 0, t: 0, x: 0, z: 0 }; T.stop = () => { W.P = null; KEYS.KeyW = false; };
    T.walk = () => {
      if (!E.alive) { T.stop(); return; }
      if (!W.P || W.i >= W.P.length) { const g = pick(POI); W.P = findPath(E.pos, new V3(g[0], g[1], g[2])); W.i = 1; if (!W.P || W.P.length < 2) { T.stop(); return; } }
      const t = W.P[W.i], dx = t.x - E.pos.x, dz = t.z - E.pos.z; if (hyp(dx, dz) < 0.5) { W.i++; return; }
      PL.yaw = Math.atan2(-dx, -dz); KEYS.KeyW = true;
      if (++W.t % 30 === 0) { if (hyp(E.pos.x - W.x, E.pos.z - W.z) < 0.7) { T.put(E, t); W.i++; } W.x = E.pos.x; W.z = E.pos.z; }
    };
    // il abat en 0,9 s un adversaire en vue à moins de 45 m
    const see = new Map(), eye = new V3(), c = new V3();
    T.shoot = () => { entEye(E, eye); for (const f of T.foes()) { if (f.alive && T.dist(E, f) < 45 && lineClear(eye, entChest(f, c))) { const t = (see.get(f) || 0) + 1 / 30; see.set(f, t); if (t > 0.9) { see.delete(f); E.lastShotT = MATCH.time; applyDamage(f, 500, E, 'M4A1', false, new V3(0, 0, 1), f.pos.clone()); } } else see.delete(f); } };
    T.mine = () => entities.filter((e) => e.ord && e.ord.by === E);
    // dans la ligne de tir du joueur, en vue (mesuré ici, sans la fonction du jeu)
    T.front = (b) => { const x = b.pos.x - E.pos.x, z = b.pos.z - E.pos.z, f = -x * Math.sin(PL.yaw) - z * Math.cos(PL.yaw), s = Math.abs(x * Math.cos(PL.yaw) - z * Math.sin(PL.yaw)); return f > 0.3 && f < 12 && s < 0.6 + 0.15 * f && lineClear(entEye(E, eye), entChest(b, c)); };
    // dans une porte, un passage étroit : un mur à moins de 90 cm des deux côtés, au-dessus des meubles (mesuré ici aussi)
    T.jamb = (p) => { const w = (dx, dz) => !!rayWorld(p.x, p.y + 1.9, p.z, dx, 0, dz, 0.9, 0); return (w(1, 0) && w(-1, 0)) || (w(0, 1) && w(0, -1)); };
  });

  if (on('suivre')) {
    R.suivre = await page.evaluate(() => {
      const T = window.__O, E = PL.ent, out = [], all = { D: [], n: 0, near: 0, k: 0, front: 0, bad: 0 };
      for (const avec of [true, false, true, true]) {
        startMatch({}); T.stop(); const D = []; let n = 0, near = 0, F = [];
        T.run(85, (i) => {
          E.health = 100; T.walk(); T.shoot(); if (MATCH.state !== 'playing') return false;
          if (i % 30 === 0) { if (avec) { F = T.mine().filter((b) => b.alive); if (F.length < 3) F = ordreGive(E, 'follow', E.pos); } else F = T.team().filter((b) => b.alive).sort((a, b) => T.dist(a, E) - T.dist(b, E)).slice(0, 3); }
          if (i < 300 || i % 15 || !E.alive) return; n++; for (const b of F) if (b.alive) D.push(T.dist(b, E)); if (T.team().some((b) => b.alive && T.dist(b, E) < 12)) near++;
        }); T.stop();
        const r = { ordre: avec, mediane: T.med(D), allieA12m: T.pct(near, n) }; if (avec) { all.D.push(...D); all.n += n; all.near += near; }
        if (avec) { // arrêté, sans adversaire : devant lui, un quart de tour, dos tourné
          T.peace(true); r.arret = []; T.run(12, () => { E.health = 100; return T.team().filter((b) => b.alive).length < 3; }); ordreGive(E, 'follow', E.pos); T.run(25, () => { E.health = 100; if (!E.alive) return; const M = T.mine(); return !(M.length === 3 && M.every((b) => b.alive && T.dist(b, E) < 7)); });
          for (const turn of [0, Math.PI / 2, Math.PI]) {
            PL.yaw += turn; T.run(4); let k = 0, front = 0, bad = 0; const d = [];
            T.run(4, () => { for (const b of T.mine()) { k++; const x = T.dist(b, E); d.push(x); if (T.front(b)) front++; if (x < 1.5 || x > 7) bad++; } }); r.arret.push({ suiveurs: T.mine().length, mediane: T.med(d), devant: T.pct(front, k), horsPlace: T.pct(bad, k) }); all.k += k; all.front += front; all.bad += bad;
          }
        }
        out.push(r);
      }
      return { essais: out, mediane: T.med(all.D), allieA12m: T.pct(all.near, all.n), devant: T.pct(all.front, all.k), horsPlace: T.pct(all.bad, all.k) };
    });
    console.log(JSON.stringify(R.suivre));
    const S = R.suivre; if (S.mediane > 14) fails.push('suivre : distance médiane ' + S.mediane + ' m'); if (S.allieA12m < 55) fails.push('suivre : un allié à 12 m ' + S.allieA12m + ' % du temps');
    if (S.devant > 3) fails.push('à l\u0027arrêt, dans sa ligne de tir ' + S.devant + ' % du temps'); if (S.horsPlace > 10) fails.push('à l\u0027arrêt, hors de place ' + S.horsPlace + ' % du temps');
    for (const r of S.essais) for (const a of r.arret || []) if (a.suiveurs < 3) fails.push('à l\u0027arrêt, ' + a.suiveurs + ' suiveurs');
  }

  if (on('prendre')) {
    await go('sable', 'dom');
    R.prendre = await page.evaluate(() => {
      const T = window.__O, E = PL.ent, out = {};
      for (const avec of [true, false]) {
        const at = [];
        for (let q = 0; q < 12; q++) {
          startMatch({}); const h = E.pos.clone(), P = DOM.pts[1]; T.run(2, () => { E.health = 1e9; T.put(E, h); });
          if (avec) ordreGive(E, 'attack', new V3(P.x, P.y, P.z), { dom: 1 });
          at.push(T.run(60, () => { E.health = 1e9; T.put(E, h); return P.owner !== E.team; }));
        }
        out[avec ? 'ordre' : 'sans'] = { pris: at.filter((x) => x >= 0).length, median: T.med(at.map((x) => (x < 0 ? 60 : x))), delais: at.map((x) => +x.toFixed(0)) };
      }
      return out;
    });
    console.log(JSON.stringify(R.prendre));
    if (R.prendre.ordre.pris < 9) fails.push('« Prenez B » : pris ' + R.prendre.ordre.pris + ' fois sur 12'); if (R.prendre.ordre.median > 20) fails.push('« Prenez B » : délai médian ' + R.prendre.ordre.median + ' s');
  }

  if (on('tenir')) {
    await go('sable', 'tdm');
    R.tenir = await page.evaluate(() => {
      const T = window.__O, E = PL.ent, share = [], late = [], open = []; let shots = 0, tries = 0;
      for (let q = 0; q < 6; q++) {
        startMatch({}); const h = E.pos.clone(); T.run(12, () => { E.health = 1e9; T.put(E, h); });
        const near = T.team().filter((b) => b.alive), p = T.node((c) => near.filter((b) => hyp(b.pos.x - c.x, b.pos.z - c.z) < 15 && Math.abs(b.pos.y - c.y) < 2).length > 0); if (!p) continue;
        PL.yaw = T.R() * TAU; const B = ordreGive(E, 'hold', p), got = new Map(), t0 = MATCH.time; let n = 0, ok = 0, idle = 0; const mort = new Set(); // (mort : abattu, il revient de loin ; ce chemin-là ne compte pas)
        T.run(ORDRE.life.hold - 0.5, () => { E.health = 1e9; T.put(E, h); for (const b of B) { if (!b.alive) mort.add(b); if (!b.alive || !b.ord) continue; const d = hyp(b.pos.x - p.x, b.pos.z - p.z); if (d < 5) { mort.delete(b); if (!got.has(b)) got.set(b, MATCH.time - t0); } if (got.has(b) && !mort.has(b)) { n++; if (d < 7) ok++; if (b.holdT > 0) idle++; } } });
        if (n) share.push(T.pct(ok, n)); open.push(T.pct(idle, n)); for (const b of B) late.push(got.has(b) ? +got.get(b).toFixed(0) : -1);
      }
      // un adversaire paraît à 12 m devant un bot qui tient
      for (let q = 0; q < 6; q++) {
        startMatch({}); T.peace(true); T.run(1); const F = entities.find((e) => !e.isPlayer && !e.isZombie && e.team !== E.team), b = T.team()[0]; const p = b.pos.clone(); ordreGive(E, 'hold', p); T.run(14, () => { E.health = 1e9; });
        const B = T.mine()[0], y = B.yaw, s = T.node((c) => { const dx = c.x - B.pos.x, dz = c.z - B.pos.z, d = hyp(dx, dz); return d > 9 && d < 16 && Math.abs(c.y - B.pos.y) < 1 && Math.abs(angDiff(y, Math.atan2(-dx, -dz))) < 0.8 && lineClear(entEye(B, new V3()), new V3(c.x, c.y + 1.3, c.z)); }); if (!s) continue;
        F.off = false; F.respawnT = 0; spawnEntity(F); F.protT = 0; tries++; let fired = false; const sh = B.arms.shots; T.run(4, () => { T.put(F, s); F.health = 1e9; F.reactT = 9; E.health = 1e9; if (B.arms.shots > sh) { fired = true; return false; } }); if (fired) shots++;
      }
      // un coup de feu à 7 m, dans le dos d'un bot qui tient : il tourne la tête (un bot posté n'entendait plus rien, sauf à partir en chasse)
      let turned = 0, heard = 0;
      for (let q = 0; q < 14 && heard < 6; q++) { // (au milieu de la carte : au bord, il n'y a rien derrière lui)
        startMatch({}); T.peace(true); T.run(1); const F = entities.find((e) => !e.isPlayer && !e.isZombie && e.team !== E.team); const at = T.node((c) => Math.abs(c.x) < 30 && Math.abs(c.z) < 30); for (const b of ordreGive(E, 'hold', at)) { T.put(b, at); b.goal = null; b.path = null; } T.run(12, () => { E.health = 1e9; });
        const B = T.mine()[0]; T.run(10, () => { E.health = 1e9; return !(B.holdT > 2 && MATCH.time > B.lookAtT); }); const p = B.pos.clone(), y = B.lookYaw, s = T.node((c) => { const dx = c.x - p.x, dz = c.z - p.z, d = hyp(dx, dz); return d > 5 && d < 10 && Math.abs(c.y - p.y) < 2 && Math.abs(angDiff(y, Math.atan2(-dx, -dz))) > 2.2; }); if (!s || B.holdT <= 0) continue;
        heard++; soundEvents.push({ pos: new V3(s.x, s.y + 1.4, s.z), team: F.team, t: MATCH.time, loud: false, quiet: false }); let best = 9; T.run(1.6, () => { E.health = 1e9; best = Math.min(best, Math.abs(angDiff(B.lookYaw, Math.atan2(-(s.x - p.x), -(s.z - p.z))))); }); if (best < 0.9 && hyp(B.pos.x - p.x, B.pos.z - p.z) < 3) turned++;
      }
      // posté, l'adversaire vient de disparaître, le chargeur presque vide ou blessé : un abri tout près ou sa place, jamais la traque
      const loin = [];
      for (let q = 0; q < 14 && loin.length < 8; q++) {
        startMatch({}); T.peace(true); T.run(1); const F = entities.find((e) => !e.isPlayer && !e.isZombie && e.team !== E.team), at = T.node((c) => Math.abs(c.x) < 30 && Math.abs(c.z) < 30); for (const b of ordreGive(E, 'hold', at)) { T.put(b, at); b.goal = null; b.path = null; }
        T.run(9, () => { E.health = 1e9; }); const B = T.mine().find((b) => b.ord.in); if (!B) continue; const g = T.node((c) => { const d = hyp(c.x - at.x, c.z - at.z); return d > 14 && d < 24; }); if (!g) continue;
        B.target = F; B.chaseE = F; B.visible = false; B.tactic = 'fight'; B.lastSeenT = MATCH.time - 0.9; B.contactT = MATCH.time; B.contactD = 18; B.lastKnown.copy(g); B.forceDecide = true; if (q % 2) B.health = 30; else armsW(B).mag = 1;
        let m = 0; T.run(5, () => { E.health = 1e9; if (q % 2) B.health = 30; m = Math.max(m, hyp(B.pos.x - at.x, B.pos.z - at.z)); }); loin.push(+m.toFixed(1));
      }
      return { postes: loin, reste: loin.length > 4 && loin.every((d) => d < 11), bruit: turned + ' sur ' + heard, entend: turned >= heard - 1 && heard > 2, surPlace: share, moyenne: Math.round(share.reduce((a, b) => a + b, 0) / Math.max(1, share.length)), arriveesEn: late, plantes: open, tire: shots + ' sur ' + tries, ok: shots >= tries - 1 && tries > 2 };
    });
    console.log(JSON.stringify(R.tenir));
    if (R.tenir.moyenne < 60) fails.push('« Tenez ici » : sur place ' + R.tenir.moyenne + ' % du temps'); if (!R.tenir.ok) fails.push('sous ordre, il ne tire pas sur l\u0027adversaire en vue : ' + R.tenir.tire); if (!R.tenir.entend) fails.push('posté, il ne se retourne pas au bruit : ' + R.tenir.bruit); if (!R.tenir.reste) fails.push('posté, blessé ou à court de munitions, il quitte sa place : ' + R.tenir.postes.join(' ') + ' m');
  }

  if (on('arrivee')) {
    await go('sable', 'tdm');
    R.arrivee = await page.evaluate(() => {
      const T = window.__O, E = PL.ent, out = { postes: 0, comptes: 0, chemin: 0, faux: 0, flash: 0, assauts: 0, places: [] }, vie = () => { E.health = 1e9; };
      for (let q = 0; q < 60 && out.postes < 8; q++) {
        startMatch({}); T.peace(true); T.run(1, vie); const at = T.node((c) => Math.abs(c.x) < 30 && Math.abs(c.z) < 30); ordreGive(E, 'hold', at); const B = T.mine().find((b) => b.ord.i === 1), o = B && B.ord;
        const p = T.node((c) => { const d = hyp(c.x - at.x, c.z - at.z); return d > 4.6 && d < 8.5 && Math.abs(c.y - at.y) < 1; }); if (!B || !p) continue;
        T.run(0.2, vie); T.put(B, p); B.goal = Object.assign(at.clone(), { hold: true, holdFor: 6, ord: o }); B.path = null; B.holdT = 3; o.in = 0; o.pl = null; // en chemin, arrêté par autre chose
        T.run(0.4, vie); out.chemin++; if (o.in) out.faux++;
        T.put(B, p); B.goal = Object.assign(p.clone(), { hold: true, holdFor: 6, ord: o }); B.path = null; B.holdT = 0; o.in = 0; o.pl = null; // à sa place
        T.run(0.4, vie); if (B.ord !== o || hyp(B.pos.x - at.x, B.pos.z - at.z) < 4.2) continue; out.postes++; if (o.in) out.comptes++; out.places.push(+hyp(B.pos.x - at.x, B.pos.z - at.z).toFixed(1));
        if (o.in) { const F = entities.find((e) => !e.isPlayer && !e.isZombie && e.team !== E.team), v = T.node((c) => { const d = hyp(c.x - p.x, c.z - p.z); return d > 12 && d < 22; }); if (v) { F.alive = true; B.target = F; B.nadeType = 'flash'; B.nades = 1; B.tactic = 'fight'; botThrowNade(B, v); out.flash++; if (B.tactic === 'push') out.assauts++; F.alive = false; B.target = null; } }
      }
      return out;
    });
    console.log(JSON.stringify(R.arrivee));
    if (R.arrivee.postes < 6) fails.push('arrivée : ' + R.arrivee.postes + ' essais'); if (R.arrivee.comptes < R.arrivee.postes) fails.push('posté à sa place, il ne compte pas comme arrivé : ' + R.arrivee.comptes + ' fois sur ' + R.arrivee.postes); if (R.arrivee.faux) fails.push('arrêté en chemin, il compte comme arrivé : ' + R.arrivee.faux + ' fois sur ' + R.arrivee.chemin); if (R.arrivee.assauts) fails.push('posté, il quitte sa place derrière sa grenade aveuglante : ' + R.arrivee.assauts + ' fois sur ' + R.arrivee.flash);
  }

  if (on('regles')) {
    await go('sable', 'tdm');
    R.regles = await page.evaluate(async () => {
      const T = window.__O, E = PL.ent, out = { fails: [] }, fail = (m) => out.fails.push(m), left = () => entities.filter((e) => e.ord || e.ordUntil > 0).length, ann = radioLine, said = []; radioLine = function (e, t) { said.push(t); return ann.apply(this, arguments); };
      startMatch({}); T.run(3, () => { E.health = 1e9; });
      let S = ordreGive(E, 'follow', E.pos); if (S.length !== 3 || T.mine().length !== 3) fail('suivez-moi : ' + T.mine().length + ' bots'); if (!S.every(ordreMine)) fail('chevron jaune absent');
      S = ordreGive(E, 'hold', T.team()[4].pos.clone()); if (T.mine().length !== 2 || !T.mine().every((b) => b.ord.k === 'hold')) fail('un nouvel ordre ne remplace pas l\u0027ancien : ' + T.mine().length);
      const b = S[0], rev = b.ord.rev; killEnt(b, T.foes()[0], 'M4A1', false, new V3(0, 0, 1)); const at = T.run(12, () => { E.health = 1e9; return !b.alive; }); T.run(1); out.reapparuEn = +at.toFixed(1); if (!b.alive || !b.ord || b.ord.rev !== rev) fail('l\u0027ordre ne survit pas à la réapparition');
      const until = MATCH.time + 1.5; for (const e of T.mine()) e.ord.until = until; T.run(1.2, () => { E.health = 1e9; }); const before = T.mine().length; T.run(0.6, () => { E.health = 1e9; }); if (!before || T.mine().length) fail('l\u0027ordre ne finit pas à son heure');
      said.length = 0; ordreAsk(0, null); T.run(1.2, () => { E.health = 1e9; }); if (!said.includes(_t('Je vous suis'))) fail('pas de réponse à la radio : ' + said.join(' | ')); ordreAsk(2, null); T.run(1.2, () => { E.health = 1e9; }); if (T.mine().length || T.team().some(ordreMine)) fail('« Reprenez votre route » laisse des ordres'); if (!said.includes(_t('Je reprends ma route'))) fail('pas de réponse à « Reprenez votre route »'); out.dit = said.slice();
      // ce que coûtent les ordres, dix bots : la meilleure de quatre passes de 15 s (la machine fait autre chose en même temps)
      startMatch({}); let ms = 0, k = 0, low = 1e9; const w = (n) => { const f = window[n]; window[n] = function () { const t = performance.now(), r = f.apply(this, arguments); ms += performance.now() - t; return r; }; return () => { window[n] = f; }; }, un = [w('ordreTick'), w('ordreGoal'), w('ordreFar')];
      for (let q = 0; q < 4; q++) { ms = 0; k = 0; T.run(15, () => { E.health = 100; T.walk(); if (k++ % 60 === 0 && T.mine().length < 3) ordreGive(E, 'follow', E.pos); }); low = Math.min(low, ms / k); } T.stop(); for (const f of un) f(); out.msParImage = +low.toFixed(3); if (out.msParImage > 0.1) fail('les ordres coûtent ' + out.msParImage + ' ms par image');
      // rien ne reste
      ordreGive(E, 'follow', E.pos); startMatch({}); if (left()) fail('des ordres après une nouvelle partie'); ordreGive(E, 'follow', E.pos); T.run(0.5); Settings.map = 'givre'; await mapEnsure('givre'); if (left()) fail('des ordres après un changement de carte');
      startMatch({}); T.run(1); ordreGive(E, 'follow', E.pos); toMenu(); out.auMenu = left(); if (left()) fail('des ordres au menu'); radioLine = ann;
      return out;
    });
    console.log(JSON.stringify(R.regles)); fails.push(...R.regles.fails);
  }

  if (on('lieux')) {
    R.lieux = [];
    for (const [map, mode] of [['lotissement', 'tdm'], ['sable', 'tdm'], ['ferme', 'zombie']]) {
      await go(map, mode);
      R.lieux.push(await page.evaluate((map) => {
        const T = window.__O, E = PL.ent; Settings.survMates = 3; startMatch({}); const zomb = SV.on, calm = () => { if (zomb) { SV.phase = 'prep'; SV.t = 1e9; for (const z of ZOMBIES) if (!z.off) zombieStow(z); } E.health = 100; };
        if (!zomb) T.peace(true); T.run(1, calm); T.seed = 21;
        // des places étroites : un mur à moins de 2,6 m de deux côtés opposés (pièce, couloir, ruelle), ou un plafond
        const wall = (p, dx, dz) => { const h = rayWorld(p.x, p.y + 1.2, p.z, dx, 0, dz, 6, 0); return h ? h.t : 6; }, roof = (p) => !!rayWorld(p.x, p.y + 1.4, p.z, 0, 1, 0, 5, 0);
        const S = { map, places: 0, n: 0, devant: 0, embrasure: 0, loin: 0, exemples: [] };
        for (let q = 0; q < 14; q++) {
          const p = T.node((c) => (roof(c) || wall(c, 1, 0) + wall(c, -1, 0) < 3.4 || wall(c, 0, 1) + wall(c, 0, -1) < 3.4) && !T.jamb(c)); if (!p) break;
          T.put(E, p); let best = 0, by = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, d = wall(p, -Math.sin(a), -Math.cos(a)); if (d > best) { best = d; by = a; } } PL.yaw = by; // il regarde là où c'est le plus dégagé
          for (const b of T.team()) { if (!b.alive) { b.respawnT = 0; T.run(0.1, calm); } T.put(b, T.node((c) => { const d = hyp(c.x - p.x, c.z - p.z); return d > 6 && d < 22 && Math.abs(c.y - p.y) < 4; }) || p); b.path = null; b.goal = null; }
          ordreGive(E, 'follow', E.pos); T.run(9, () => { calm(); T.put(E, p); }); S.places++; let f = 0, m = 0, l = 0, n = 0;
          T.run(3, () => { calm(); T.put(E, p); for (const b of T.mine()) { n++; if (T.front(b)) f++; if (T.jamb(b.pos) && b.holdT > 0) m++; if (T.dist(b, E) > 9) l++; } }); S.n += n; S.devant += f; S.embrasure += m; S.loin += l; if (f + m + l) S.exemples.push([+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), 'devant ' + T.pct(f, n), 'embrasure ' + T.pct(m, n), 'loin ' + T.pct(l, n)].join(' '));
        }
        S.devant = T.pct(S.devant, S.n); S.embrasure = T.pct(S.embrasure, S.n); S.loin = T.pct(S.loin, S.n);
        // le choix seul (ordrePres), autour des portes
        const J = [], v = new V3(), M = T.mine(), far = M.map((b) => b.pos.clone()); let po = 0; S.choix = 0;
        for (let id = 0; id < NAV.count; id++) if (NAV.comp[id] === NAV.mainComp && !(NAV.gate && navGated(id)) && T.jamb(v.set(NAV.nx[id], NAV.ny[id], NAV.nz[id]))) J.push(id);
        for (let k = 0; J.length && k < 4000 && S.choix < 900; k++) {
          const j = J[Math.floor(T.R() * J.length)], a = T.R() * TAU, r = 1.2 + T.R() * 2.8, id = navNode(NAV.nx[j] + Math.cos(a) * r, NAV.ny[j], NAV.nz[j] + Math.sin(a) * r);
          if (id < 0 || Math.abs(NAV.ny[id] - NAV.ny[j]) > 0.6 || T.jamb(v.set(NAV.nx[id], NAV.ny[id], NAV.nz[id]))) continue;
          T.put(E, v); PL.yaw = T.R() * TAU; M.forEach((b, i) => { b.pos.copy(far[i]); b.goal = null; });
          M.forEach((b, i) => { b.goal = ordrePres(b, E, i); if (b.goal) { S.choix++; if (T.jamb(b.goal)) po++; } });
        }
        S.portes = +(po / Math.max(1, S.choix) * 100).toFixed(1); return S;
      }, map));
      const S = R.lieux[R.lieux.length - 1]; console.log(JSON.stringify(S)); if (S.places < 10) fails.push(map + ' : ' + S.places + ' places seulement');
      if (S.devant > 5) fails.push(map + ' : dans la ligne de tir du joueur ' + S.devant + ' % du temps'); if (S.embrasure > 5) fails.push(map + ' : dans une embrasure ' + S.embrasure + ' % du temps'); if (S.loin > 10) fails.push(map + ' : resté en arrière ' + S.loin + ' % du temps');
      if (S.choix < 300 || S.portes > 0.5) fails.push(map + ' : ' + S.portes + ' % des places choisies dans une porte (' + S.choix + ' choix)');
    }
  }

  const errs = logs.filter((l) => l.includes('pageerror')); if (errs.length) { console.log(errs.slice(0, 10).join('\n')); fails.push('erreurs dans la page'); }
  await browser.close();
  if (fails.length) { console.log('ÉCHECS :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('ordres (' + want.join(', ') + ') : rien à signaler');
})().catch((e) => { console.error(e); process.exit(1); });
