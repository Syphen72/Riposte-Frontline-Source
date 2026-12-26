/* Survie en solo : les compagnons (src/09ib-survie-compagnons.js), en vraie boucle de partie (matchTick) : node compagnons.js [carte=ferme] [chutes=10]
   (CAP=dossier : la liste de l'équipe en images, à trois tailles)
   - CHUTES : le joueur, sans adrénaline, tombe dans la maison en pleine vague 3, des compagnons debout ; relevé neuf fois sur dix au moins, et
     aucune partie perdue tant que l'un d'eux est debout (jusqu'à 6.4.0, elle finissait aussitôt) ;
   - FIN : sans compagnon, la partie finit aussitôt et le message ne promet rien ; le dernier compagnon mort, elle finit aussi ;
   - AUX PRISES : deux morts surgissent sur le joueur pendant que chacun garde sa fenêtre : un compagnon en vise un en moins d'une seconde, et ils sont
     abattus en moins de 12 s, cinq fois sur six (un temps, les compagnons surveillaient leur fenêtre et le laissaient dévorer) ;
   - VAGUES : le joueur reste dans la maison, vagues 1 à 3 ; ils sont avec lui (son bâtiment, ou à moins de 9 m) au moins 80 % du temps, morts
     comptés absents ; ils réparent, clouent, et laissent ses planches au joueur ;
   - DEHORS : le joueur marche d'un lieu à l'autre ; distance médiane 9 m au plus ; il s'arrête : aucun dans sa ligne de tir, aucun dans une
     embrasure ;
   - PORTE (ferme) : la maison close par le joueur, un compagnon resté dehors : il entre, la porte se referme avec ses planches ; pas de recherche
     de chemin sans issue refaite en boucle ;
   - ORDRES (ferme) : « Allez là », « Clouez ici » (planche abîmée réparée, planches manquantes clouées, jamais les dernières), « Tenez ici » à la
     grange, et le joueur qui tombe pendant ce temps : on vient le relever ;
   - MURS (ferme) : « Allez là » sur chaque ouverture, le joueur dedans : ils restent dedans, à côté ; deux « Clouez ici » : deux compagnons, deux
     ouvertures ; un mort qui tape derrière les planches n'empêche pas de relever le joueur tombé contre la fenêtre ; « Tenez ici » : tous arrivés ;
   - RÉFLEXES (ferme) : un mort en vue et un autre sur le joueur, il s'occupe du second sans hésiter, mais abat d'abord le coureur qui lui court dessus ; un
     mort qui gratte derrière des planches ne l'empêche pas d'aider, le joueur en face de la fenêtre ou à côté ; il garde la posture d'où il voit entre
     les planches ; il vient tirer dans le maïs épais ; il ne tire pas en relevant ; un ordre reçu en plein combat, pendant un ouvrage ou juste avant
     une chute n'est dit « En position » qu'une fois là-bas ; un mort derrière des planches ne tient pas le joueur ;
   - GRILLE (galerie) : la grille de la boutique baissée, le joueur tombe contre elle, d'un côté puis de l'autre, des morts en face : il est relevé, et
     un soin commencé n'est jamais refait sans fin ;
   - CAMP, RIDEAU : après une partie en ligne côté Bravo, les compagnons sont des alliés ; un vantail abîmé se répare ;
   - LISTE : chaque compagnon y est, avec ce qu'il fait ; elle est sous la mini-carte, le fil d'éliminations dessous, à trois tailles d'écran ;
   - TOUT : aucune erreur dans la page. */
const path = require('path');
const { openGame } = require('./common');
(async () => {
  const map = process.argv[2] || 'ferme', NF = +(process.argv[3] || 10), CAP = process.env.CAP || '';
  const { browser, page, logs } = await openGame({ w: 1280, h: 720, settings: { quality: 'low', map, mode: 'zombie', limitZombie: 10, survMates: 2, difficulty: 1 }, noHdri: !CAP, page: process.env.PAGE });
  const R = await page.evaluate(([map, NF]) => {
    const out = { fails: [] }, fail = (m) => out.fails.push(m), farm = map === 'ferme';
    LOCK.fallback = true; GPUX.halt = true;
    const E = PL.ent, dist = (a, b) => hyp(a.pos.x - b.pos.x, a.pos.z - b.pos.z), pct = (k, n) => Math.round(k / Math.max(1, n) * 100);
    const med = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length ? +s[s.length >> 1].toFixed(1) : null; };
    const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f && f(i) === false) return i / 30; matchTick(1 / 30, true); } return -1; };
    const team = () => entities.filter((e) => !e.isPlayer && !e.off && !e.isZombie && e.team === E.team), up = () => team().filter((b) => b.alive);
    // dans une porte, un passage étroit : un mur à moins de 90 cm des deux côtés, au-dessus des meubles (mesuré ici, sans la fonction du jeu)
    const jamb = (p) => { const w = (dx, dz) => !!rayWorld(p.x, p.y + 1.9, p.z, dx, 0, dz, 0.9, 0); return (w(1, 0) && w(-1, 0)) || (w(0, 1) && w(0, -1)); };
    const node = (x, y, z) => { const id = navNode(x, y, z); return id < 0 ? null : new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]); };
    const put = (e, p) => { e.pos.copy(p); e.vel.set(0, 0, 0); e.vy = 0; };
    // dans la ligne de tir du joueur, en vue (mesuré ici, sans la fonction du jeu)
    const lane = (b) => { const x = b.pos.x - E.pos.x, z = b.pos.z - E.pos.z, f = -x * Math.sin(PL.yaw) - z * Math.cos(PL.yaw), s = Math.abs(x * Math.cos(PL.yaw) - z * Math.sin(PL.yaw)); return f > 0.3 && f < 12 && s < 0.6 + 0.15 * f && lineClear(entEye(E, new V3()), entChest(b, new V3())); };
    // chez lui : la maison à la ferme ; à la galerie, la boutique du rez-de-chaussée qui a le plus d'ouvertures
    const room = (o) => survRoomOf(survOpenAnchor(o, 'in', new V3()));
    const home = () => {
      if (farm) return POI.map((p) => node(p[0], p[1], p[2])).find((g) => g && survBldAt(g)) || E.pos.clone();
      const n = new Map(); for (const o of SURV.open) { const r = !survOpenWalled(o) && o.slots.length && o.fl < 1 ? room(o) : null; if (r && (r[2] - r[1]) * (r[4] - r[3]) < 160) n.set(r, (n.get(r) || 0) + 1); }
      const r = [...n].sort((a, b) => b[1] - a[1])[0][0]; return node((r[1] + r[2]) / 2, 0, (r[3] + r[4]) / 2);
    };
    // une partie neuve : le joueur dans la maison, trois planches à chaque ouverture, vague w
    const start = (w, mates) => {
      Settings.survMates = mates === undefined ? 2 : mates; startMatch({}); const h = home(); put(E, h);
      run(3, () => { E.health = 1e9; SV.t = 20; });
      const at = farm ? survBldAt(E.pos) : survRoomOf(E.pos), ops = SURV.open.filter((o) => !survOpenWalled(o) && (farm ? o.bld === at && o.ext : o.slots.length && room(o) === at));
      if (w) { for (let n = 0; n < 3; n++) for (const op of ops) { SURV_RES.planks = 9; survApply('nail', op.id, E); } SURV_RES.planks = 12; SV.wave = w - 1; SV.t = 0.03; run(0.2); }
      return { h, ops, chez: (p) => (farm ? survBldAt(p) : survRoomOf(p)) === at, lieu: farm ? at : at[0] };
    };
    // le joueur marche (touches réelles) d'un lieu à l'autre ; arrêté une seconde par un obstacle, il est posé au point suivant de son chemin
    const W = { P: null, i: 0, t: 0, x: 0, z: 0 };
    const stop = () => { W.P = null; KEYS.KeyW = false; };
    const walk = (goals) => {
      if (!W.P || W.i >= W.P.length) { const g = pick(goals); W.P = findPath(E.pos, new V3(g[0], g[1], g[2])); W.i = 1; if (!W.P || W.P.length < 2) { stop(); return; } }
      const t = W.P[W.i], dx = t.x - E.pos.x, dz = t.z - E.pos.z; if (hyp(dx, dz) < 0.5) { W.i++; return; }
      PL.yaw = Math.atan2(-dx, -dz); KEYS.KeyW = true;
      if (++W.t % 30 === 0) { if (hyp(E.pos.x - W.x, E.pos.z - W.z) < 0.7) { put(E, t); W.i++; } W.x = E.pos.x; W.z = E.pos.z; }
    };
    const calm = () => { SV.phase = 'prep'; SV.t = 1e9; SV.toSpawn = 0; for (const z of ZOMBIES) if (!z.off) zombieStow(z); };
    let said = []; const hm = hudMsg; hudMsg = function (t) { said.push(String(t)); return hm.apply(this, arguments); };
    const fall = () => { said = []; SURV_DOWN.self = 0; E.health = 20; applyDamage(E, 50, zombiesUp()[0] || ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), E.pos.clone()); };

    // ---------- CHUTES ----------
    const F = out.chutes = { releve: 0, sur: 0, secondes: [], perduesDebout: 0, debout: [] };
    for (let q = 0; q < NF; q++) {
      const S = start(3); let t = 0;
      run(28, () => { E.health = 1e9; put(E, S.h); return !(++t > 300 && zombiesUp().some((z) => dist(z, E) < 10)); });
      if (!up().length) { q--; if (++F.vides > 5) break; continue; }
      F.debout.push(up().length); fall(); F.sur++; if (!said.some((x) => /équipier|teammate/.test(x))) fail('chute ' + q + ' : le message ne dit pas qu\u0027on peut être relevé : ' + said.join(' | '));
      const at = run(34, () => (E.alive && E.downed && SV.phase !== 'over')); if (E.alive && !E.downed) { F.releve++; F.secondes.push(+at.toFixed(1)); } else if (up().length) F.perduesDebout++;
    }
    if (F.sur && F.releve < Math.ceil(F.sur * 0.9)) fail('relevé ' + F.releve + ' fois sur ' + F.sur);

    // ---------- FIN ----------
    { start(2, 0); run(3, () => { E.health = 1e9; }); fall(); const at = run(3, () => SV.phase !== 'over'); out.seul = { fin: at, dit: said.slice() }; if (at < 0 || at > 0.3) fail('sans compagnon, la partie ne finit pas aussitôt'); if (said.some((x) => /équipier|teammate/.test(x))) fail('sans compagnon, le message promet un équipier'); }
    { start(2); run(1, () => { E.health = 1e9; }); fall(); run(0.5); const held = SV.phase !== 'over'; for (const b of up()) killEnt(b, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1)); const at = run(3, () => SV.phase !== 'over'); out.dernier = { tenue: held, fin: at }; if (!held) fail('un compagnon debout, la partie est finie'); if (at < 0 || at > 0.3) fail('le dernier compagnon mort, la partie ne finit pas'); }

    // ---------- AUX PRISES ----------
    {
      const G = out.auxPrises = { essais: 0, viseEn: [], secondes: [], regard: [] };
      for (let q = 0; q < 6; q++) {
        const S = start(0); calm(); run(16, () => { calm(); put(E, S.h); E.health = 1e9; });
        SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; // (la vague dure, sans autre mort)
        const Z = [0.9, -0.9].map((d) => zombieSpawn('shambler', E.pos.x + d, E.pos.z + (q % 2 ? 0.4 : -0.4), 0)).filter((z) => z); for (const z of Z) z.zSleep = 0;
        if (Z.length < 2) continue; G.essais++; G.regard.push(up().map((b) => Math.round(Math.abs(angDiff(b.lookYaw, Math.atan2(-(E.pos.x - b.pos.x), -(E.pos.z - b.pos.z)))) * 57)).join('/'));
        let aim = -1; G.secondes.push(+run(25, (i) => { if (aim < 0 && up().some((b) => b.visible && Z.includes(b.target))) aim = i / 30; E.health = 1e9; put(E, S.h); SV.toSpawn = 1; SV.spawnT = 99; return Z.some((z) => z.alive); }).toFixed(1)); G.viseEn.push(+aim.toFixed(1));
      }
      const ok = G.secondes.filter((t) => t >= 0 && t < 12).length, vif = G.viseEn.filter((t) => t >= 0 && t < 1).length; if (vif < 5) fail('aux prises avec deux morts, visés en moins d\u0027une seconde ' + vif + ' fois sur ' + G.essais + ' : ' + G.viseEn.join(' '));
      if (G.essais < 6 || ok < 5) fail('aux prises avec deux morts, secouru ' + ok + ' fois sur ' + G.essais + ' en moins de 12 s : ' + G.secondes.join(' '));
    }

    // ---------- VAGUES 1 À 3 ----------
    {
      const S = start(0), C = { nail: 0, fix: 0 }, sa = survApply; survApply = function (k, id, by) { if (by !== E && C[k] !== undefined) C[k]++; return sa.apply(this, arguments); };
      for (let n = 0; n < 2; n++) for (const op of S.ops) { SURV_RES.planks = 9; sa('nail', op.id, E); } SURV_RES.planks = 14; let n = 0, near = 0, dead = 0, low = 99, door = 0; const D = [], ms0 = performance.now(); let k = 0;
      run(farm ? 240 : 420, (i) => { // (à la galerie, les morts viennent de plus loin)
        k++; E.health = 1e9; put(E, S.h); if (SV.phase === 'prep' && SV.t > 8) SV.t = 8; if (SV.wave > 3) return false; if (SV.wave >= 1) low = Math.min(low, SURV_RES.planks); if (i % 15) return;
        for (const b of team()) { n++; if (!b.alive) { dead++; continue; } const d = dist(b, E); D.push(d); if (d < 9 || S.chez(b.pos)) near++; if (b.holdT > 0 && jamb(b.pos)) door++; }
      });
      survApply = sa;
      out.vagues = { lieu: S.lieu, ouvertures: S.ops.length, vague: SV.wave, avecLui: pct(near, n), morts: pct(dead, n), median: med(D), repare: C.fix, cloue: C.nail, stockMin: low, plantesEnEmbrasure: pct(door, n), msParImage: +((performance.now() - ms0) / k).toFixed(2) };
      if (pct(near, n) < 80) fail('avec le joueur ' + pct(near, n) + ' % du temps'); if (!C.nail) fail('aucune planche clouée'); if (low < COMPAGNON.keep) fail('il ne reste que ' + low + ' planches au joueur'); if (pct(door, n) > 5) fail('plantés dans une embrasure ' + pct(door, n) + ' % du temps');
    }

    // ---------- DEHORS ----------
    {
      start(0); calm(); const D = [], front = []; let n = 0;
      const outs = POI.filter((p) => !survBldAt(new V3(p[0], p[1], p[2])));
      run(70, (i) => {
        calm(); E.health = 100; if (i > 1500) { stop(); if (i > 1740) for (const b of up()) { n++; if (lane(b)) front.push(b.name); } return; } // (50 s de marche, puis 20 s arrêté, le regard fixe)
        walk(outs.length ? outs : POI); if (i > 150 && i % 15 === 0) for (const b of team()) D.push(dist(b, E));
      });
      out.dehors = { median: med(D), a12m: pct(D.filter((d) => d < 12).length, D.length), devant: pct(front.length, n), arret: up().map((b) => +dist(b, E).toFixed(1)) };
      if (med(D) > 9) fail('dehors, distance médiane ' + med(D) + ' m'); if (pct(front.length, n) > 5) fail('à l\u0027arrêt, dans sa ligne de tir ' + pct(front.length, n) + ' % du temps');
    }

    if (farm) {
      // ---------- PORTE ----------
      {
        const S = start(0); calm(); const B = up()[0], w = node(-2.5, 0, 14); put(B, w);
        for (let n = 0; n < 5; n++) for (const op of S.ops) { SURV_RES.planks = 40; survApply('nail', op.id, E); } SURV_RES.planks = 4;
        const boards = () => S.ops.reduce((a, o) => a + o.slots.filter((s) => s.hp > 0).length, 0), b0 = boards(), fp = findPath; let bad = 0, inAt = -1;
        findPath = function () { const p = fp.apply(this, arguments); if (!p) bad++; return p; };
        for (const b of up()) { b.goal = null; b.path = null; b.holdT = 0; }
        run(30, (i) => { calm(); put(E, S.h); if (inAt < 0 && S.chez(B.pos)) inAt = i / 30; }); findPath = fp;
        out.porte = { entreEn: +inAt.toFixed(1), planches: [b0, boards()], cheminsSansIssue: bad, closes: S.ops.every((o) => survOpenShut(o)) };
        if (inAt < 0) fail('enfermé dehors'); if (boards() !== b0) fail('la porte ne s\u0027est pas refermée avec ses planches'); if (bad > 30) fail(bad + ' recherches de chemin sans issue en 30 s');
      }
      // ---------- ORDRES ----------
      {
        const S = start(0); calm(); SURV_RES.planks = 12; const O = out.ordres = {}, p = node(-9, 0, 9);
        ordreGive(E, 'attack', p, {}); let at = run(20, () => { calm(); put(E, S.h); return !up().every((b) => hyp(b.pos.x - p.x, b.pos.z - p.z) < 4.5); }); O.alleLa = +at.toFixed(1); if (at < 0) fail('« Allez là » : pas arrivés en 20 s');
        at = run(16, () => { calm(); put(E, S.h); return !up().every((b) => !b.ord); }); O.finApresArrivee = +at.toFixed(1); if (at < 0) fail('« Allez là » ne finit pas');
        run(12, () => { calm(); put(E, S.h); });
        // l'ouverture la plus loin des compagnons : une planche abîmée, les autres manquantes
        const far = (o) => { const f = survOpenFace(o, new V3()); return Math.min(...up().map((b) => hyp(b.pos.x - f.x, b.pos.z - f.z))); }, op = S.ops.filter((o) => o.kind === 'fenetre' && o.max).sort((a, b) => far(b) - far(a))[0];
        for (const o of S.ops) for (const s of o.slots) survBoardRemove(o, s); SURV_RES.planks = 9; survApply('nail', op.id, E); op.slots.find((s) => s.hp > 0).hp *= 0.3;
        const L = ordreGive(E, 'hold', survOpenAnchor(op, 'in', new V3()), { op: op.id }); O.confieA = L.length; if (L.length !== 1) fail('« Clouez ici » confié à ' + L.length);
        let fixed = -1, full = -1; run(45, (i) => { calm(); put(E, S.h); if (fixed < 0 && op.slots.every((s) => s.hp <= 0 || s.hp >= s.max * 0.95)) fixed = i / 30; if (full < 0 && op.slots.every((s) => s.hp > 0)) full = i / 30; return full < 0 || fixed < 0; });
        O.repareEn = +fixed.toFixed(1); O.closEn = +full.toFixed(1); O.planches = SURV_RES.planks; if (fixed < 0) fail('« Clouez ici » : la planche abîmée n\u0027est pas réparée'); if (full < 0) fail('« Clouez ici » : l\u0027ouverture n\u0027est pas close'); if (SURV_RES.planks < COMPAGNON.keep) fail('« Clouez ici » a pris les planches du joueur');
        // « Tenez ici » à la grange, puis le joueur tombe : le secours passe avant l'ordre, qui reprend ensuite
        const g = node(-20, 0, -14); ordreGive(E, 'hold', g, {}); at = run(25, () => { calm(); put(E, S.h); return !up().every((b) => hyp(b.pos.x - g.x, b.pos.z - g.z) < 7); }); O.grange = +at.toFixed(1); if (at < 0) fail('« Tenez ici » : pas arrivés à la grange');
        SV.wave = 1; fall(); at = run(29, () => { SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; return E.downed && SV.phase !== 'over'; }); O.releveSousOrdre = E.alive && !E.downed ? +at.toFixed(1) : null; if (!E.alive || E.downed) fail('sous un ordre lointain, personne ne relève le joueur'); O.ordreGarde = up().filter((b) => b.ord).length;
      }
    }
    hudMsg = hm;

    // ---------- PHRASE DE FIN ---------- (le joueur perdu, un compagnon encore debout, puis plus personne)
    { start(0); SV.result = 'loss'; const a = survOutcome().sub; for (const b of up()) b.alive = false; const c = survOutcome().sub; SV.result = ''; out.fin = [a, c]; if (!a.startsWith(_t('Personne ne vous a relevé à temps')) || c.startsWith(_t('Personne ne vous a relevé à temps'))) fail('phrase de fin : ' + a + ' / ' + c); }

    // ---------- CAMP, RIDEAU ----------
    E.team = 1; start(0); out.camp = [E.team, up().length, up().filter((b) => allied(b, E)).length]; if (out.camp.join() !== '0,2,2') fail('après une partie en ligne côté Bravo, les compagnons ne sont pas des alliés : ' + out.camp);
    { const G = SURV.open.filter((o) => o.gate && SGATE[o.gate.type].fix), L = out.vantaux = { total: G.length, repares: 0 }; for (const o of G) { for (const s of o.slots) if (s.hp > 0) survBoardRemove(o, s); o.gate.hp = o.gate.max * 0.4; survApply('fix', o.id, E); if (o.gate.hp === o.gate.max) L.repares++; } if (L.repares !== L.total) fail('vantaux réparés : ' + L.repares + ' sur ' + L.total); }

    // ---------- MURS ----------
    if (farm) {
      const M = out.murs = { dehors: [], loin: [] };
      { const S = start(0); calm(); for (const op of S.ops) { ordreClear(); const a = survOpenAnchor(op, 'in', new V3()); ordreGive(E, 'attack', survOpenFace(op, new V3()), { op: op.id }); let out_ = 0; run(9, () => { calm(); put(E, S.h); for (const b of up()) if (!S.chez(b.pos)) out_++; }); if (out_) M.dehors.push(op.id); if (!up().every((b) => hyp(b.pos.x - a.x, b.pos.z - a.z) < 5.5)) M.loin.push(op.id); } M.ouvertures = S.ops.length; }
      if (M.dehors.length) fail('« Allez là » sur une ouverture : sortis de la maison pour ' + M.dehors.length + ' sur ' + M.ouvertures); if (M.loin.length) fail('« Allez là » sur une ouverture : pas arrivés pour ' + M.loin.length);
      { const S = start(0); calm(); for (const o of S.ops) for (const s of o.slots) if (s.hp > 0) survBoardRemove(o, s); SURV_RES.planks = 20; const F2 = S.ops.filter((o) => o.kind === 'fenetre' && o.max), A = F2[0], c = (o) => survOpenFace(o, new V3()), B = F2.slice(1).sort((p, q) => c(q).distanceTo(c(A)) - c(p).distanceTo(c(A)))[0];
        for (const o of [A, B]) ordreGive(E, 'hold', survOpenAnchor(o, 'in', new V3()), { op: o.id }); M.deux = up().filter((b) => b.ord && b.ord.op >= 0).map((b) => b.ord.op === A.id ? 'A' : 'B').sort().join('');
        const t = run(40, () => { calm(); put(E, S.h); return ![A, B].every((o) => o.slots.every((s) => s.hp > 0)); }); M.closesEn = +t.toFixed(1); M.planches = A.max + B.max; if (M.deux !== 'AB') fail('deux « Clouez ici » : ' + M.deux); if (t < 0 || t > 5 + Math.max(A.max, B.max) * 4.2) fail('deux ouvertures à clouer : ' + M.closesEn + ' s'); }
      { const S = start(0); calm(); const g = node(-9, 0, 9); ordreGive(E, 'hold', g, {}); const t = run(30, () => { calm(); put(E, S.h); return !up().every((b) => b.ord && b.ord.in); }); M.tenir = +t.toFixed(1); if (t < 0) fail('« Tenez ici » : ' + up().filter((b) => !b.ord || !b.ord.in).length + ' jamais comptés arrivés'); }
      { M.releves = []; const n = start(0).ops.filter((o) => o.kind === 'fenetre' && o.max).length; for (let q = 0; q < n; q++) { const S = start(3), W = S.ops.filter((o) => o.kind === 'fenetre' && o.max)[q], a = survOpenAnchor(W, 'in', new V3()), z0 = survOpenAnchor(W, 'out', new V3()); calm(); for (let k = 0; k < 3; k++) { SURV_RES.planks = 9; survApply('nail', W.id, E); } run(6, () => { calm(); put(E, a); E.health = 1e9; });
        SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; const z = zombieSpawn('shambler', z0.x, z0.z, 0); if (!z) continue; z.zSleep = 0; const pin = () => { z.health = 1e9; put(z, z0); for (const s of W.slots) if (s.hp > 0) s.hp = s.max; SV.toSpawn = 1; SV.spawnT = 99; }; pin(); fall(); const t = run(29, () => { pin(); return E.alive && E.downed && SV.phase !== 'over'; }); M.releves.push(E.alive && !E.downed ? +t.toFixed(1) : -1); }
        if (M.releves.some((t) => t < 0)) fail('tombé contre une fenêtre assiégée, pas relevé : ' + M.releves.join(' ')); }
    }

    // ---------- GRILLE ----------
    if (!farm) {
      const M = out.grille = { essais: [], soin: [] };
      for (let q = 0; q < 8; q++) {
        const S = start(0), G = S.ops.filter((o) => o.gate && o.gate.type === 'grille').sort((a, b) => (b.a1 - b.a0) - (a.a1 - a.a0))[0]; if (!G) { fail('aucune grille à la boutique'); break; }
        const dehors = q > 4, a = survOpenAnchor(G, 'in', new V3()), z0 = survOpenAnchor(G, 'out', new V3()), X = G.axis === 'x', at = G.a0 + 0.6 + (G.a1 - G.a0 - 1.2) * (dehors ? (q - 4) / 4 : (q + 0.5) / 5), s = Math.sign(X ? z0.z - G.fixed : z0.x - G.fixed);
        const by = (d) => new V3(X ? at : G.fixed + s * d, a.y, X ? G.fixed + s * d : at), me = by(dehors ? 0.75 : -0.75); // le joueur, à 75 cm de la grille
        survGateSet(G, true); G.gate.hp = SGATE[G.gate.type].hp; calm(); run(6, () => { calm(); put(E, dehors ? a : me); E.health = 1e9; }); put(E, me);
        if (!dehors) up().forEach((b, i) => { const p = me.clone(), k = clamp(at + (i ? -1.2 : 1.2), G.a0 + 0.3, G.a1 - 0.3); if (X) p.x = k; else p.z = k; put(b, p); b.goal = null; b.path = null; }); // (les compagnons contre la grille, à côté de lui)
        SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; const Z = (dehors ? [4] : [0.7, 0.8, 0.9]).map((d) => by(d)).map((p, i) => { if (!dehors) { if (X) p.x += (i - 1) * 0.8; else p.z += (i - 1) * 0.8; } const z = zombieSpawn('shambler', p.x, p.z, 0); if (z) z.zSleep = 0; return [z, p]; }).filter((e) => e[0]);
        const pin = () => { for (const [z, p] of Z) { z.health = 1e9; put(z, p); } G.gate.hp = SGATE[G.gate.type].hp; SV.toSpawn = 1; SV.spawnT = 99; }; pin(); fall(); let soin = 0;
        const t = run(29, () => { pin(); if (COMPA.med && COMPA.med.mateT > 0) soin += 1 / 30; return E.alive && E.downed && SV.phase !== 'over'; }), up_ = E.alive && !E.downed;
        M.essais.push((dehors ? 'dehors ' : 'dedans ') + (up_ ? t.toFixed(1) : -1)); M.soin.push(+soin.toFixed(1)); if (!dehors && !up_) fail('tombé contre la grille baissée, des morts derrière : pas relevé (essai ' + q + ')'); if (!up_ && soin > COMPAGNON.rev * 1.5) fail('au travers de la grille, un soin sans fin (essai ' + q + ', ' + soin.toFixed(1) + ' s)');
      }
    }

    // ---------- RÉFLEXES ----------
    if (farm) {
      const M = out.reflexes = { deux: [], coureur: [], planches: [], cote: [], posture: [], mais: [], soin: [], place: [], occupe: [], derriere: [] }, rnd = () => { const i = Math.floor(Math.random() * NAV.count); return new V3(NAV.nx[i], NAV.ny[i], NAV.nz[i]); };
      const yeux = (p) => new V3(p.x, p.y + 1.5, p.z), buste = (p) => new V3(p.x, p.y + 1.15, p.z), pres = (x, y, z, m) => { const g = node(x, y, z); return g && hyp(g.x - x, g.z - z) < m && Math.abs(g.y - y) < 0.6 ? g : null; };
      const libre = (p, q) => lineClear(yeux(p), buste(q)) && lineClear(yeux(p), yeux(q)) && !cornBlocks(yeux(p), buste(q)) && !cornBlocks(yeux(p), yeux(q)), plat = (p, q) => hyp(p.x - q.x, p.z - q.z);
      const mort = (p) => { const z = zombieSpawn('shambler', p.x, p.z, 0); if (z) { z.zSleep = 0; put(z, p); } return z; };
      // tient chacun à sa place (joueur, morts, au besoin le compagnon), sans autre mort ; rend les dégâts reçus par le dernier de la liste
      const tenir = (sec, L, f) => { let dmg = 0; run(sec, (i) => { for (const [e, p] of L) { if (e === L[L.length - 1][0]) dmg += e.health > 5e8 ? Math.max(0, 1e9 - e.health) : 0; e.health = 1e9; if (p) put(e, p); if (e.isZombie) e.zSleep = 0; } SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; return f ? f(i) : undefined; }); return Math.round(dmg); };
      const colle = (p, q) => { for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, r = new V3(p.x + Math.cos(a) * 0.9, p.y, p.z + Math.sin(a) * 0.9); if (lineClear(yeux(p), buste(r)) && (!q || libre(q, r))) return r; } return null; };
      const seul = () => { const S = start(0, 1); calm(); for (const b of up()) { b.goal = null; b.path = null; } return S; };
      // un mort en vue à 4,4 m, un autre qui tient le joueur à 8 m : il s'occupe du second, sans hésiter entre les deux
      for (let q = 0, n = 0; q < 30000 && n < 4; q++) {
        const P = rnd(), a = Math.random() * TAU, B = pres(P.x + Math.cos(a) * 8, P.y, P.z + Math.sin(a) * 8, 0.7); if (!B || survRoomOf(P) || survRoomOf(B) || !libre(B, P) || plat(B, P) < 7.6) continue;
        const c = a + Math.PI + (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random()), Y = pres(B.x + Math.cos(c) * 4.4, B.y, B.z + Math.sin(c) * 4.4, 0.5); if (!Y || plat(Y, B) < 4.1 || plat(Y, B) > 4.6 || plat(Y, P) < 5 || !libre(B, Y)) continue;
        const Zp = colle(P, B); if (!Zp) continue; seul(); const b = up()[0], y = mort(Y); if (!b || !y) continue; n++;
        tenir(3, [[E, P], [b, B], [y, Y]]); const z = mort(Zp); if (!z) continue; let ch = 0, last = b.target, on = 0; const s0 = b.arms.shots;
        const dmg = tenir(8, [[E, P], [b, B], [y, Y], [z, Zp]], () => { if (b.target !== last) { ch++; last = b.target; } if (b.visible && b.target === z) on += 1 / 30; }); M.deux.push({ changements: ch, sur: +on.toFixed(1), tirs: b.arms.shots - s0, degats: dmg });
        if (ch > 3 || on < 5 || !dmg) fail('un mort en vue, un autre sur le joueur : ' + JSON.stringify(M.deux[M.deux.length - 1]));
      }
      if (M.deux.length < 3) fail('deux morts à la fois : ' + M.deux.length + ' essais');
      // un mort tient le joueur à 8 m, un coureur fonce sur le compagnon : il s'en défait, puis aide
      for (let q = 0, n = 0; q < 60000 && n < 12; q++) {
        const P = rnd(), a = Math.random() * TAU, B = pres(P.x + Math.cos(a) * 8, P.y, P.z + Math.sin(a) * 8, 0.7); if (!B || survRoomOf(P) || survRoomOf(B) || !libre(B, P) || plat(B, P) < 7.6) continue;
        const c = a + (Math.random() - 0.5) * 1.4, Y = pres(B.x + Math.cos(c) * 7, B.y, B.z + Math.sin(c) * 7, 0.7), Zp = colle(P, B); if (!Y || !Zp || survRoomOf(Y) || !libre(B, Y)) continue;
        seul(); const b = up()[0], z = mort(Zp); if (!b || !z) continue; tenir(1.5, [[E, P], [b, B], [z, Zp]]); const y = zombieSpawn('runner', Y.x, Y.z, 0); if (!y) continue; y.zSleep = 0; put(y, Y); y.zTgt = b; n++;
        let at = -1, sur = 0, N = 0; const s0 = b.arms.shots, dmg = tenir(12, [[E, P], [b, null], [z, Zp]], (i) => { if (!y.alive) { at = i / 30; return false; } N++; if (y.zTgt !== E) sur++; }); M.coureur.push({ tue: +at.toFixed(1), surLui: +(sur / Math.max(1, N)).toFixed(2), arme: armsW(b).def.name, tirs: b.arms.shots - s0, surLeJoueur: dmg });
      }
      { const L = M.coureur.filter((r) => r.tue >= 0 || r.surLui > 0.8), n = L.filter((r) => r.tue >= 0).length; if (L.length < 8) fail('un coureur sur lui : ' + L.length + ' essais'); else if (n < L.length * 0.6) fail('un coureur sur lui, un autre mort sur le joueur : abattu ' + n + ' fois sur ' + L.length); }
      // un mort qui gratte derrière ses planches, un autre entré qui mord le joueur dans son dos
      { const n = seul().ops.filter((o) => o.kind === 'fenetre' && o.max).length;
        for (let q = 0; q < n; q++) {
          const S = seul(), W = S.ops.filter((o) => o.kind === 'fenetre' && o.max)[q], b = up()[0], Y = survOpenAnchor(W, 'out', new V3()), y = mort(Y); if (!b || !y) continue;
          for (let k = 0; k < 4; k++) { SURV_RES.planks = 9; survApply('nail', W.id, E); } const solide = () => { for (const s of W.slots) if (s.hp > 0) s.hp = s.max; };
          tenir(2, [[E, S.h], [y, Y]], solide); b.mateOp = W; const g = compagnonPlace(b, W, MATCH.time); if (!g) continue;
          setPath(b, g); M.posture.push([W.id, g.crouch, b.goal ? b.goal.crouch : null].join()); if (g.crouch !== undefined && b.goal && b.goal.crouch !== g.crouch) fail('la posture choisie derrière les planches se perd (ouverture ' + W.id + ')');
          let P = null; for (let k = 0; k < 6000 && !P; k++) { const c = rnd(); if (S.chez(c) && Math.abs(c.y - g.y) < 0.5 && plat(c, g) > 4.2 && plat(c, g) < 6.5 && plat(c, Y) > 5 && libre(g, c) && colle(c, g)) P = c; } if (!P) continue;
          let vu = 0; tenir(3, [[E, P], [b, g], [y, Y]], () => { solide(); if (b.visible && b.target === y) vu++; }); const Zp = colle(P, g), z = mort(Zp); if (!z) continue; let at = -1, on = 0;
          const dmg = tenir(6, [[E, P], [b, g], [y, Y], [z, Zp]], (i) => { solide(); if (b.visible && b.target === z) { on += 1 / 30; if (at < 0) at = i / 30; } }); M.planches.push({ ouverture: W.id, voyait: +(vu / 30).toFixed(1), en: +at.toFixed(1), sur: +on.toFixed(1), degats: dmg });
          if (at < 0 || at > 1.5 || on < 3) fail('un mort derrière les planches, un autre sur le joueur : ' + JSON.stringify(M.planches[M.planches.length - 1]));
        }
        if (M.planches.length < 2) fail('un mort derrière les planches : ' + M.planches.length + ' essais');
        // le même, le joueur à moins de 4 m de la fenêtre mais de côté : un mur le sépare de celui qui gratte
        for (let q = 0; q < n; q++) {
          const S = seul(), W = S.ops.filter((o) => o.kind === 'fenetre' && o.max)[q], b = up()[0], Y = survOpenAnchor(W, 'out', new V3()), y = mort(Y); if (!b || !y) continue;
          for (let k = 0; k < 3; k++) { SURV_RES.planks = 9; survApply('nail', W.id, E); } const solide = () => { for (const s of W.slots) if (s.hp > 0) s.hp = s.max; };
          tenir(2, [[E, S.h], [y, Y]], solide); b.mateOp = W; const g = compagnonPlace(b, W, MATCH.time); if (!g) continue;
          let P = null; for (let k = 0; k < 20000 && !P; k++) { const c = rnd(); if (S.chez(c) && Math.abs(c.y - g.y) < 0.5 && plat(c, Y) < 3.8 && plat(c, g) > 1.5 && !compagnonSepare(c, Y) && !lineClear(buste(c), buste(Y)) && libre(g, c) && colle(c, g)) P = c; } if (!P) continue;
          tenir(3, [[E, P], [b, g], [y, Y]], solide); const Zp = colle(P, g), z = mort(Zp); if (!z) continue; let at = -1, on = 0;
          const dmg = tenir(6, [[E, P], [b, g], [y, Y], [z, Zp]], (i) => { solide(); if (b.visible && b.target === z) { on += 1 / 30; if (at < 0) at = i / 30; } }); M.cote.push({ ouverture: W.id, en: +at.toFixed(1), sur: +on.toFixed(1), degats: dmg });
          if (at < 0 || at > 1.5 || on < 3) fail('un mort derrière les planches, le joueur mordu à côté de la fenêtre : ' + JSON.stringify(M.cote[M.cote.length - 1]));
        } if (!M.cote.length) fail('le joueur à côté de la fenêtre : aucun essai'); }
      // mordu dans le maïs épais (il cache dans cinq directions sur huit au moins), le compagnon à 4,8 m n'y voit rien : il vient, et il tire
      const touffu = (p) => { let n = 0; for (let k = 0; k < 8; k++) if (cornBlocks(yeux(p), new V3(p.x + Math.cos(k / 8 * TAU) * 2.5, p.y + 1.15, p.z + Math.sin(k / 8 * TAU) * 2.5))) n++; return n > 4; };
      for (let q = 0, n = 0; q < 120000 && n < 4; q++) {
        const P = rnd(), a = Math.random() * TAU, B = pres(P.x + Math.cos(a) * 4.8, P.y, P.z + Math.sin(a) * 4.8, 0.7); if (!B || survRoomOf(P) || survRoomOf(B) || !touffu(P)) continue; const Zp = colle(P); if (!Zp || !lineClear(yeux(B), buste(Zp)) || !cornBlocks(yeux(B), buste(Zp)) || !cornBlocks(yeux(B), yeux(Zp))) continue;
        seul(); const b = up()[0], z = mort(Zp); if (!b || !z) continue; n++; put(b, B); let near = 99; let at = -1; const s0 = b.arms.shots, dmg = tenir(8, [[E, P], [b, null], [z, Zp]], (i) => { near = Math.min(near, plat(b.pos, P)); if (at < 0 && b.arms.shots > s0) at = i / 30; }); M.mais.push({ approche: +near.toFixed(1), premierTir: +at.toFixed(1), degats: dmg }); if (!dmg) fail('mordu dans le maïs, pas un coup au but en 8 s, venu à ' + near.toFixed(1) + ' m');
      }
      if (M.mais.length < 2) fail('dans le maïs : ' + M.mais.length + ' essais');
      // à trois mètres pile, dans le maïs, la règle du compagnon est celle de ses yeux (botSense) : la distance entre les corps, pas de l'œil à la poitrine
      { let vus = 0, faux = 0; for (let q = 0; q < 60000 && vus < 12; q++) { const P = rnd(), a = Math.random() * TAU, B = pres(P.x + Math.cos(a) * 3.05, P.y, P.z + Math.sin(a) * 3.05, 0.3), d = B ? plat(B, P) : 9; if (!B || d < 3.01 || d > 3.2 || survRoomOf(P) || survRoomOf(B)) continue;
          const e = yeux(B), c = buste(P); c.x += (e.x - c.x) * 0.1; c.z += (e.z - c.z) * 0.1; if (hyp(c.x - e.x, c.z - e.z) >= 3 || !lineClear(e, c) || !cornBlocks(e, c)) continue; vus++; if (compagnonVoit(e, c, d) || !compagnonVoit(e, c, 2.9)) faux++; }
        M.maisBord = [faux, vus]; if (vus < 6 || faux) fail('dans le maïs, à trois mètres : ' + faux + ' erreurs sur ' + vus + ' essais'); }
      // pendant qu'il relève le joueur, un mort en vue à 4,7 m : il ne tire pas par-dessus lui
      for (let q = 0, n = 0; q < 30000 && n < 3; q++) {
        const P = rnd(), a = Math.random() * TAU, x = Math.cos(a), k = Math.sin(a), B = new V3(P.x + x * 1.4, P.y, P.z + k * 1.4), Z = pres(P.x - x * 3.4, P.y, P.z - k * 3.4, 0.5); if (!Z || survRoomOf(P) || survRoomOf(Z) || !libre(B, P) || !libre(B, Z) || plat(B, Z) < 3.4 || !pres(B.x, B.y, B.z, 0.7)) continue;
        seul(); const b = up()[0], z = mort(Z); if (!b || !z) continue; n++; tenir(1, [[E, P], [b, B], [z, Z]]); fall(); let tirs = 0, s0 = b.arms.shots, soin = 0;
        const t = run(14, () => { z.health = 1e9; put(z, Z); put(E, P); SV.toSpawn = 1; SV.spawnT = 99; if (b.mateT > 0) { soin++; tirs += b.arms.shots - s0; } s0 = b.arms.shots; return E.alive && E.downed && SV.phase !== 'over'; }); M.soin.push({ releve: E.alive && !E.downed ? +t.toFixed(1) : -1, soin: +(soin / 30).toFixed(1), tirs });
        if (tirs > 0) fail('il tire par-dessus le joueur qu\u0027il relève : ' + tirs + ' balles'); if (!(E.alive && !E.downed)) fail('un mort en vue à 4,7 m : pas relevé');
      }
      // un ordre reçu en plein combat : « En position » seulement une fois là-bas
      { const S0 = seul(), F3 = S0.ops.filter((o) => o.kind === 'fenetre' && o.max), c = (o) => survOpenAnchor(o, 'in', new V3()), L = [];
        for (const A of F3) for (const B of F3) if (A !== B && Math.abs(A.fl - B.fl) < 0.5 && plat(c(A), c(B)) > 5 && plat(c(A), c(B)) < 9.5) L.push([A.id, B.id]);
        for (const [ia, ib] of L.slice(0, 4)) { const S = seul(), A = SURV.open[ia], B = SURV.open[ib], b = up()[0], Y = survOpenAnchor(A, 'out', new V3()), y = mort(Y); if (!b || !y) continue; tenir(1.5, [[E, S.h], [y, Y]]); b.mateOp = A; const g = compagnonPlace(b, A, MATCH.time); if (!g) continue;
          tenir(3, [[E, S.h], [b, g], [y, Y]]); const vu = b.visible && b.target === y; ordreGive(E, 'hold', c(B), { op: B.id }); tenir(0.5, [[E, S.h], [b, g], [y, Y]]); calm(); let d = -1; const at = run(14, () => { calm(); put(E, S.h); E.health = 1e9; if (b.ord && b.ord.in) { d = plat(b.pos, b.ord); return false; } }); M.place.push({ de: ia, a: ib, combat: vu, en: +at.toFixed(1), distance: +d.toFixed(1) });
          if (d < 0 || d > 4.6) fail('« En position » dit à ' + d.toFixed(1) + ' m de la place demandée'); }
        if (M.place.length < 2) fail('ordre en plein combat : ' + M.place.length + ' essais');
        // le même ordre pendant qu'il répare une autre ouverture, puis juste avant que le joueur tombe
        for (const [ia, ib] of L.slice(0, 3)) for (const chute of [false, true]) {
          const S = seul(), A = SURV.open[ia], B = SURV.open[ib], b = up()[0]; if (!b) continue; put(b, c(A)); SURV_RES.planks = 12; run(0.3, () => { calm(); put(E, S.h); });
          if (!chute) { for (const s of A.slots) if (s.hp > 0) s.hp = 1; ordreGive(E, 'hold', c(A), { op: A.id }); if (run(20, () => { calm(); put(E, S.h); E.health = 1e9; return !(b.mateT > 0.2 && b.mateJob === 'ouvrage'); }) < 0) continue; }
          ordreGive(E, 'hold', c(B), { op: B.id }); if (chute) { calm(); SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; fall(); }
          let d = -1; const de = plat(b.pos, c(B)), at = run(24, () => { if (chute) { SV.phase = 'wave'; SV.toSpawn = 1; SV.spawnT = 99; } else { calm(); E.health = 1e9; } put(E, S.h); if (b.ord && b.ord.in) { d = plat(b.pos, b.ord); return false; } });
          M.occupe.push({ cas: chute ? 'chute' : 'ouvrage', de: +de.toFixed(1), en: +at.toFixed(1), distance: +d.toFixed(1) }); if (d < 0 || d > 4.6) fail('« En position » dit à ' + d.toFixed(1) + ' m de la place demandée ' + (chute ? 'après l\u0027avoir relevé' : 'en finissant un autre ouvrage'));
        } if (M.occupe.length < 4) fail('ordre reçu les mains prises : ' + M.occupe.length + ' essais'); }
      // un mort derrière les planches de sa fenêtre, une porte ouverte ailleurs : le joueur n'est pas « aux prises »
      { const n = seul().ops.filter((o) => o.kind === 'fenetre' && o.max).length;
        for (let q = 0; q < n; q++) { const S = seul(), W = S.ops.filter((o) => o.kind === 'fenetre' && o.max)[q], P = survOpenAnchor(W, 'in', new V3()), Y = survOpenAnchor(W, 'out', new V3()), y = mort(Y); if (!y) continue; for (let k = 0; k < 2; k++) { SURV_RES.planks = 9; survApply('nail', W.id, E); }
          for (const o of S.ops) if (o !== W && compagnonPorte(o)) { for (const s of o.slots) if (s.hp > 0) survBoardRemove(o, s); if (survGateShut(o)) survGateSet(o, false); } COMPA.grip = -99; let g = 0; tenir(2, [[E, P], [y, Y]], () => { for (const s of W.slots) if (s.hp > 0) s.hp = s.max; if (MATCH.time - COMPA.grip < 0.1) g++; }); M.derriere.push([W.id, survOpenReach(Y, P) ? 'issue' : 'clos', g].join(' ')); if (g) fail('derrière les planches de la fenêtre ' + W.id + ', il passe pour tenir le joueur'); } }
    }

    // ---------- LISTE ----------
    start(0); calm(); run(4, () => { calm(); }); ordreGive(E, 'follow', E.pos); run(0.5); addKillfeed(up()[0], E, 'M4A1', false); survHud();
    out.liste = $('svTeam').innerText.replace(/\s+/g, ' ').trim(); for (const b of team()) if (!out.liste.includes(b.name)) fail(b.name + ' manque dans la liste de l\u0027équipe');
    return out;
  }, [map, NF]);
  const names = [[1280, 720, false], [1920, 1080, false], [915, 412, true]]; R.ecrans = [];
  for (const [w, h, touch] of names) {
    await page.setViewportSize({ width: w, height: h });
    const q = await page.evaluate(([touch]) => {
      document.body.classList.toggle('touch', touch); window.dispatchEvent(new Event('resize')); survHud(); // (la mise en page du doigt sans l'appareil : tactile.js contrôle le reste)
      const B = (id) => { const b = (typeof id === 'string' ? $(id) : id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
      return { ecran: innerWidth + 'x' + innerHeight, carte: B('minimap'), zone: B('zone'), liste: B('svTeam'), fil: B('killfeed'), police: parseFloat(getComputedStyle($('svTeam')).fontSize) };
    }, [touch]);
    R.ecrans.push(q);
    if (q.liste[1] < q.carte[3] || q.liste[1] < q.zone[3] - 1) R.fails.push(q.ecran + ' : la liste touche la mini-carte'); if (q.fil[1] < q.liste[3]) R.fails.push(q.ecran + ' : le fil d\u0027éliminations sur la liste'); if (q.police < 14) R.fails.push(q.ecran + ' : police de ' + q.police + ' px');
    if (CAP) { await page.evaluate(() => new Promise((r) => { GPUX.halt = false; let k = 0; const f = () => { if (++k > 2) { GPUX.halt = true; r(); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })); await page.screenshot({ path: path.join(CAP, 'compagnons-liste-' + q.ecran + '.png'), timeout: 120000 }); }
  }
  console.log(JSON.stringify(R, null, 1));
  const errs = logs.filter((l) => l.includes('pageerror')); if (errs.length) { console.log(errs.slice(0, 10).join('\n')); R.fails.push('erreurs dans la page'); }
  await browser.close();
  if (R.fails.length) { console.log('ÉCHECS :\n  ' + R.fails.join('\n  ')); process.exit(1); }
  console.log('compagnons (' + map + ') : rien à signaler');
})().catch((e) => { console.error(e); process.exit(1); });
