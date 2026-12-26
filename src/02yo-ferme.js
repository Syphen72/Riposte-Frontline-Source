/* ==========================================================================
   CARTE « HOLLOWAY » (Breachline, survie : MODES.zombie, 09ia-survie.js) : une ferme isolée, la nuit.
   Au centre, la maison de pierre à étage (salle et cuisine au rez-de-chaussée, deux chambres à l'étage, un escalier contre le mur nord de la
   salle, des combles pleins sous le toit de tuiles : on ne s'y tient pas) ; une véranda couverte au sud. Au nord-ouest, la grange rouge, ouverte
   jusqu'au toit, avec son fenil (on y monte par un escalier raide) ; au nord-est, l'appentis à outils. Autour : la cour gravillonnée, le puits,
   le 4x4, des clôtures basses, les champs à l'est et à l'ouest, le chemin de terre qui part au sud, et la lisière des bois tout autour, d'où
   viennent les morts.
   Ce que l'on peut tenir : la maison (six ouvertures du rez-de-chaussée à barricader, deux portes et quatre fenêtres : survOpening, 08m-barricades.js),
   la grange (son grand portail et sa porte de côté), l'appentis. Rien n'est praticable au-dessus des toits : tuiles et combles sont pleins
   (Maker.capEnd), le grappin est retiré de la survie, et les morts n'ont aucun chemin vers un toit (règles du propriétaire, novembre 2026).
   Aucun refuge hors de portée des morts : l'étage et le fenil se rejoignent par leurs escaliers (le réseau des bots les suit), la fenêtre
   de l'étage qui donne sur le toit de la véranda a des barreaux, le dessous des escaliers est plein (tools/dev/visual/survie-nav.js).
   Lumière : une nuit de lune, brume basse ; lampes de grange à col de cygne, lampe de cour, suspensions de la maison, baladeuses de la grange,
   toutes cuites et suivies par le courant (survLights : 30 % sans le groupe électrogène).
   6.4.0 (retour du propriétaire : la carte n'avait pas la tenue des autres) : bois en plusieurs rangs avec sous-bois, arbres morts, souches et
   troncs couchés, plus aucun arbre dans la grange ni sur le chemin ; maïs sec sur pied à l'ouest (on n'y voit rien, les morts en sortent),
   champ moissonné à l'est (chaumes, sillons, balles rondes : des abris) ; silo, éolienne et abreuvoir, tracteur, poulailler, poteaux et fils
   électriques le long du chemin, barrière ouverte et boîte aux lettres ; charpente et lumière de la grange, garde-corps du fenil, pignons vus du
   dedans ; maison : plancher et carrelage, fenêtres encadrées et volets, véranda en appentis, cuisine, chambres meublées, meubles tournés vers
   la pièce (survPropMesh) ; « HELP » peint sur le toit de la grange. Objets du nécessaire : 02yoa-ferme-kit.js.
   Matières et sol : le nécessaire de French Dream (lotissement, 02ym-pavillons-kit.js : pelouse, terre, gravillons, arbres, herbe), la pierre
   et les tuiles de Khamsin.
   ========================================================================== */
const FRM = { R: null, splat: null, smk: 0 };
const FRM_CHIM = [4.62, 9.45, -0.03]; // bouche du conduit de cheminée (la fumée de fermeUpdate en sort)
/* Maison : bornes, épaisseur des murs, hauteur du plancher de l'étage (SL), hauteur des murs de l'étage */
const FRM_H = { x0: -6, x1: 6, z0: -4.5, z1: 4.5, t: 0.4, SL: 3.25, H2: 2.6 };
/* Ce qui doit rester dégagé de bois et de sous-bois : bâtiments (agrandis de 4 m), silo, éolienne, chemin, et la place des morts qui sortent
   de la lisière (2,5 m autour de chaque point d'apparition) */
const FRM_SILO = [-10.5, -19.5], FRM_PUMP = [24, -9];
const FRM_IN = (x, z) => (x / 31) ** 2 + (z / 33.4) ** 2; // 1 sur le premier rang d'arbres de la lisière, moins dedans
/* Étendue d'un rang de champ (le long de z, en x) qui s'arrête à k de la lisière (FRM_IN < k), bornée à [a, b] ; null s'il n'en reste rien */
const frmRow = (x, a, b, k) => { const q = k - (x / 31) ** 2; if (q <= 0) return null; const h = 33.4 * Math.sqrt(q), z0 = Math.max(a, -h), z1 = Math.min(b, h); return z1 - z0 > 1 ? [z0, z1] : null; };
/* Le maïs (fermeFields) : rangs nord-sud depuis x0, tous les dx, avant x1, chacun borné à [z0, z1] et à k de la lisière (frmRow) ; rien n'est
   planté sur la coulée piétinée (z 8,6 à 11,2) ni dans les deux clairières (frmTrampled, en x du rang) */
const FRM_CORN = { x0: -30.55, dx: 0.9, x1: -16, z0: -3.8, z1: 29.8, k: 0.8 };
const frmTrampled = (x, z) => (z > 8.6 && z < 11.2) || hyp(x + 26, z - 22) < 2.6 || hyp(x + 19.5, z + 0.5) < 2.2;
/* Vrai si (x, z) est dans le maïs debout : à moins d'un demi-rang du rang le plus proche, dans son étendue, hors de la coulée et des clairières.
   La vue à travers (cornBlocks), le bruit de la course et le froissement des morts (09ib-survie-mais.js), les morts qui en sortent */
FRM.inCorn = (x, z) => {
  const C = FRM_CORN, i = Math.round((x - C.x0) / C.dx), xr = C.x0 + i * C.dx;
  if (i < 0 || xr >= C.x1 || Math.abs(x - xr) > C.dx / 2) return false;
  const rz = frmRow(xr, C.z0, C.z1, C.k);
  return !!rz && z > rz[0] && z < rz[1] && !frmTrampled(xr, z);
};
/* (6.4.0) Les croix nues des champs, à côté de l'épouvantail : une dans la clairière du maïs, une au bord de la coulée, deux sur les chaumes,
   tournées vers la maison ([x, z, cap]). La carte Épouvantails y attache des morts endormis (09ib-survie-cartes.js, 07gb-dormeurs.js) */
FRM.scare = [[-19.2, -0.3], [-25.2, 8.9], [22.2, 6.7], [20.7, 15.7]].map(([x, z]) => [x, z, Math.atan2(x, z)]);
function fermeClear(x, z, pad = 0) {
  const D = MAP_DEFS.ferme;
  for (const [, a, b, c, d] of D.rooms) if (x > a - 4 - pad && x < b + 4 + pad && z > c - 4 - pad && z < d + 4 + pad) return false;
  if (hyp(x - FRM_SILO[0], z - FRM_SILO[1]) < 4.5 + pad || hyp(x - FRM_PUMP[0], z - FRM_PUMP[1]) < 3.5 + pad) return false;
  if (Math.abs(x) < 4.5 + pad && z > 14) return false; // le chemin et ses poteaux
  for (const [sx, sz] of D.zspawns) if (hyp(x - sx, z - sz) < 2.5 + pad) return false;
  return true;
}
function fermeLevel() {
  FRM.R = rngOf(6203);
  fermeHouse(); fermeBarn(); fermeShed(); fermeYard(); fermeFields(); fermeWoods(); fermeRoad(); fermeGround(); fermeTraces(); fermeLife();
  survAmmoSpots(MAP_DEFS.ferme.ammo); // caisses de munitions et place du largage (08n-ravitaillement.js)
  // la radio de la cuisine : des commandes livrées en parachute (09ib-survie-boutiques.js)
  shopRadio();
}

/* Habillage d'une fenêtre de façade (décor seul, rien dans l'ouverture : les planches et les tôles de survOpening y prennent place) : appui de
   pierre en saillie, linteau de bois, chambranle peint sur la façade, volets à persiennes ouverts à plat contre le mur. axis 'x' : mur le long de
   x en z = fixed ; 'z' : le long de z en x = fixed ; out : côté extérieur (+1 ou -1) ; sh : teinte des volets (null : sans volets) */
function fermeWindow(axis, fixed, t, a0, a1, b0, b1, out, sh) {
  const f = fixed + out * t / 2, B = (s0, s1, y0, y1, d0, d1, key, tint) => {
    const n0 = f + out * d0, n1 = f + out * d1;
    if (axis === 'x') box(key, s0, s1, y0, y1, Math.min(n0, n1), Math.max(n0, n1), { tint, collide: false });
    else box(key, Math.min(n0, n1), Math.max(n0, n1), y0, y1, s0, s1, { tint, collide: false });
  };
  B(a0 - 0.1, a1 + 0.1, b0 - 0.07, b0, -0.03, 0.07, 'stone', [0.78, 0.76, 0.7]); // appui
  B(a0 - 0.14, a1 + 0.14, b1, b1 + 0.16, -0.01, 0.035, 'wood', [0.42, 0.32, 0.24]); // linteau
  const fr = [0.86, 0.84, 0.78];
  B(a0 - 0.07, a0, b0, b1, 0, 0.02, 'paintwood', fr); B(a1, a1 + 0.07, b0, b1, 0, 0.02, 'paintwood', fr);
  if (!sh) return;
  const w = (a1 - a0) / 2;
  for (const [s0, s1] of [[a0 - 0.07 - w, a0 - 0.07], [a1 + 0.07, a1 + 0.07 + w]]) {
    B(s0, s1, b0, b0 + 0.06, 0.01, 0.05, 'paintwood', sh); B(s0, s1, b1 - 0.06, b1, 0.01, 0.05, 'paintwood', sh);
    B(s0, s0 + 0.05, b0, b1, 0.01, 0.05, 'paintwood', sh); B(s1 - 0.05, s1, b0, b1, 0.01, 0.05, 'paintwood', sh);
    for (let y = b0 + 0.1; y < b1 - 0.08; y += 0.075) B(s0 + 0.05, s1 - 0.05, y, y + 0.05, 0.015, 0.04, 'paintwood', [sh[0] * 0.85, sh[1] * 0.85, sh[2] * 0.85]);
  }
}

/* ---------- La maison ---------- */
function fermeHouse() {
  const { x0, x1, z0, z1, t, SL, H2 } = FRM_H, M = DECOR, stone = [0.86, 0.82, 0.76], wall = { tint: stone, m: 'concrete' };
  const top = SL + H2, zn = z0 + t / 2, zs = z1 - t / 2, xw = x0 + t / 2, xe = x1 - t / 2;
  // rez-de-chaussée : porte d'entrée et deux fenêtres au sud, porte de la cuisine et une fenêtre au nord, une fenêtre à l'est et à l'ouest
  const door = (a0, a1) => ({ a0, a1, b0: 0, b1: 2.25 }), win = (a0, a1) => ({ a0, a1, b0: 0.95, b1: 2.2 });
  // enduit à la chaux sur le parement intérieur (wallOpen ne pose qu'une matière sur les deux faces : la pierre se voyait dans les pièces) ;
  // inner : le côté de wallOpen qui regarde la pièce (sud et est : -1, nord et ouest : +1), y0 et h ceux du mur
  const lime = (inner, y0, h) => (M, L, lops, side) => {
    if (side !== inner) return;
    M.save().move(0, 0, 0.008).color([0.88, 0.84, 0.76]).world(1);
    wallPierced(M, 'plaster', L, y0, h, lops.map((q) => ({ ...q, depth: 0.008 })), { floorY: y0 });
    M.restore();
  }, In = (inner, y0, h, o) => Object.assign({}, o, { dress: lime(inner, y0, h) });
  // (portes de 1,2 m centrées sur un centre de case de 1 m : le réseau des bots les traverse, navigation.js)
  wallOpen('stone', 'x', zs, t, x0, x1, 0, SL, [win(-5.3, -4.3), door(-3.1, -1.9), win(2.4, 3.6)], In(-1, 0, SL, wall));
  wallOpen('stone', 'x', zn, t, x0, x1, 0, SL, [win(-1.2, 0.0), door(2.9, 4.1)], In(1, 0, SL, wall));
  wallOpen('stone', 'z', xe, t, z0 + t, z1 - t, 0, SL, [win(-0.6, 0.6)], In(-1, 0, SL, wall));
  wallOpen('stone', 'z', xw, t, z0 + t, z1 - t, 0, SL, [win(-1.6, -0.4)], In(1, 0, SL, wall));
  for (const [k, axis, fixed, a0, a1, b0, b1, out] of [
    ['porte', 'x', zs, -3.1, -1.9, 0, 2.25, 1], ['fenetre', 'x', zs, -5.3, -4.3, 0.95, 2.2, 1], ['fenetre', 'x', zs, 2.4, 3.6, 0.95, 2.2, 1],
    ['porte', 'x', zn, 2.9, 4.1, 0, 2.25, -1], ['fenetre', 'x', zn, -1.2, 0.0, 0.95, 2.2, -1],
    ['fenetre', 'z', xe, -0.6, 0.6, 0.95, 2.2, 1], ['fenetre', 'z', xw, -1.6, -0.4, 0.95, 2.2, -1],
  ]) survOpening({ kind: k, axis, fixed, t, a0, a1, b0, b1, out, room: 'maison' });
  // fenêtres : appuis, linteaux, chambranles, volets vert-de-gris ouverts
  const sh = [0.32, 0.42, 0.38];
  for (const [axis, fixed, a0, a1, b0, b1, out] of [
    ['x', zs, -5.3, -4.3, 0.95, 2.2, 1], ['x', zs, 2.4, 3.6, 0.95, 2.2, 1], ['x', zn, -1.2, 0.0, 0.95, 2.2, -1], ['z', xe, -0.6, 0.6, 0.95, 2.2, 1], ['z', xw, -1.6, -0.4, 0.95, 2.2, -1],
    ['x', zs, -4.4, -3.4, SL + 0.9, SL + 2.0, 1], ['x', zs, 2.6, 3.6, SL + 0.9, SL + 2.0, 1], ['x', zn, -1.5, -0.5, SL + 0.9, SL + 2.0, -1], ['x', zn, 3.0, 4.0, SL + 0.9, SL + 2.0, -1],
    ['z', xe, -0.5, 0.5, SL + 0.9, SL + 2.0, 1], ['z', xw, 0.4, 1.4, SL + 0.9, SL + 2.0, -1],
  ]) fermeWindow(axis, fixed, t, a0, a1, b0, b1, out, sh);
  // cloison de la salle et de la cuisine, sa porte
  wallOpen('plaster', 'z', 0.8, 0.2, z0 + t, z1 - t, 0, SL, [{ a0: -3.1, a1: -1.9, b0: 0, b1: 2.2 }], { tint: [0.92, 0.88, 0.8], frames: false });
  // planchers : lames de la salle, carreaux de terre cuite de la cuisine (le gravier de la cour passait sous les murs)
  box('wood', x0 + t, 0.7, 0, 0.02, z0 + t, z1 - t, { tint: [0.58, 0.45, 0.33], collide: false, cls: 0 });
  box('pavers', 0.9, x1 - t, 0, 0.02, z0 + t, z1 - t, { tint: [0.78, 0.52, 0.42], collide: false, cls: 0 });
  box('wood', 0.7, 0.9, 0, 0.02, -3.1, -1.9, { tint: [0.5, 0.39, 0.28], collide: false, cls: 0 }); // seuil de la cloison
  box('stone', -3.1, -1.9, 0, 0.04, z1 - t, z1, { tint: [0.7, 0.68, 0.62], collide: false, cls: 0 }); box('stone', 2.9, 4.1, 0, 0.04, z0, z0 + t, { tint: [0.7, 0.68, 0.62], collide: false, cls: 0 }); // seuils de pierre
  // escalier contre le mur nord de la salle : il part près de la cloison et monte vers l'ouest jusqu'à un palier maçonné (1,6 m, au niveau de
  // l'étage) qui s'ouvre au sud sur la chambre ; dessous plein (pas de recoin sous les marches). 0,9 m de montée par mètre : le réseau des
  // bots le suit (NAV_RAMP_DH, 03-nav.js), les morts montent à l'étage par là (novembre 2026 : l'ancien escalier finissait contre le mur
  // ouest, fermé par le garde-corps, et l'étage n'était relié à rien)
  const SX = -4.0, SB = -0.4, zs0 = z0 + t, zs1 = z0 + t + 1.1;
  ramp(SX, SB, zs0, zs1, 'x', SL, 0, 'wood', [0.66, 0.52, 0.38], { mat: 'wood' });
  box('plaster', x0 + t, SX, 0, SL - 0.04, zs0, zs1, { tint: [0.84, 0.8, 0.74] }); box('wood', x0 + t, SX, SL - 0.04, SL, zs0, zs1, { tint: [0.62, 0.48, 0.34], m: 'wood' });
  // plancher de l'étage, trémie au-dessus de l'escalier (de SX à -1,4 m : de quoi passer la tête), garde-corps le long de la trémie et à son bout
  M.save().color([0.62, 0.48, 0.34]).world(1);
  box('wood', x0 + t, x1 - t, SL - 0.25, SL, zs1, z1 - t, { tint: [0.62, 0.48, 0.34], m: 'wood' });
  box('wood', -1.4, x1 - t, SL - 0.25, SL, zs0, zs1, { tint: [0.62, 0.48, 0.34], m: 'wood' });
  M.restore();
  ceilingJoists(x0 + t, x1 - t, zs1, z1 - t, SL - 0.25);
  railing(zs1 + 0.02, 0, SL, SX, -1.4, 'x', null, [0.3, 0.24, 0.18]); DECOR.col(SX, -1.4, SL, SL + 1.0, zs1 - 0.02, zs1 + 0.06, 'wood');
  railing(-1.42, 0, SL, zs0, zs1, 'z', null, [0.3, 0.24, 0.18]); DECOR.col(-1.46, -1.38, SL, SL + 1.0, zs0, zs1, 'wood');
  // étage : deux chambres, fenêtres sur chaque face, plafond, puis le toit de tuiles (combles pleins, Maker.capEnd)
  const up = { tint: [0.9, 0.86, 0.8], m: 'concrete', floorY: SL }, uwin = (a0, a1) => ({ a0, a1, b0: 0.9, b1: 2.0 });
  wallOpen('stone', 'x', zs, t, x0, x1, SL, H2, [uwin(-4.4, -3.4), uwin(2.6, 3.6)], In(-1, SL, H2, up));
  // barreaux à la fenêtre qui donne sur le toit de la véranda : on tire entre eux, on ne sort pas sur ce toit où les morts n'arrivent pas
  for (const bx of [-4.15, -3.9, -3.65]) box('steel', bx - 0.016, bx + 0.016, SL + 0.9, SL + 2.0, zs - 0.03, zs + 0.03, { tint: [0.22, 0.22, 0.22], collide: false });
  DECOR.col(-4.4, -3.4, SL + 0.9, SL + 2.0, zs - t / 2, zs + t / 2, 'metal', false, false, { noRay: true });
  wallOpen('stone', 'x', zn, t, x0, x1, SL, H2, [uwin(-1.5, -0.5), uwin(3.0, 4.0)], In(1, SL, H2, up));
  wallOpen('stone', 'z', xe, t, z0 + t, z1 - t, SL, H2, [uwin(-0.5, 0.5)], In(-1, SL, H2, up));
  wallOpen('stone', 'z', xw, t, z0 + t, z1 - t, SL, H2, [uwin(0.4, 1.4)], In(1, SL, H2, up));
  wallOpen('plaster', 'z', 0.8, 0.2, z0 + t, z1 - t, SL, H2, [{ a0: 0.9, a1: 2.1, b0: 0, b1: 2.1 }], { tint: [0.92, 0.88, 0.8], frames: false, floorY: SL });
  box('plaster', x0, x1, top, top + 0.15, z0, z1, { tint: [0.9, 0.87, 0.82] });
  pitchedRoof(x0, x1, z0, z1, top + 0.15, [0.82, 0.78, 0.72], rngOf(611));
  // souche de cheminée à cheval sur le faîtage (8,16 m), au-dessus de la cuisinière ; chapeau, mitron (la fumée : fermeUpdate)
  box('stone', 4.3, 4.95, 7.3, 9.0, -0.36, 0.3, { tint: stone, collide: false }); box('concrete', 4.24, 5.01, 9.0, 9.08, -0.42, 0.36, { tint: [0.6, 0.58, 0.55], collide: false });
  M.save().color([0.62, 0.36, 0.26]).local(1).move(FRM_CHIM[0], 9.08, FRM_CHIM[2]); M.cyl('stone', 0.12, 0.34, 10, { r1: 0.1, caps: '' }); M.restore();
  // véranda : plancher, marches (dans l'axe de la porte), poteaux, toit en appentis (tuiles qui descendent du mur vers les poteaux, dessous de
  // planches, chevrons, sablière sur les poteaux, bandeau) ; sa collision est une dalle plate sous les tuiles
  box('wood', -5.4, 1.8, 0, 0.3, z1, z1 + 2.2, { tint: [0.6, 0.46, 0.32], m: 'wood' });
  ramp(-3.2, -1.8, z1 + 2.2, z1 + 2.8, 'z', 0.3, 0, 'wood', [0.6, 0.46, 0.32], { mat: 'wood' });
  for (const x of [-5.25, -1.0, 1.65]) box('wood', x - 0.07, x + 0.07, 0.3, 2.66, z1 + 2.0, z1 + 2.14, { tint: [0.55, 0.42, 0.3], m: 'wood' });
  box('wood', -5.5, 1.9, 2.62, 2.76, z1 + 1.97, z1 + 2.17, { tint: [0.5, 0.38, 0.27], collide: false });
  {
    const ya = 3.12, yb = 2.8, za = z1 + 0.02, zb = z1 + 2.45, xa = -5.62, xb = 2.02, nl = hyp(zb - za, ya - yb), n = [0, (zb - za) / nl, (ya - yb) / nl];
    M.save().color([0.74, 0.5, 0.4]).world(1); M.quad('rooftiles', [xa, ya, za], [xb, ya, za], [xb, yb, zb], [xa, yb, zb], n);
    M.color([0.52, 0.42, 0.32]); M.quad('wood', [xa, ya - 0.07, za], [xb, ya - 0.07, za], [xb, yb - 0.07, zb], [xa, yb - 0.07, zb], [0, -n[1], -n[2]]);
    M.restore();
    for (let x = -5.3; x < 2.0; x += 0.9) { M.save().color([0.46, 0.35, 0.25]).local(1).move(x, (ya + yb) / 2 - 0.12, (za + zb) / 2).rotX(Math.atan2(ya - yb, zb - za)); M.cls = 1; M.boxB('wood', -0.04, 0.04, -0.05, 0.05, -(zb - za) / 2 - 0.02, (zb - za) / 2); M.restore(); }
    box('paintwood', xa, xb, yb - 0.16, yb + 0.02, zb - 0.01, zb + 0.03, { tint: [0.45, 0.36, 0.28], collide: false });
    for (const x of [xa, xb]) { M.save().color([0.45, 0.36, 0.28]).local(1).move(x, (ya + yb) / 2 - 0.02, (za + zb) / 2).rotX(Math.atan2(ya - yb, zb - za)); M.boxB('paintwood', -0.02, 0.02, -0.1, 0.06, -(zb - za) / 2, (zb - za) / 2); M.restore(); }
    DECOR.col(-5.5, 1.9, 2.72, 3.1, z1, z1 + 2.4, 'wood');
  }
  // applique à col de cygne à droite de la porte, au-dessus des têtes ; la porte d'entrée enfoncée, posée contre le mur
  DECOR.place(PF.frmBarnLight([0.2, 0.24, 0.22]), -1.2, 2.66, z1 + 0.01, 0, { nocol: true });
  M.save().color([0.44, 0.3, 0.22]).local(1).move(-1.15, 0.3, z1 + 0.48).rotX(-0.2); M.boxB('paintwood', -0.56, 0.56, 0, 2.1, -0.025, 0.025, { bevel: 0.01 });
  M.color([0.36, 0.24, 0.18]); M.cls = 1; for (const y of [0.35, 1.05, 1.75]) M.boxB('paintwood', -0.44, 0.44, y, y + 0.5, 0.025, 0.04); M.color([0.7, 0.62, 0.4]); M.boxB('steel', 0.4, 0.46, 1.0, 1.08, 0.03, 0.06); M.cls = 0; M.restore(); DECOR.col(-1.72, -0.58, 0.3, 2.3, z1 + 0.02, z1 + 0.52, 'wood');
  // dedans : table et chaises, tapis, buffet et étagères (des meubles à pousser), cuisinière, évier ; à l'étage, les lits
  tableSet(DECOR, -2.8, 0.8, 0.1, [[-0.4, 0.72], [0.45, -0.72]], [0.52, 0.38, 0.26]);
  DECOR.place(PF.rugFloor(), -2.8, 0.035, 0.8, 0.1);
  DECOR.place(PF.frmStove(), 4.9, 0, z0 + t + 0.34, 0); // cuisinière contre le mur nord
  DECOR.place(PF.frmSink(1.5), 1.97, 0, z0 + t + 0.31, 0); // évier et plan de travail (s'arrête avant la porte de derrière)
  box('wood', 4.25, 5.55, 1.55, 1.58, z0 + t, z0 + t + 0.24, { tint: [0.5, 0.38, 0.26], collide: false }); // étagère au-dessus de la cuisinière
  for (const [x, s] of [[4.45, 0.4], [4.73, 0.34], [5.03, 0.42], [5.33, 0.36]]) DECOR.place(PF.jar(), x, 1.58, z0 + t + 0.12, 0, { nocol: true, tint: [0.7, 0.6, 0.45], s });
  // vaisselier dans l'angle sud-est de la cuisine : buffet bas, plateau, étagères à assiettes (la commode tient l'autre bout du mur)
  box('wood', 4.75, 5.5, 0, 0.88, 3.62, 4.1, { tint: [0.5, 0.38, 0.27], m: 'wood' });
  box('wood', 4.72, 5.53, 0.88, 0.92, 3.58, 4.1, { tint: [0.42, 0.31, 0.22], collide: false });
  for (const x of [4.75, 5.47]) box('wood', x, x + 0.03, 0.92, 1.95, 3.84, 4.1, { tint: [0.5, 0.38, 0.27], collide: false });
  box('wood', 4.75, 5.5, 1.95, 1.99, 3.82, 4.1, { tint: [0.42, 0.31, 0.22], collide: false }); box('wood', 4.78, 5.47, 0.92, 1.95, 4.07, 4.1, { tint: [0.46, 0.35, 0.25], collide: false });
  for (const y of [1.27, 1.62]) box('wood', 4.78, 5.47, y, y + 0.02, 3.86, 4.08, { tint: [0.46, 0.35, 0.25], collide: false });
  for (const y of [0.92, 1.29, 1.64]) for (const x of [4.93, 5.12, 5.31]) { M.save().color([0.86, 0.84, 0.78]).local(1).move(x, y + 0.11, 4.02).rotX(Math.PI / 2 - 0.14); M.cls = 1; M.cyl('plaster', 0.1, 0.014, 12); M.restore(); }
  DECOR.place(PF.hangLamp(false, 0.5), 3.2, SL - 0.25, 0, 0, { nocol: true });
  DECOR.place(PF.hangLamp(false, 0.5), -2.8, SL - 0.25, 0.8, 0, { nocol: true });
  // cadres au mur de la salle (toile sombre, cadre doré)
  for (const [x, y, w, h] of [[-0.95, 1.6, 0.6, 0.45], [-3.6, 1.75, 0.4, 0.55]]) { box('wood', x - w / 2, x + w / 2, y - h / 2, y + h / 2, z1 - t - 0.03, z1 - t, { tint: [0.6, 0.48, 0.24], collide: false }); box('paint', x - w / 2 + 0.05, x + w / 2 - 0.05, y - h / 2 + 0.05, y + h / 2 - 0.05, z1 - t - 0.035, z1 - t - 0.025, { tint: [0.18, 0.2, 0.16], collide: false }); }
  // chambres : lits tête au mur, table de chevet, tapis, suspension sous le plafond
  DECOR.place(PF.frmBed([0.46, 0.18, 0.16]), -4.58, SL, 2.6, 0); DECOR.place(PF.frmNightstand(), -5.32, SL, 1.6, Math.PI / 2);
  DECOR.place(PF.frmBed([0.2, 0.28, 0.42]), 4.58, SL, 2.6, Math.PI); DECOR.place(PF.frmNightstand(), 5.32, SL, 1.55, -Math.PI / 2);
  DECOR.place(PF.rugFloor(), -3.0, SL + 0.035, 1.0, 0.2); DECOR.place(PF.rugFloor(), 3.2, SL + 0.035, 0.6, -0.15);
  DECOR.place(PF.hangLamp(false, 0.4), -2.6, top, 0.6, 0, { nocol: true }); DECOR.place(PF.hangLamp(false, 0.4), 3.2, top, 0.4, 0, { nocol: true });
  box('crate', -1.45, -0.55, 0, 0.62, 3.25, 3.95, { tint: [0.55, 0.6, 0.42], m: 'wood' }); box('steel', -1.4, -0.6, 0.62, 0.66, 3.3, 3.9, { tint: [0.25, 0.27, 0.22], collide: false }); // la caisse de munitions (SURV_AMMO)
  // meubles à pousser (survProp, 08m-barricades.js) : lourds, les morts les abattent ; les chaises et la table de la salle sont légères (props
  // physiques : un coup de feu, un mort qui force le passage les écartent). ry tourne leur devant (+z du meuble) vers la pièce
  survProp('bookcase', -5.25, 0, 2.4, Math.PI / 2); survProp('bookcase', 5.25, 0, 2.6, -Math.PI / 2);
  survProp('couch', -3.4, 0, -1.6, 0); survProp('dresser', 1.6, 0, 3.8, Math.PI);
  survProp('wardrobe', -1.0, SL, 3.75, Math.PI); survProp('dresser', 5.3, SL, -2.4, -Math.PI / 2);
  // (6.4.0) l'armoire à fusils que la clé de Holloway ouvre (09ib-survie-elite.js)
  eliteCabinet(x0 + t, SL, -0.45);
}

/* ---------- La grange : ouverte jusqu'au toit, fenil au fond, escalier raide ---------- */
function fermeBarn() {
  const X0 = -27, X1 = -15, Z0 = -21, Z1 = -9, t = 0.25, H = 5.0, red = { tint: [0.56, 0.2, 0.15], m: 'wood' }, M = DECOR;
  wallOpen('paintwood', 'x', Z1 - t / 2, t, X0, X1, 0, H, [{ a0: -23.2, a1: -18.8, b0: 0, b1: 3.8 }], red);
  wallOpen('paintwood', 'x', Z0 + t / 2, t, X0, X1, 0, H, [{ a0: -22, a1: -20, b0: 3.2, b1: 4.0 }], red);
  wallOpen('paintwood', 'z', X1 - t / 2, t, Z0 + t, Z1 - t, 0, H, [{ a0: -13.1, a1: -11.9, b0: 0, b1: 2.25 }], red);
  wallOpen('paintwood', 'z', X0 + t / 2, t, Z0 + t, Z1 - t, 0, H, [{ a0: -16, a1: -14, b0: 2.4, b1: 3.2 }], red);
  survOpening({ kind: 'portail', axis: 'x', fixed: Z1 - t / 2, t, a0: -23.2, a1: -18.8, b0: 0, b1: 3.8, out: 1, room: 'grange' });
  survOpening({ kind: 'porte', axis: 'z', fixed: X1 - t / 2, t, a0: -13.1, a1: -11.9, b0: 0, b1: 2.25, out: 1, room: 'grange' });
  // encadrement blanc du portail en croix de Saint-André (le dessin des granges), au-dessus du passage
  box('paintwood', -23.4, -18.6, 3.8, 4.0, Z1 - 0.01, Z1 + 0.04, { tint: [0.88, 0.86, 0.8], collide: false });
  for (const x of [-23.4, -18.8]) box('paintwood', x, x + 0.2, 0, 3.8, Z1 - 0.01, Z1 + 0.04, { tint: [0.88, 0.86, 0.8], collide: false });
  // fenil : plancher sur le tiers du fond, garde-corps de bois (poteaux, lisse haute, lisse basse) le long du bord et à droite de l'escalier
  box('wood', X0 + t, X1 - t, 2.85, 3.05, Z0 + t, -16.5, { tint: [0.56, 0.44, 0.32], m: 'wood' });
  const rail = (a0, a1) => {
    DECOR.col(a0, a1, 3.05, 4.05, -16.56, -16.44, 'wood');
    for (const y of [3.55, 3.95]) box('wood', a0, a1, y, y + 0.1, -16.55, -16.45, { tint: [0.5, 0.38, 0.28], collide: false });
    const n = Math.max(1, Math.round((a1 - a0) / 1.4)); for (let i = 0; i <= n; i++) { const x = lerp(a0 + 0.05, a1 - 0.05, i / n); box('wood', x - 0.05, x + 0.05, 3.05, 4.05, -16.56, -16.44, { tint: [0.46, 0.35, 0.26], collide: false }); }
  };
  rail(X0 + t, -18.2); rail(-16.2, X1 - t);
  ramp(-18.0, -16.2, -16.5, -11.8, 'z', 3.05, 0, 'wood', [0.56, 0.44, 0.32], { mat: 'wood' });
  pitchedRoof(X0, X1, Z0, Z1, H, [0.5, 0.18, 0.14], rngOf(733), { open: t, gable: 'paintwood' });
  // charpente : entraits retroussés et poinçons sous le faîtage (décor) ; baladeuses d'atelier qui y pendent, une ampoule sous le fenil
  for (const x of [-24, -21, -18]) {
    box('wood', x - 0.08, x + 0.08, 6.0, 6.2, -18.5, -11.5, { tint: [0.4, 0.3, 0.22], collide: false, cls: 0 });
    box('wood', x - 0.07, x + 0.07, 6.2, 7.75, -15.08, -14.92, { tint: [0.4, 0.3, 0.22], collide: false, cls: 0 });
    for (const s of [-1, 1]) { M.save().color([0.4, 0.3, 0.22]).local(1).move(x, 6.6, -15 + s * 0.75).rotX(s * 0.75); M.boxB('wood', -0.06, 0.06, -0.6, 0.6, -0.06, 0.06); M.restore(); }
  }
  box('wood', X0 + 0.3, X1 - 0.3, 7.7, 7.84, -15.08, -14.92, { tint: [0.4, 0.3, 0.22], collide: false });
  DECOR.place(PF.hangLamp(true, 1.6), -21, 6.0, -12.6, 0, { nocol: true });
  DECOR.place(PF.hangLamp(true, 0.9), -24, 6.0, -17.9, 0, { nocol: true });
  DECOR.place(PF.hangLamp(false, 0.3), -17.6, 2.85, -18.4, 0, { nocol: true });
  // dehors : lampes à col de cygne au-dessus du portail et de la porte de côté
  DECOR.place(PF.frmBarnLight(), -21, 4.45, Z1 + 0.01, 0, { nocol: true });
  DECOR.place(PF.frmBarnLight(), X1 + 0.01, 2.75, -12.5, Math.PI / 2, { nocol: true });
  // « HELP » peint en blanc sur le pan sud du toit (des survivants, avant nous) : lettres de 2,2 m sur la pente
  fermeRoofText(-21, H, Z1, 'HELP');
  // stalles le long du mur ouest (cloisons basses de planches)
  for (const z of [-14.2, -11.8]) { box('wood', X0 + t, -24.6, 0, 1.4, z - 0.04, z + 0.04, { tint: [0.5, 0.38, 0.27], m: 'wood' }); box('wood', -24.7, -24.5, 0, 1.6, z - 0.08, z + 0.08, { tint: [0.42, 0.32, 0.23], m: 'wood' }); }
  // foin, planches (matériaux), le groupe électrogène (objectif : rendre le courant), fûts
  // (6.4.0 : les bottes du fenil, trois contre le mur du fond et une dessus ; en travers, elles fermaient le coin nord-ouest, où un vivant se
  // tenait hors d'atteinte des morts)
  for (const [x, z, y, r] of [[-26.25, -20.45, 3.05, 0], [-25.3, -20.45, 3.05, 0.03], [-25.75, -20.45, 3.5, 0.08], [-24.35, -20.45, 3.05, 0.05], [-25.8, -11.2, 0, 0.3], [-25.8, -10.4, 0, 0.2], [-25.8, -10.8, 0.45, 0.25], [-25.9, -13.0, 0, 0.1]]) DECOR.place(PF.hayBale(), x, y, z, r);
  survCache('planks', -16.4, 0, -19.6, Math.PI / 2); survCache('planks', -24.8, 0, -15.55, 0); survCache('metal', -21.5, 0, -20.3, 0);
  // (6.4.0 : 40 cm plus au nord ; il entrait de 30 cm dans le bloc plein de l'escalier ; 50 cm vers le mur est : un vivant se glissait
  // entre eux, hors d'atteinte des morts)
  DECOR.place(PF.generator(), -16.1, 0, -17.6, -Math.PI / 2); survObjective('power', -16.1, -17.6);
  for (const [x, z] of [[-26.35, -15.6], [-26.35, -16.3]]) DECOR.dyn('barrel', x, 0, z, 0, { tint: [0.35, 0.42, 0.3] });
  DECOR.place(PF.tire(), -19.6, 0, -20.15, 0); DECOR.place(PF.tire(), -19.6, 0.2, -20.15, 0.4);
  DECOR.place(PF.frmTractor(), -21.2, 0, -14.6, Math.PI * 0.94);
}
/* Lettres peintes sur le pan sud (+z) d'un toit à deux pans de faîtage parallèle à x (pitchedRoof sur un bâtiment carré ou plus long en x) :
   cx centre des lettres, H hauteur de l'égout, ze z du mur sud. Traits en (u, v) : u le long du faîtage, v remontant la pente depuis l'égout */
function fermeRoofText(cx, H, ze, txt) {
  const G = { H: [[0, 0, 0.3, 2.2], [1.1, 0, 0.3, 2.2], [0.3, 0.95, 0.8, 0.3]], E: [[0, 0, 0.3, 2.2], [0.3, 0, 0.9, 0.3], [0.3, 0.95, 0.7, 0.3], [0.3, 1.9, 0.9, 0.3]],
    L: [[0, 0, 0.3, 2.2], [0.3, 0, 0.9, 0.3]], P: [[0, 0, 0.3, 2.2], [0.3, 1.9, 0.8, 0.3], [0.3, 0.95, 0.8, 0.3], [1.05, 1.0, 0.3, 1.2]] };
  const sl = 0.48, nl = hyp(1, sl), dv = [0, sl / nl, -1 / nl], n = [0, 1 / nl, sl / nl], w = 1.4, gap = 0.45, W = txt.length * w + (txt.length - 1) * gap;
  const P = (u, v) => [u, H + dv[1] * (v + 0.9) + n[1] * 0.035, ze + dv[2] * (v + 0.9) + n[2] * 0.035];
  const R = rngOf(4357), M = DECOR; M.save().color([0.9, 0.88, 0.84]).world(1); M.cls = 1;
  for (let i = 0; i < txt.length; i++) for (const [u0, v0, du, dvv] of G[txt[i]] || []) {
    const ux = cx - W / 2 + i * (w + gap) + u0 + R.range(-0.04, 0.04), vv = v0 + R.range(-0.04, 0.04);
    M.quad('plaster', P(ux, vv), P(ux + du, vv), P(ux + du, vv + dvv), P(ux, vv + dvv), n);
  }
  M.restore();
}

/* ---------- L'appentis à outils ---------- */
function fermeShed() {
  const X0 = 15, X1 = 19.5, Z0 = -17.5, Z1 = -13.5, t = 0.2, H = 2.6, w = { tint: [0.52, 0.42, 0.32], m: 'wood' };
  wallOpen('paintwood', 'z', X0 + t / 2, t, Z0, Z1, 0, H, [{ a0: -16.1, a1: -14.9, b0: 0, b1: 2.2 }], w);
  wallOpen('paintwood', 'z', X1 - t / 2, t, Z0, Z1, 0, H, [], w);
  wallOpen('paintwood', 'x', Z0 + t / 2, t, X0 + t, X1 - t, 0, H, [{ a0: 16.6, a1: 17.6, b0: 1.1, b1: 1.8 }], w);
  wallOpen('paintwood', 'x', Z1 - t / 2, t, X0 + t, X1 - t, 0, H, [], w);
  survOpening({ kind: 'porte', axis: 'z', fixed: X0 + t / 2, t, a0: -16.1, a1: -14.9, b0: 0, b1: 2.2, out: -1, room: 'appentis' });
  pitchedRoof(X0, X1, Z0, Z1, H, [0.48, 0.42, 0.36], rngOf(811), { open: t, gable: 'paintwood' });
  box('wood', X0 + t, X1 - t, 0, 0.02, Z0 + t, Z1 - t, { tint: [0.5, 0.4, 0.3], collide: false, cls: 0 }); // plancher
  box('wood', X0 + 0.3, X1 - 0.3, 3.46, 3.56, -15.56, -15.44, { tint: [0.4, 0.31, 0.23], collide: false }); // panne faîtière
  DECOR.place(PF.hangLamp(false, 0.9), 17.4, 3.46, -15.5, 0, { nocol: true });
  box('wood', X1 - t - 0.6, X1 - t, 0, 0.95, Z0 + 0.4, Z1 - 0.4, { tint: [0.5, 0.4, 0.3], m: 'wood' }); // établi
  box('wood', X0 + t, X0 + t + 0.4, 1.3, 1.33, Z0 + t + 0.2, -16.3, { tint: [0.46, 0.36, 0.27], collide: false }); // étagère (fond, à gauche de la porte)
  for (const [z, s] of [[-16.96, 0.46], [-16.7, 0.42], [-16.44, 0.46]]) DECOR.place(PF.jar(), X0 + t + 0.2, 1.33, z, 0, { nocol: true, tint: [0.4, 0.42, 0.44], s });
  survCache('tools', X1 - t - 0.3, 0.95, -15.5, 0); survCache('nails', X1 - t - 0.3, 0.95, -14.4, 0); survCache('planks', 17.1, 0, -16.6, Math.PI / 2); // (le long du mur du fond : posée devant la porte, elle fermait l'appentis au réseau)
}

/* ---------- La cour : puits, 4x4, poulailler, tracteur de la grange, silo, éolienne, bois, clôtures, lampe de cour ---------- */
function fermeYard() {
  const M = DECOR;
  DECOR.place(PF.frmWell(), 9, 0, 9, 0.2);
  // le 4x4, garé devant la maison (l'objectif : le réparer, puis fuir) ; la remorque à foin ; le bois coupé contre la grange
  vehicle(PF.car('offroad', { dust: true }), 8.5, 0, 1.2, 0.35, { tint: [0.36, 0.4, 0.42], fixed: true });
  survObjective('truck', 8.5, 1.2);
  for (let i = 0; i < 3; i++) DECOR.place(PF.hayBale(), 3.6 + i * 0.95, 0, -8.6, 0.05 * i);
  DECOR.place(PF.hayBale(), 4.55, 0.45, -8.6, 0.1);
  DECOR.place(PF.plankStack(2.6, 1.0, 0.7), -12.2, 0, -10.6, Math.PI / 2);
  DECOR.place(PF.woodpile(2.4, 1.2, 0.5), -4.3, 0, -4.78, Math.PI); // contre le mur nord de la maison, le bois de bout vers la cour (il regardait le mur)
  DECOR.place(PF.fdBrouette(), 6.6, 0, -6.9, 0.9);
  DECOR.place(PF.frmCoop(), -9.4, 0, 7.4, 0);
  // silo et goulotte, éolienne et abreuvoir, citerne de fioul sur ses pieds
  DECOR.place(PF.frmSilo(11, 2.3), FRM_SILO[0], 0, FRM_SILO[1], Math.PI * 0.9);
  DECOR.place(PF.frmWindpump(9), FRM_PUMP[0], 0, FRM_PUMP[1], -0.4);
  DECOR.place(PF.frmTrough(2.2), FRM_PUMP[0] - 2.2, 0, FRM_PUMP[1] + 1.4, 0.3);
  M.save().color([0.32, 0.36, 0.3]).local(1).move(-6.4, 0, -10.4);
  M.save().move(-1.1, 1.1, 0).rotZ(-Math.PI / 2); M.cyl('paint', 0.6, 2.2, 14); M.restore();
  for (const x of [-0.8, 0.8]) M.boxB('steel', x - 0.05, x + 0.05, 0, 0.6, -0.45, 0.45);
  M.restore(); DECOR.col(-7.5, -5.3, 0, 1.7, -11.0, -9.8, 'metal');
  // clôtures basses de la cour (1,15 m : les morts ne les enjambent pas, elles canalisent ; on les franchit d'un saut)
  const fence = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3.6)), a = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; M.place(PF.fence(L / n), lerp(x0, x1, u), 0, lerp(z0, z1, u), a); }
    const p = 0.1; DECOR.col(Math.min(x0, x1) - p, Math.max(x0, x1) + p, 0, 1.15, Math.min(z0, z1) - p, Math.max(z0, z1) + p, 'wood');
  };
  fence(-12, 14, -2.5, 14); fence(2.5, 14, 14, 14); fence(14, 14, 14, 3); fence(14, -3, 14, -8); fence(-12, 14, -12, 6); fence(-12, -2, -12, -8);
  // lampe de cour sur son poteau près de la grange, tournée vers la cour (le courant revient avec le groupe électrogène)
  DECOR.place(PF.frmYardLight(), -10.5, 0, -6.5, 1.0);
}

/* ---------- Les champs : maïs sec sur pied à l'ouest (on n'y voit pas à deux mètres), champ moissonné à l'est (chaumes en rangs, sillons, balles
   rondes qui servent d'abris), épouvantail, piquets d'une vieille clôture ---------- */
function fermeFields() {
  const M = DECOR, R = rngOf(7311);
  // ouest : rangs nord-sud tous les 0,9 m, un pied tous les 0,42 m ; des manques, une coulée piétinée (z 9 à 11) par où les morts passent
  // (rangs et coulée : FRM_CORN et frmTrampled, que FRM.inCorn reprend)
  const C = FRM_CORN;
  for (let x = C.x0; x < C.x1; x += C.dx) {
    const rz = frmRow(x, C.z0, C.z1, C.k); if (!rz) continue; // (le maïs s'arrête avant le premier rang d'arbres)
    box('dirt', x - 0.17, x + 0.17, 0, 0.06, rz[0], rz[1], { tint: [0.52, 0.44, 0.36], collide: false, cls: 1 });
    for (let z = rz[0] + 0.2; z < rz[1] - 0.2; z += 0.42) {
      if (R() < 0.16) continue;
      if (frmTrampled(x, z)) { if (R() < 0.25) { M.save().color([0.8, 0.68, 0.42]).local(1).move(x + R.range(-0.2, 0.2), 0.03, z).rotY(R() * TAU).rotZ(Math.PI / 2 - 0.08); M.cls = 2; M.cyl('cane', 0.014, R.range(1.0, 1.8), 4, { caps: '' }); M.restore(); } continue; }
      M.place(PF.frmCorn([2.0, 2.2, 2.4, 2.6][Math.floor(R() * 4)], 1 + Math.floor(R() * 4)), x + R.range(-0.08, 0.08), 0, z + R.range(-0.1, 0.1), R() * TAU, { nocol: true });
    }
  }
  DECOR.place(PF.frmScarecrow(1), -23.5, 0, 14.5, Math.PI / 2 + 0.3);
  // (6.4.0) les croix nues (FRM.scare) : la traverse dans le sens des épaules de celui qu'on y attache
  for (const [x, z, a] of FRM.scare) DECOR.place(PF.frmCross(), x, 0, z, a);
  // est : chaumes, sillons, balles rondes
  for (let x = 16.45; x < 31; x += 0.9) {
    const rz = frmRow(x, -3.8, 29.8, 0.82); if (!rz) continue;
    box('dirt', x - 0.17, x + 0.17, 0, 0.05, rz[0], rz[1], { tint: [0.5, 0.43, 0.35], collide: false, cls: 1 });
    for (let z = rz[0] + 0.2; z < rz[1] - 0.2; z += 0.55) { if (R() < 0.25) continue; M.place(PF.frmStubble(1 + Math.floor(R() * 3)), x + R.range(-0.06, 0.06), 0, z, R() * TAU, { nocol: true }); }
  }
  for (const [x, z, r] of [[19.5, 3.5, 0.2], [21.0, 3.2, 0.1], [24.5, 9.0, 1.3], [22.5, 13.5, 0.4], [20.2, 19.5, 1.1], [18.5, 17.0, 0.7], [26.0, 4.5, 1.5], [18.0, 12.0, 0.9]]) DECOR.place(PF.frmRoundBale(Math.floor(x * z) % 5), x, 0, z, r);
  // vieux piquets le long des champs (les fils ont disparu) : penchés, certains manquent
  for (const xf of [-15.6, 15.6]) for (let z = -3.5; z < 30; z += 3.1) { if (R() < 0.2 || FRM_IN(xf, z) > 0.85) continue; M.save().color([0.42, 0.34, 0.26]).local(1).move(xf + R.range(-0.1, 0.1), 0, z).rotZ(R.range(-0.12, 0.12)).rotX(R.range(-0.1, 0.1)); M.cls = 1; M.cyl('wood', 0.055, R.range(1.0, 1.3), 6); M.restore(); }
}

/* ---------- Lisière des bois et arrière-plan : plusieurs rangs décalés (le premier arrête, les autres sont hors des bornes), des arbres morts,
   du sous-bois entre les troncs, des souches, des troncs couchés, des rochers ; rien sur les bâtiments, le chemin ni la sortie des morts ---------- */
function fermeWoods() {
  const M = DECOR, R = rngOf(9001), kinds = ['oak', 'linden', 'oak', 'linden', 'oak', 'linden', 'oak', 'linden', 'oak', 'linden', 'maple'], T1 = [], T2 = [];
  // les rangs suivent des ellipses, la zone où l'on marche est un rectangle : dans ses angles, les arbres des autres rangs sont eux aussi pleins et
  // de près (28 se traversaient) ; aucun là où naissent les morts (fermeClear)
  const tree = (x, z, o = {}) => {
    if (!o.far && !fermeClear(x, z)) return;
    const inb = Math.abs(x) < 32.5 && Math.abs(z) < 34.5, col = o.col || inb, far = o.far && !inb, put = !(o.far && inb) || fermeClear(x, z);
    if (o.col) T1.push([x, z]); else if (inb && put) T2.push([x, z]);
    const place = (pf, ry, po) => { if (put) M.place(pf, x, 0, z, ry, po); }; // (tirages faits même sans arbre : le reste de la forêt ne bouge pas)
    if (R() < (o.dead || 0)) { place(PF.frmDeadTree(Math.round(R.range(7, 11)), 1 + Math.floor(R() * 4)), R() * TAU, col ? undefined : { nocol: true }); return; }
    const kd = kinds[Math.floor(R() * kinds.length)], hh = Math.round(R.range(o.h0 || 8, o.h1 || 12) * 2) / 2; // (même ordre de tirage qu'avant)
    place(PF.tree(kd, hh, Math.round(R.range(2.8, 4) * 5) / 5, 1 + Math.floor(R() * 5), far ? { lod: 1, shape: 'spread', th: Math.round(hh * 0.4) / 2 } : {}), R() * TAU, col ? undefined : far ? { nocol: true, tint: { bark: [0.42, 0.4, 0.38] } } : { nocol: true });
  };
  // premier rang (collisions) : pas et rayon irréguliers
  for (let a = R() * 0.05; a < TAU; a += R.range(0.065, 0.12)) { const j = R.range(-1.6, 1.6); tree(Math.cos(a) * (31 + j), Math.sin(a) * (33.4 + j), { col: true, dead: 0.12 }); }
  // deuxième et troisième rangs, serrés, juste hors des bornes
  for (let a = R() * 0.05; a < TAU; a += R.range(0.045, 0.08)) { const j = R.range(0, 5); tree(Math.cos(a) * (35.5 + j), Math.sin(a) * (37.5 + j), { dead: 0.1 }); }
  for (let a = R() * 0.05; a < TAU; a += R.range(0.05, 0.09)) { const j = R.range(0, 6); tree(Math.cos(a) * (42 + j), Math.sin(a) * (44 + j), { far: true, h0: 9, h1: 13, dead: 0.06 }); }
  // fond : la forêt, de plus en plus haute dans la brume
  for (let a = 0; a < TAU; a += R.range(0.03, 0.05)) { const r = R.range(50, 82); tree(Math.cos(a) * r, Math.sin(a) * r, { far: true, h0: 10, h1: 15 }); }
  // sous-bois : buissons, fougères, herbes hautes, entre le premier rang et les bornes, et au-delà
  for (let i = 0; i < 520; i++) {
    const a = R() * TAU, k = R.range(0.9, 1.28), x = Math.cos(a) * 31 * k, z = Math.sin(a) * 33.4 * k;
    if (!fermeClear(x, z, 0.5)) continue;
    const p = R();
    if (p < 0.6) M.place(PF.fern(['fernA', 'fernB'][Math.floor(R() * 2)], Math.round(R.range(0.8, 1.4) * 10) / 10, 1 + Math.floor(R() * 4)), x, 0, z, R() * TAU, { nocol: true });
    else M.place(PF.clump('grassT', 'leafB', 0.8, Math.round(R.range(0.6, 1.1) * 10) / 10, 3, 1 + Math.floor(R() * 4), { tint: [0.62, 0.66, 0.42] }), x, 0, z, R() * TAU, { nocol: true });
  }
  // souches, troncs couchés, rochers : sur la lisière (ceux du premier rang arrêtent, les autres sont du décor) ; un tronc couché suit son x
  // local (PF.frmLog), que rotY(ra) porte sur (cos ra, -sin ra)
  for (let i = 0; i < 40; i++) {
    const a = R() * TAU, k = R.range(0.92, 1.25), x = Math.cos(a) * 31 * k, z = Math.sin(a) * 33.4 * k, inb = Math.abs(x) < 31.5 && Math.abs(z) < 33.5;
    if (!fermeClear(x, z, 1.2)) continue;
    const p = R(), o = inb ? undefined : { nocol: true }, L = p >= 0.4 && p < 0.7 ? Math.round(R.range(2.5, 5) * 2) / 2 : 0, ra = a + Math.PI / 2 + R.range(-0.5, 0.5);
    const hit = (T) => [-0.5, 0, 0.5].some((u) => T.some(([tx, tz]) => hyp(x + Math.cos(ra) * L * u - tx, z - Math.sin(ra) * L * u - tz) < 1.3));
    if (hit(T1)) continue;
    const put = !hit(T2), place = (pf, ry) => { if (put) M.place(pf, x, 0, z, ry, o); }; // (tirages faits même sans l'objet)
    if (p < 0.4) place(PF.frmStump(1 + Math.floor(R() * 6)), R() * TAU);
    else if (p < 0.7) place(PF.frmLog(L, Math.round(R.range(0.22, 0.4) * 20) / 20, 1 + Math.floor(R() * 4)), ra);
    else place(PF.stone(1 + Math.floor(R() * 6)), R() * TAU);
  }
}

/* ---------- Le chemin : barrière ouverte, boîte aux lettres, poteaux électriques et leurs fils jusqu'à la maison, voiture abandonnée ---------- */
function fermeRoad() {
  const M = DECOR;
  // barrière de tubes à cinq lisses, ouverte contre la clôture
  for (const x of [-2.5, 2.5]) box('wood', x - 0.1, x + 0.1, 0, 1.4, 14.0 - 0.1, 14.0 + 0.1, { tint: [0.4, 0.32, 0.24], m: 'wood' });
  M.save().color([0.55, 0.56, 0.54]).local(1).move(2.5, 0, 14.15).rotY(-0.25); M.cls = 1;
  for (const y of [0.25, 0.5, 0.75, 1.0, 1.22]) M.tube('steel', 0.022, [[0, y, 0], [3.4, y, 0]], 5);
  for (const x of [0, 3.4]) M.tube('steel', 0.03, [[x, 0.18, 0], [x, 1.25, 0]], 5);
  M.tube('steel', 0.018, [[0, 1.22, 0], [3.4, 0.25, 0]], 4); M.restore();
  DECOR.col(2.4, 4.15, 0, 1.3, 14.05, 14.75, 'metal'); DECOR.col(4.15, 5.9, 0, 1.3, 14.45, 15.15, 'metal');
  DECOR.place(PF.fdMailbox(), -3.1, 0, 19.5, Math.PI / 2, { tint: [0.34, 0.38, 0.34] }); // (vert passé : la boîte blanche du lotissement éclatait dans la nuit)
  // poteaux et fils (deux par portée) depuis le bois jusqu'à l'angle sud-est de la maison
  const poles = [[3.6, 44], [3.6, 33.5], [3.6, 24.0], [3.6, 16.0]];
  // (la traverse porte les fils : sa boîte de collision les tient, tools/dev/visual/anchors.js ; le fût du poteau hors des bornes n'en a pas)
  for (const [x, z] of poles) { DECOR.place(PF.pole(), x, 0, z, 0, z > 34 ? { nocol: true } : undefined); for (const sg of [-1, 1]) DECOR.col(sg < 0 ? x - 0.9 : x + 0.14, sg < 0 ? x - 0.14 : x + 0.9, 7.6, 7.72, z - 0.06, z + 0.06, 'wood'); } // (de part et d'autre du fût)
  const mat = new THREE.LineBasicMaterial({ color: 0x141210 }), wire = (a, b, sag) => {
    LINES.push({ k: 'fil', a, b });
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new V3(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t))); }
    mapAdd(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
  };
  for (let i = 0; i < poles.length - 1; i++) for (const dx of [-0.75, 0.75]) wire([poles[i][0] + dx, 7.86, poles[i][1]], [poles[i + 1][0] + dx, 7.86, poles[i + 1][1]], 0.5);
  box('steel', 5.55, 5.62, 5.2, 5.75, 4.5, 4.58, { tint: [0.3, 0.3, 0.3], collide: false }); // potelet de branchement à l'angle de la maison
  for (const dx of [-0.75, 0.75]) wire([3.6 + dx, 7.86, 16.0], [5.585, 5.7, 4.56], 0.4);
  // la voiture de ceux qui fuyaient, en travers du chemin dans le bois, portière arrière ouverte ; valises tombées
  vehicle(PF.car('sedan', { dust: true }), -0.4, 0, 29.6, 2.75, { tint: [0.46, 0.5, 0.56] });
  for (const [x, z, w, h, d, c, r] of [[1.6, 27.4, 0.7, 0.24, 0.45, [0.24, 0.2, 0.32], 0.4], [2.2, 28.3, 0.55, 0.2, 0.38, [0.5, 0.18, 0.12], -0.7], [-2.0, 27.2, 0.5, 0.32, 0.3, [0.18, 0.24, 0.2], 1.2]]) {
    M.save().color(c).local(1).move(x, 0, z).rotY(r); M.boxB('canvas', -w / 2, w / 2, 0, h, -d / 2, d / 2, { bevel: 0.03 }); M.restore();
    DECOR.col(x - Math.max(w, d) / 2, x + Math.max(w, d) / 2, 0, h, z - Math.max(w, d) / 2, z + Math.max(w, d) / 2, 'dirt');
  }
  fermeCloche();
}
/* ---------- (6.4.0) La cloche des champs, sur son poteau à l'ouest de la tête du chemin (2,4 m après la barrière, à 9 m de la véranda), sa
   corde du côté du chemin ; sonnée, elle appelle les morts (09ib-survie-leurres.js). Un baril de carburant rouge à son pied, côté chemin : le
   centre de l'anneau où ils piétinent, qu'on voit de la maison par la barrière ouverte. Le poteau et le baril se touchent presque, à 2,2 m
   de la clôture de la cour : pas de fente où l'on se coince. Un autre baril contre l'appentis, à côté de sa porte (l'approche de l'est).
   Les barils verts de la grange restent inertes ---------- */
function fermeCloche() {
  const px = -3.4, pz = 16.4, ry = Math.PI / 2, red = [0.62, 0.12, 0.1], dx = -2.75, dz = 16.75;
  DECOR.place(PF.frmBellPost(), px, 0, pz, ry);
  DECOR.dyn('barrel', dx, 0, dz, 0.4, { tint: red });
  DECOR.dyn('barrel', 14.62, 0, -14.15, 1.1, { tint: red });
  lureBellSite(PF.frmBell(), px, 0, pz, ry, dx, dz);
}

/* ---------- Traces : ornières du chemin et de la cour jusqu'au 4x4, taches d'huile, flaques (le rendu de l'eau, pondAdd : elles prennent les
   lampes) ---------- */
function fermeTraces() {
  const R = rngOf(5521);
  for (let z = 15.5; z < 43; z += 2.3) groundDecal(13, R.range(-0.12, 0.12), z, 1.8, 2.5, R.range(-0.06, 0.06));
  for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6, x = lerp(0.2, 7.6, t), z = lerp(13.2, 2.6, t) + Math.sin(t * Math.PI) * 1.4; groundDecal(13, x, z, 1.8, 2.4, Math.atan2(7.4, 10.6) + R.range(-0.1, 0.1)); }
  groundDecal(12, 8.6, 1.3, 1.6, 1.1, 0.35); groundDecal(12, -16.8, -17.6, 1.2, 1.1, 0.4); groundDecal(12, -21.2, -14.4, 1.4, 1.0, 1.2); // huile : 4x4, groupe, tracteur
  for (const [x, z] of [[9.6, 10.4], [FRM_PUMP[0] - 2.4, FRM_PUMP[1] + 2.6], [-21, -7.6], [-3.6, 8.2]]) groundDecal(14, x, z, R.range(1.6, 2.4), R.range(1.2, 1.8), R() * TAU); // flaques sèches
  for (const [x, z, w, d, r] of [[0.5, 21.5, 1.4, 0.9, 0.1], [-0.4, 33.0, 1.1, 0.7, -0.2], [9.8, 10.6, 1.3, 0.8, 0.6], [FRM_PUMP[0] - 2.6, FRM_PUMP[1] + 2.3, 1.6, 1.0, 0.3], [-20.4, -7.4, 1.5, 0.9, 0.2]]) puddleAdd(x, z, w, d, r, Math.round(x * 7 + z));
}
/* Lucioles : éclats brefs au-dessus des chaumes, au bord du maïs et le long de la lisière (essaim de points, 02x-vie.js ; FRM_FF_* dans
   02yoa-ferme-kit.js) */
function fermeLife() {
  const R = rngOf(7741), A = [];
  const add = (n, x0, x1, z0, z1, y0, y1, ok) => { for (let i = 0, k = 0; i < n && k < n * 20; k++) { const x = R.range(x0, x1), z = R.range(z0, z1); if (!fermeClear(x, z, 1) || !ok(x, z)) continue; A.push([x, R.range(y0, y1), z]); i++; } };
  add(60, 16, 29, -3, 26, 0.4, 1.6, (x, z) => FRM_IN(x, z) < 0.82);
  add(45, -28, -15, -4, 25, 1.8, 2.9, (x, z) => FRM_IN(x, z) < 0.8);
  add(50, -32, 32, -34, 34, 0.5, 2.2, (x, z) => FRM_IN(x, z) > 0.72 && FRM_IN(x, z) < 0.95);
  vieSwarm(A, [[0.85, 1.15, 0.3], [1.0, 1.05, 0.35], [0.7, 1.1, 0.42]], FRM_FF_VERT, FRM_FF_FRAG, { seed: 43, add: true });
}
/* À chaque image : la fumée de la cheminée (un panache bleu-gris qui monte et dérive) */
function fermeUpdate(dt) {
  FRM.smk -= dt; if (FRM.smk > 0) return; FRM.smk = 0.3;
  FX.smoke.spawn(FRM_CHIM[0] + rand(-0.08, 0.08), FRM_CHIM[1], FRM_CHIM[2] + rand(-0.08, 0.08), rand(0.25, 0.5), rand(0.7, 1.1), rand(-0.25, -0.05), rand(5, 7), 0.4, rand(2.2, 3.0), 0.34, 0.36, 0.4, 0.2, 0, -0.04, 0.25, rand(-0.4, 0.4));
}

/* ---------- Sol ---------- */
function fermeGround() {
  const sp = new Splat();
  sp.rect(0, -1.5, 1.5, 6.5, 44, 0.5, 1, 0.8); // le chemin de terre qui part au sud
  sp.rect(0, -23.5, -1, -8.8, -6, 0.6, 1, 0.8); // vers le portail de la grange
  sp.rect(0, -16.2, -13.5, -13.4, -6.5, 0.4, 0.9, 0.8); // vers sa porte de côté
  sp.rect(0, 9, 14.6, -16.4, -7.5, 0.5, 0.8, 0.9); // vers l'appentis
  sp.rect(1, -11, 13, -7.5, 13, 1.2, 0.9, 1.2); // la cour gravillonnée
  sp.rect(2, -5.6, 2.0, 4.5, 7.2, 0.1, 1, 0.1); // dalles sous la véranda
  for (const s of [-1, 1]) sp.rect(3, s < 0 ? -32 : 15, s < 0 ? -15 : 32, -5, 31, 0.8, 0.85, 1.4); // terre labourée
  sp.rect(3, -27, -15, -21, -9, 0.2, 1, 0.2); // sol de la grange
  sp.disc(0, FRM_SILO[0], FRM_SILO[1], 3.4, 0.8, 0.8, 1.2); sp.disc(0, FRM_PUMP[0] - 1, FRM_PUMP[1] + 0.6, 2.8, 0.8, 0.9, 1.2); // terre battue au pied du silo et à l'abreuvoir
  FRM.splat = sp;
  MAT.ground = groundMat(sp.finish(0.12), [SPLAT.x0, SPLAT.z0, SPLAT.w, SPLAT.d], GROUND_FERME);
  const M = DECOR; WORLD.force = 'g';
  M.save().color([0.5, 0.5, 0.5]).local(1); M.aoFn = null; M.plane('ground', 660, 660, 1, 1); M.restore();
  WORLD.force = null;
}
const GROUND_FERME = { base: 'lawn', l1: 'dirt', l2: 'pathgravel', l3: 'pavers', pom: [0, 0.02, 0.02, 0], dirt: [0.3, 0.24, 0.18], mul: 0, env: 0.3 };
/* Bruit des pas : plancher dans la maison (carrelage de la cuisine), sur la véranda, le fenil et dans l'appentis ; terre battue de la grange */
function fermeSurface(p) {
  const S = FRM.splat; if (!S) return 'grass';
  if (Math.abs(p.x) < 5.7 && Math.abs(p.z) < 4.2) return p.y < 0.2 && p.x > 0.8 ? 'concrete' : 'wood';
  if (p.y > 0.2 && p.x > -5.6 && p.x < 2.0 && p.z > 4.4 && p.z < 7.4) return 'wood';
  if (p.x > -27 && p.x < -15 && p.z > -21 && p.z < -9) return p.y > 0.2 ? 'wood' : 'dirt';
  if (p.x > 15 && p.x < 19.5 && p.z > -17.5 && p.z < -13.5) return 'wood';
  if (S.at(0, p.x, p.z) > 0.5 || S.at(3, p.x, p.z) > 0.5) return 'dirt';
  if (S.at(1, p.x, p.z) > 0.5) return 'gravel';
  return 'grass';
}

/* ---------- Ambiance : nuit de lune, brume basse, couleurs éteintes ---------- */
const ATMO_FERME = Object.assign({}, ATMO_DEFAULT, {
  sun: [0.35, 0.58, -0.45], sunColor: 0x9fb4dc, sunI: 0.75, vmSun: 0x8fa4cc,
  fog: [0.055, 0.07, 0.095], fogD: 0.013, fogH: [5, 0], fogSun: 0.15,
  hemi: [0x2c3a56, 0x16140f, 0.42], vmHemi: [0x31405e, 0x16140f],
  sky: {
    zen: [0.006, 0.01, 0.024], mid: [0.02, 0.028, 0.05], hor: [0.06, 0.07, 0.095], gnd: [0.02, 0.02, 0.02],
    glow: [0.22, 0.27, 0.4], halo: [0.45, 0.5, 0.65], disk: [3.2, 3.4, 3.8], cloudLo: [0.04, 0.045, 0.06], cloudHi: [0.14, 0.15, 0.2], cloud: [0.6, 0.9, 0.55],
    ridge: [0, 0, 0], ridgeSnow: [1, 1, 1], ridgeRock: [0.5, 0.5, 0.5],
  },
  // (6.4.0 : plus d'HDRI de jour ; de rigueur la nuit, 01-core.js : celle du parc bleuissait le décor)
  envGround: 0x0c0d10, hdri: null, lit: true, lamps: 1.6,
  bounce: [0.5, 0.55, 0.7], dust: [0.3, 0.32, 0.38], motes: [0.45, 0.48, 0.6],
  grade: { lo: [0.86, 0.95, 1.16], hi: [1.02, 0.98, 0.9], exp: 1.35, sat: 0.72, con: 1.08, lift: 0.07 }, rays: [0.3, 0.34, 0.45],
  impact: [0.35, 0.33, 0.3], wind: [420, 0.06], winLit: 0.7,
  body: [0.042, 0.052, 0.074], // contour des corps au clair de lune (skNightPatch, 06e-gear.js)
  bloom: [0.6, 0.6, 0.7], aoFloor: 0.22, raysThr: 9, raysCap: 1, satExp: 1.6, interior: [2.2, 0.35, 0.45],
});

/* ---------- Définition de la carte (voir MAP_DEFS dans 02-map.js et 02z-load.js) ---------- */
MAP_DEFS.ferme = {
  type: 'close', zombie: true, only: ['zombie'], night: true,
  bounds: { x0: -32, x1: 32, z0: -34, z1: 34 },
  textures: ['plaster', 'slate', 'asphalt', 'sand', 'stone', 'rooftiles', 'concrete', 'pavers', 'lawn', 'pathgravel', 'wood', 'paintwood', 'steel', 'timber', 'bark', 'dirt', 'canvas', 'crate', 'burlap', 'cardboard', 'ashlar', 'rollshutter'],
  surfaces: ['hedge', 'ripple', 'parpaing', 'logend'], // logend : le bois de bout du bûcher (02i-hiver.js), ailleurs réservé aux cartes enneigées
  // nuit à la campagne (les sons de Val-Blanc : vent, corneilles, bois qui craque) : la charpente de la grange et l'éolienne grincent
  sound: { pack: 'amb_givre', bed: 0.24, spots: [
    { id: 'a_gust', every: [10, 24], gain: 0.38, dist: [4, 12], y: [3, 8] },
    { id: 'a_crow', every: [28, 70], gain: 0.28, dist: [40, 90], y: [8, 18] },
    { id: 'a_creak', every: [16, 40], gain: 0.3, at: () => new V3(-21, 5, -15), ref: 14, roll: 0.6 },
    { id: 'a_creak', every: [30, 80], gain: 0.22, at: () => new V3(FRM_PUMP[0], 8, FRM_PUMP[1]), ref: 18, roll: 0.6 },
  ],
    // (6.4.0, la nuit s'entend : 09ib-survie-son.js) des grillons sur les champs, des grenouilles à l'abreuvoir (banques calculées, avec le
    // raclement des rampants) ; le groupe 'cri' se tait tant qu'un mort est à moins de 12 m de l'auditeur
    synth: { z_cricket: () => sonCricketBank(), z_frog: () => sonFrogBank(), z_scrape: () => sonScrapeBank() },
    loops: [
      { id: 'z_cricket', p: [-24, 0.3, 4], gain: 0.75, ref: 6, roll: 1.2, max: 80, grp: 'cri' },
      { id: 'z_cricket', p: [-21, 0.3, 22], gain: 0.75, ref: 6, roll: 1.2, max: 80, grp: 'cri' },
      { id: 'z_cricket', p: [21, 0.3, 6], gain: 0.75, ref: 6, roll: 1.2, max: 80, grp: 'cri' },
      { id: 'z_cricket', p: [26, 0.3, 21], gain: 0.75, ref: 6, roll: 1.2, max: 80, grp: 'cri' },
      { id: 'z_frog', p: [FRM_PUMP[0] - 2.2, 0.4, FRM_PUMP[1] + 1.4], gain: 0.5, ref: 4, roll: 1.4, max: 60, grp: 'cri' },
    ] },
  kit: () => fdKit(),
  materials: (M) => { makeFdMaterials(M); M('logend', { tex: 'logend', macro: 0.15 }); },
  art: { cam: [16, 3.2, 26], look: [-2, 2.4, 0], fov: 55 },
  skyPhoto: { key: 'kloppenheim_02', rot: 0.3, gain: 0.16 }, // ciel étoilé et halo de lune (comme Val-Blanc)
  grass: {
    dens: 55, pad: 10,
    // (pad : l'herbe déborde des bornes de 10 m, en s'éclaircissant ; elle s'arrêtait net au pied du premier rang d'arbres)
    density: (x, z) => { const S = FRM.splat; if (!S) return 0; const k = Math.max(S.at(0, x, z), S.at(1, x, z), S.at(2, x, z), S.at(3, x, z) * 1.2), o = Math.max(Math.abs(x) - 32, Math.abs(z) - 34, 0); return clamp((0.75 - k) * 2, 0, 1) * (1 - 0.7 * smoothstep(0, 10, o)); },
    height: (x, z, r) => 0.16 + 0.22 * r,
    colors: [[0.05, 0.08, 0.03], [0.14, 0.2, 0.08], [0.24, 0.26, 0.14]],
    wind: [0.9, 0.8, 0.3], width: 0.012, amb: 0.3, seed: 4141,
  },
  landmarks: [[-21, 8.4, -15, 'grange'], [0, 8.6, 0, 'maison'], [FRM_SILO[0], 13.5, FRM_SILO[1], 'silo']],
  splat: { x0: -64, z0: -64, w: 128, d: 128, ppm: 4 },
  far: 220,
  build() { bendInit(MAP); fermeLevel(); }, // champ de souplesse : le maïs et les herbes s'écartent au passage
  update(t, dt) { floraUpdate(t, dt); fermeUpdate(dt); },
  unload() { bendClear(); VIE.mats.length = 0; FRM.splat = null; FRM.R = null; FRM.smk = 0; },
  // apparitions des survivants : dans la maison et sur la véranda (miroir inutile : un seul camp)
  spawns: [[-3.5, 2.5], [-1.5, 2.5], [2.5, 2.0], [3.5, -1.5], [-3.5, -1.0], [-1.5, 5.6], [0.5, 5.6], [-4.4, 5.6]],
  // caisses de munitions (08n-ravitaillement.js) : à l'étage, sous le fenil, dans l'appentis, sur la véranda (la caisse de la salle se paie en points)
  ammo: [[4.4, FRM_H.SL, -3.75, 0], [-26.3, 0, -18.5, Math.PI / 2], [17.2, 0, -13.92, Math.PI], [0.9, 0.3, 4.85, Math.PI]],
  // où naissent les morts : sous les arbres de la lisière, tout autour
  zspawns: [[-29, 30], [-10, 32], [10, 32], [29, 30], [30, 12], [30, -8], [29, -30], [8, -32], [-8, -32], [-29, -30], [-30, -6], [-30, 14], [-29, -24], [24, -31]],
  poi: [[0, 0, 0, 'M'], [-3, 0, 6, 'M'], [-21, 0, -12, 'L'], [17, 0, -15, 'E'], [9, 0, 6, 'E'], [-8, 0, 10, 'L']],
  lane: (x) => (x < -8 ? 'L' : x > 8 ? 'E' : 'M'),
  sniper: [-3.5, FRM_H.SL, 2.5], coverZ: 30, heli: [26, 28], cam: 34,
  surface: (p) => fermeSurface(p),
  // maïs debout (09ib-survie-mais.js) : où il est, l'emprise de sa grille, sa hauteur (au-dessus, le regard passe)
  corn: { at: (x, z) => FRM.inCorn(x, z), x0: -31.5, x1: -15, z0: -4.5, z1: 30.5, top: 2.2 },
  // pièces de la survie (08m-barricades.js : survRoomAt) : chaque bâtiment est la sienne
  rooms: [['maison', -6, 6, -4.5, 4.5], ['grange', -27, -15, -21, -9], ['appentis', 15, 19.5, -17.5, -13.5]],
  zones: [
    [_t('Maison'), -6, 6, -4.5, 4.5], [_t('Véranda'), -5.5, 2, 4.5, 7.2], [_t('Grange'), -27, -15, -21, -9], [_t('Appentis'), 15, 19.5, -17.5, -13.5],
    [_t('Cour'), -12, 14, -8, 14], [_t('Champs'), -32, -12, -6, 32], [_t('Champs'), 14, 32, -6, 32], [_t('Chemin'), -3, 3, 14, 34], [_t('Lisière'), -32, 32, -34, 34],
  ],
  // textes de la survie propres à la ferme : le véhicule à réparer est le 4x4 de la cour
  surv: {
    truckLabel: _t('Réparer le 4x4'), truckDone: _t('Le 4x4 démarre'), holdTxt: _t('Tenez près du 4x4 : {0} s'), joinTxt: _t('Rejoignez le 4x4'),
    flee: _t('Fuyez : tous au 4x4'), need: _t('Pour fuir, rétablissez le courant et réparez le 4x4'),
    ammoHint: _t('Munitions basses : des caisses à l\u0027étage, sous le fenil, dans l\u0027appentis et sur la véranda'),
    pits: [[9, 9, 1.0, 0.85]], // le puits de la cour (x, z, rayon, margelle) : un mort poussé contre lui y tombe (07ga-corps-a-corps.js)
    // les hordes sortent du bois par l'un de ses quatre côtés : les points d'apparition (zspawns) à moins de hordeR m de chacun
    hordes: [{ n: _t('la lisière nord'), x: 0, z: -32 }, { n: _t('le chemin'), x: 0, z: 33 }, { n: _t('le maïs'), x: -30, z: 14 }, { n: _t('les chaumes'), x: 30, z: 12 }],
    hordeR: 19,
    // les cartes de la nuit (09ib-survie-cartes.js) : brouillard, sortie du maïs, meute de coureurs, dormeurs des croix
    cards: ['brume', 'moisson', 'battue', 'epouv'],
    // largages : sur les chaumes et dans la cour, jamais dans le maïs ; dans le champ, pas sous les premiers arbres (FRM_IN)
    drops: [[16, 28, -4, 26], [-12, 14, -8, 14]],
    dropOk: (x, z) => FRM_IN(x, z) < 0.8,
  },
  atmo: ATMO_FERME,
};
