/* ==========================================================================
   HOLLOWAY : LE NÉCESSAIRE DE LA FERME (Breachline 6.4.0, carte 02yo-ferme.js). Silo à grain, éolienne de pompage, épouvantail, balles
   rondes, maïs sec sur pied et chaumes, arbres morts, souches et troncs couchés, poulailler, puits creux à treuil, lampe de grange à col de
   cygne, lampe de cour sur poteau, abreuvoir, vieux tracteur, lit, cuisinière, évier. Chaque prefab est posé sur y = 0, son devant vers +z
   (comme ceux de 02f-props.js) ; ses collisions sont dans le prefab.
   ========================================================================== */
const FRMK = { straw: [0.8, 0.68, 0.42], rust: [0.42, 0.24, 0.16] };

/* Collision d'un fût vertical (silo, citerne) : trois boîtes en croix qui restent dans le cercle (une seule boîte en débordait aux angles) */
function frmColDisc(M, r, y0, y1, m = 'concrete') {
  M.col(-r * 0.95, r * 0.95, y0, y1, -r * 0.34, r * 0.34, m);
  M.col(-r * 0.34, r * 0.34, y0, y1, -r * 0.95, r * 0.95, m);
  M.col(-r * 0.7, r * 0.7, y0, y1, -r * 0.7, r * 0.7, m);
}

/* ---------- Silo à grain : fût de douves de béton cerclé d'acier, dôme de tôle, évent, échelle à crinoline (côté +z), goulotte au pied ---------- */
PF.frmSilo = (h = 11, r = 2.3) => prefab(`frmSilo${h}_${r}`, (M) => {
  M.local(1); M.aoFn = (x, y) => lerp(0.55, 1, smoothstep(0, 2.5, y));
  M.color([0.74, 0.72, 0.68]); M.cyl('concrete', r, h, 24, { caps: '' });
  M.aoFn = null;
  M.color([0.34, 0.31, 0.28]); M.cls = 1;
  for (let y = 0.7; y < h - 0.4; y += 0.85) { M.save().move(0, y, 0); M.cyl('steel', r + 0.022, 0.045, 24, { caps: '' }); M.restore(); }
  M.cls = 0;
  M.color([0.58, 0.58, 0.56]);
  M.save().move(0, h, 0); M.lathe('steel', [[r + 0.1, -0.08], [r + 0.08, 0.02], [r * 0.86, r * 0.22], [r * 0.6, r * 0.42], [r * 0.3, r * 0.56], [0.3, r * 0.6], [0, r * 0.6]], 24, { sharp: 0.8 }); M.restore();
  M.save().move(0, h + r * 0.6 - 0.02, 0); M.cyl('steel', 0.26, 0.36, 10); M.restore();
  M.save().move(0, h + r * 0.6 + 0.34, 0); M.lathe('steel', [[0.42, 0], [0.3, 0.14], [0, 0.2]], 10); M.restore();
  // échelle à crinoline
  const zl = r + 0.2; M.color([0.3, 0.29, 0.27]); M.cls = 1;
  for (const sx of [-1, 1]) M.boxB('steel', sx * 0.23 - 0.02, sx * 0.23 + 0.02, 0.4, h + 0.35, zl - 0.02, zl + 0.02);
  M.cls = 2;
  for (let y = 0.6; y < h + 0.2; y += 0.3) M.boxB('steel', -0.23, 0.23, y - 0.012, y + 0.012, zl - 0.012, zl + 0.012);
  for (let y = 2.6; y < h + 0.2; y += 0.9) { const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push([Math.cos(a) * 0.38, y, zl + Math.sin(a) * 0.38]); } M.tube('steel', 0.012, pts, 3); }
  for (const a of [0.3, Math.PI / 2, Math.PI - 0.3]) M.boxB('steel', Math.cos(a) * 0.38 - 0.01, Math.cos(a) * 0.38 + 0.01, 2.6, h + 0.2, zl + Math.sin(a) * 0.38 - 0.01, zl + Math.sin(a) * 0.38 + 0.01);
  for (const sx of [-1, 1]) M.boxB('steel', sx * 0.23 - 0.015, sx * 0.23 + 0.015, 0.4, 0.44, r - 0.02, zl);
  M.cls = 0;
  // goulotte de vidange (côté +x), trappe de visite
  M.color([0.46, 0.44, 0.4]);
  M.save().move(r - 0.05, 0.9, 0).rotZ(-0.6); M.boxB('steel', -0.16, 0.16, 0, 0.9, -0.18, 0.18, { bevel: 0.02 }); M.restore();
  M.boxB('steel', r - 0.1, r + 0.05, 0.5, 1.3, -0.35, 0.35, { bevel: 0.02 });
  M.color(FRMK.rust); M.cls = 1; M.boxB('steel', -0.32, 0.32, 1.1, 1.8, r - 0.01, r + 0.03); M.cls = 0;
  frmColDisc(M, r, 0, h + 1.2);
  M.col(r - 0.1, r + 0.7, 0, 1.4, -0.38, 0.38, 'metal');
  M.occ(-r * 0.7, r * 0.7, 0, h, -r * 0.7, r * 0.7, 1);
});

/* ---------- Éolienne de pompage : pylône en treillis (quatre jambes qui se resserrent), plateforme, roue de 18 pales face à +z, gouvernail,
   tringle de pompe jusqu'au pied ---------- */
PF.frmWindpump = (h = 9) => prefab(`frmWindpump${h}`, (M) => {
  const b = 1.2, t = 0.28, leg = (sx, sz, y) => [sx * lerp(b, t, y / h), y, sz * lerp(b, t, y / h)];
  const sides = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]];
  M.local(1); M.color([0.4, 0.38, 0.34]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.tube('steel', 0.045, [leg(sx, sz, 0), leg(sx, sz, h)], 5);
  M.cls = 1;
  for (let y = 1.6; y < h - 0.3; y += 1.6) for (const [a, c] of sides) M.tube('steel', 0.02, [leg(a[0], a[1], y), leg(c[0], c[1], y)], 4);
  M.cls = 2;
  for (let y = 0; y < h - 1.7; y += 1.6) for (const [a, c] of sides) { M.tube('steel', 0.012, [leg(a[0], a[1], y), leg(c[0], c[1], y + 1.6)], 3); M.tube('steel', 0.012, [leg(c[0], c[1], y), leg(a[0], a[1], y + 1.6)], 3); }
  M.cls = 0;
  M.color([0.36, 0.3, 0.24]); M.boxB('wood', -0.5, 0.5, h - 0.06, h, -0.5, 0.5);
  M.color([0.3, 0.3, 0.3]); M.save().move(0, h, 0); M.cyl('steel', 0.12, 0.42, 8); M.restore();
  M.boxB('steel', -0.11, 0.11, h + 0.38, h + 0.64, -0.55, 0.35, { bevel: 0.02 });
  const cy = h + 0.52, cz = -0.62, R1 = 1.5;
  M.color([0.55, 0.55, 0.52]); M.save().move(0, cy, cz).rotX(Math.PI / 2); M.cyl('steel', 0.15, 0.14, 10); M.restore();
  M.color([0.64, 0.62, 0.58]); M.cls = 1;
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; M.save().move(0, cy, cz - 0.06).rotZ(a).move(0, R1 * 0.64, 0).rotY(0.4); M.boxB('steel', -0.1, 0.1, -R1 * 0.36, R1 * 0.36, -0.005, 0.005); M.restore(); }
  for (const rr of [R1 * 0.34, R1 * 0.98]) { const pts = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; pts.push([Math.cos(a) * rr, cy + Math.sin(a) * rr, cz - 0.05]); } M.tube('steel', 0.016, pts, 4); }
  M.cls = 0;
  M.color([0.5, 0.48, 0.44]); M.tube('steel', 0.03, [[0, cy, 0.2], [0, cy + 0.04, 1.6]], 5);
  M.boxB('steel', -0.008, 0.008, cy - 0.42, cy + 0.62, 1.35, 2.35);
  M.color([0.28, 0.28, 0.28]); M.cls = 1; M.cyl('steel', 0.02, h, 4, { caps: '' }); M.boxB('steel', -0.12, 0.12, 0, 0.6, -0.12, 0.12, { bevel: 0.02 }); M.cls = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.col(sx * b - 0.1, sx * b + 0.1, 0, 2.2, sz * b - 0.1, sz * b + 0.1, 'metal');
});

/* ---------- Abreuvoir de tôle galvanisée (demi-fût sur pieds), eau sombre ---------- */
PF.frmTrough = (L = 2.2) => prefab('frmTrough' + L, (M) => {
  M.local(1); M.color([0.6, 0.62, 0.62]);
  M.save().move(-L / 2, 0.62, 0).rotZ(-Math.PI / 2); M.cyl('steel', 0.36, L, 12, { a0: Math.PI / 2, a1: Math.PI * 1.5 }); M.restore();
  for (const sx of [-1, 1]) { M.save().move(sx * L / 2, 0.62, 0).rotZ(-Math.PI / 2); M.cyl('steel', 0.36, 0.02, 12, { a0: Math.PI / 2, a1: Math.PI * 1.5, side: false }); M.restore(); }
  M.color([0.05, 0.07, 0.08]); M.boxB('dark', -L / 2 + 0.03, L / 2 - 0.03, 0.5, 0.52, -0.3, 0.3);
  M.color([0.36, 0.34, 0.3]); for (const sx of [-1, 1]) M.boxB('steel', sx * (L / 2 - 0.2) - 0.03, sx * (L / 2 - 0.2) + 0.03, 0, 0.32, -0.3, 0.3);
  M.col(-L / 2, L / 2, 0, 0.64, -0.37, 0.37, 'metal');
});

/* ---------- Épouvantail : poteau et traverse, chemise rouge délavée, pantalon de toile, tête de jute, chapeau de paille, paille aux poignets ---------- */
PF.frmScarecrow = (seed = 1) => prefab('frmScarecrow' + seed, (M) => {
  const R = rngOf(seed * 31 + 7); M.local(1);
  M.color([0.42, 0.33, 0.24]); M.boxB('wood', -0.04, 0.04, 0, 2.15, -0.04, 0.04); M.boxB('wood', -0.78, 0.78, 1.6, 1.68, -0.035, 0.035);
  M.color([0.5, 0.2, 0.15]); M.boxB('canvas', -0.24, 0.24, 1.0, 1.7, -0.15, 0.15, { bevel: 0.05 });
  for (const sx of [-1, 1]) { M.save().move(sx * 0.2, 1.64, 0).rotZ(-sx * (Math.PI / 2 - 0.05)); M.cyl('canvas', 0.085, 0.5, 7, { r1: 0.07 }); M.restore(); }
  M.color([0.28, 0.3, 0.36]); for (const sx of [-1, 1]) M.boxB('canvas', sx * 0.12 - 0.09, sx * 0.12 + 0.09, 0.42, 1.04, -0.1, 0.1, { bevel: 0.03 });
  M.color([0.66, 0.56, 0.4]); M.save().move(0, 1.7, 0); M.lathe('burlap', [[0, 0], [0.1, 0.02], [0.15, 0.12], [0.14, 0.24], [0.08, 0.32], [0, 0.34]], 10); M.restore();
  M.color([0.08, 0.07, 0.06]); M.cls = 1; for (const sx of [-1, 1]) M.boxB('dark', sx * 0.06 - 0.022, sx * 0.06 + 0.022, 1.92, 1.95, 0.135, 0.15); M.boxB('dark', -0.06, 0.06, 1.8, 1.815, 0.13, 0.145); M.cls = 0;
  M.color([0.8, 0.68, 0.4]); M.save().move(0, 1.97, 0).rotZ(R.range(-0.18, 0.18)).rotX(R.range(-0.1, 0.1));
  M.lathe('burlap', [[0.34, 0], [0.33, 0.025], [0.14, 0.03], [0.13, 0.15], [0.09, 0.2], [0, 0.21]], 12); M.lathe('burlap', [[0.13, -0.002], [0.34, -0.002]], 12); M.restore();
  M.color(FRMK.straw); M.cls = 2;
  for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { const a = R.range(-0.7, 0.7); M.save().move(sx * 0.7, 1.64, 0).rotX(a).rotZ(sx * R.range(-0.5, 0.5)); M.boxB('burlap', -0.004, 0.004, -0.01, 0.01, 0, 0.16); M.restore(); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; M.save().move(Math.cos(a) * 0.08, 1.7, Math.sin(a) * 0.08).rotY(-a).rotZ(0.9); M.boxB('burlap', -0.004, 0.004, 0, 0.12, -0.008, 0.008); M.restore(); }
  M.cls = 0;
  M.col(-0.08, 0.08, 0, 2.15, -0.08, 0.08, 'wood');
});
/* (6.4.0) Croix nue : le poteau et la traverse d'un épouvantail dont il ne reste rien, des tours de corde aux poignets et à la taille, un
   bout qui pend. La carte Épouvantails y attache des morts endormis (FRM.scare, 02yo-ferme.js) */
PF.frmCross = () => prefab('frmCross', (M) => {
  M.local(1); M.color([0.4, 0.32, 0.24]);
  M.boxB('wood', -0.045, 0.045, 0, 2.25, -0.045, 0.045); M.boxB('wood', -0.82, 0.82, 1.56, 1.65, -0.04, 0.04);
  M.color([0.62, 0.52, 0.34]); M.cls = 2;
  for (const sx of [-1, 1]) M.boxB('canvas', sx * 0.56 - 0.05, sx * 0.56 + 0.05, 1.53, 1.68, -0.055, 0.055);
  M.boxB('canvas', -0.065, 0.065, 0.95, 1.05, -0.065, 0.065); M.boxB('canvas', 0.62, 0.636, 1.22, 1.53, -0.008, 0.008);
  M.cls = 0;
  M.col(-0.08, 0.08, 0, 2.25, -0.08, 0.08, 'wood');
});

/* ---------- Balle ronde de foin, couchée (axe x), cœur roulé plus sombre sur les faces ---------- */
PF.frmRoundBale = (seed = 1) => prefab('frmRoundBale' + seed, (M) => {
  const R = rngOf(seed * 13 + 5), r = 0.72, w = 1.2, k = R.range(-0.04, 0.04);
  M.local(1); M.color([0.8 + k, 0.68 + k, 0.42]);
  M.save().move(-w / 2, r, 0).rotZ(-Math.PI / 2); M.cyl('burlap', r, w, 18); M.restore();
  M.color([0.62 + k, 0.5 + k, 0.3]); M.cls = 1;
  for (const sx of [-1, 1]) { M.save().move(sx > 0 ? w / 2 : -w / 2 - 0.006, r, 0).rotZ(-Math.PI / 2); M.cyl('burlap', r * 0.55, 0.006, 14, { caps: sx > 0 ? 't' : 'b' }); M.restore(); }
  M.color([0.2, 0.28, 0.18]); for (const x of [-0.3, 0.3]) { M.save().move(x - 0.02, r, 0).rotZ(-Math.PI / 2); M.cyl('plastic', r + 0.006, 0.04, 18, { caps: '' }); M.restore(); }
  M.cls = 0;
  M.col(-w / 2, w / 2, 0, r * 1.9, -r * 0.82, r * 0.82, 'dirt');
});

/* ---------- Maïs sec sur pied (jamais récolté) : la plante peinte de l'herbier (case cornDry), en cartes croisées ---------- */
PF.frmCorn = (h = 1.9, seed = 1) => prefab(`frmCorn_${h}_${seed}`, (M) => {
  // trois cartes croisées de la case cornDry (02o-herbier.js : tige, feuilles, épi, panicule), légèrement penchées ; matière vivante : le vent
  // les agite, et le champ de souplesse (bendInit, MAP_DEFS.ferme.build) les écarte au passage des morts et des joueurs
  const R = rngOf(seed * 59 + 91), a0 = R() * Math.PI, la = R() * TAU, lean = R.range(0.03, 0.12), w = h * 0.5;
  M.save().local(1); M.cls = 2;
  for (let i = 0; i < 3; i++) {
    const a = a0 + (i * Math.PI) / 3 + R.range(-0.15, 0.15), c = (Math.cos(a) * w) / 2, s = (Math.sin(a) * w) / 2, hh = h * R.range(0.95, 1.04);
    const lx = Math.cos(la) * lean * hh, lz = Math.sin(la) * lean * hh;
    M.color([R.range(0.86, 1), R.range(0.82, 0.95), R.range(0.7, 0.86)]);
    leafQuad(M, 'leafA', [[-c, 0, -s], [c, 0, s], [c + lx, hh, s + lz], [-c + lx, hh, -s + lz]], HERB.cornDry, { up: 0.5, w: [0, 0, 1, 1], ao: [0.5, 0.5, 1, 1] });
  }
  M.restore();
});
/* Chaume (champ moissonné) : touffe d'herbe haute très courte, teinte paille */
PF.frmStubble = (seed = 1) => PF.clump('grassT', 'leafB', 0.35, 0.28, 2, seed, { tint: [0.95, 0.8, 0.5] });

/* ---------- Arbre mort : tronc gris nu, branches tordues qui se divisent (silhouette dans la brume) ---------- */
PF.frmDeadTree = (h = 9, seed = 1) => prefab(`frmDeadTree${h}_${seed}`, (M) => {
  const R = rngOf(seed * 211 + 3), tr = 0.16 + h * 0.016, lean = R.range(0.1, 0.6), ld = R() * TAU, path = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; path.push([Math.cos(ld) * lean * t * t + Math.sin(t * 6 + seed) * 0.08, t * h * 0.82, Math.sin(ld) * lean * t * t + Math.cos(t * 5 + seed) * 0.08]); }
  M.save().color([0.62, 0.6, 0.58]).local(1); M.aoFn = (x, y) => lerp(0.55, 1, smoothstep(0, 1.6, y));
  M.sweep('bark', circleShape(1, 8), path, { scale: (t) => tr * (1 + 1.2 * Math.pow(1 - t, 7)) * (1 - 0.6 * t), uAround: 0.7 });
  M.aoFn = null;
  const nb = 5 + Math.floor(R() * 3);
  for (let i = 0; i < nb; i++) {
    const t = R.range(0.35, 0.95), p = path[Math.round(t * 10)], a = (i / nb) * TAU + R() * 0.8, d = R.range(1.4, 3.0) * (1.2 - t * 0.5), up = R.range(0.6, 1.8);
    const e = [p[0] + Math.cos(a) * d, p[1] + up, p[2] + Math.sin(a) * d], m = [p[0] + Math.cos(a) * d * 0.5, p[1] + up * 0.35 + 0.2, p[2] + Math.sin(a) * d * 0.5];
    M.tube('bark', tr * (0.5 - t * 0.25), [p, m, e], 5, { scale: (k) => 1 - k * 0.8 });
    for (let j = 0; j < 2; j++) { const b = a + R.range(-1, 1), dd = d * R.range(0.3, 0.55), q = [e[0] + Math.cos(b) * dd, e[1] + R.range(0.2, 0.9), e[2] + Math.sin(b) * dd]; M.cls = 1; M.tube('bark', tr * 0.12, [m, e, q], 3, { scale: (k) => 1 - k * 0.85 }); M.cls = 0; }
  }
  M.restore();
  M.col(-tr * 0.8, tr * 0.8, 0, h * 0.6, -tr * 0.8, tr * 0.8, 'wood');
});
/* Souche : tronc scié court, cernes clairs dessus, racines qui plongent */
PF.frmStump = (seed = 1) => prefab('frmStump' + seed, (M) => {
  const R = rngOf(seed * 17 + 9), r = R.range(0.22, 0.38), h = R.range(0.3, 0.6);
  M.local(1); M.color([0.58, 0.52, 0.46]); M.cyl('bark', r, h, 9, { r1: r * 0.92, caps: '' });
  M.color([0.7, 0.58, 0.42]); M.save().move(0, h, 0); M.cyl('wood', r * 0.92, 0.01, 9, { caps: 't' }); M.restore();
  M.color([0.5, 0.45, 0.4]); M.cls = 1;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + R() * 0.6; M.tube('bark', r * 0.28, [[Math.cos(a) * r * 0.6, h * 0.4, Math.sin(a) * r * 0.6], [Math.cos(a) * (r + 0.25), 0.05, Math.sin(a) * (r + 0.25)], [Math.cos(a) * (r + 0.45), -0.08, Math.sin(a) * (r + 0.45)]], 4, { scale: (k) => 1 - k * 0.7 }); }
  M.cls = 0;
  M.col(-r, r, 0, h, -r, r, 'wood');
});
/* Tronc couché (axe x), bouts sciés ou cassés, mousse sur le dessus */
PF.frmLog = (L = 4, r = 0.3, seed = 1) => prefab(`frmLog${L}_${r}_${seed}`, (M) => {
  const R = rngOf(seed * 23 + 1);
  M.local(1); M.color([0.56, 0.5, 0.44]);
  M.save().move(-L / 2, r * 0.9, 0).rotZ(-Math.PI / 2); M.cyl('bark', r, L, 9, { r1: r * 0.8, caps: '' }); M.restore();
  M.color([0.66, 0.55, 0.4]); M.cls = 1;
  M.save().move(-L / 2, r * 0.9, 0).rotZ(-Math.PI / 2); M.cyl('wood', r, 0.01, 9, { caps: 'b' }); M.restore();
  M.save().move(L / 2 - 0.01, r * 0.9, 0).rotZ(-Math.PI / 2); M.cyl('wood', r * 0.8, 0.01, 9, { caps: 't' }); M.restore();
  M.color([0.3, 0.4, 0.2]); M.cls = 2;
  for (let i = 0; i < 5; i++) { const x = R.range(-L / 2 + 0.3, L / 2 - 0.3); M.boxB('burlap', x - 0.2, x + 0.2, r * 1.75, r * 1.8, -r * 0.4, r * 0.4); }
  M.cls = 0;
  M.col(-L / 2, L / 2, 0, r * 1.8, -r * 0.9, r * 0.9, 'wood');
});

/* ---------- Poulailler : cabane sur pieds, toit de tôle à un pan, rampe, enclos grillagé (piquets et fils) ---------- */
PF.frmCoop = () => prefab('frmCoop', (M) => {
  M.local(1);
  M.color([0.62, 0.55, 0.46]);
  M.boxB('paintwood', -0.9, 0.9, 0.55, 1.75, -0.65, 0.65, { bevel: 0.01 });
  M.color([0.4, 0.33, 0.26]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.boxB('wood', sx * 0.82 - 0.05, sx * 0.82 + 0.05, 0, 0.6, sz * 0.58 - 0.05, sz * 0.58 + 0.05);
  M.color([0.5, 0.5, 0.48]); M.save().move(0, 1.75, 0).rotX(-0.22); M.boxB('corrugated', -1.05, 1.05, 0.0, 0.03, -0.85, 0.85); M.restore();
  M.color([0.06, 0.05, 0.05]); M.boxB('dark', -0.2, 0.2, 0.6, 0.95, 0.65, 0.66);
  M.color([0.48, 0.4, 0.3]); M.save().move(0, 0.6, 0.66).rotX(0.62); M.boxB('wood', -0.18, 0.18, -0.02, 0.0, 0, 1.0); M.restore();
  M.cls = 2; for (let i = 0; i < 6; i++) { M.save().move(0, 0.6, 0.66).rotX(0.62); M.boxB('wood', -0.17, 0.17, 0.0, 0.018, 0.12 + i * 0.15, 0.14 + i * 0.15); M.restore(); }
  // enclos devant (+z) : piquets, deux fils et le grillage (fils serrés, détail). Sa porte pend ouverte, à angle droit vers l'extérieur : les
  // morts y entrent. Fermé, l'enclos était un refuge : on sautait par-dessus le grillage de 1,15 m, que les morts n'enjambent pas et par-dessus
  // lequel ils ne frappent pas (leur coup part à 1,1 m, 07ga-corps-a-corps.js). Le passage (92 cm) est en face d'une colonne du réseau.
  const zx = [0.75, 2.6], xs = [-1.2, 1.2], g0 = -0.6, g1 = 0.4, gz = zx[1] + 0.04, gw = g1 - g0 - 0.08;
  M.color([0.42, 0.35, 0.27]); M.cls = 1;
  for (const x of [-1.2, g0, g1, 1.2]) M.boxB('wood', x - 0.03, x + 0.03, 0, 1.15, zx[1] - 0.03, zx[1] + 0.03);
  for (const sx of xs) for (const z of [1.65, zx[1]]) M.boxB('wood', sx - 0.03, sx + 0.03, 0, 1.15, z - 0.03, z + 0.03);
  // la porte, sur le piquet de gauche : deux montants, trois traverses et une écharpe
  M.color([0.47, 0.4, 0.31]);
  for (const z of [gz + 0.025, gz + gw - 0.025]) M.boxB('wood', g0 - 0.02, g0 + 0.02, 0.06, 1.1, z - 0.025, z + 0.025);
  for (const y of [0.08, 0.58, 1.05]) M.boxB('wood', g0 - 0.02, g0 + 0.02, y, y + 0.05, gz, gz + gw);
  M.tube('wood', 0.015, [[g0, 0.13, gz + 0.06], [g0, 1.03, gz + gw - 0.06]], 4);
  M.color([0.5, 0.5, 0.48]); M.cls = 2;
  for (let y = 0.1; y < 1.12; y += 0.12) {
    M.tube('steel', 0.004, [[xs[0], y, zx[1]], [g0, y, zx[1]]], 3); M.tube('steel', 0.004, [[g1, y, zx[1]], [xs[1], y, zx[1]]], 3);
    for (const sx of xs) M.tube('steel', 0.004, [[sx, y, zx[0]], [sx, y, zx[1]]], 3);
    if (y > 0.12 && y < 1.05) M.tube('steel', 0.004, [[g0, y, gz], [g0, y, gz + gw]], 3);
  }
  for (let x = -1.2; x <= 1.21; x += 0.15) if (x <= g0 + 0.01 || x >= g1 - 0.01) M.tube('steel', 0.004, [[x, 0.05, zx[1]], [x, 1.1, zx[1]]], 3);
  for (let z = gz + 0.15; z < gz + gw - 0.05; z += 0.15) M.tube('steel', 0.004, [[g0, 0.1, z], [g0, 1.05, z]], 3);
  for (const sx of xs) for (let z = zx[0]; z <= zx[1] + 0.01; z += 0.15) M.tube('steel', 0.004, [[sx, 0.05, z], [sx, 1.1, z]], 3);
  M.cls = 0;
  M.col(-0.9, 0.9, 0, 1.75, -0.65, 0.65, 'wood');
  M.col(xs[0] - 0.04, g0 + 0.04, 0, 1.15, zx[1] - 0.04, zx[1] + 0.04, 'wood'); M.col(g1 - 0.04, xs[1] + 0.04, 0, 1.15, zx[1] - 0.04, zx[1] + 0.04, 'wood');
  M.col(g0 - 0.03, g0 + 0.03, 0, 1.15, gz, gz + gw, 'wood');
  for (const sx of xs) M.col(sx - 0.04, sx + 0.04, 0, 1.15, zx[0], zx[1], 'wood');
});

/* ---------- Puits creux : margelle de pierre (dedans plus sombre, eau à 60 cm sous la margelle), deux montants, treuil à manivelle, corde et
   seau, petit toit à deux pans de tuiles ---------- */
PF.frmWell = () => prefab('frmWell', (M) => {
  const ro = 0.85, ri = 0.62, hh = 0.85;
  M.local(1); M.color([0.72, 0.7, 0.66]);
  M.lathe('stone', [[ro, 0], [ro, hh - 0.04], [ro - 0.03, hh], [ri + 0.03, hh], [ri, hh - 0.04], [ri, 0.26]], 18, { sharp: 0.6 });
  M.color([0.3, 0.3, 0.3]); M.lathe('stone', [[ri - 0.001, 0.26], [ri - 0.001, 0.6]], 18);
  M.color([0.03, 0.05, 0.06]); M.save().move(0, 0.25, 0); M.cyl('dark', ri, 0.01, 18, { caps: 't' }); M.restore();
  M.color([0.44, 0.34, 0.25]);
  for (const sx of [-1, 1]) M.boxB('wood', sx * 0.75 - 0.06, sx * 0.75 + 0.06, hh - 0.1, 2.35, -0.06, 0.06);
  M.save().move(-0.75, 1.62, 0).rotZ(-Math.PI / 2); M.cyl('wood', 0.07, 1.5, 8); M.restore();
  M.color([0.3, 0.3, 0.3]); M.tube('steel', 0.016, [[0.81, 1.62, 0], [0.95, 1.62, 0], [0.95, 1.4, 0.04], [1.08, 1.4, 0.04]], 4);
  M.color([0.55, 0.48, 0.36]); M.cls = 1;
  M.save().move(-0.2, 1.62, 0).rotZ(-Math.PI / 2); M.cyl('burlap', 0.085, 0.35, 8); M.restore();
  M.save().move(0.0, 1.08, 0.0); M.cyl('burlap', 0.008, 0.5, 3, { caps: '' }); M.restore();
  M.color([0.36, 0.34, 0.3]); M.save().move(0, 0.82, 0); M.lathe('steel', [[0.1, 0], [0.13, 0.24], [0.125, 0.26]], 10); M.restore();
  M.tube('steel', 0.006, [[-0.13, 1.06, 0], [0, 1.12, 0], [0.13, 1.06, 0]], 3);
  M.cls = 0;
  // toit : faîtière, deux pans de tuiles, dessous de planches
  M.color([0.4, 0.31, 0.23]); M.boxB('wood', -0.95, 0.95, 2.35, 2.45, -0.05, 0.05);
  for (const s of [1, -1]) {
    M.color([0.74, 0.5, 0.4]); M.quad('rooftiles', [-1.0, 2.1, s * 0.75], [1.0, 2.1, s * 0.75], [1.0, 2.5, 0], [-1.0, 2.5, 0], [0, 0.75, s * 0.4]);
    M.color([0.5, 0.42, 0.34]); M.quad('wood', [-1.0, 2.08, s * 0.75], [1.0, 2.08, s * 0.75], [1.0, 2.47, 0], [-1.0, 2.47, 0], [0, -0.75, -s * 0.4]);
  }
  M.col(-ro, ro, 0, hh, -ro, ro, 'concrete');
});

/* ---------- Lampe de grange à col de cygne (applique : platine contre le mur en z = 0, bras courbé, abat-jour émaillé) ; lumière cuite,
   rabattue vers le sol. tint : émail ---------- */
PF.frmBarnLight = (tint = [0.16, 0.26, 0.2]) => prefab('frmBarnLight' + tint.join(','), (M) => {
  M.local(1); M.color([0.2, 0.2, 0.2]); M.cls = 1;
  M.save().move(0, 0, 0.02).rotX(Math.PI / 2); M.cyl('steel', 0.07, 0.025, 10); M.restore();
  M.tube('steel', 0.02, [[0, 0, 0.03], [0, 0.12, 0.18], [0, 0.16, 0.38], [0, 0.08, 0.56], [0, -0.02, 0.6]], 5);
  M.color(tint); M.save().move(0, -0.06, 0.6); M.lathe('paint', [[0.24, -0.16], [0.22, -0.14], [0.09, -0.04], [0.04, 0.0], [0, 0.02]], 12, { sharp: 1.2 }); M.restore();
  M.color([0.9, 0.88, 0.82]); M.save().move(0, -0.064, 0.6); M.lathe('paint', [[0, 0.016], [0.04, -0.004], [0.09, -0.044], [0.215, -0.144]], 12, { sharp: 1.2 }); M.restore();
  M.save().move(0, -0.2, 0.6); M.cyl('lamp', 0.045, 0.07, 8); M.restore();
  M.cls = 0;
  M.lamp(0, -0.32, 0.6, [1.0, 0.72, 0.42], 3.4, 11, 0.85);
});
/* Lampe de cour : poteau de bois, traverse, lampe à col de cygne en tête (vers +z), câble d'arrivée ---------- */
PF.frmYardLight = () => prefab('frmYardLight', (M) => {
  M.local(1); M.color([0.46, 0.37, 0.28]); M.cyl('wood', 0.12, 7.2, 8, { r1: 0.09 });
  M.boxB('wood', -0.55, 0.55, 6.7, 6.8, -0.05, 0.05);
  M.color([0.85, 0.85, 0.8]); for (const x of [-0.42, 0.42]) { M.save().move(x, 6.8, 0); M.cyl('plastic', 0.035, 0.12, 6, { r1: 0.022 }); M.restore(); }
  M.color([0.3, 0.3, 0.3]); M.save().move(0, 4.6, 0.11); M.boxB('steel', -0.08, 0.08, 0, 0.28, -0.04, 0.04, { bevel: 0.01 }); M.restore();
  M.save().move(0, 6.0, 0.08); M.put(PF.frmBarnLight([0.18, 0.22, 0.2])); M.restore();
  M.col(-0.12, 0.12, 0, 7.2, -0.12, 0.12, 'wood');
});

/* ---------- (6.4.0) La cloche des champs, son poteau : chêne équarri, chapeau, étrier de fer forgé dont les paliers portent l'axe à 3,2 m
   (LURE_BELL, 09ib-survie-leurres.js) ; la corde pend du bout du levier (+z, 0,33 m) et se noue à un taquet du poteau. La cloche et son
   levier (PF.frmBell) se balancent à part : lureBellSite ---------- */
PF.frmBellPost = () => prefab('frmBellPost', (M) => {
  M.local(1); M.color([0.4, 0.34, 0.27]);
  M.boxB('wood', -0.075, 0.075, 0, 2.66, -0.075, 0.075, { bevel: 0.012 });
  M.color([0.33, 0.27, 0.21]); M.boxB('wood', -0.11, 0.11, 2.66, 2.71, -0.11, 0.11, { bevel: 0.01 });
  M.color([0.17, 0.15, 0.13]); M.boxB('steel', -0.25, 0.25, 2.71, 2.735, -0.04, 0.04);
  for (const s of [-1, 1]) { M.boxB('steel', s * 0.235 - 0.013, s * 0.235 + 0.013, 2.71, 3.25, -0.03, 0.03); M.save().move(s > 0 ? 0.22 : -0.25, 3.2, 0).rotZ(-Math.PI / 2); M.cyl('steel', 0.032, 0.03, 10); M.restore(); }
  M.color([0.62, 0.55, 0.42]); M.cls = 1;
  M.tube('burlap', 0.012, [[0, 3.18, 0.33], [0, 1.95, 0.335], [0, 1.26, 0.33], [0, 1.19, 0.13], [0, 1.2, 0.09]], 4);
  M.cls = 0;
  M.color([0.2, 0.19, 0.18]); M.boxB('steel', -0.06, 0.06, 1.16, 1.2, 0.075, 0.095);
  M.col(-0.075, 0.075, 0, 2.71, -0.075, 0.075, 'wood');
});
/* La cloche : fonte rouillée, bouche en bas, sous un joug de chêne ; l'axe en 0 (le long de x), le levier vers +z. Dehors du bord au
   cerveau, puis dedans */
PF.frmBell = () => prefab('frmBell', (M) => {
  M.local(1); M.color([0.36, 0.28, 0.2]); M.boxB('wood', -0.2, 0.2, -0.045, 0.06, -0.06, 0.06, { bevel: 0.01 });
  M.color([0.17, 0.15, 0.13]); M.save().move(-0.23, 0, 0).rotZ(-Math.PI / 2); M.cyl('steel', 0.018, 0.46, 8); M.restore();
  M.boxB('steel', -0.012, 0.012, -0.012, 0.012, 0.05, 0.345);
  M.color([0.22, 0.15, 0.11]);
  M.lathe('steel', [[0.172, -0.335], [0.166, -0.31], [0.142, -0.262], [0.116, -0.2], [0.102, -0.125], [0.097, -0.08], [0.078, -0.052], [0.002, -0.045],
    [0.002, -0.1], [0.07, -0.108], [0.088, -0.2], [0.122, -0.275], [0.15, -0.325], [0.16, -0.335], [0.172, -0.335]], 16, { sharp: 0.6 });
});

/* ---------- Vieux tracteur (rouge passé, rouille) : grandes roues arrière à crampons, petites roues avant, capot et calandre, cheminée,
   siège à ressort, volant, garde-boue, barre d'attelage. Avant vers -z ---------- */
PF.frmTractor = () => prefab('frmTractor', (M) => {
  const red = [0.5, 0.14, 0.1], dk = [0.12, 0.12, 0.12];
  M.local(1);
  for (const sd of [-1, 1]) { M.save().move(sd * 0.82, 0, 0.75); wheel(M, 0.78, 0.38, { side: sd, hub: 'steel', rim: [0.6, 0.12, 0.08], tread: 18 }); M.restore(); }
  for (const sd of [-1, 1]) { M.save().move(sd * 0.62, 0, -1.25); wheel(M, 0.38, 0.18, { side: sd, hub: 'steel', rim: [0.6, 0.12, 0.08], tread: 10 }); M.restore(); }
  M.color(dk); M.boxB('steel', -0.25, 0.25, 0.35, 0.62, -1.5, 0.8, { bevel: 0.02 }); M.save().move(-0.66, 0.38, -1.25).rotZ(-Math.PI / 2); M.cyl('steel', 0.05, 1.32, 6); M.restore();
  M.save().move(-0.66, 0.78, 0.75).rotZ(-Math.PI / 2); M.cyl('steel', 0.08, 1.32, 8); M.restore();
  M.color(red); M.boxB('paint', -0.34, 0.34, 0.6, 1.28, -1.62, 0.05, { bevel: 0.06 });
  M.color([0.42, 0.12, 0.09]); M.boxB('paint', -0.3, 0.3, 1.26, 1.34, -1.55, 0.0, { bevel: 0.03 });
  M.color(dk); M.boxB('steel', -0.3, 0.3, 0.64, 1.24, -1.66, -1.6);
  M.color([0.55, 0.55, 0.52]); M.cls = 1; for (let i = 0; i < 6; i++) M.boxB('steel', -0.27, 0.27, 0.7 + i * 0.09, 0.73 + i * 0.09, -1.665, -1.655); M.cls = 0;
  M.color([0.32, 0.3, 0.28]); M.boxB('steel', -0.4, 0.4, 0.55, 1.0, 0.05, 0.7, { bevel: 0.04 });
  M.color(dk); M.save().move(0.2, 1.28, -1.2); M.cyl('steel', 0.04, 0.95, 6); M.restore();
  M.color([0.2, 0.18, 0.16]); M.save().move(0.2, 2.22, -1.2); M.cyl('steel', 0.055, 0.04, 6); M.restore();
  for (const sd of [-1, 1]) { M.color(red); M.save().move(sd * 0.82, 0.78, 0.75).rotZ(sd * Math.PI / 2); M.cyl('paint', 0.88, 0.42, 12, { a0: -0.15, a1: Math.PI * 0.62, caps: '' }); M.restore(); }
  M.color(dk); M.save().move(0, 1.0, 0.62); M.tube('steel', 0.03, [[0, 0, 0], [0, 0.28, 0.12]], 4); M.restore();
  M.color([0.16, 0.15, 0.14]); M.save().move(0, 1.32, 0.78).rotX(-0.15); M.boxB('rubber', -0.24, 0.24, 0, 0.06, -0.2, 0.2, { bevel: 0.03 }); M.boxB('rubber', -0.22, 0.22, 0.04, 0.4, 0.18, 0.24, { bevel: 0.03 }); M.restore();
  M.color(dk); M.tube('steel', 0.025, [[0, 1.05, -0.05], [0, 1.38, 0.25]], 4);
  M.save().move(0, 1.4, 0.27).rotX(-0.9); M.lathe('steel', [[0.2, -0.012], [0.21, 0], [0.2, 0.012], [0.18, 0], [0.2, -0.012]], 14); M.restore();
  M.color(FRMK.rust); M.boxB('steel', -0.06, 0.06, 0.4, 0.5, 0.7, 1.4);
  M.col(-0.42, 0.42, 0, 1.36, -1.68, 0.1, 'metal');
  M.col(-1.03, 1.03, 0, 1.6, 0.05, 1.5, 'metal');
  M.col(-0.82, 0.82, 0, 0.78, -1.62, -0.9, 'metal');
});

/* ---------- Mobilier de la maison ---------- */
/* Lit de ferme (tête en -x, 2 x 1,4 m) : tête et pied de bois, matelas, couette, oreiller, couverture en travers */
PF.frmBed = (quilt = [0.5, 0.2, 0.18]) => prefab('frmBed' + quilt.join(','), (M) => {
  M.local(1); M.color([0.5, 0.36, 0.25]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.boxB('wood', sx * 0.98 - 0.04, sx * 0.98 + 0.04, 0, sx < 0 ? 1.05 : 0.72, sz * 0.68 - 0.04, sz * 0.68 + 0.04, { bevel: 0.01 });
  M.boxB('wood', -1.0, -0.96, 0.35, 0.98, -0.66, 0.66); M.boxB('wood', 0.96, 1.0, 0.3, 0.66, -0.66, 0.66);
  for (const sz of [-1, 1]) M.boxB('wood', -0.94, 0.94, 0.25, 0.38, sz * 0.68 - 0.03, sz * 0.68 + 0.03);
  M.color([0.86, 0.84, 0.78]); M.boxB('canvas', -0.94, 0.94, 0.36, 0.54, -0.64, 0.64, { bevel: 0.05 });
  M.color(quilt); M.boxB('canvas', -0.4, 0.97, 0.52, 0.6, -0.68, 0.68, { bevel: 0.03 });
  M.color([0.9, 0.88, 0.84]); M.boxB('canvas', -0.9, -0.5, 0.54, 0.66, -0.5, 0.5, { bevel: 0.05 });
  M.color([0.7, 0.62, 0.48]); M.boxB('canvas', 0.5, 0.8, 0.6, 0.64, -0.7, 0.7, { bevel: 0.02 });
  M.col(-1.02, 1.02, 0, 0.62, -0.72, 0.72, 'wood');
});
/* Table de chevet : tiroir, bougeoir */
PF.frmNightstand = () => prefab('frmNightstand', (M) => {
  M.local(1); M.color([0.48, 0.35, 0.24]); M.boxB('wood', -0.22, 0.22, 0, 0.58, -0.2, 0.2, { bevel: 0.01 });
  M.color([0.42, 0.3, 0.2]); M.boxB('wood', -0.18, 0.18, 0.4, 0.54, 0.2, 0.215); M.color([0.7, 0.6, 0.3]); M.boxB('steel', -0.03, 0.03, 0.46, 0.48, 0.215, 0.23);
  M.color([0.86, 0.84, 0.78]); M.save().move(0.05, 0.58, 0); M.lathe('plastic', [[0.06, 0], [0.065, 0.015], [0.025, 0.02], [0.022, 0.13], [0, 0.135]], 8); M.restore();
  M.col(-0.22, 0.22, 0, 0.58, -0.2, 0.2, 'wood');
});
/* Cuisinière émaillée (devant +z) : four et sa vitre, quatre feux, manettes, dosseret, une marmite */
PF.frmStove = () => prefab('frmStove', (M) => {
  M.local(1); M.color([0.82, 0.8, 0.74]); M.boxB('paint', -0.5, 0.5, 0.06, 0.9, -0.32, 0.32, { bevel: 0.02 });
  M.color([0.12, 0.12, 0.12]); M.boxB('steel', -0.46, 0.46, 0, 0.06, -0.28, 0.28); M.boxB('steel', -0.5, 0.5, 0.9, 0.93, -0.32, 0.32);
  M.color([0.7, 0.68, 0.62]); M.boxB('paint', -0.5, 0.5, 0.93, 1.3, -0.33, -0.28);
  M.color([0.06, 0.06, 0.06]); M.boxB('dark', -0.36, 0.36, 0.28, 0.64, 0.32, 0.335);
  M.color([0.6, 0.6, 0.58]); M.boxB('steel', -0.3, 0.3, 0.7, 0.73, 0.32, 0.36, { bevel: 0.01 });
  for (let i = 0; i < 4; i++) { M.save().move(-0.33 + i * 0.22, 0.8, 0.33).rotX(Math.PI / 2); M.cyl('plastic', 0.025, 0.03, 8); M.restore(); }
  M.color([0.08, 0.08, 0.08]); for (const x of [-0.24, 0.24]) for (const z of [-0.12, 0.14]) { M.save().move(x, 0.93, z); M.cyl('steel', 0.1, 0.012, 12); M.restore(); }
  M.color([0.3, 0.3, 0.32]); M.save().move(-0.24, 0.94, 0.14); M.lathe('steel', [[0.13, 0], [0.14, 0.16], [0.13, 0.17]], 12); M.restore();
  M.col(-0.5, 0.5, 0, 0.93, -0.33, 0.33, 'metal');
});
/* Évier sur meuble bas (devant +z, L m de long) : portes et poignées, plan de travail, bac émaillé, robinet col de cygne, égouttoir */
PF.frmSink = (L = 1.5) => prefab('frmSink' + L, (M) => {
  const h = L / 2; M.local(1);
  M.color([0.62, 0.66, 0.6]); M.boxB('paintwood', -h, h, 0.08, 0.86, -0.3, 0.27, { bevel: 0.01 });
  M.color([0.2, 0.18, 0.16]); M.boxB('wood', -h + 0.03, h - 0.03, 0, 0.08, -0.27, 0.22);
  const n = Math.max(2, Math.round(L / 0.5));
  M.color([0.56, 0.6, 0.54]); M.cls = 1;
  for (let i = 0; i < n; i++) { const a = -h + 0.04 + (i * (L - 0.08)) / n, b = a + (L - 0.08) / n - 0.02; M.boxB('paintwood', a, b, 0.13, 0.8, 0.27, 0.285); M.color([0.75, 0.72, 0.6]); M.boxB('steel', i % 2 ? a + 0.04 : b - 0.06, i % 2 ? a + 0.06 : b - 0.04, 0.6, 0.72, 0.285, 0.3); M.color([0.56, 0.6, 0.54]); }
  M.cls = 0;
  M.color([0.52, 0.4, 0.28]); M.boxB('wood', -h - 0.01, h + 0.01, 0.86, 0.9, -0.31, 0.3, { bevel: 0.01 });
  const sx = -h + 0.45; M.color([0.92, 0.92, 0.88]); M.boxB('plastic', sx - 0.28, sx + 0.28, 0.9, 0.93, -0.22, 0.2, { bevel: 0.01 });
  M.color([0.2, 0.22, 0.24]); M.boxB('dark', sx - 0.24, sx + 0.24, 0.931, 0.934, -0.18, 0.16);
  M.color([0.7, 0.7, 0.7]); M.tube('steel', 0.012, [[sx, 0.9, -0.27], [sx, 1.18, -0.25], [sx, 1.2, -0.12], [sx, 1.1, -0.06]], 5);
  M.color([0.62, 0.6, 0.56]); M.cls = 1; for (let i = 0; i < 6; i++) M.boxB('steel', sx + 0.4 + i * 0.05, sx + 0.41 + i * 0.05, 0.9, 1.1, -0.18, 0.12); M.cls = 0;
  M.col(-h, h, 0, 0.9, -0.31, 0.3, 'wood');
});

/* ---------- Lucioles (fermeLife) : dérive lente, un éclat bref toutes les 4 à 6 s, visibles jusqu'à 40 m ---------- */
const FRM_FF_VERT = `
${VIE_HEAD} varying float vA;
void main() {
  float t = uT * 0.6 + aRnd.x * 40.0; vec3 p = position;
  p.x += sin(t * 0.17 + aRnd.y * 6.0) * 1.6 + sin(t * 0.53 + aRnd.z * 4.0) * 0.3;
  p.y += sin(t * 0.23 + aRnd.z * 6.0) * 0.5;
  p.z += cos(t * 0.15 + aRnd.w * 6.0) * 1.6 + cos(t * 0.47 + aRnd.y * 4.0) * 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z;
  gl_PointSize = clamp(0.05 * uScale / max(d, 0.4), 1.5, 6.0);
  float ph = fract(uT * (0.17 + aRnd.w * 0.08) + aRnd.x * 7.0);
  vA = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.1, 0.26, ph)) * (1.0 - smoothstep(30.0, 42.0, d)) * smoothstep(0.8, 2.0, d);
  vCol = aCol;
}`;
const FRM_FF_FRAG = `
varying vec3 vCol; varying float vA;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, r)) * vA; if (a < 0.004) discard; gl_FragColor = vec4(vCol * a, a); }`;
