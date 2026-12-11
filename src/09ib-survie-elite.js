/* ==========================================================================
   NUITS NOMMÉES DE LA SURVIE (Breachline 6.4.0) : une élite toutes les cinq vagues.
   - Vagues 5, 10, 15... : un mort de plus, une brute à part, plus grande (x1,15 à la vague 5, +0,0075 par vague, x1,3 au plus), de
     460 x (2,2 + 0,08 x vague) x (0,6 + 0,4 x joueurs) points de vie (1196 à la vague 5 seul, 1932 à la vague 10 à deux ; la difficulté
     pèse sur ses coups et son allure, pas sur sa vie). Il sort du bois quelques secondes après le début de la vague (ELITE_K.delay). Sa
     barre en haut de l'écran, son repère sur la mini-carte, chez chacun.
   - Holloway : le vieux Holloway porte une lanterne-tempête qui a sa propre sphère de touche (eliteSpheres, appelée par hitSpheres,
     06b-soldier.js). Une balle dans la lanterne la brise (elle prend la balle) et l'embrase pour de bon : 6 points de vie par seconde,
     +40 % d'allure, x1,5 aux coups qu'il prend. En feu, les morts qu'il touche prennent feu (6 par seconde pendant 12 s, une lueur), les
     barils rouges à moins de 1,5 m sautent par leur propre chemin (propShot : le décor en est le propriétaire, DMG_WORLD). Sa proie dans
     un bâtiment, lui dehors, il va à l'ouverture de ce bâtiment qui a le moins de points de vie (elitePlan), et arrache planches et tôles
     deux fois plus vite (eliteTear, survOpenHit).
   - Halcyon : le responsable de permanence a les clés. Devant un rideau ou une porte baissés sans planche ni tôle, il l'ouvre en 3 s
     (eliteKeys) ; un rideau électrique reste baissé sans courant et pendant la coupure ; les rideaux et les portes coupe-feu du poste de
     sécurité (op.wing), jamais.
   - Sa mort laisse une clé, ramassée en marchant dessus ('sq' a 'key' chez un invité). La clé ouvre en 3 s une cache : l'armoire à fusils
     de la chambre ouest, à l'étage de la ferme (eliteCabinet, 02yo-ferme.js), le coffre de Lumière derrière son comptoir, par la porte du
     fond (eliteSafe, 02yq-galerie-boutiques.js ; la vitrine reste baissée). Chaque survivant reçoit une fois sa part : une tourelle (s'il
     en a déjà une prête, celle de la cache attend qu'il l'ait posée), le plein de munitions et une grenade, 500 points ; l'équipe, deux
     tôles par survivant.
   Réseau : l'hôte décide. a[11] bits 3 (élite) et 4 (en feu), posés d'avance (zombieNetFlags) ; le paquet d'état porte s.bo (eliteNetOut :
   la case de l'élite, sa sorte, ses points de vie, sa phase, la vague, les clés en poche, les caches ouvertes, les clés au sol). Un invité
   ramasse une clé ('sq' a 'key') et ouvre la cache ('sq' a 'stash') ; sa part lui arrive en 'eg' (la tourelle), 'ag' (munitions et
   grenade) et 'ss' (points). Sa balle dans la lanterne : bit 8 de 'zh' (zombieHitBits, 07ga-corps-a-corps.js).
   ========================================================================== */
const ELITE_K = {
  // points de vie : hp x (hpA + hpW x vague) x (plA + plB x joueurs)
  hp: 460, hpA: 2.2, hpW: 0.08, plA: 0.6, plB: 0.4,
  // taille : s0 à la vague 5, +sW par vague, s1 au plus (vague 25)
  s0: 1.15, s1: 1.3, sW: 0.0075,
  // toutes les cinq vagues, quelques secondes après le début de la vague
  every: 5, delay: 6,
  // le feu : sur lui, points de vie par seconde, allure, coups pris ; les morts qu'il touche (à moins de touchR x sa taille, touchT
  // secondes) ; les barils rouges à moins de drumR
  fireDps: 6, fireSpd: 1.4, fireTaken: 1.5, touchR: 0.95, touchT: 12, drumR: 1.5,
  // Holloway arrache planches et tôles x2 ; le responsable ouvre en 3 s
  tear: 2, keyT: 3,
  // la clé, ramassée à moins de keyR ; la cache : 3 s, des points, des tôles par survivant
  keyR: 1.3, stashT: 3, pts: 500, metal: 2,
  // la lanterne : rayon de sa sphère de touche (x la taille)
  lampR: 0.15,
};
// les deux élites : nom, tenue, annonces (clés de SURV_SAY : traduites chez chaque invité), action à la cache
const ELITE_DEF = {
  lantern: {
    name: _tk('Le vieux Holloway'), skin: 'zfarmer', come: _tk('Le vieux Holloway sort du bois, sa lanterne à la main'), fire: _tk('Le vieux Holloway s\u0027embrase'),
    fall: _tk('Le vieux Holloway est tombé, sa clé est par terre'), got: _tk('La clé de Holloway ouvre l\u0027armoire à fusils de l\u0027étage'),
    act: _tk('Ouvrir l\u0027armoire à fusils'), need: _tk('L\u0027armoire à fusils est fermée à clé'), open: _tk('L\u0027armoire à fusils est ouverte, une part pour chacun'),
  },
  keys: {
    name: _tk('Le responsable de permanence'), skin: 'zstaff', come: _tk('Le responsable de permanence fait sa ronde, ses clés à la ceinture'), fire: '',
    fall: _tk('Le responsable de permanence est tombé, ses clés sont par terre'), got: _tk('Les clés du responsable ouvrent le coffre de Lumière'),
    act: _tk('Ouvrir le coffre de Lumière'), need: _tk('Le coffre de Lumière est fermé à clé'), open: _tk('Le coffre de Lumière est ouvert, une part pour chacun'),
  },
};
const ELITE_LOOT = _tk('Butin de la cache');
const ELITE_RAISE = { roll: _tk('{0} remonte, le responsable a les clés'), door: _tk('{0} s\u0027ouvre, le responsable a les clés'), any: _tk('Le responsable ouvre un passage avec ses clés') };
survSayKeys(ELITE_LOOT, ELITE_RAISE.roll, ELITE_RAISE.door, ELITE_RAISE.any);
for (const k in ELITE_DEF) { const D = ELITE_DEF[k]; survSayKeys(D.come, D.fire, D.fall, D.got, D.need, D.open); }
// les articulations d'où partent les flammes d'un mort en feu
const ELITE_FJ = [J_PEL, J_CHE, J_HEAD, J_SHL, J_SHR, J_KNL, J_KNR];
const ELITE_GLOWS = 10;
const ELITE = {
  kind: 'lantern', due: false, dueT: 0, z: null, slot: -1, wave: 0, ph: 0, hp: 0, drumT: 0, keep: null,
  keys: [], keyId: 1, held: 0, reqT: 0, sites: [], opened: 0, acts: [], nb: 0, got: new Set(), seen: [], spare: 0, heard: -1,
  dirty: true, boT: 0, hudT: 0, hudOn: null, hudPct: 0, el: null, mats: null, geo: null, smats: null, smatsRoot: null, lamp: null, ring: null, glows: [],
};
const _elA = new V3(), _elB = new V3(), _elC = new V3(), _elD = new V3();
const eliteNoop = () => {};
// la sorte d'élite de la carte chargée (surv.elite, sinon d'après la carte)
const eliteKindOf = () => survDef().elite || (CURMAP.id === 'galerie' ? 'keys' : 'lantern');
const eliteDef = () => ELITE_DEF[ELITE.kind] || ELITE_DEF.lantern;
// points de vie d'une élite de la vague w, pour n survivants
const eliteHpFor = (w, n) => Math.round(ELITE_K.hp * (ELITE_K.hpA + ELITE_K.hpW * w) * (ELITE_K.plA + ELITE_K.plB * Math.max(1, n)));
const eliteScale = () => clamp(ELITE_K.s0 + ((ELITE.wave || SV.wave) - 5) * ELITE_K.sW, ELITE_K.s0, ELITE_K.s1);
// les caches enregistrées sont celles de la carte chargée
const eliteSitesOk = () => ELITE.sites.length > 0 && ELITE.sites[0].root === MAPL.root;

/* ---------- Matières et formes ---------- */
/* Ce qui suit l'élite (lanterne, trousseau, clés au sol, lueurs) : dans la scène, gardé d'une carte à l'autre. Les lueurs sont des sprites
   additifs à dégradé radial (comme les halos des diodes du drone, 08e-fpv.js) : une sphère additive faisait un disque plein, à bord net */
function eliteMats() {
  if (ELITE.mats) return ELITE.mats;
  const mk = (c, r = 0.7, m = 0) => csmMaterial(volumeLit(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })));
  const hc = document.createElement('canvas'); hc.width = hc.height = 64;
  const hg = hc.getContext('2d'), hr = hg.createRadialGradient(32, 32, 0, 32, 32, 32);
  hr.addColorStop(0, 'rgba(255,255,255,1)'); hr.addColorStop(0.22, 'rgba(255,255,255,0.5)'); hr.addColorStop(0.55, 'rgba(255,255,255,0.12)'); hr.addColorStop(1, 'rgba(255,255,255,0)');
  hg.fillStyle = hr; hg.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(hc);
  const halo = (r, g, b, o) => new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(r, g, b), blending: THREE.AdditiveBlending, transparent: true, opacity: o, depthWrite: false });
  ELITE.mats = { steel: mk(0x34363a, 0.45, 0.7), brass: mk(0xb8913e, 0.35, 0.85), gold: mk(0xd9ab3c, 0.28, 0.9),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.8, 0.62) }), halo: halo(1.6, 0.85, 0.3, 0.55), fire: halo(1.9, 0.7, 0.18, 0.5), keyHalo: halo(1.6, 1.25, 0.35, 0.5) };
  return ELITE.mats;
}
function eliteGeo() {
  if (!ELITE.geo) ELITE.geo = { cyl: new THREE.CylinderGeometry(1, 1, 1, 12), ring: new THREE.TorusGeometry(0.045, 0.011, 6, 16) };
  return ELITE.geo;
}
/* Les portes des caches : sous la racine de la carte, avec leurs propres matières et formes (le déchargement de la carte les libère) */
function eliteSiteMats() {
  if (ELITE.smats && ELITE.smatsRoot === MAPL.root) return ELITE.smats;
  const mk = (c, r = 0.7, m = 0) => csmMaterial(volumeLit(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })));
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb8b8, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.28, depthWrite: false });
  ELITE.smats = { wood: mk(0x5b3a22, 0.75), brass: mk(0xb8913e, 0.35, 0.85), safe: mk(0x2e3033, 0.5, 0.6), gold: mk(0xd9ab3c, 0.28, 0.9), black: mk(0x09090a, 0.95), glass };
  ELITE.smatsRoot = MAPL.root;
  return ELITE.smats;
}
function eliteBox(g, mat, x, y, z, w, h, d) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; }
// un halo de rayon r (sprite additif : sans ombre ni passe de profondeur)
function eliteHalo(parent, mat, r) {
  const m = new THREE.Sprite(mat); m.scale.setScalar(r * 2); m.userData.noPrepass = true; m.userData.noAO = true; m.renderOrder = 2; parent.add(m); return m;
}
/* La lanterne-tempête du vieux Holloway (origine : son centre ; elle pend sous la main) */
function eliteLampMesh() {
  if (ELITE.lamp) return ELITE.lamp;
  const T = eliteMats(), G = eliteGeo(), g = new THREE.Group();
  const cyl = (mat, r, h, y) => { const m = new THREE.Mesh(G.cyl, mat); m.scale.set(r, h, r); m.position.y = y; g.add(m); return m; };
  cyl(T.steel, 0.075, 0.03, -0.095); cyl(T.lamp, 0.05, 0.13, -0.015).userData.noAO = true; cyl(T.steel, 0.07, 0.03, 0.065); cyl(T.steel, 0.03, 0.05, 0.1);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; rb(g, T.steel, Math.cos(a) * 0.062, -0.015, Math.sin(a) * 0.062, 0.008, 0.15, 0.008, 0.002); }
  const h = new THREE.Mesh(G.ring, T.steel); h.scale.set(1.25, 1.6, 1.25); h.position.y = 0.17; g.add(h);
  eliteHalo(g, T.halo, 0.34).position.y = -0.01;
  g.visible = false; scene.add(g); ELITE.lamp = g; return g;
}
/* Le trousseau du responsable (à la hanche, ou dans la main qui ouvre) */
function eliteRingMesh() {
  if (ELITE.ring) return ELITE.ring;
  const T = eliteMats(), g = new THREE.Group(), r = new THREE.Mesh(eliteGeo().ring, T.steel); r.scale.setScalar(1.1); g.add(r);
  for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; rb(g, i % 2 ? T.brass : T.steel, Math.sin(a) * 0.05, -0.06 - Math.cos(a) * 0.02, 0, 0.016, 0.085, 0.006, 0.002, 0, 0, a * 0.5); }
  g.visible = false; scene.add(g); ELITE.ring = g; return g;
}
/* Une clé au sol : dorée, qui tourne et luit */
function eliteKeyMesh() {
  const T = eliteMats(), g = new THREE.Group(), r = new THREE.Mesh(eliteGeo().ring, T.gold); r.scale.setScalar(1.3); r.position.x = -0.1; g.add(r);
  rb(g, T.gold, 0.02, 0, 0, 0.18, 0.02, 0.014, 0.003); rb(g, T.gold, 0.085, -0.025, 0, 0.018, 0.035, 0.012, 0.002); rb(g, T.gold, 0.05, -0.02, 0, 0.016, 0.025, 0.012, 0.002);
  eliteHalo(g, T.keyHalo, 0.26);
  g.traverse((o) => { if (o.isMesh && o.material !== T.keyHalo) o.castShadow = true; });
  scene.add(g); return g;
}
/* La lueur d'un mort en feu i (une réserve de ELITE_GLOWS) */
function eliteGlow(i) {
  let m = ELITE.glows[i]; if (m) return m;
  m = new THREE.Sprite(eliteMats().fire); m.userData.noPrepass = true; m.userData.noAO = true; m.renderOrder = 2; m.visible = false; scene.add(m);
  ELITE.glows[i] = m; return m;
}

/* ---------- Les caches (à la construction de la carte) ---------- */
/* Une cache : son point d'action (x, y, z), sa porte (g : groupe tourné autour de sa charnière, de 0 à swing), ce qui ne se voit qu'ouverte */
function eliteSite(k, o) {
  // (une autre carte : ses caches remplacent celles-ci)
  if (ELITE.sites.length && ELITE.sites[0].root !== MAPL.root) ELITE.sites.length = 0;
  const s = Object.assign({ k, root: MAPL.root, open: 0, want: 0, i: ELITE.sites.length, g: null, swing: 1.7, hide: null }, o);
  s.act = { k: 'stash', o: s.i, x: s.x, y: s.y, z: s.z, pen: 0, label: '', dur: ELITE_K.stashT, run: () => eliteReq('stash', s.i) };
  s.lock = { k: 'stashLock', o: s.i, x: s.x, y: s.y, z: s.z, pen: 0.45, label: '', dur: 0, run: eliteNoop };
  ELITE.sites.push(s); eliteDoorLook(s);
  return s;
}
/* Holloway : l'armoire à fusils, contre un mur orienté vers +x (face du mur xw, plancher y, centrée en zc) : caisson, tiroir, râtelier de
   trois fusils, la porte vitrée (à part : elle s'ouvre). La chambre ouest de l'étage, entre le palier et la fenêtre (fermeHouse) */
function eliteCabinet(xw, y, zc) {
  const W = 0.9, D = 0.42, H = 1.95, z0 = zc - W / 2, z1 = zc + W / 2, xf = xw + D, wood = [0.4, 0.26, 0.16], dark = [0.2, 0.13, 0.08], o = { tint: wood, collide: false };
  box('wood', xw, xw + 0.03, y, y + H, z0, z1, { tint: dark, collide: false });
  for (const zz of [z0, z1 - 0.035]) box('wood', xw, xf, y, y + H, zz, zz + 0.035, o);
  box('wood', xw - 0.01, xf + 0.025, y + H, y + H + 0.06, z0 - 0.02, z1 + 0.02, o);
  box('wood', xw, xf, y, y + 0.42, z0 + 0.035, z1 - 0.035, o);
  box('wood', xf - 0.005, xf + 0.005, y + 0.06, y + 0.38, z0 + 0.06, z1 - 0.06, { tint: [0.34, 0.22, 0.13], collide: false });
  box('steel', xf + 0.005, xf + 0.018, y + 0.21, y + 0.24, zc - 0.08, zc + 0.08, { tint: [0.72, 0.6, 0.3], collide: false });
  // le râtelier : crosses en bas, canons dressés, la traverse qui les tient
  for (let i = 0; i < 3; i++) {
    const zz = z0 + 0.2 + i * 0.25;
    box('wood', xw + 0.09, xw + 0.17, y + 0.42, y + 0.82, zz - 0.035, zz + 0.035, { tint: [0.47, 0.29, 0.15], collide: false });
    box('steel', xw + 0.1, xw + 0.16, y + 0.82, y + 1.02, zz - 0.022, zz + 0.022, { tint: [0.17, 0.17, 0.18], collide: false });
    box('steel', xw + 0.115, xw + 0.145, y + 1.02, y + 1.74, zz - 0.013, zz + 0.013, { tint: [0.11, 0.11, 0.12], collide: false });
  }
  box('wood', xw + 0.03, xw + 0.21, y + 1.4, y + 1.45, z0 + 0.035, z1 - 0.035, { tint: dark, collide: false });
  DECOR.col(xw, xf + 0.03, y, y + H + 0.06, z0, z1, 'wood');
  // la porte vitrée : cadre, vitre, serrure de laiton ; charnière au bout nord, elle s'ouvre vers la chambre
  const T = eliteSiteMats(), g = new THREE.Group(), w = W - 0.04, h = H - 0.46;
  eliteBox(g, T.wood, 0, h / 2, 0.025, 0.03, h, 0.05); eliteBox(g, T.wood, 0, h / 2, w - 0.025, 0.03, h, 0.05); eliteBox(g, T.wood, 0, 0.03, w / 2, 0.03, 0.06, w); eliteBox(g, T.wood, 0, h - 0.03, w / 2, 0.03, 0.06, w);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.12), T.glass); gl.rotation.y = Math.PI / 2; gl.position.set(0, h / 2, w / 2); gl.userData.noPrepass = true; g.add(gl);
  eliteBox(g, T.brass, 0.02, h * 0.5, w - 0.07, 0.014, 0.06, 0.03);
  g.traverse((q) => { if (q.isMesh && q !== gl) { q.castShadow = true; q.receiveShadow = true; } });
  g.position.set(xf + 0.017, y + 0.43, z0 + 0.02); mapAdd(g);
  return eliteSite('cabinet', { x: xf + 0.62, y, z: zc, fx: xf, fy: y + 1.1, fz: zc, g, swing: 1.75 });
}
/* Halcyon : le coffre de Lumière (déjà là, 02yq-galerie-boutiques.js : de a à b, plancher y0, face en zf tournée vers -sg) ; sa porte d'acier
   ouverte et le noir du dedans ne se voient qu'ouverts. On l'atteint par la porte du fond de la boutique, la vitrine reste baissée */
function eliteSafe(a, b, y0, zf, sg) {
  const T = eliteSiteMats(), g = new THREE.Group(), w = b - a - 0.06, h = 1.03;
  eliteBox(g, T.safe, w / 2, h / 2, -sg * 0.035, w, h, 0.07);
  const wh = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 6, 18), T.brass); wh.position.set(w * 0.42, 0.66, -sg * 0.08); g.add(wh);
  eliteBox(g, T.brass, w * 0.72, 0.5, -sg * 0.085, 0.03, 0.22, 0.03);
  g.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } });
  g.position.set(a + 0.03, y0 + 0.06, zf - sg * 0.012); g.visible = false; mapAdd(g);
  const cv = new THREE.Group(); eliteBox(cv, T.black, 0, 0, 0, w - 0.06, h - 0.08, 0.01);
  // des lingots oubliés au fond
  for (let i = 0; i < 3; i++) eliteBox(cv, T.gold, -0.18 + i * 0.12, -h / 2 + 0.1, -sg * 0.02, 0.09, 0.035, 0.05);
  cv.position.set((a + b) / 2, y0 + 0.06 + h / 2, zf - sg * 0.05); cv.visible = false; mapAdd(cv);
  return eliteSite('safe', { x: (a + b) / 2, y: y0, z: zf - sg * 0.68, fx: (a + b) / 2, fy: y0 + 0.6, fz: zf, g, swing: sg * Math.PI / 2, hide: cv });
}
function eliteDoorLook(s) {
  if (!s.g) return;
  s.g.rotation.y = s.open * s.swing;
  if (s.hide) { const v = s.open > 0.01; s.g.visible = v; s.hide.visible = v; }
}

/* ---------- Début et fin de partie ---------- */
function eliteReset() {
  ELITE.kind = eliteKindOf();
  Object.assign(ELITE, { due: false, dueT: 0, z: null, slot: -1, wave: 0, ph: 0, hp: 0, drumT: 0, keep: null, held: 0, reqT: 0, opened: 0, dirty: true, boT: 0, hudT: 0, hudOn: null, hudPct: 0, el: null, spare: 0, heard: -1 });
  ELITE.got.clear();
  for (const k of ELITE.keys.slice()) eliteKeyRemove(k);
  if (!eliteSitesOk()) ELITE.sites.length = 0;
  for (const s of ELITE.sites) { s.open = s.want = 0; eliteDoorLook(s); }
  eliteHide();
}
/* Nouvelle carte (survClear, mapUnload) : les caches et leurs matières tenaient l'arbre de l'ancienne carte (MAPL.root) ; la carte suivante les
   pose à nouveau */
function eliteUnload() { ELITE.sites.length = 0; ELITE.acts.length = 0; ELITE.smats = null; ELITE.smatsRoot = null; }
function eliteClear() { for (const k of ELITE.keys.slice()) eliteKeyRemove(k); ELITE.z = null; ELITE.slot = -1; ELITE.due = false; ELITE.keep = null; ELITE.held = 0; eliteHide(); }
function eliteHide() { if (ELITE.lamp) ELITE.lamp.visible = false; if (ELITE.ring) ELITE.ring.visible = false; for (const m of ELITE.glows) m.visible = false; }

/* ---------- L'élite (chez l'hôte) ---------- */
/* Début de vague (survWaveStart) : une vague sur cinq, l'élite viendra */
function eliteWaveStart() {
  if (!survLocal() || SV.wave <= 0 || SV.wave % ELITE_K.every) return;
  ELITE.due = true; ELITE.dueT = ELITE_K.delay; ELITE.keep = null;
}
function eliteSpawn() {
  const P = survSpawnPoint(null), D = SVDIFF[clamp(SV.diff | 0, 0, 2)], x = P[0] + rand(-1, 1), zz = P[1] + rand(-1, 1), mul = { hp: 1, dmg: D.dmg, spd: D.spd };
  let z = zombieSpawn('brute', x, zz, Math.atan2(P[0], P[1]), mul);
  // (toutes les cases prises, des corps encore à terre : le plus ancien est rangé, l'élite ne manque pas sa vague)
  if (!z) { let old = null; for (const q of ZOMBIES) if (!q.off && !q.alive && (!old || q.respawnT < old.respawnT)) old = q; if (old) { zombieStow(old); z = zombieSpawn('brute', x, zz, Math.atan2(P[0], P[1]), mul); } }
  if (!z) return null;
  ELITE.due = false;
  eliteMake(z, SV.wave);
  // (de retour après avoir été rangé coincé : sa vie d'alors, son feu)
  const K = ELITE.keep; ELITE.keep = null;
  if (K) { z.health = Math.max(1, K[0] * z.maxHp); if (K[1] && ELITE.kind === 'lantern') { z.zLamp = 0; z.zBurn = 1e4; z.zSpd *= ELITE_K.fireSpd; ELITE.ph = 1; } }
  survSay(eliteDef().come, [], 'warn', z.pos.clone());
  return z;
}
/* Le mort z devient l'élite de la vague w : points de vie, tenue, lanterne ; les caches se referment (de quoi les rouvrir) */
function eliteMake(z, w) {
  const D = eliteDef(), hp = eliteHpFor(w, survHumans().length);
  z.health = z.maxHp = hp; z.zElite = 1; z.zBurn = 0; z.zBurnBy = null; z.zKeyT = 0; z.zKeyAt = 0; z.zLamp = ELITE.kind === 'lantern' ? 1 : 0;
  // sa tenue, si la carte l'a déjà construite (zombiePrebuild)
  let ok = false; for (const k in ZKIND) if (zombieSkins(k).includes(D.skin)) ok = true;
  if (ok) { z.skin = D.skin; soldierLook(z.model, D.skin, 1); }
  ELITE.z = z; ELITE.wave = w; ELITE.ph = 0; ELITE.dirty = true;
  for (const s of ELITE.sites) s.want = 0;
  sfxEliteCome(z.pos);
  survPub();
  return z;
}
/* L'élite debout (chez l'hôte : la sienne ; chez un invité : la case que dit s.bo) */
function eliteZ() {
  if (survLocal()) { const z = ELITE.z; return z && z.alive && !z.off && z.zElite ? z : null; }
  const z = ELITE.slot >= 0 ? ZOMBIES[ELITE.slot] : null;
  return z && z.alive && !z.off ? z : null;
}
/* Un coup sur l'élite (zombieHurt, chez l'hôte, après le décompte de applyDamage) : la lanterne touchée prend la balle et l'embrase (vrai :
   rien d'autre, ni tressaillement ni équilibre) ; en feu, il prend la moitié du coup en plus */
function eliteHurt(e, dmg, head) {
  const f = e.lastForce;
  if (e.zLamp && f && f.part === 'lantern' && !f.zL) {
    f.zL = 1; e.health = Math.min(e.maxHp, e.health + dmg);
    let by = null, t = -1; for (const [a, at] of e.dmgBy) if (at >= t) { t = at; by = a; }
    eliteIgnite(e, by);
    return true;
  }
  if (e.zBurn > 0 && dmg > 0) e.health -= dmg * (ELITE_K.fireTaken - 1);
  void head;
  return false;
}
/* La lanterne éclate : il brûle jusqu'à sa mort, plus vite ; le feu est compté à qui l'a brisée (un survivant, sinon personne) */
function eliteIgnite(e, by) {
  if (!survLocal() || !e.zElite || e.zBurn > 0) return;
  e.zLamp = 0; e.zBurn = 1e4; e.zBurnBy = dmgCredit(by); e.zSpd *= ELITE_K.fireSpd;
  ELITE.ph = 1; ELITE.dirty = true; survPub();
  eliteShatter(e);
  const D = eliteDef(); if (D.fire) survSay(D.fire, [], 'warn', e.pos.clone());
}
/* La lanterne qui éclate (chez chacun) : verre, souffle, gerbe de flammes */
function eliteShatter(e) {
  const p = e.zLampP ? _elD.copy(e.zLampP) : _elD.set(e.pos.x, e.pos.y + 1, e.pos.z);
  for (let i = 0; i < 14; i++) dmgFlame(_elA.set(p.x + rand(-0.3, 0.3), p.y + rand(-0.2, 0.5), p.z + rand(-0.3, 0.3)), 0.9);
  for (let i = 0; i < 14; i++) FX.add.spawn(p.x, p.y, p.z, rand(-2.5, 2.5), rand(0.5, 3), rand(-2.5, 2.5), rand(0.1, 0.25), 0.035, 0.01, 1.8, 1.9, 1.9, 1, 0.5, 12, 0.6);
  sfxBarr(p, 'shatter'); sfxIgnite(p);
  if (ELITE.lamp) ELITE.lamp.visible = false;
}
// Holloway arrache planches et tôles plus vite (survOpenHit, 08m-barricades.js)
const eliteTear = (by) => (by && by.zElite && ELITE.kind === 'lantern' ? ELITE_K.tear : 1);
/* Holloway : sa proie dans un bâtiment, lui dehors, il va à l'ouverture de ce bâtiment qui a le moins de points de vie (à égalité, la plus
   proche ; la sienne gardée tant qu'une autre ne fait pas 60 de moins), par son côté du dehors. Faux : le plan ordinaire (lui déjà dedans,
   sa proie dehors, une ouverture déjà dégagée : c'est la plus faible, le chemin ouvert y passe) */
const _elList = [];
function elitePlan(e, g) {
  if (ELITE.kind !== 'lantern' || !NAV.nx || !SURV.open.length) return false;
  const room = survRoomAt(g); if (!room || survRoomAt(e.pos) === room) return false;
  const L = _elList; L.length = 0;
  for (const op of SURV.open) {
    if (op.room !== room || survOpenWalled(op) || Math.abs(op.fl - e.pos.y) > 1.6) continue;
    if (survOpenClear(op)) return false;
    L.push(op);
  }
  if (!L.length) return false;
  const cur = e.zOb && e.zOb.t === 'open' && L.includes(e.zOb.op) ? e.zOb.op : null, hpOf = (op) => survOpenHp(op) - (op === cur ? 60 : 0);
  const dOf = (op) => { const a = survOpenAnchor(op, 'out', _elA); return hyp(a.x - e.pos.x, a.z - e.pos.z); };
  L.sort((a, b) => hpOf(a) - hpOf(b) || dOf(a) - dOf(b));
  for (let i = 0; i < Math.min(3, L.length); i++) {
    const op = L[i], a = survOpenAnchor(op, 'out', _elB, zombieLat(e, op)), near = hyp(a.x - e.pos.x, a.z - e.pos.z) < 1;
    const p = near ? null : findPath(e.pos, a);
    if (!p && !near) continue;
    e.zOb = { t: 'open', op, p: null }; e.zPath = p; e.zPathI = 1; e.zs = 'toObs';
    return true;
  }
  return false;
}
/* Le responsable : peut-il ouvrir ce vantail ? Baissé, ni planche ni tôle ; jamais un rideau ni une porte coupe-feu (le poste de sécurité
   les tient : op.wing) ; un rideau électrique, avec le courant et hors de la coupure */
function eliteCanRaise(op) {
  const G = op && op.gate; if (!G || !G.down || G.hp <= 0 || G.type === 'fire' || op.wing !== undefined) return false;
  if (op.plate.hp > 0) return false;
  for (const s of op.slots) if (s.hp > 0) return false;
  if (SGATE[G.type].power && (!SV.power || SV.blackT > 0)) return false;
  return true;
}
/* Devant son obstacle (zombieTick, chez l'hôte) : vrai tant que le responsable ouvre (3 s, ses clés qui tintent), puis le vantail s'ouvre ;
   faux s'il n'y peut rien (il frappe) */
function eliteKeys(e, ob, dt) {
  if (ELITE.kind !== 'keys' || !ob || ob.t !== 'open' || !eliteCanRaise(ob.op)) { e.zKeyT = 0; return false; }
  const op = ob.op, p = survOpenFace(op, _elC);
  e.zKeyAt = MATCH.time;
  if (!e.zKeyT) { sfxEliteKeys(p); if (ELITE.ph !== 1) { ELITE.ph = 2; ELITE.dirty = true; } }
  if (e.zStag > 0) return true;
  e.zKeyT += dt;
  if (e.zKeyT < ELITE_K.keyT) return true;
  e.zKeyT = 0; if (ELITE.ph === 2) { ELITE.ph = 0; ELITE.dirty = true; }
  const t = op.gate.type, roll = t !== 'door' && t !== 'glass';
  survGateSet(op, false); sfxBarr(p, roll ? 'roll' : 'door'); survPub('b', op.id);
  if (op.name) survSay(roll ? ELITE_RAISE.roll : ELITE_RAISE.door, [{ g: op.id }], 'warn', p.clone()); else survSay(ELITE_RAISE.any, [], 'warn', p.clone());
  return true;
}
/* Sa mort (survZombieKilled, chez l'hôte) : la clé tombe, sur le nœud libre du réseau le plus proche */
function eliteKilled(z, a) {
  if (!survLocal()) return;
  let x = z.pos.x, y = z.pos.y, zz = z.pos.z; const id = NAV.nx ? navNode(x, y + 0.2, zz) : -1;
  if (id >= 0 && hyp(NAV.nx[id] - x, NAV.nz[id] - zz) < 2.5 && Math.abs(NAV.ny[id] - y) < 1.5) { x = NAV.nx[id]; y = NAV.ny[id]; zz = NAV.nz[id]; }
  eliteKeyAdd(x, y, zz, ELITE.keyId++);
  if (ELITE.z === z) ELITE.z = null;
  ELITE.ph = 0; ELITE.dirty = true; survPub();
  survSay(eliteDef().fall, [], 'clear', new V3(x, y + 1, zz));
  void a;
}

/* ---------- Le feu (chez l'hôte) ---------- */
function eliteFire(dt) {
  for (const z of ZOMBIES) {
    if (!z.alive || z.off || !(z.zBurn > 0)) continue;
    if (!z.zElite) z.zBurn = Math.max(0, z.zBurn - dt);
    z.health -= ELITE_K.fireDps * dt;
    if (z.health <= 0) killEnt(z, z.zBurnBy || null, '', false, _elA.set(0, 0, -1));
  }
  const E = ELITE.z; if (!E || !E.alive || E.off || !(E.zBurn > 0)) return;
  const r = ELITE_K.touchR * eliteScale();
  for (const z of ZOMBIES) {
    // (il passe sur les dormeurs sans les enflammer : comme les compagnons, la tourelle et le chien, il laisse aux survivants le choix de
    // les réveiller, 07gb-dormeurs.js ; son feu, qui ne passe pas par zombieHurt, les aurait brûlés endormis)
    if (z === E || !z.alive || z.off || z.zSleep || Math.abs(z.pos.y - E.pos.y) > 1.2 || hyp(z.pos.x - E.pos.x, z.pos.z - E.pos.z) > r) continue;
    if (!(z.zBurn > 0)) eliteFlare(z);
    z.zBurn = ELITE_K.touchT; z.zBurnBy = E.zBurnBy;
  }
  if ((ELITE.drumT -= dt) <= 0) { ELITE.drumT = 0.2; eliteDrums(E); }
}
/* Un mort qui prend feu : une gerbe */
function eliteFlare(z) { for (let i = 0; i < 6; i++) dmgFlame(_elA.set(z.pos.x + rand(-0.25, 0.25), z.pos.y + rand(0.3, 1.4), z.pos.z + rand(-0.25, 0.25)), 0.6); }
/* Les barils rouges (et ce qui saute comme eux) à moins de 1,5 m de l'élite en feu : percés par leur propre chemin (propShot, l'élite pour
   auteur : le décor en est le propriétaire, DMG_WORLD) ; l'hôte allume la mèche et l'annonce ('bx', propBoomCheck) */
function eliteDrums(E) {
  const R = ELITE_K.drumR;
  for (const b of PHYS.bodies) {
    if (!b.boom || b.state === 0 || b.lit || b.hp <= 0) continue;
    const dx = b.p.x - E.pos.x, dz = b.p.z - E.pos.z; if (dx * dx + dz * dz > R * R || Math.abs(b.p.y - E.pos.y) > 2) continue;
    const l = hyp(dx, dz) || 1;
    propShot(b, _elC.copy(b.p), _elB.set(dx / l, 0.25, dz / l).normalize(), Math.ceil(b.hp + 5), E);
  }
}

/* ---------- La clé ---------- */
function eliteKeyAdd(x, y, z, id) {
  for (const k of ELITE.keys) if (k.id === id) return k;
  const k = { id, x, y, z, req: 0, mesh: eliteKeyMesh() }; k.mesh.position.set(x, y + 0.35, z);
  ELITE.keys.push(k);
  if (ELITE.keys.length > 4) eliteKeyRemove(ELITE.keys[0]);
  return k;
}
function eliteKeyRemove(k) { const i = ELITE.keys.indexOf(k); if (i >= 0) ELITE.keys.splice(i, 1); if (k.mesh) scene.remove(k.mesh); k.mesh = null; }
/* Chez l'hôte : by ramasse la clé (elle existe, il en est près) ; l'équipe l'a en poche */
function eliteKeyTake(id, by) {
  const k = ELITE.keys.find((q) => q.id === id); if (!k || !by || !by.alive || by.downed) return false;
  if (hyp(by.pos.x - k.x, by.pos.z - k.z) > 2.6 || Math.abs(by.pos.y - k.y) > 1.8) return false;
  const p = new V3(k.x, k.y + 0.4, k.z);
  eliteKeyRemove(k); ELITE.held++; ELITE.dirty = true; survPub();
  sfxEliteKey(p);
  survSay(eliteDef().got, [], 'xp', p);
  return true;
}

/* ---------- La cache ---------- */
/* Chez l'hôte : by ouvre la cache i avec une clé de l'équipe ; chaque survivant reçoit sa part, une fois par clé */
function eliteStashUse(by, i) {
  const s = eliteSitesOk() ? ELITE.sites[i | 0] : null; if (!s || !by || !by.alive || by.downed) return false;
  if (!eliteNear(s, by, BARR.reach + 1.1, 1.6)) return false;
  const D = eliteDef();
  if (ELITE.held <= 0) { hudMsgTo(by, D.need); return false; }
  ELITE.held--; ELITE.opened++; s.want = 1;
  const n = ELITE.opened, paid = new Set();
  for (const h of survHumans()) {
    const id = h === PL.ent ? '@' : netIdOf(h); if (paid.has(id)) continue;
    paid.add(id); eliteReward(h, n);
  }
  SURV_RES.metal += ELITE_K.metal * paid.size; survPub('r');
  ELITE.dirty = true; survPub();
  const p = new V3(s.fx, s.fy, s.fz); sfxEliteStash(p);
  survSay(D.open, [], 'clear', p);
  return true;
}
/* La part d'un survivant : 500 points, le plein de munitions et une grenade (la part d'un largage : 'drop', 08n-ravitaillement.js), la
   tourelle */
function eliteReward(h, n) {
  survGive(h, ELITE_K.pts, ELITE_LOOT);
  survAmmoGrant(h, 'drop');
  if (h === PL.ent) eliteSentryMe(n); else if (h.isRemote && MATCH.online) netEvent({ k: 'eg', to: netIdOf(h), n });
}
/* La tourelle de la cache (une fois par ouverture : n) */
function eliteSentryMe(n) {
  if (ELITE.got.has(n)) return; ELITE.got.add(n);
  eliteSentryGive();
}
/* Une tourelle pour le joueur d'ici : celle de la cache, ou celle du palier des vagues 5, 15, 25 (survResupplyMe, 09ia-survie.js). Une
   tourelle déjà prête, pas encore posée : celle-ci attend qu'on ait posé la première (ELITE.spare, eliteTick) au lieu de se perdre (la
   cache ouverte en pleine vague 5, le palier de la fin de vague ne donnait rien) */
function eliteSentryGive() {
  if (PL.ks.sentry) { ELITE.spare++; hudMsg(_t('Une tourelle de plus, prête dès que la première sera posée'), 'xp', 3); return; }
  PL.ks.sentry = true; updateStreakHud(); hudMsg(_t('Une tourelle est prête'), 'xp', 3);
}
/* La touche d'action : chez l'hôte (ou seul), tout de suite ; un invité demande */
function eliteReq(k, o) { if (survLocal()) { if (k === 'stash') eliteStashUse(PL.ent, o); } else survNetReq(k, o); }
/* Ce qu'on peut faire ici (survActionAt, 08m-barricades.js) : ouvrir la cache avec la clé, ou lire qu'elle est fermée */
function eliteActions(e) {
  const A = ELITE.acts; A.length = 0;
  if (!eliteSitesOk()) return A;
  const D = eliteDef();
  for (const s of ELITE.sites) {
    if (!eliteNear(s, e, BARR.reach + 0.6, 1.2)) continue;
    if (ELITE.held > 0) { s.act.label = _t(D.act); A.push(s.act); } else if (!s.want) { s.lock.label = _t(D.need); A.push(s.lock); }
  }
  return A;
}
/* e devant la cache s : à portée (r), au même étage (dy), et dans sa pièce (le coffre de Lumière s'ouvrait à travers les murs, depuis le
   couloir de service, la boutique de chaussures voisine et le local d'entretien : la vitrine baissée, la porte du fond ne servait à rien) */
function eliteNear(s, e, r, dy) {
  if (Math.abs(s.y - e.pos.y) > dy || hyp(s.x - e.pos.x, s.z - e.pos.z) > r) return false;
  if (s.room === undefined) s.room = survRoomAt(_elA.set(s.x, s.y + 0.5, s.z));
  return !s.room || survRoomAt(_elB.set(e.pos.x, e.pos.y + 0.5, e.pos.z)) === s.room;
}

/* ---------- Chaque image (survTick, chez chacun) ---------- */
function eliteTick(dt) {
  if (survLocal()) {
    // (hôte remplacé : l'élite que l'ancien hôte publiait est reprise, ses points de vie d'après sa barre)
    if (!ELITE.z && ELITE.slot >= 0) {
      const z = ZOMBIES[ELITE.slot]; ELITE.slot = -1;
      if (z && z.alive && !z.off && z.zElite) {
        z.maxHp = eliteHpFor(ELITE.wave || SV.wave, survHumans().length); z.health = Math.max(1, ELITE.hp * z.maxHp); z.zBurnBy = null; z.zKeyT = 0;
        if (ELITE.ph === 1) { z.zBurn = 1e4; z.zLamp = 0; z.zSpd *= ELITE_K.fireSpd; } else { z.zBurn = 0; z.zLamp = ELITE.kind === 'lantern' ? 1 : 0; }
        ELITE.z = z; ELITE.dirty = true;
      }
    }
    const z = ELITE.z;
    // rangé sans mourir (coincé trop longtemps, zombieUnstick ; sa case reprise) : il reviendra du bois, avec ce qu'il lui restait de vie
    // et son feu (ELITE.keep, eliteSpawn)
    if (z && (z.off || !z.zElite)) {
      ELITE.keep = z.zElite ? [clamp(z.health / Math.max(1, z.maxHp), 0.05, 1), z.zBurn > 0 ? 1 : 0] : null;
      ELITE.z = null; ELITE.ph = 0; ELITE.dirty = true; if (SV.phase === 'wave') { ELITE.due = true; ELITE.dueT = 2; }
    }
    else if (z && ELITE.ph === 2 && MATCH.time - (z.zKeyAt || 0) > 0.25) { z.zKeyT = 0; ELITE.ph = 0; ELITE.dirty = true; }
    // (avant que survDirector ne regarde la vague : elle n'est pas tenue tant que l'élite n'est pas sortie)
    if (ELITE.due && SV.phase === 'wave' && ((ELITE.dueT -= dt) <= 0 || SV.toSpawn <= 0)) eliteSpawn();
    eliteFire(dt);
  } else {
    // (chez l'invité, zombieNetIn remet zBurn à 0,25 à chaque paquet qui dit le mort en feu, à 0 sinon : sans paquet, le feu tient une
    // seconde ; à 0,25 s, un paquet de morts en retard, ils partent toutes les 95 ms, éteignait les flammes de l'élite par instants)
    for (const z of ZOMBIES) if (z.zBurn > 0) z.zBurn = Math.max(0, z.zBurn - dt * 0.25);
    const z = eliteZ(); if (z) z.zLamp = ELITE.kind === 'lantern' && ELITE.ph !== 1 && !(z.zBurn > 0) ? 1 : 0;
    // l'élite qui vient de sortir du bois : son grondement ici aussi (l'hôte l'a joué chez lui, eliteMake ; une fois par apparition de sa case)
    if (z && ELITE.heard !== z.spawnAt) { ELITE.heard = z.spawnAt; if (MATCH.time - z.spawnAt < 3) sfxEliteCome(z.pos); }
  }
  // la tourelle qui attendait (celle de la cache, celle du palier) : prête dès que la précédente est posée (eliteSentryGive)
  if (ELITE.spare > 0 && !PL.ks.sentry && SV.phase !== 'over') { ELITE.spare--; PL.ks.sentry = true; updateStreakHud(); hudMsg(_t('Une tourelle est prête'), 'xp', 3); }
  eliteFx(dt);
  eliteKeysTick(dt);
  eliteStashTick(dt);
  if ((ELITE.hudT -= dt) <= 0) { ELITE.hudT = 0.1; eliteHud(); }
}
/* Flammes et lueurs des morts en feu, la lanterne, le trousseau */
function eliteFx(dt) {
  // (les autres morts en feu crépitent à tour de rôle : à peu près cinq claquements par seconde en tout, quel que soit leur nombre (ceux de la
  // trame passée, ELITE.nb) ; une douzaine enflammés ensemble prenaient sur téléphone la place des pas et des grognements, 05-audio.js)
  let gi = 0, nb = 0; const T = MATCH.time, kb = 0.3 * Math.min(1, 4 / Math.max(1, ELITE.nb));
  for (const z of ZOMBIES) {
    if (!z.alive || z.off || !(z.zBurn > 0)) continue;
    const J = z.model.J, el = !!z.zElite, s = z.zEliteK || 1;
    if (Math.random() < dt * (el ? 34 : 15)) { const j = J[ELITE_FJ[(Math.random() * ELITE_FJ.length) | 0]]; dmgFlame(_elA.set(j.x + rand(-0.08, 0.08), j.y - 0.12, j.z + rand(-0.08, 0.08)), (el ? 0.9 : 0.55) * s); }
    if (gi < ELITE_GLOWS) { const m = eliteGlow(gi++), c = J[J_CHE]; m.position.set(c.x, c.y - 0.12 * s, c.z); m.scale.setScalar((el ? 2.6 : 1.5) * s * (0.9 + 0.12 * Math.sin(T * 23 + z.id * 1.7))); m.visible = true; }
    if (!el) nb++;
    if (el || Math.random() < kb) dmgCrackle(z.pos, dt, el ? 1 : 0.5);
  }
  ELITE.nb = nb;
  for (let i = gi; i < ELITE.glows.length; i++) ELITE.glows[i].visible = false;
  const E = eliteZ(), s = E ? E.zEliteK || 1 : 1;
  // la lanterne, à la main du vieux Holloway (eliteLayout la place)
  if (E && E.zLamp && E.zLampP && ELITE.kind === 'lantern') {
    const g = eliteLampMesh(); g.visible = true; g.position.copy(E.zLampP); g.rotation.set(Math.sin(T * 2.3) * 0.12, -E.yaw, Math.sin(T * 1.9 + 1) * 0.1); g.scale.setScalar(s);
  } else if (ELITE.lamp) ELITE.lamp.visible = false;
  // le trousseau du responsable : à la hanche, dans la main droite quand il ouvre
  if (E && ELITE.kind === 'keys') {
    const g = eliteRingMesh(), J = E.model.J, open = ELITE.ph === 2, j = J[open ? J_HAR : J_HIL];
    g.visible = true; g.position.set(j.x, j.y - (open ? 0.04 : 0.08) * s, j.z); g.rotation.set(Math.sin(T * (open ? 14 : 4)) * 0.3, -E.yaw, 0); g.scale.setScalar(s);
  } else if (ELITE.ring) ELITE.ring.visible = false;
}
/* Les clés au sol : elles tournent ; on les ramasse en marchant dessus (un invité demande à l'hôte) */
function eliteKeysTick(dt) {
  const e = PL.ent, T = MATCH.time; ELITE.reqT -= dt;
  for (const k of ELITE.keys) {
    if (k.mesh) { k.mesh.rotation.y += dt * 1.6; k.mesh.position.y = k.y + 0.35 + Math.sin(T * 2.6 + k.id) * 0.06; }
    if (!e.alive || e.downed || hyp(e.pos.x - k.x, e.pos.z - k.z) > ELITE_K.keyR || Math.abs(e.pos.y - k.y) > 1.3) continue;
    if (survLocal()) { eliteKeyTake(k.id, e); break; }
    if (ELITE.reqT <= 0 && T - k.req > 0.6) { k.req = T; ELITE.reqT = 0.2; survNetReq('key', k.id); }
  }
}
/* Les portes des caches suivent leur état ; la serrure claque pendant qu'on ouvre */
function eliteStashTick(dt) {
  if (!eliteSitesOk()) return;
  for (const s of ELITE.sites) {
    if (s.open === s.want) continue;
    s.open = s.want > s.open ? Math.min(s.want, s.open + dt * 1.4) : Math.max(s.want, s.open - dt * 1.4);
    eliteDoorLook(s);
  }
  const a = SACT.cur; if (a && a.k === 'stash' && Math.floor(SACT.t * 2.5) !== Math.floor((SACT.t - dt) * 2.5)) sfxBarr(PL.ent.pos, 'tap');
}

/* ---------- Le corps (zombieAnimate et hitSpheres, chez chacun) ---------- */
/* Après la pose : la main de la lanterne (le bras gauche pend, un peu en avant) ou celle qui ouvre (le bras droit tendu), puis tout le corps
   agrandi autour des pieds (les sphères de touche suivent : hitSpheres lit ces articulations, eliteSpheres grossit leurs rayons), les os à
   la même échelle. Une case qui a servi à l'élite retrouve ses os à l'échelle 1 */
function eliteLayout(e) {
  const S = e.model;
  if (!e.zElite) {
    if (S.eliteK) { for (const b of S.bones) if (b.scale.x > 0) b.scale.setScalar(1); S.eliteK = 0; }
    e.zEliteK = 0; e.zLamp = 0;
    layoutSoldier(S, true); return;
  }
  const s = eliteScale(), J = S.J, P = e.pos, k = ZKIND.brute.k, fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
  if (e.zLamp) eliteArm(J, J_SHL, J_SHR, J_ELL, J_HAL, fx, fz, 0.94, 0.24, 0.1, 0.8, 0.08, 0.56, k);
  else if (ELITE.kind === 'keys' && ELITE.ph === 2) eliteArm(J, J_SHR, J_SHL, J_ELR, J_HAR, fx, fz, 0.3, 0.12, 0.9, 0.12, 0, 1, k);
  for (let i = 0; i < 15; i++) { const j = J[i]; j.set(P.x + (j.x - P.x) * s, P.y + (j.y - P.y) * s, P.z + (j.z - P.z) * s); }
  layoutSoldier(S, true);
  for (const b of S.bones) if (b.scale.x > 0) b.scale.setScalar(s);
  S.eliteK = s; e.zEliteK = s;
  if (e.zLamp) { const h = J[J_HAL]; (e.zLampP || (e.zLampP = new V3())).set(h.x, h.y - 0.21 * s, h.z); }
}
/* Un bras posé (articulations du monde) : coude puis main, chacun dans une direction (bas d, dehors l, devant f), aux longueurs du corps */
function eliteArm(J, jSh, jOt, jEl, jHa, fx, fz, d1, l1, f1, d2, l2, f2, k) {
  const sh = J[jSh], ot = J[jOt]; let lx = sh.x - ot.x, lz = sh.z - ot.z; const ll = hyp(lx, lz) || 1; lx /= ll; lz /= ll;
  let ax = lx * l1 + fx * f1, ay = -d1, az = lz * l1 + fz * f1, L = (SD.ua * k) / (Math.hypot(ax, ay, az) || 1);
  const el = J[jEl].set(sh.x + ax * L, sh.y + ay * L, sh.z + az * L);
  ax = lx * l2 + fx * f2; ay = -d2; az = lz * l2 + fz * f2; L = (SD.fa * k) / (Math.hypot(ax, ay, az) || 1);
  J[jHa].set(el.x + ax * L, el.y + ay * L, el.z + az * L);
}
/* Les sphères de touche de l'élite (hitSpheres, 06b-soldier.js, n déjà posées) : à sa taille, et la lanterne tant qu'elle pend à sa main */
function eliteSpheres(e, n) {
  const s = e.zEliteK || 1;
  if (s !== 1) for (let i = 0; i < n; i++) HS[i].r *= s;
  if (e.zLamp && e.zLampP) {
    if (HS.length <= n) HS.push({ c: new V3(), r: 0, part: 'body' });
    const h = HS[n++]; h.c.copy(e.zLampP); h.r = ELITE_K.lampR * s; h.part = 'lantern';
  }
  return n;
}

/* ---------- Barre, mini-carte ---------- */
/* (la dernière ligne de la pile sous le titre de la vague, #svStack, 09ia-survie.js : sous le bandeau du dernier carré ou du vote ; le score
   par équipes, sous lequel elle se mesurait, est caché en survie) */
function eliteHudMake(host) {
  const d = document.createElement('div'); d.id = 'svBoss';
  d.innerHTML = '<div class="svb"><div class="svb-n"></div><div class="svb-t"><div class="svb-f"></div></div><div class="svb-e"></div></div><div class="svb-k"></div>';
  // (des classes à elle : la règle .bar du jeu, shell.html, la ramenait à 4 px de haut, et .bar i à une largeur nulle)
  const st = document.createElement('style');
  st.textContent = '#svBoss{display:flex;flex-direction:column;align-items:center;gap:4px;text-shadow:0 2px 4px #000;white-space:nowrap}'
    + '#svBoss .svb{display:none;flex-direction:column;align-items:center;gap:3px}#svBoss .svb.on{display:flex}'
    + '#svBoss .svb-n{font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#f0c27a}'
    + '#svBoss .svb-t{width:320px;max-width:60vw;height:8px;background:rgba(0,0,0,.55);border:1px solid rgba(240,194,122,.6);position:relative;overflow:hidden}'
    + '#svBoss .svb-f{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(90deg,#8e1a14,#e4473b)}'
    + '#svBoss .fire .svb-f{background:linear-gradient(90deg,#c2410c,#ffb13b)}#svBoss .svb-e{font-size:11px;color:#ffb13b;min-height:13px}'
    + '#svBoss .svb-k{font-size:12px;color:#f0d27a}body.touch #svBoss .svb-e:empty{display:none}';
  d.appendChild(st); host.appendChild(d);
  ELITE.el = { root: d, bar: d.firstChild, name: d.querySelector('.svb-n'), fill: d.querySelector('.svb-f'), tag: d.querySelector('.svb-e'), keys: d.querySelector('.svb-k') };
  ELITE.hudOn = null;
  return ELITE.el;
}
function eliteHud() {
  const hud = document.getElementById('survHud'); if (!hud) return;
  const host = document.getElementById('svStack') || hud, el = ELITE.el && ELITE.el.root.parentNode === host ? ELITE.el : eliteHudMake(host);
  const z = eliteZ(), on = !!z;
  if (on !== ELITE.hudOn) { ELITE.hudOn = on; el.bar.classList.toggle('on', on); }
  if (on) {
    const D = eliteDef(), hp = survLocal() ? clamp(z.health / Math.max(1, z.maxHp), 0, 1) : ELITE.hp, pct = Math.round(hp * 1000) / 10;
    ELITE.hudPct = pct;
    const name = _t(D.name); if (el.name.textContent !== name) el.name.textContent = name;
    const w = pct + '%'; if (el.fill.style.width !== w) el.fill.style.width = w;
    const burn = ELITE.ph === 1 || z.zBurn > 0; el.bar.classList.toggle('fire', burn);
    const tag = burn ? _t('En feu') : ELITE.ph === 2 ? _t('Il déverrouille') : ''; if (el.tag.textContent !== tag) el.tag.textContent = tag;
  }
  const kt = ELITE.held > 0 ? _t('Clés en poche : {0}', ELITE.held) : ''; if (el.keys.textContent !== kt) el.keys.textContent = kt;
}
/* Mini-carte (drawMinimap, 09-game.js ; repère du monde x échelle) : l'élite (rouge, orange en feu, un cercle qui bat), les clés au sol,
   la cache quand l'équipe a une clé */
function eliteMinimap(g, scale) {
  const z = eliteZ(), T = MATCH.time;
  if (z) {
    const x = z.pos.x * scale, y = z.pos.z * scale;
    g.fillStyle = z.zBurn > 0 ? '#ffb13b' : '#e4473b'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(255,90,60,0.85)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9 + Math.sin(T * 6) * 1.5, 0, TAU); g.stroke();
  }
  g.fillStyle = '#f0d27a'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 1;
  for (const k of ELITE.keys) { const x = k.x * scale, y = k.z * scale; g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 4, y); g.lineTo(x, y + 5); g.lineTo(x - 4, y); g.closePath(); g.fill(); g.stroke(); }
  if (ELITE.held > 0 && eliteSitesOk()) for (const s of ELITE.sites) { g.strokeStyle = '#f0d27a'; g.lineWidth = 2; g.strokeRect(s.fx * scale - 5, s.fz * scale - 5, 10, 10); }
}

/* ---------- Réseau ---------- */
/* Événements de la survie (survNetEvent, 09ia-survie.js) : vrai s'ils sont de l'élite */
function eliteNet(e, ev) {
  if (ev.k === 'sq' && (ev.a === 'key' || ev.a === 'stash')) { if (survLocal()) { if (ev.a === 'key') eliteKeyTake(ev.o | 0, e); else eliteStashUse(e, ev.o | 0); } return true; }
  if (ev.k === 'eg') { if (ev.to === NET.me && !survLocal() && netIdOf(e) === NET.hostId) eliteSentryMe(ev.n | 0); return true; }
  return false;
}
/* Paquet d'état (survNetSnap) : quatre fois par seconde, et tout de suite après un changement. [case de l'élite (-1 : aucune), sorte (bit 1 :
   clés, sinon lanterne ; bit 2 : aucune élite dehors, elle est due ; bit 4 : rangée coincée, elle reviendra avec sa vie d'alors, ce champ
   suivant, et bit 8 : en feu), points de vie (pour mille), phase (0, 1 en feu, 2 il ouvre), vague, clés en poche, caches ouvertes (compte),
   portes ouvertes (un bit par cache), puis chaque clé au sol : numéro, x, y, z (vingtièmes)] */
function eliteNetOut(now) {
  if (!ELITE.dirty && now - ELITE.boT < 250) return undefined;
  ELITE.dirty = false; ELITE.boT = now;
  const z = eliteZ(); let doors = 0;
  if (eliteSitesOk()) ELITE.sites.forEach((s, i) => { if (s.want) doors |= 1 << i; });
  // (6.4.0) l'élite due, et celle rangée coincée qui ressort 2 s plus tard (ELITE.keep) : un invité devenu l'hôte entre-temps la fait sortir
  const due = !z && ELITE.due, K = due ? ELITE.keep : null;
  const a = [z ? ZOMBIES.indexOf(z) : -1, (ELITE.kind === 'keys' ? 1 : 0) | (due ? 2 : 0) | (K ? 4 : 0) | (K && K[1] ? 8 : 0), z ? Math.round(clamp(z.health / Math.max(1, z.maxHp), 0, 1) * 1000) : K ? Math.round(clamp(K[0], 0, 1) * 1000) : 0, ELITE.ph, ELITE.wave, ELITE.held, ELITE.opened, doors];
  for (const k of ELITE.keys) a.push(k.id, Math.round(k.x * 20), Math.round(k.y * 20), Math.round(k.z * 20));
  return a;
}
/* Chez un invité : la barre, la lanterne qui éclate, les clés au sol et en poche, les portes des caches */
function eliteNetIn(a) {
  if (!Array.isArray(a) || a.length < 8 || survLocal()) return;
  const slot = a[0] | 0, z = slot >= 0 && slot < ZOMBIES.length ? ZOMBIES[slot] : null, ph = clamp(a[3] | 0, 0, 2), bits = a[1] | 0;
  ELITE.kind = bits & 1 ? 'keys' : 'lantern';
  ELITE.slot = z ? slot : -1; ELITE.hp = clamp((+a[2] || 0) / 1000, 0, 1); ELITE.wave = clamp(a[4] | 0, 0, 999); ELITE.held = clamp(a[5] | 0, 0, 9);
  // (l'élite d'une vague d'élite pas encore sortie, ou rangée coincée qui va ressortir (bits 2, 4, 8) : ELITE.due ne vit que chez l'hôte ;
  // devenu l'hôte, il la fait sortir, eliteTick, avec la vie et le feu qu'elle avait, eliteSpawn)
  const back = slot < 0 && (bits & 2) !== 0;
  ELITE.due = SV.phase === 'wave' && slot < 0 && (back || (SV.wave > 0 && SV.wave % ELITE_K.every === 0 && ELITE.wave !== SV.wave)); ELITE.dueT = 2;
  ELITE.keep = back && bits & 4 ? [clamp(ELITE.hp, 0.05, 1), bits & 8 ? 1 : 0] : null;
  if (ph === 1 && ELITE.ph !== 1 && z && z.alive) eliteShatter(z);
  if (ph === 2 && ELITE.ph !== 2 && z) sfxEliteKeys(z.pos);
  ELITE.ph = ph;
  const op = clamp(a[6] | 0, 0, 999), doors = a[7] | 0;
  if (eliteSitesOk()) ELITE.sites.forEach((s, i) => { const w = doors & (1 << i) ? 1 : 0; if (w && !s.want && op > ELITE.opened) sfxEliteStash(_elA.set(s.fx, s.fy, s.fz)); s.want = w; });
  ELITE.opened = op;
  const ids = ELITE.seen; ids.length = 0;
  // (keyId suit les numéros reçus : devenu l'hôte, la clé d'une autre élite ne prend pas le numéro d'une clé encore au sol)
  for (let i = 8; i + 3 < a.length && i < 8 + 4 * 6; i += 4) { const id = a[i] | 0; ids.push(id); ELITE.keyId = Math.max(ELITE.keyId, id + 1); eliteKeyAdd((+a[i + 1] || 0) / 20, (+a[i + 2] || 0) / 20, (+a[i + 3] || 0) / 20, id); }
  for (let i = ELITE.keys.length - 1; i >= 0; i--) {
    const k = ELITE.keys[i]; if (ids.includes(k.id)) continue;
    if (hyp(PL.ent.pos.x - k.x, PL.ent.pos.z - k.z) < 3) sfxEliteKey(_elA.set(k.x, k.y + 0.4, k.z));
    eliteKeyRemove(k);
  }
}

/* ---------- Sons (synthèse) ---------- */
/* L'élite arrive : un grondement grave qui retombe */
function sfxEliteCome(p) {
  if (!AU.ready) return;
  const d = p.distanceTo(camera.position); if (d > 140 || !auAfford(5, d)) return;
  const t = AU.ctx.currentTime + 0.02, o = auOut(p, 0.5, 1.7, 0.7, 18);
  tn(o, t, 1.9, 66, 42, 'sawtooth', 0.16, 0.14); tn(o, t, 1.9, 99, 63, 'sawtooth', 0.08, 0.14); tn(o, t + 0.05, 1.6, 33, 28, 'sine', 0.22, 0.2);
  nz(o, t, 1.7, 'bandpass', 380, 210, 1.6, 0.18, 0.16); nz(o, t + 0.25, 1.2, 'lowpass', 260, 110, 1, 0.12, 0.2);
}
/* Le trousseau qui tinte */
function sfxEliteKeys(p) {
  if (!AU.ready || p.distanceTo(camera.position) > 35) return;
  const t = AU.ctx.currentTime + 0.01, o = auOut(p, 0.2, 0.8, 1, 4);
  for (let i = 0; i < 8; i++) { const tt = t + i * 0.075 + Math.random() * 0.03, f = 2500 + Math.random() * 2300; tn(o, tt, 0.1, f, f * 0.985, 'triangle', 0.05, 0.001); nz(o, tt, 0.025, 'highpass', 6500, 5200, 2, 0.07, 0.001); }
}
/* Une clé ramassée : deux notes claires */
function sfxEliteKey(p) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.01, o = p && p.distanceTo(camera.position) < 40 ? auOut(p, 0.2, 1, 1, 6) : AU.bus;
  tn(o, t, 0.3, 1318, 1318, 'sine', 0.09, 0.004); tn(o, t + 0.13, 0.55, 1760, 1760, 'sine', 0.09, 0.004); tn(o, t + 0.13, 0.4, 3520, 3520, 'sine', 0.02, 0.004);
}
/* La cache qui s'ouvre : le pêne qui claque, les gonds qui grincent */
function sfxEliteStash(p) {
  if (!AU.ready || p.distanceTo(camera.position) > 45) return;
  const t = AU.ctx.currentTime + 0.01, o = auOut(p, 0.3, 1.2, 1, 5);
  nz(o, t, 0.12, 'lowpass', 700, 220, 1, 0.5, 0.002); tn(o, t, 0.14, 190, 95, 'square', 0.07, 0.002); tn(o, t + 0.04, 0.2, 640, 600, 'triangle', 0.05, 0.002);
  tn(o, t + 0.2, 0.9, 360, 250, 'sawtooth', 0.035, 0.2); nz(o, t + 0.2, 0.8, 'bandpass', 950, 620, 6, 0.06, 0.2);
}
