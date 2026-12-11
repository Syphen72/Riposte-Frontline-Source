/* Leurres et explosions sans auteur de la survie (6.4.0 : src/09ib-survie-leurres.js, DMG_WORLD dans 04c-degats.js, explode dans 07-bots.js)
   node survie-leurres.js   (MAP=ferme ou MAP=galerie : cette carte seulement, et le match à mort ; sans MAP : les deux, puis le match à
   mort ; TDM=0 sans le match à mort ; PAGE=autre version)
   Dans la vraie boucle de partie (matchTick), en solo :
   - FERME, BARIL : le baril rouge de l'appentis, percé par un mort (après une balle du joueur), puis allumé par rien : les quatre morts
     autour perdent des points de vie, le joueur aussi ; le mort tué revient au joueur qui avait tiré dans le baril (et à personne sans tir) ;
   - FERME, CLOCHE : sonnée (l'action du joueur à la corde), elle attire au moins 6 des 8 morts errants à moins de 4 m en 10 s ; le baril à
     son pied, touché, en tue au moins 4 ; l'action dit l'attente ensuite ;
   - FERME, INVITÉ : une demande 'sq' de la cloche par un invité à 10 m est refusée, à la corde acceptée, pendant l'attente refusée ;
     les barils verts de la grange ne sont pas explosifs ;
   - FERME, TEINTE : au départ, le programme de la peinture des fûts lit la couleur d'instance (les barils rouges se voient rouges ; jusqu'en
     6.3.1, le préchauffage des ombres leur laissait un programme sans elle : blancs jusqu'au premier éclair de tir) ;
   - GALERIE, ALARME : une voiture abîmée sonne un coup toutes les 0,8 s pendant 12 s (feux de détresse), un second coup ne la relance pas,
     un troisième après la fin non plus ; une voiture qui brûle seule blesse les morts autour et le joueur, sans crédit à personne ;
   - GALERIE, SONO : au pupitre du poste de sécurité, l'appel à la cour de livraison y attire les morts de la cour ; l'autre zone est refusée
     pendant l'attente ;
   - MATCH À MORT (sable) : une voiture qui explose sans auteur ne blesse personne (DMG_NOBODY) ; une autre, allumée par le joueur, blesse
     l'ennemi à côté (le banc sait voir une blessure ; jusqu'en 6.3.1, l'épave arrêtait tout le souffle de sa propre explosion) ;
   - aucune erreur dans les pages. */
const { openGame } = require('./common');
const ONLY = process.env.MAP || '', TDM = process.env.TDM !== '0';

// la ferme
const ferme = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const E = PL.ent, run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f && f(i) === false) break; matchTick(1 / 30, false); } };
  SV.t = 1e9; run(0.3);
  const clearZ = () => { for (const z of ZOMBIES) zombieStow(z); };
  const drumNear = (x, z) => PHYS.bodies.find((b) => b.boom && b.state !== 0 && hyp(b.p.x - x, b.p.z - z) < 0.8);
  out.depart = { mode: MATCH.mode, survie: SV.on, sites: LURE.sites.map((s) => s.k + s.o), cloche: !!(LURE.bell && LURE.bell.g) };
  if (!SV.on) fail('la partie ne démarre pas en survie');
  if (!LURE.bell || !LURE.bell.g) fail('la cloche des champs n’est pas posée');
  // ---- la teinte des fûts : le programme courant de leur peinture lit la couleur d'instance (shadowWarm, 09-game.js) ----
  const gl = renderer.getContext(), paint = [];
  scene.traverse((o) => {
    if (!o.isInstancedMesh || !/^prop:barrel:.*:paint$/.test(o.name)) return;
    const p = renderer.properties.get(o.material).currentProgram;
    paint.push(!!(o.instanceColor && p && p.vertexShader && (gl.getShaderSource(p.vertexShader) || '').includes('#define USE_INSTANCING_COLOR')));
  });
  out.depart.teinte = paint;
  if (!paint.length || paint.some((v) => !v)) fail('barils rouges blancs au départ : le programme de leur peinture ne lit pas la couleur d’instance ' + JSON.stringify(paint));
  // ---- le baril de l'appentis : percé par un mort après une balle du joueur, puis allumé par rien ----
  const boom = (by, shotFirst) => {
    propsReset(); dmgReset(); clearZ();
    const b = drumNear(14.62, -14.15); if (!b) { fail('baril rouge de l’appentis introuvable'); return null; }
    const spots = [[13.2, -14.2], [13.6, -13.0], [13.8, -15.3], [14.4, -12.6]], Z = spots.map(([x, z]) => zombieSpawn('shambler', x, z, 0));
    const hold = () => { Z.forEach((z, i) => { if (z && z.alive) { z.pos.set(spots[i][0], 0, spots[i][1]); z.vel.set(0, 0, 0); } }); E.pos.set(11.4, 0, -14.2); E.vel.set(0, 0, 0); };
    E.health = 100; E.downed = false; SURV_DOWN.me = false; hold();
    const k0 = SVSTAT.kills, dir = new V3(1, 0, 0);
    if (shotFirst) propShotLocal(b, b.p.clone(), dir, 20, E);
    const lastBy = b.lastBy === E;
    if (by === 'zombie') propShot(b, b.p.clone(), dir, 80, Z[0]); else propBoomCheck(b, null);
    const lit = !!b.lit;
    run(2.2, () => { hold(); });
    const r = { allume: lit, eclate: b.state === 0, morts: Z.map((z) => (z.alive ? Math.round(z.health) : 'mort')), joueur: Math.round(E.health), credit: SVSTAT.kills - k0, dernierTireur: lastBy };
    for (const z of Z) if (z.alive) applyDamage(z, 999, E, 'M4A1', false, new V3(0, 0, -1), E.pos.clone());
    E.health = 100; E.downed = false; SURV_DOWN.me = false;
    return r;
  };
  out.barilMort = boom('zombie', true);
  if (out.barilMort) {
    const r = out.barilMort;
    if (!r.allume || !r.eclate) fail('le baril percé par un mort n’explose pas : ' + JSON.stringify(r));
    if (r.morts.some((h) => h !== 'mort' && h >= 100)) fail('baril percé par un mort : des morts dans le souffle n’ont rien : ' + JSON.stringify(r.morts));
    if (!(r.joueur < 100)) fail('baril percé par un mort : le joueur à 3 m n’a rien');
    if (!r.dernierTireur) fail('la balle du joueur ne marque pas le baril (lastBy)');
    if (!(r.credit >= 1)) fail('les morts tués par le baril ne reviennent pas au joueur qui l’avait touché (' + r.credit + ')');
  }
  out.barilRien = boom('rien', false);
  if (out.barilRien) {
    const r = out.barilRien;
    if (!r.allume || !r.eclate) fail('le baril allumé sans auteur n’explose pas : ' + JSON.stringify(r));
    if (r.morts.some((h) => h !== 'mort' && h >= 100)) fail('baril sans auteur : des morts dans le souffle n’ont rien : ' + JSON.stringify(r.morts));
    if (!(r.joueur < 100)) fail('baril sans auteur : le joueur à 3 m n’a rien');
    if (r.credit !== 0) fail('baril sans auteur : un mort compté au joueur qui n’y a pas touché');
  }
  // ---- la cloche : 8 morts errants autour, le joueur à la corde, puis à la grange ----
  propsReset(); dmgReset(); clearZ();
  const S = LURE.bell, bx = S.sx, bz = S.sz;
  E.pos.set(S.x - 0.6, 0, S.z - 0.5); E.vel.set(0, 0, 0); E.yaw = PL.yaw = Math.atan2(-(S.x - E.pos.x), -(S.z - E.pos.z)); E.health = 1e9;
  const act = survActionAt(E);
  out.cloche = { action: act ? act.k + ' / ' + act.label : null };
  if (!act || act.k !== 'bell') fail('pas d’action pour sonner la cloche à la corde : ' + out.cloche.action);
  const spots = [[-2.0, 23.5], [1.5, 22.5], [-8.5, 20.0], [-9.5, 15.8], [5.5, 19.5], [-6.0, 22.0], [-2.0, 8.5], [3.0, 9.5]];
  const Z = spots.map(([x, z]) => zombieSpawn('shambler', x, z, R2(x, z)));
  function R2(x, z) { return Math.atan2(x - bx, z - bz); }
  if (act && act.k === 'bell') { if (act.dur) { SACT.cur = act; SACT.t = 0; SACT.dur = act.dur; run(act.dur + 0.1, () => { E.pos.set(S.x - 0.6, 0, S.z - 0.5); E.vel.set(0, 0, 0); }); } else act.run(); }
  const lure = LURE.list.find((L) => L.k === 'bell');
  out.cloche.leurre = lure ? { rayon: lure.r, duree: +(lure.until - lure.t0).toFixed(1), attente: Math.round(LURE.cd.bell - MATCH.time) } : null;
  if (!lure) fail('la cloche sonnée ne crée pas de leurre');
  else if (lure.r !== 60 || Math.abs(lure.until - lure.t0 - 12) > 0.05 || Math.abs(LURE.cd.bell - MATCH.time - 45) > 1) fail('cloche : leurre ou attente faux : ' + JSON.stringify(out.cloche.leurre));
  const barn = () => { E.pos.set(-21, 0, -15); E.vel.set(0, 0, 0); E.health = 1e9; };
  barn();
  let swing = 0;
  run(10, () => { barn(); swing = Math.max(swing, Math.abs(S.g.rotation.x)); });
  const near = Z.filter((z) => z.alive && hyp(z.pos.x - bx, z.pos.z - bz) < 4).length;
  out.cloche.pres4m = near + ' / ' + Z.length; out.cloche.balancement = +swing.toFixed(2);
  out.cloche.places = Z.map((z) => [+z.pos.x.toFixed(1), +z.pos.z.toFixed(1), z.alive ? 1 : 0]);
  if (near < 6) fail('la cloche n’attire que ' + near + ' morts sur 8 à moins de 4 m en 10 s');
  if (!(swing > 0.15)) fail('la cloche ne se balance pas');
  const drum = drumNear(S.mx, S.mz);
  out.cloche.barilIntact = !!drum;
  if (!drum) fail('le baril au pied de la cloche a déjà sauté (les morts l’ont crevé)');
  else {
    const before = Z.filter((z) => z.alive).length;
    propShotLocal(drum, drum.p.clone(), new V3(0, 0, 1), 70, E);
    run(2.4, () => { barn(); });
    const killed = before - Z.filter((z) => z.alive).length;
    out.cloche.tuesParLeBaril = killed;
    if (killed < 4) fail('le baril au pied de la cloche ne tue que ' + killed + ' morts');
  }
  // l'action pendant l'attente
  E.pos.set(S.x - 0.6, 0, S.z - 0.5); E.vel.set(0, 0, 0);
  const wait = survActionAt(E);
  out.cloche.attente = wait ? wait.k + ' / ' + wait.label : null;
  if (!wait || wait.k !== 'lureWait') fail('pendant l’attente, l’action ne dit pas le temps qu’il reste : ' + out.cloche.attente);
  run(3, () => { barn(); });
  out.cloche.finLeurre = !LURE.list.some((L) => L.k === 'bell');
  if (!out.cloche.finLeurre) fail('le leurre de la cloche dure plus de 12 s');
  // ---- un invité demande la cloche ('sq') : de 10 m, refusé ; à la corde, accepté ; pendant l'attente, refusé ----
  dmgReset(); clearZ(); barn();
  const G = { isRemote: true, alive: true, downed: false, pos: new V3(S.x, 0, S.z + 10), team: E.team, name: 'invité', peer: 'g1' };
  survNetEvent(G, { k: 'sq', a: 'bell', o: 0 });
  const far = LURE.list.some((L) => L.k === 'bell');
  G.pos.set(S.x + 0.5, 0, S.z + 0.3);
  survNetEvent(G, { k: 'sq', a: 'bell', o: 0 });
  const ok = LURE.list.some((L) => L.k === 'bell'), cd1 = LURE.cd.bell;
  run(1); survNetEvent(G, { k: 'sq', a: 'bell', o: 0 });
  out.invite = { de10m: far ? 'accepté' : 'refusé', aLaCorde: ok ? 'accepté' : 'refusé', pendantAttente: LURE.cd.bell === cd1 ? 'refusé' : 'accepté' };
  if (far) fail('la demande d’un invité à 10 m de la cloche est acceptée');
  if (!ok) fail('la demande d’un invité à la corde est refusée');
  if (LURE.cd.bell !== cd1) fail('la demande d’un invité pendant l’attente relance la cloche');
  // les barils verts de la grange restent inertes ; l'état publié (s.lu) porte le leurre et l'attente
  const green = PHYS.bodies.filter((b) => b.d && hyp(b.p.x + 26.35, b.p.z + 15.95) < 1.2);
  out.grange = { barils: green.length, explosifs: green.filter((b) => b.boom).length };
  if (!green.length) fail('barils de la grange introuvables'); else if (green.some((b) => b.boom)) fail('un baril vert de la grange est explosif');
  const pk = lureNetOut(); out.paquet = pk;
  if (!(pk[0] > 40) || pk.length < 5 || pk[2] !== 0) fail('le paquet d’état ne porte pas la cloche et son attente : ' + JSON.stringify(pk));
  dmgReset();
  return out;
};

// la galerie
const galerie = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const E = PL.ent, run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f && f(i) === false) break; matchTick(1 / 30, false); } };
  SV.t = 1e9; run(0.3);
  for (const z of ZOMBIES) zombieStow(z);
  out.depart = { survie: SV.on, sites: LURE.sites.map((s) => s.k + s.o), zones: LURE.zones.length, voyant: !!LURE.paLamp, voitures: DMG.veh.filter((r) => r.kind === 'car').length };
  if (LURE.zones.length !== 2 || LURE.sites.filter((s) => s.k === 'pa').length !== 2) fail('la sono n’a pas ses deux zones et ses deux boutons : ' + JSON.stringify(out.depart));
  // ---- l'alarme d'une voiture abîmée ----
  const rec = DMG.veh.find((r) => r.kind === 'car' && r.state === 0 && r.pose);
  if (!rec) fail('aucune voiture destructible');
  else {
    E.pos.set(rec.c.x + 6, 0, rec.c.z); E.health = 1e9;
    const t0 = MATCH.time; vehDamage(rec, rec.hpMax * 0.2, E);
    const L = LURE.list.find((q) => q.k === 'car' && q.o === rec.id);
    let lit = 0, dark = 0, second = false;
    run(13, (i) => {
      E.health = 1e9;
      if (L && L.g) { if (L.g.visible) lit++; else dark++; }
      if (!second && MATCH.time - t0 > 5) { second = true; vehDamage(rec, 8, E); }
    });
    const beats = LURE.log.filter((b) => b.k === 'car' && b.o === rec.id).map((b) => +(b.t - t0).toFixed(3));
    const gaps = beats.slice(1).map((t, i) => +(t - beats[i]).toFixed(3));
    out.alarme = { voiture: rec.id, leurre: !!L, rayon: L && L.r, coups: beats.length, premier: beats[0], dernier: beats[beats.length - 1], ecarts: [Math.min(...gaps), Math.max(...gaps)], feux: { allumes: lit, eteints: dark }, finie: !LURE.list.some((q) => q.k === 'car' && q.o === rec.id) };
    if (!L) fail('la voiture abîmée ne crée pas de leurre');
    else if (L.r !== 40) fail('alarme : rayon ' + L.r + ' au lieu de 40 m');
    if (beats.length < 14 || beats.length > 16) fail('alarme : ' + beats.length + ' coups au lieu de 15 en 12 s (un toutes les 0,8 s) : ' + JSON.stringify(beats));
    if (gaps.length && (Math.min(...gaps) < 0.76 || Math.max(...gaps) > 0.84)) fail('alarme : coups espacés de ' + JSON.stringify(out.alarme.ecarts) + ' s au lieu de 0,8 s');
    if (beats.length && (beats[0] > 0.1 || beats[beats.length - 1] > 12.0)) fail('alarme : coups hors des 12 s (premier ' + beats[0] + ', dernier ' + beats[beats.length - 1] + '), un second coup l’aurait relancée ?');
    if (!out.alarme.finie) fail('alarme : le leurre dure plus de 12 s');
    if (!(lit > 30 && dark > 30)) fail('alarme : les feux de détresse ne clignotent pas : ' + JSON.stringify(out.alarme.feux));
    // une troisième balle, l'alarme finie : elle ne repart pas (une fois par voiture)
    const n0 = LURE.log.length; vehDamage(rec, 8, E); run(1.5, () => { E.health = 1e9; });
    out.alarme.relancee = LURE.list.some((q) => q.k === 'car' && q.o === rec.id) || LURE.log.length > n0;
    if (out.alarme.relancee) fail('alarme : la voiture sonne une seconde fois');
  }
  // ---- une voiture qui brûle seule (sans auteur) : le décor (DMG_WORLD) blesse les morts autour, et le joueur ----
  dmgReset(); for (const z of ZOMBIES) zombieStow(z);
  const rc2 = DMG.veh.find((r) => r.kind === 'car' && r.state === 0 && r !== rec && r.pose);
  if (rc2) {
    const ang = [0.3, 2.2, 4.1], R = rc2.r + 0.9, spots = ang.map((a) => [rc2.c.x + Math.cos(a) * R, rc2.c.z + Math.sin(a) * R]);
    const Z = spots.map(([x, z]) => zombieSpawn('shambler', x, z, 0)), k0 = SVSTAT.kills;
    const ex = rc2.c.x - Math.cos(1.2) * (rc2.r + 1.6), ez = rc2.c.z - Math.sin(1.2) * (rc2.r + 1.6);
    const hold = () => { Z.forEach((z, i) => { if (z.alive) { z.pos.set(spots[i][0], groundHeight(spots[i][0], spots[i][1], 2, 0.3), spots[i][1]); z.vel.set(0, 0, 0); } }); E.pos.set(ex, groundHeight(ex, ez, 2, 0.3), ez); E.vel.set(0, 0, 0); };
    E.health = 100; E.downed = false; SURV_DOWN.me = false; hold();
    vehIgnite(rc2, null);
    run(DMG_VEH.burn + 0.8, hold);
    out.voitureSeule = { etat: rc2.state, morts: Z.map((z) => (z.alive ? Math.round(z.health) : 'mort')), joueur: Math.round(E.health), credit: SVSTAT.kills - k0 };
    for (const z of Z) if (z.alive) applyDamage(z, 999, E, 'M4A1', false, new V3(0, 0, -1), E.pos.clone());
    E.health = 1e9; E.downed = false; SURV_DOWN.me = false;
    if (out.voitureSeule.etat !== 2) fail('la voiture allumée sans auteur n’explose pas');
    if (out.voitureSeule.morts.some((h) => h !== 'mort' && h >= 100)) fail('voiture sans auteur en survie : des morts autour n’ont rien : ' + JSON.stringify(out.voitureSeule));
    if (!(out.voitureSeule.joueur < 100)) fail('voiture sans auteur en survie : le joueur tout près n’a rien');
    if (out.voitureSeule.credit !== 0) fail('voiture sans auteur : des morts comptés au joueur');
  } else fail('pas de seconde voiture pour l’explosion sans auteur');
  // ---- une voiture embrasée dès le premier coup (roquette, souffle) : pas d'alarme, ni leurre ni annonce d'un leurre aussitôt tu ----
  const rc3 = DMG.veh.find((r) => r.kind === 'car' && r.state === 0 && r !== rec && r !== rc2);
  if (rc3) {
    vehDamage(rc3, rc3.hp + 50, E);
    out.voitureEmbrasee = { etat: rc3.state, alarme: rc3.alarm, leurre: LURE.list.some((q) => q.k === 'car' && q.o === rc3.id) };
    if (out.voitureEmbrasee.etat !== 1 || out.voitureEmbrasee.leurre) fail('voiture embrasée dès le premier coup : ' + JSON.stringify(out.voitureEmbrasee));
    dmgReset();
  }
  // ---- la sono : au pupitre, l'appel à la cour de livraison ----
  dmgReset(); for (const z of ZOMBIES) zombieStow(z);
  const P0 = LURE.sites.find((s) => s.k === 'pa' && s.o === 0), P1 = LURE.sites.find((s) => s.k === 'pa' && s.o === 1), Z1 = LURE.zones[1];
  if (P0 && P1 && Z1) {
    const atBtn = (s) => { E.pos.set(s.x - 0.25, s.y, s.z); E.vel.set(0, 0, 0); E.yaw = PL.yaw = -Math.PI / 2; E.health = 1e9; };
    atBtn(P1); const a = survActionAt(E);
    out.sono = { action: a ? a.k + a.o + ' / ' + a.label : null };
    if (!a || a.k !== 'pa' || a.o !== 1) fail('au bouton de la cour, pas d’action de la sono : ' + out.sono.action);
    const spots = [[-14, -34], [-30, -37], [-16, -27], [-31, -27], [-22.5, -41], [-13, -31]];
    const Z = spots.map(([x, z]) => zombieSpawn('shambler', x, z, 0)), d0 = Z.map((z) => hyp(z.pos.x - Z1.mx, z.pos.z - Z1.mz));
    if (a) { if (a.dur) { SACT.cur = a; SACT.t = 0; SACT.dur = a.dur; run(a.dur + 0.1, () => atBtn(P1)); } else a.run(); }
    const L = LURE.list.find((q) => q.k === 'pa');
    out.sono.leurre = L ? { zone: L.o, centre: [L.mx, L.mz], attente: Math.round(LURE.cd.pa - MATCH.time) } : null;
    if (!L || L.o !== 1) fail('la sono n’appelle pas à la zone choisie : ' + JSON.stringify(out.sono.leurre));
    if (Math.abs(LURE.cd.pa - MATCH.time - 45) > 1.5) fail('sono : attente de ' + (LURE.cd.pa - MATCH.time).toFixed(1) + ' s au lieu de 45 s');
    run(10, () => atBtn(P1));
    const d1 = Z.map((z) => hyp(z.pos.x - Z1.mx, z.pos.z - Z1.mz));
    out.sono.distances = { avant: d0.map((d) => +d.toFixed(1)), apres: d1.map((d) => +d.toFixed(1)) };
    const there = d1.filter((d) => d < 5).length;
    out.sono.arrives = there + ' / ' + Z.length;
    if (there < 4) fail('la sono n’attire que ' + there + ' morts sur 6 dans la cour de livraison en 10 s');
    // l'autre zone pendant l'attente : refusée, et l'action le dit
    atBtn(P0); const w = survActionAt(E);
    out.sono.attente = w ? w.k + ' / ' + w.label : null;
    const refused = !lureUse(E, 'pa', 0);
    out.sono.autreZone = refused ? 'refusée' : 'acceptée';
    if (!refused || LURE.list.some((q) => q.k === 'pa' && q.o === 0)) fail('la sono accepte un appel pendant son attente');
    if (!w || w.k !== 'lureWait') fail('pendant l’attente, le pupitre ne dit pas le temps qu’il reste : ' + out.sono.attente);
  } else fail('boutons ou zones de la sono introuvables');
  dmgReset();
  return out;
};

// match à mort : une voiture qui brûle seule ne blesse personne ; allumée par le joueur, elle blesse. Dans la vraie boucle (les corps des
// bots suivent leur place) ; les coups de l'explosion sont relevés au passage (applyDamage, l'arme : NET_WSPECIAL.veh)
const tdm = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f) f(i); matchTick(1 / 30, false); } };
  run(2);
  const E = PL.ent, cars = DMG.veh.filter((r) => r.state === 0 && r.kind === 'car');
  const foeOf = () => entities.find((e) => e !== E && e.alive && !e.isZombie && e.team !== E.team);
  out.depart = { mode: MATCH.mode, voitures: cars.length, ennemi: !!foeOf() };
  if (MATCH.mode === 'zombie') fail('le match à mort démarre en survie');
  if (cars.length < 2 || !foeOf()) { fail('pas de quoi essayer (voitures ' + cars.length + ', ennemi ' + !!foeOf() + ')'); return out; }
  const log = [], ad = applyDamage;
  applyDamage = function (v, d, a, w, ...r) { if (w === NET_WSPECIAL.veh) log.push({ v: v === E ? 'joueur' : v.isPlayer ? 'joueur?' : 'bot', a: a === E ? 'joueur' : a === DMG_NOBODY ? 'personne' : a === DMG_WORLD ? 'décor' : (a && a.name) || '?', d: Math.round(d) }); return ad.call(this, v, d, a, w, ...r); };
  const essai = (rec, by) => {
    const foe = foeOf(); log.length = 0;
    const fx = rec.c.x + rec.r + 0.9, ex = rec.c.x - rec.r - 1.4, fy = groundHeight(fx, rec.c.z, 2, 0.3), ey = groundHeight(ex, rec.c.z, 2, 0.3);
    const hold = () => { if (foe && foe.alive) { foe.pos.set(fx, fy, rec.c.z); foe.vel.set(0, 0, 0); foe.protT = 0; } E.pos.set(ex, ey, rec.c.z); E.vel.set(0, 0, 0); E.protT = 0; E.health = Math.max(E.health, 60); };
    run(0.5, hold);
    vehIgnite(rec, by);
    run(DMG_VEH.burn + 0.7, hold);
    return { etat: rec.state, coups: log.slice() };
  };
  out.sansAuteur = essai(cars[0], null);
  if (out.sansAuteur.etat !== 2) fail('la voiture allumée sans auteur n’explose pas : ' + JSON.stringify(out.sansAuteur));
  if (out.sansAuteur.coups.length) fail('match à mort : une voiture qui explose sans auteur blesse : ' + JSON.stringify(out.sansAuteur.coups));
  out.parLeJoueur = essai(cars[1], E);
  if (out.parLeJoueur.etat !== 2) fail('la voiture allumée par le joueur n’explose pas');
  if (!out.parLeJoueur.coups.some((c) => c.v === 'bot' && c.a === 'joueur')) fail('témoin : la voiture allumée par le joueur ne blesse pas l’ennemi à côté (le banc ne verrait rien) : ' + JSON.stringify(out.parLeJoueur));
  applyDamage = ad;
  return out;
};

(async () => {
  const fails = [], res = {};
  const runs = [];
  if (!ONLY || ONLY === 'ferme') runs.push(['ferme', { map: 'ferme', mode: 'zombie' }, ferme]);
  if (!ONLY || ONLY === 'galerie') runs.push(['galerie', { map: 'galerie', mode: 'zombie' }, galerie]);
  if (TDM) runs.push(['sable', { map: 'sable', mode: 'tdm' }, tdm]);
  for (const [name, s, fn] of runs) {
    const t = Date.now();
    const { browser, page, logs } = await openGame({ w: 480, h: 270, noHdri: true, settings: Object.assign({ quality: 'low', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr', bots: 4 }, s), page: process.env.PAGE });
    let R;
    try { R = await page.evaluate(fn); } catch (e) { R = { fails: ['exception : ' + String(e && e.stack || e).slice(0, 500)] }; }
    const errs = logs.filter((l) => l.includes('pageerror'));
    if (errs.length) R.fails.push('erreurs dans la page : ' + errs.slice(0, 5).join(' | '));
    res[name] = R; for (const f of R.fails) fails.push(name + ' : ' + f);
    console.log('--- ' + name + ' (' + Math.round((Date.now() - t) / 1000) + ' s)\n' + JSON.stringify(Object.assign({}, R, { fails: undefined }), null, 1));
    await browser.close();
  }
  if (fails.length) { console.log('ECHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS : leurres et explosions sans auteur, rien à signaler');
})();
