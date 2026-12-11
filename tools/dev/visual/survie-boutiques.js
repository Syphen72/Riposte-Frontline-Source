/* Boutiques de la survie (6.4.0 : src/09ib-survie-boutiques.js ; survDropSpot dans src/08n-ravitaillement.js)
   node survie-boutiques.js   (MAP=galerie ou MAP=ferme : cette carte seulement, sans MAP les deux ; PAGE=autre version ; SHOT=dossier : des
   images des caisses, de la radio et d'une livraison)
   Dans la vraie boucle de partie (matchTick), en solo, par l'action du joueur (survActionAt, survUse), le regard sur l'objet :
   GALERIE
   - COÛT : les armes des comptoirs prennent le modèle détaillé à la taille apparente des armes au sol (la plus proche à la moitié de la
     distance où il se prend, aucune à trois fois), dans la partie aussi ; les caisses, au pire, moins de 60 000 triangles et 80 appels de
     rendu (15 000 triangles au modèle allégé) ;
   - ACHAT : devant le comptoir de la boutique de chasse, le regard sur le Remington 870 : l'action l'achète ; rien n'est payé ni changé à
     0,7 s ; à 0,9 s, 1500 points de moins et le Remington 870 en main (l'arme tenue tombe au sol : le chemin des armes ramassées) ;
   - ÉPUISÉ : le second s'achète, le troisième non (l'action dit Épuisé, rien n'est payé, l'objet n'est plus sur le comptoir) ; toujours
     épuisé après deux vagues, de retour après la troisième ;
   - VOL : accroupi, le regard sur le Dragunov : rien à payer, rien de pris à 2,3 s, pris à 2,6 s ; l'alarme de la boutique sonne 12 s
     (les feux des portiques clignotent, un leurre 'eas' de 12 s), et la vague suivante a 3 morts de plus ;
   - VIDÉOSURVEILLANCE : accroupi au poste de sécurité, l'action dit qu'elle ne se vole pas ; une demande de vol est refusée (rien de pris,
     pas d'alarme, un message) ; debout, elle s'achète (400 points) et les morts sont sur la mini-carte ;
   - BOISSON, VESTE, ADRÉNALINE : achetées, elles font leur effet (plus vite et actions x0,8 ; morsures x0,75 ; une relève seule de plus) ;
   - DÉJÀ À SOI : la veste portée, la boisson de cette vague ne se rachètent pas (l'action le dit, rien n'est payé) ;
   - DANS LA BOUTIQUE SEULEMENT : sur le mail devant la supérette, la boisson à portée, ni action ni vente ;
   - ANNONCE : une fois par partie, où dépenser ses points (les caisses des boutiques ; à la ferme, la radio) ;
   FERME
   - COÛT : la radio et une livraison, moins de 8 000 triangles chacune ;
   - DEHORS : contre le mur est de la cuisine, dehors, la radio ne répond pas (ni action, ni liste, une commande refusée) ;
   - RADIO : trois offres différentes ; la même offre commandée deux fois, la seconde coûte 1,25 fois la première ; une troisième est
     refusée (l'action le dit, la demande ne passe pas) ;
   - LIVRAISON : chaque caisse tombe 20 à 30 s après sa commande (avec un grand bruit), à plus de 8 m de chaque apparition des morts, sur
     les chaumes ou dans le maïs ; ouverte, elle donne ce qu'elle contient ; l'autre, pas ouverte, est encore là après une vague et
     disparaît après la deuxième ; à chaque préparation, trois nouvelles offres et deux commandes ;
   - PLACES : 20 places de livraison et 20 largages tirés au sort, tous à plus de 8 m des apparitions des morts, les largages à plus de
     3 m d'une caisse de la radio pas ouverte ;
   - aucune erreur dans les pages. */
const path = require('path');
const { openGame } = require('./common');
const ONLY = process.env.MAP || '', OUT = process.env.SHOT || '';

// Halcyon : les caisses des boutiques
const galerie = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const E = PL.ent, A = E.arms;
  let hold = null;
  const run = (sec) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (hold) hold(); matchTick(1 / 30, false); } };
  const clearZ = () => { for (const z of ZOMBIES) zombieStow(z); };
  SV.t = 1e9; run(0.3); clearZ();
  const msgs = [], all = [], hm = hudMsg; hudMsg = function (s, ...a) { msgs.push(String(s)); all.push(String(s)); return hm(s, ...a); };
  out.depart = { mode: MATCH.mode, survie: SV.on, caisses: SHOP.tills.map((T) => T.s + ':' + T.slots.map((s) => s.k + 'x' + s.n).join('+')), portiques: SHOP.tills.filter((T) => T.blink).map((T) => T.s) };
  if (!SV.on) fail('la partie ne démarre pas en survie');
  if (SHOP.slots.length !== 7) fail('7 objets attendus dans les caisses d’Halcyon : ' + SHOP.slots.length);
  const slot = (k) => SHOP.slots.find((s) => s.k === k);
  // ---------- COÛT ----------
  // ce que les caisses ajoutent à l'image (triangles et appels de rendu affichés des objets des comptoirs et des feux des portiques, tous
  // allumés) ; shopLod règle le modèle des armes d'après la caméra, à la taille apparente des armes au sol : à la moitié de la distance où
  // une arme prend le modèle détaillé, l'arme la plus proche l'a ; à trois fois, aucune ; le pire, les trois armes au modèle détaillé
  const cost = () => {
    let t = 0, d = 0;
    const add = (o) => o.traverseVisible((m) => { if (!m.isMesh || !(m.layers.mask & 1)) return; const g = m.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3; d++; });
    for (const s of SHOP.slots) if (s.mesh) add(s.mesh);
    for (const T of SHOP.tills) if (T.blink) { const v = T.blink.visible; T.blink.visible = true; add(T.blink); T.blink.visible = v; }
    return { triangles: Math.round(t), appels: d, detail: SHOP.slots.filter((s) => s.gun && s.hi).map((s) => s.k) };
  };
  {
    const g0 = slot('rem870'), seuil = 1.8 * VIEW.h / (2 * Math.tan(camera.fov * Math.PI / 360)) / RQ.q.lodPx;
    const at = (d) => { camera.position.set(g0.x, g0.y + 0.3, g0.z + d); shopLod(); return cost(); };
    out.cout = { seuil: Math.round(seuil * 100) / 100, pres: at(seuil * 0.5), loin: at(seuil * 3) };
    for (const s of SHOP.slots) if (s.gun) { setGunLod(s.mesh, true); s.hi = true; }
    out.cout.pire = cost();
    // dans la partie (shopTick), chaque arme reprend le modèle que lui donne la caméra du joueur
    run(0.3);
    out.cout.ensuite = { detail: SHOP.slots.filter((s) => s.gun && s.hi).map((s) => s.k), attendu: SHOP.slots.filter((s) => s.gun && camera.position.distanceTo(s.mesh.position) < seuil - 0.01).map((s) => s.k) };
    if (!out.cout.pres.detail.includes('rem870')) fail('coût : l’arme la plus proche n’a pas le modèle détaillé : ' + JSON.stringify(out.cout.pres));
    if (out.cout.loin.detail.length) fail('coût : des armes des comptoirs gardent le modèle détaillé de loin : ' + JSON.stringify(out.cout.loin));
    if (out.cout.ensuite.detail.join() !== out.cout.ensuite.attendu.join()) fail('coût : la partie ne règle pas le modèle des armes des comptoirs : ' + JSON.stringify(out.cout.ensuite));
    if (!(out.cout.loin.triangles < out.cout.pire.triangles)) fail('coût : le modèle allégé ne coûte pas moins : ' + JSON.stringify(out.cout));
    if (out.cout.pire.triangles > 60000 || out.cout.loin.triangles > 15000 || out.cout.pire.appels > 80) fail('coût : trop de triangles ou d’appels dans les caisses : ' + JSON.stringify(out.cout));
  }
  // devant l'objet, côté client (rangée nord et supérette : vers +z ; la mode : vers -z), le regard dessus à chaque image
  const SIDE = { sport: 1, pharma: 1, superette: 1, mode: -1, securite: 1 };
  const look = (s, crouch) => {
    const zs = s.z + SIDE[SHOP.tills[s.ti].s] * 0.95;
    PL.crouchToggle = !!crouch;
    hold = () => {
      E.pos.set(s.x, s.y0, zs); E.vel.set(0, 0, 0); E.health = Math.max(E.health, 100);
      const ey = E.pos.y + (E.eyeH || 1.62), dx = s.x - E.pos.x, dy = s.y + 0.06 - ey, dz = s.z - E.pos.z, d = Math.hypot(dx, dy, dz);
      PL.yaw = E.yaw = Math.atan2(-dx, -dz); PL.pitch = Math.asin(dy / d);
    };
    run(crouch ? 0.6 : 0.3);
  };
  const act = () => { const a = survActionAt(E); return a ? a.k + ' / ' + a.label : null; };
  const wep = () => A.slots[A.cur].def.id;
  // une vague vide : les morts rangés, finie par le directeur (ou à la main), puis la préparation sans fin
  const wave = () => { survWaveStart(); SV.toSpawn = 0; clearZ(); run(0.2); clearZ(); if (SV.phase === 'wave') survWaveClear(); SV.t = 1e9; run(0.1); };
  if (!slot('rem870') || !slot('svd') || !slot('cctv')) { fail('objets introuvables'); return out; }
  // ---------- ACHAT ----------
  SVSTAT.points = 20000;
  const R870 = slot('rem870');
  look(R870, false);
  const a1 = survActionAt(E);
  out.achat = { action: a1 ? a1.k + ' / ' + a1.label : null, arme0: wep() };
  if (!a1 || a1.k !== 'shopBuy' || a1.op !== R870) fail('devant le Remington 870, pas d’action d’achat : ' + out.achat.action);
  if (out.achat.arme0 === 'rem870') fail('témoin : le joueur tient déjà un Remington 870');
  const p0 = SVSTAT.points, d0 = DROP.list.length;
  survUse(); run(0.7);
  out.achat.a07 = { paye: p0 - SVSTAT.points, arme: wep(), stock: R870.n };
  run(0.2);
  out.achat.a09 = { paye: p0 - SVSTAT.points, arme: wep(), stock: R870.n, armesAuSol: DROP.list.length - d0 };
  if (out.achat.a07.paye !== 0 || out.achat.a07.arme === 'rem870' || out.achat.a07.stock !== 2) fail('achat : payé ou changé avant 0,8 s : ' + JSON.stringify(out.achat.a07));
  if (out.achat.a09.paye !== 1500) fail('achat : ' + out.achat.a09.paye + ' points payés au lieu de 1500');
  if (out.achat.a09.arme !== 'rem870') fail('achat : le Remington 870 n’est pas en main après 0,8 s (' + out.achat.a09.arme + ')');
  if (out.achat.a09.stock !== 1) fail('achat : stock ' + out.achat.a09.stock + ' au lieu de 1');
  if (out.achat.a09.armesAuSol !== 1) fail('achat : l’arme tenue n’est pas posée au sol (' + out.achat.a09.armesAuSol + ')');
  // ---------- ÉPUISÉ ----------
  run(0.6);
  const p1 = SVSTAT.points; survUse(); run(1.0);
  out.epuise = { second: p1 - SVSTAT.points, stock: R870.n, surLeComptoir: R870.mesh.visible, action: act() };
  const p2 = SVSTAT.points; msgs.length = 0; survUse(); run(1.0); shopReq('buy', R870.i); run(0.1);
  out.epuise.troisieme = { paye: p2 - SVSTAT.points, stock: R870.n, message: msgs.filter((m) => m.includes('Épuisé')).length };
  if (out.epuise.second !== 1500 || out.epuise.stock !== 0) fail('épuisé : le second achat ' + JSON.stringify(out.epuise));
  if (out.epuise.surLeComptoir) fail('épuisé : le Remington 870 est encore sur le comptoir');
  if (!out.epuise.action || !out.epuise.action.startsWith('shopNone') || !out.epuise.action.includes('Épuisé')) fail('épuisé : l’action ne dit pas Épuisé : ' + out.epuise.action);
  if (out.epuise.troisieme.paye !== 0 || out.epuise.troisieme.stock !== 0) fail('épuisé : le troisième achat passe : ' + JSON.stringify(out.epuise.troisieme));
  if (!out.epuise.troisieme.message) fail('épuisé : la demande refusée ne dit pas Épuisé');
  wave(); wave();
  out.epuise.apres2 = { vague: SV.wave, stock: R870.n, action: act() };
  wave();
  out.epuise.apres3 = { vague: SV.wave, stock: R870.n, surLeComptoir: R870.mesh.visible, action: act() };
  if (out.epuise.apres2.stock !== 0 || !String(out.epuise.apres2.action).includes('Épuisé')) fail('épuisé : réassort avant 3 vagues : ' + JSON.stringify(out.epuise.apres2));
  if (out.epuise.apres3.stock !== 2 || !out.epuise.apres3.surLeComptoir || !String(out.epuise.apres3.action).startsWith('shopBuy')) fail('épuisé : pas de réassort après 3 vagues : ' + JSON.stringify(out.epuise.apres3));
  // ---------- VOL ----------
  const SVD = slot('svd'), Tsp = SHOP.tills[SVD.ti];
  look(SVD, true);
  out.vol = { action: act(), accroupi: !!E.crouch };
  const pv = SVSTAT.points, x0 = SHOP.extra;
  survUse(); run(2.3);
  out.vol.a23 = { stock: SVD.n, alarmes: SHOP.alarms.length, paye: pv - SVSTAT.points };
  run(0.3);
  const L = LURE.list.find((q) => q.k === 'eas'), Al = SHOP.alarms.find((q) => q.ti === SVD.ti);
  out.vol.a26 = { stock: SVD.n, paye: pv - SVSTAT.points, arme: wep(), leurre: L ? { duree: +(L.until - L.t0).toFixed(2), portee: L.r, x: L.x, z: L.z } : null, alarme: Al ? +(Al.until - Al.t0).toFixed(2) : null, mortsDePlus: SHOP.extra - x0 };
  let on = 0, off = 0; const h0 = hold; hold = () => { h0(); if (Tsp.blink && Tsp.blink.visible) on++; else off++; }; run(2); hold = h0;
  out.vol.feux = { allumes: on, eteints: off };
  run(10);
  out.vol.fin = { alarmes: SHOP.alarms.length, feux: !!(Tsp.blink && Tsp.blink.visible), leurre: LURE.list.some((q) => q.k === 'eas') };
  if (!out.vol.action || !out.vol.action.startsWith('shopSteal') || !out.vol.accroupi) fail('accroupi devant le Dragunov, pas d’action de vol : ' + out.vol.action);
  if (out.vol.a23.stock !== 2 || out.vol.a23.alarmes) fail('vol : pris avant 2,5 s : ' + JSON.stringify(out.vol.a23));
  if (out.vol.a26.stock !== 1 || out.vol.a26.paye !== 0) fail('vol : ' + JSON.stringify(out.vol.a26));
  if (out.vol.a26.arme !== 'svd') fail('vol : le Dragunov n’est pas en main (' + out.vol.a26.arme + ')');
  if (!out.vol.a26.leurre || Math.abs(out.vol.a26.leurre.duree - 12) > 0.05) fail('vol : pas de leurre de 12 s : ' + JSON.stringify(out.vol.a26.leurre));
  if (out.vol.a26.alarme === null || Math.abs(out.vol.a26.alarme - 12) > 0.05) fail('vol : l’alarme ne dure pas 12 s : ' + out.vol.a26.alarme);
  if (out.vol.a26.mortsDePlus !== 3) fail('vol pendant la préparation : ' + out.vol.a26.mortsDePlus + ' morts de plus au lieu de 3');
  if (!(on > 10 && off > 10)) fail('vol : les feux des portiques ne clignotent pas : ' + JSON.stringify(out.vol.feux));
  if (out.vol.fin.alarmes || out.vol.fin.feux || out.vol.fin.leurre) fail('vol : l’alarme dure plus de 12 s : ' + JSON.stringify(out.vol.fin));
  survWaveStart();
  out.vol.vague = { morts: SV.toSpawn, sansVol: SV.comp.n + SV.comp.brutes, resteAuCompte: SHOP.extra };
  SV.toSpawn = 0; clearZ(); run(0.2); clearZ(); if (SV.phase === 'wave') survWaveClear(); SV.t = 1e9; run(0.1);
  if (out.vol.vague.morts - out.vol.vague.sansVol !== 3 || out.vol.vague.resteAuCompte !== 0) fail('vol : la vague suivante n’a pas 3 morts de plus : ' + JSON.stringify(out.vol.vague));
  survWaveStart();
  out.vol.vagueApres = { morts: SV.toSpawn, sansVol: SV.comp.n + SV.comp.brutes };
  SV.toSpawn = 0; clearZ(); run(0.2); clearZ(); if (SV.phase === 'wave') survWaveClear(); SV.t = 1e9; run(0.1);
  if (out.vol.vagueApres.morts !== out.vol.vagueApres.sansVol) fail('vol : les morts de plus restent pour la vague d’après : ' + JSON.stringify(out.vol.vagueApres));
  // ---------- VIDÉOSURVEILLANCE ----------
  const CC = slot('cctv');
  look(CC, true);
  out.cctv = { action: act() };
  const pc = SVSTAT.points; msgs.length = 0;
  survUse(); run(0.3); shopReq('steal', CC.i); run(0.3);
  out.cctv.vol = { stock: CC.n, paye: pc - SVSTAT.points, alarmes: SHOP.alarms.length, leurre: LURE.list.some((q) => q.k === 'eas'), message: msgs.filter((m) => m.includes('ne se vole pas')).length };
  if (!out.cctv.action || !out.cctv.action.startsWith('shopNone') || !out.cctv.action.includes('ne se vole pas')) fail('vidéosurveillance : accroupi, l’action ne dit pas qu’elle ne se vole pas : ' + out.cctv.action);
  if (out.cctv.vol.stock !== 2 || out.cctv.vol.paye || out.cctv.vol.alarmes || out.cctv.vol.leurre) fail('vidéosurveillance volée : ' + JSON.stringify(out.cctv.vol));
  if (!out.cctv.vol.message) fail('vidéosurveillance : la demande de vol refusée ne le dit pas');
  look(CC, false);
  out.cctv.debout = act();
  survUse(); run(1.0);
  out.cctv.achat = { paye: pc - SVSTAT.points, stock: CC.n, carte: shopReveal() };
  if (out.cctv.achat.paye !== 400 || out.cctv.achat.stock !== 1 || !out.cctv.achat.carte) fail('vidéosurveillance achetée : ' + JSON.stringify(out.cctv.achat));
  // ---------- BOISSON, VESTE, ADRÉNALINE ----------
  out.effets = {};
  const zb = zombieSpawn('shambler', 30, 30, 0);
  const bite = () => { E.health = 100; const h = E.health; applyDamage(E, 20, zb, 'Zombie', false, new V3(0, 0, 1), zb.pos.clone()); const d = h - E.health; E.health = 100; return Math.round(d * 10) / 10; };
  out.effets.morsureSansVeste = bite();
  look(slot('drink'), false); survUse(); run(1.0);
  out.effets.boisson = { vitesse: E.svFast, actions: shopActK() };
  look(slot('jacket'), false); survUse(); run(1.0);
  out.effets.morsureAvecVeste = bite();
  look(slot('adren'), false); const s0 = SURV_DOWN.self; survUse(); run(1.0);
  out.effets.releves = SURV_DOWN.self - s0;
  if (zb) zombieStow(zb);
  if (out.effets.boisson.vitesse !== 1.15 || out.effets.boisson.actions !== 0.8) fail('boisson : ' + JSON.stringify(out.effets.boisson));
  if (!(out.effets.morsureSansVeste > 0) || Math.abs(out.effets.morsureAvecVeste - out.effets.morsureSansVeste * 0.75) > 0.2) fail('veste : morsure de ' + out.effets.morsureAvecVeste + ' au lieu de 0,75 x ' + out.effets.morsureSansVeste);
  if (out.effets.releves !== 1) fail('adrénaline : ' + out.effets.releves + ' relève seule de plus');
  // ---------- DÉJÀ À SOI ----------
  // la veste portée, la boisson de cette vague : l'action le dit, rien n'est vendu
  for (const k of ['jacket', 'drink']) {
    const s = slot(k); look(s, false);
    const p0 = SVSTAT.points, n0 = s.n, R = { action: act() };
    survUse(); run(1.0);
    Object.assign(R, { paye: p0 - SVSTAT.points, stock: s.n - n0 });
    out.effets[k + 'Encore'] = R;
    if (!String(R.action).startsWith('shopNone') || !String(R.action).includes('déjà')) fail(k + ' déjà à soi : l’action ne le dit pas : ' + R.action);
    if (R.paye || R.stock) fail(k + ' déjà à soi : vendu encore : ' + JSON.stringify(R));
  }
  // ---------- DANS LA BOUTIQUE SEULEMENT ----------
  // sur le mail devant la supérette (son rideau levé), la boisson du comptoir à moins de 2 m : rien à acheter de là, et une demande est refusée
  const DK = slot('drink');
  hold = () => {
    E.pos.set(DK.x - 0.4, DK.y0, GL.sf - 0.6); E.vel.set(0, 0, 0); E.health = Math.max(E.health, 100);
    const ey = E.pos.y + (E.eyeH || 1.62), dx = DK.x - E.pos.x, dy = DK.y + 0.06 - ey, dz = DK.z - E.pos.z, d = Math.hypot(dx, dy, dz);
    PL.yaw = E.yaw = Math.atan2(-dx, -dz); PL.pitch = Math.asin(dy / d);
  };
  PL.crouchToggle = false; run(0.4);
  const pd = SVSTAT.points, nd = DK.n;
  out.dehors = { distance: +Math.hypot(DK.x - E.pos.x, DK.z - E.pos.z).toFixed(2), action: act(), demande: shopDo(E, 'buy', DK.i, 0) };
  run(0.1);
  Object.assign(out.dehors, { paye: pd - SVSTAT.points, stock: DK.n - nd });
  if (!(out.dehors.distance < BARR.reach + 0.6)) fail('témoin : devant la supérette, la boisson est hors de portée (' + out.dehors.distance + ' m)');
  if (String(out.dehors.action).startsWith('shop')) fail('devant la supérette, sur le mail : ' + out.dehors.action);
  if (out.dehors.demande || out.dehors.paye || out.dehors.stock) fail('achat depuis le mail : ' + JSON.stringify(out.dehors));
  // l'annonce de la boutique de la carte, une fois, au début de la partie
  out.annonce = all.filter((m) => m === 'Les caisses des boutiques vendent armes et matériel').length;
  if (out.annonce !== 1) fail('l’annonce des caisses des boutiques : ' + out.annonce + ' fois');
  out.points = SVSTAT.points;
  hudMsg = hm; PL.crouchToggle = false; hold = null;
  return out;
};

// Holloway : la radio de la cuisine, les livraisons
const ferme = () => {
  const out = { fails: [] }, fail = (m) => out.fails.push(m);
  LOCK.fallback = true; startMatch({});
  const E = PL.ent;
  let hold = null;
  const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (hold) hold(); if (f && f(i) === false) break; matchTick(1 / 30, false); } };
  const clearZ = () => { for (const z of ZOMBIES) zombieStow(z); };
  SV.t = 1e9; run(0.3); clearZ();
  const msgs = [], all = [], hm = hudMsg; hudMsg = function (s, ...a) { msgs.push(String(s)); all.push(String(s)); return hm(s, ...a); };
  // l'heure de chaque commande (pour le délai de la livraison)
  const sca = shopCrateAdd; shopCrateAdd = function (...a) { const c = sca.apply(this, a); c.t0 = MATCH.time; return c; };
  const R = SHOP.radio;
  out.depart = { mode: MATCH.mode, survie: SV.on, radio: !!R, offres: SHOP.offers.slice(), commandes: SHOP.orders };
  if (!SV.on) fail('la partie ne démarre pas en survie');
  if (!R) { fail('pas de radio à la ferme'); return out; }
  if (SHOP.offers.length !== 3 || new Set(SHOP.offers).size !== 3 || SHOP.offers.some((k) => !SHOP_IT[k])) fail('la radio n’offre pas trois objets différents : ' + JSON.stringify(SHOP.offers));
  // ---------- COÛT ----------
  // triangles et appels de rendu de la radio (son étagère, ses fiches) et d'une livraison (la caisse, sa fusée, son parachute)
  const tris = (o) => { let t = 0, d = 0; o.traverse((m) => { if (!m.isMesh) return; const g = m.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3; d++; }); return { triangles: Math.round(t), appels: d }; };
  out.cout = { radio: tris(R.mesh) };
  // (des offres connues pour la suite : le kit de clôture, la veste, la palette)
  SHOP.offers.splice(0, 3, 'fence', 'jacket', 'pallet'); shopCardsLook();
  const look = (c) => {
    hold = () => {
      E.pos.set(4.75, 0, 1.45); E.vel.set(0, 0, 0); E.health = Math.max(E.health, 100);
      const ey = E.pos.y + (E.eyeH || 1.62), dx = c.x - E.pos.x, dy = c.y - ey, dz = c.z - E.pos.z, d = Math.hypot(dx, dy, dz);
      PL.yaw = E.yaw = Math.atan2(-dx, -dz); PL.pitch = Math.asin(dy / d);
    };
    run(0.3);
  };
  const act = () => { const a = survActionAt(E); return a ? a.k + ' / ' + a.label : null; };
  SVSTAT.points = 20000; PL.crouchToggle = false;
  // ---------- DEHORS ----------
  // dehors, contre le mur est de la cuisine (la radio à 1 m, de l'autre côté du mur), le regard sur une offre : ni action ni liste des
  // offres, et une commande demandée est refusée
  {
    const c = R.cards[0];
    hold = () => {
      E.pos.set(R.box[1] + 0.85, 0, R.z); E.vel.set(0, 0, 0); E.health = Math.max(E.health, 100);
      const ey = E.pos.y + (E.eyeH || 1.62), dx = c.x - E.pos.x, dy = c.y - ey, dz = c.z - E.pos.z, d = Math.hypot(dx, dy, dz);
      PL.yaw = E.yaw = Math.atan2(-dx, -dz); PL.pitch = Math.asin(dy / d);
    };
    run(0.4);
    out.dehors = { distance: +Math.hypot(R.x - E.pos.x, R.z - E.pos.z).toFixed(2), action: act(), liste: !!SHOP.hudH, demande: shopDo(E, 'order', 0, 0), commandes: SHOP.orders, livraisons: SHOP.crates.length, paye: 20000 - SVSTAT.points };
    if (String(out.dehors.action).startsWith('shop') || out.dehors.liste) fail('dehors, à travers le mur de la cuisine, la radio répond : ' + JSON.stringify(out.dehors));
    if (out.dehors.demande || out.dehors.commandes || out.dehors.livraisons || out.dehors.paye) fail('dehors, une commande à la radio passe : ' + JSON.stringify(out.dehors));
  }
  // ---------- RADIO ----------
  look(R.cards[0]);
  out.radio = { action: act() };
  if (!out.radio.action || !out.radio.action.startsWith('shopRadio')) fail('devant la radio, pas d’action de commande : ' + out.radio.action);
  const paid = [];
  const order = () => { const p = SVSTAT.points; survUse(); run(0.8); paid.push(p - SVSTAT.points); };
  order(); look(R.cards[0]); out.radio.secondeAction = act(); order();
  out.radio.prix = paid.slice(); out.radio.commandes = SHOP.orders;
  if (paid[0] !== 500 || paid[1] !== 625) fail('radio : commandes à ' + paid.join(' puis ') + ' points au lieu de 500 puis 625 (1,25 fois)');
  if (SHOP.crates.length !== 2) fail('radio : ' + SHOP.crates.length + ' livraisons en route au lieu de 2');
  look(R.cards[1]);
  out.radio.troisieme = { action: act() };
  const p3 = SVSTAT.points; msgs.length = 0; survUse(); run(0.8); shopReq('order', 1); run(0.2);
  Object.assign(out.radio.troisieme, { paye: p3 - SVSTAT.points, livraisons: SHOP.crates.length, commandes: SHOP.orders, message: msgs.filter((m) => m.startsWith('Deux commandes')).length });
  if (!out.radio.troisieme.action || !out.radio.troisieme.action.startsWith('shopNone') || !out.radio.troisieme.action.includes('Deux commandes')) fail('radio : l’action ne dit pas que la troisième commande est refusée : ' + out.radio.troisieme.action);
  if (out.radio.troisieme.paye || out.radio.troisieme.livraisons !== 2 || out.radio.troisieme.commandes !== 2) fail('radio : la troisième commande passe : ' + JSON.stringify(out.radio.troisieme));
  if (!out.radio.troisieme.message) fail('radio : la troisième commande refusée ne le dit pas');
  // ---------- LIVRAISON ----------
  const C = SHOP.crates.slice(), S = CURMAP.def.zspawns, minSp = (x, z) => Math.min(...S.map((s) => Math.hypot(x - s[0], z - s[1])));
  if (C[0] && C[0].mesh) out.cout.livraison = tris(C[0].mesh);
  if (out.cout.radio.triangles > 8000 || (out.cout.livraison && out.cout.livraison.triangles > 8000)) fail('coût : trop de triangles : ' + JSON.stringify(out.cout));
  const inZone = (x, z) => z > -4 && z < 30 && ((x > 15.9 && x < 31) || (x > -30.7 && x < -15.9));
  const land = {};
  run(32, () => { for (const c of C) if (c.landed && land[c.id] === undefined) land[c.id] = { apres: +(MATCH.time - c.t0).toFixed(2), bruit: soundEvents.some((s) => s.loud && Math.hypot(s.pos.x - c.x, s.pos.z - c.z) < 0.5) }; });
  out.livraison = C.map((c) => ({ k: c.k, x: +c.x.toFixed(1), z: +c.z.toFixed(1), apparition: +minSp(c.x, c.z).toFixed(1), zone: inZone(c.x, c.z) ? (c.x > 0 ? 'chaumes' : 'maïs') : 'hors', tombee: land[c.id] || null }));
  for (const L of out.livraison) {
    if (!L.tombee) fail('livraison : la caisse ne tombe pas en 32 s : ' + JSON.stringify(L));
    else if (L.tombee.apres < 20 || L.tombee.apres > 30.1) fail('livraison : tombée ' + L.tombee.apres + ' s après la commande');
    else if (!L.tombee.bruit) fail('livraison : pas de grand bruit à la chute');
    if (L.apparition < 8) fail('livraison à ' + L.apparition + ' m d’une apparition des morts');
    if (L.zone === 'hors') fail('livraison hors des chaumes et du maïs : ' + JSON.stringify(L));
  }
  // la première ouverte : le kit de clôture (4 planches, les clous)
  const c1 = C[0], c2 = C[1];
  hold = () => { E.pos.set(c1.x + 0.9, c1.y, c1.z); E.vel.set(0, 0, 0); PL.yaw = E.yaw = Math.atan2(0.9, 0); PL.pitch = -0.5; E.health = Math.max(E.health, 100); };
  run(0.3);
  out.ouverture = { action: act() };
  const pl0 = SURV_RES.planks; SURV_RES.nails = false;
  survUse(); run(1.3);
  Object.assign(out.ouverture, { planches: SURV_RES.planks - pl0, clous: SURV_RES.nails, restantes: SHOP.crates.length, maillage: !!c1.mesh });
  if (!out.ouverture.action || !out.ouverture.action.startsWith('shopCrate')) fail('à côté de la caisse tombée, pas d’action pour l’ouvrir : ' + out.ouverture.action);
  if (out.ouverture.planches !== 4 || !out.ouverture.clous || out.ouverture.restantes !== 1 || out.ouverture.maillage) fail('caisse ouverte : ' + JSON.stringify(out.ouverture));
  // l'autre, pas ouverte : là après une vague, partie après la deuxième ; trois nouvelles offres à chaque préparation
  hold = () => { E.pos.set(4.75, 0, 1.45); E.vel.set(0, 0, 0); E.health = Math.max(E.health, 100); };
  const wave = () => { survWaveStart(); SV.toSpawn = 0; clearZ(); run(0.2); clearZ(); if (SV.phase === 'wave') survWaveClear(); SV.t = 1e9; run(0.1); };
  wave();
  out.expiration = { apres1: { la: SHOP.crates.includes(c2), offres: SHOP.offers.length, differentes: new Set(SHOP.offers).size, commandes: SHOP.orders } };
  wave();
  out.expiration.apres2 = { la: SHOP.crates.includes(c2), maillage: !!c2.mesh };
  if (!out.expiration.apres1.la) fail('la caisse pas ouverte disparaît après une seule vague');
  if (out.expiration.apres2.la || out.expiration.apres2.maillage) fail('la caisse pas ouverte est encore là après deux vagues');
  if (out.expiration.apres1.offres !== 3 || out.expiration.apres1.differentes !== 3 || out.expiration.apres1.commandes !== 0) fail('préparation suivante : ' + JSON.stringify(out.expiration.apres1));
  // ---------- PLACES ----------
  const spots = []; for (let i = 0; i < 20; i++) { const P = survDropSpot(SHOP_RADIO_Z, null); if (P) spots.push(P); }
  // (une caisse de la radio pas ouverte sur les chaumes, où tombent aussi les largages : aucun ne tombe à moins de 3 m d'elle)
  const dc = SURV.caches.find((q) => q.kind === 'drop'), drops = [], sp = spots.find((p) => p.x > 0), cx = sp ? shopCrateAdd(++SHOP.crateId, 'fence', sp.x, sp.y, sp.z, 0, SV.wave + 2) : null;
  for (let i = 0; i < 20; i++) { SV.drop = null; survAirdrop(); if (SV.drop) drops.push(SV.drop.slice()); if (dc) survDropEnd(dc); }
  if (cx) shopCrateEnd(cx);
  out.places = { livraisons: spots.length, plusPres: spots.length ? +Math.min(...spots.map((p) => minSp(p.x, p.z))).toFixed(1) : null, horsZone: spots.filter((p) => !inZone(p.x, p.z)).length, largages: drops.length, largagePlusPres: drops.length ? +Math.min(...drops.map((d) => minSp(d[0], d[1]))).toFixed(1) : null, largageCaisse: cx && drops.length ? +Math.min(...drops.map((d) => Math.hypot(d[0] - cx.x, d[1] - cx.z))).toFixed(1) : null };
  if (!cx) fail('places : aucune place de livraison sur les chaumes pour la caisse témoin');
  if (out.places.largageCaisse !== null && out.places.largageCaisse < 3) fail('largage à ' + out.places.largageCaisse + ' m d’une caisse de la radio pas ouverte');
  if (out.places.livraisons < 18) fail('places de livraison : ' + out.places.livraisons + ' trouvées sur 20');
  if (out.places.plusPres !== null && out.places.plusPres < 8) fail('place de livraison à ' + out.places.plusPres + ' m d’une apparition des morts');
  if (out.places.horsZone) fail(out.places.horsZone + ' places de livraison hors des chaumes et du maïs');
  if (out.places.largages < 16) fail('largages : ' + out.places.largages + ' sur 20');
  if (out.places.largagePlusPres !== null && out.places.largagePlusPres < 8) fail('largage à ' + out.places.largagePlusPres + ' m d’une apparition des morts');
  // l'annonce de la radio, une fois, au début de la partie
  out.annonce = all.filter((m) => m === 'La radio de la cuisine livre du matériel en parachute').length;
  if (out.annonce !== 1) fail('l’annonce de la radio : ' + out.annonce + ' fois');
  hudMsg = hm; shopCrateAdd = sca; hold = null;
  return out;
};

// images : chaque caisse d'Halcyon vue du côté client, les portiques de la chasse pendant l'alarme, la radio de Holloway, une livraison qui
// descend puis au sol (la caméra placée d'après les objets : arg, la boutique et le côté client)
const tillShot = ([id, sd]) => {
  for (const s of SHOP.slots) { s.n = 2; shopSlotLook(s); }
  const T = SHOP.tills.find((q) => q.s === id), s = T.slots[Math.floor(T.slots.length / 2)];
  camera.position.set(s.x + 0.7, s.y0 + 1.65, s.z + sd * 1.9); camera.lookAt(s.x, s.y + 0.05, s.z);
};
const shots = {
  galerie: [
    ['boutiques-chasse.png', tillShot, ['sport', 1]],
    ['boutiques-pharmacie.png', tillShot, ['pharma', 1]],
    ['boutiques-superette.png', tillShot, ['superette', 1]],
    ['boutiques-mode.png', tillShot, ['mode', -1]],
    ['boutiques-securite.png', tillShot, ['securite', 1]],
    ['boutiques-portiques.png', () => {
      const T = SHOP.tills.find((q) => q.s === 'sport'), out = Math.sign(T.lure.z - T.pos.z);
      shopAlarmStart(T.i, 12, false); if (T.blink) T.blink.visible = true;
      camera.position.set(T.pos.x + 2.5, T.y0 + 1.7, T.lure.z + out * 2.5); camera.lookAt(T.pos.x, T.y0 + 1.1, T.pos.z);
    }, null],
  ],
  ferme: [
    ['boutiques-radio.png', () => { const R = SHOP.radio; SHOP.offers.splice(0, 3, 'rem870', 'adren', 'pallet'); shopCardsLook(); camera.position.set(R.x - 1.5, 1.6, R.z - 0.6); camera.lookAt(R.x, 1.45, R.z); }, null],
    ['boutiques-parachute.png', () => {
      const P = survDropSpot(SHOP_RADIO_Z, null) || { x: 21, y: 0, z: 8 }, c = shopCrateAdd(90, 'fence', P.x, P.y, P.z, 0.7, 9);
      camera.position.set(P.x - 6, P.y + 2.2, P.z - 3.5); camera.lookAt(P.x, P.y + 3, P.z); void c;
    }, null],
    ['boutiques-livraison.png', () => {
      const c = SHOP.crates.find((q) => q.id === 90); c.landed = true; shopCrateLook(c); for (let i = 0; i < 40; i++) { c.fxT = 0; shopTick(0.05); }
      camera.position.set(c.x - 3.2, c.y + 1.7, c.z - 2.2); camera.lookAt(c.x, c.y + 0.4, c.z);
    }, null],
  ],
};

(async () => {
  const fails = [], runs = [];
  if (!ONLY || ONLY === 'galerie') runs.push(['galerie', galerie]);
  if (!ONLY || ONLY === 'ferme') runs.push(['ferme', ferme]);
  for (const [name, fn] of runs) {
    const t = Date.now();
    const { browser, page, logs } = await openGame({ w: OUT ? 960 : 480, h: OUT ? 540 : 270, noHdri: true, settings: { quality: 'low', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr', bots: 4, map: name, mode: 'zombie' }, page: process.env.PAGE });
    let R;
    try { R = await page.evaluate(fn); } catch (e) { R = { fails: ['exception : ' + String(e && e.stack || e).slice(0, 500)] }; }
    const errs = logs.filter((l) => l.includes('pageerror'));
    if (errs.length) R.fails.push('erreurs dans la page : ' + errs.slice(0, 5).join(' | '));
    for (const f of R.fails) fails.push(name + ' : ' + f);
    console.log('--- ' + name + ' (' + Math.round((Date.now() - t) / 1000) + ' s)\n' + JSON.stringify(Object.assign({}, R, { fails: undefined }), null, 1));
    if (OUT) {
      await page.evaluate(() => { document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.display = 'none'; }); MATCH.state = 'capture'; VM.root.visible = false; for (const z of ZOMBIES) zombieStow(z); camera.fov = 62; camera.updateProjectionMatrix(); });
      for (const [file, f, arg] of shots[name]) {
        await page.evaluate(f, arg);
        await page.evaluate(() => { const U = FinalShader.uniforms; U.uDamage.value = 0; U.uHurt.value = 0; U.uDesat.value = 0; Settings.survNoir = false; for (const L of csm.lights) L.shadow.needsUpdate = true; });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(OUT, file), timeout: 240000 });
      }
    }
    await browser.close();
  }
  if (fails.length) { console.log('ECHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS : boutiques de la survie, rien à signaler');
})();
