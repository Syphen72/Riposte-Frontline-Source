/* ==========================================================================
   BOUTIQUES DE LA SURVIE (Breachline 6.4.0) : ce que la bourse achète, en plus des munitions du comptoir.
   Objets : une arme (échangée contre celle qu'on tient par le chemin des armes ramassées, dropWeapon puis swapWithDrop dans 08c-pickups.js ;
   déjà portée, elle est rechargée), l'adrénaline (se relever seul une fois de plus), la boisson énergisante (15 % plus vite, les actions
   x0,8, jusqu'à la fin de la vague), la veste matelassée (morsures x0,75 jusqu'à ce qu'on tombe à terre), la vidéosurveillance (les morts
   sur la mini-carte de toute l'équipe jusqu'à la fin de la vague), la fusée éclairante (60 s), la tourelle (celle des séries), le kit de
   clôture (4 planches et les clous pour l'équipe), la palette de munitions (le plein pour chacun qui vient la prendre là où elle tombe).
   Halcyon : une caisse sur le comptoir de cinq boutiques (chasse et tir : Remington 870, Dragunov SVD, AA-12 ; pharmacie : adrénaline ;
   supérette : boisson ; mode : veste ; poste de sécurité : vidéosurveillance). On regarde l'objet et on l'achète (0,8 s) ; accroupi, on le
   vole (2,5 s, rien à payer) : les portiques antivol de la boutique clignotent en rouge et hurlent 12 s, un leurre pour les morts (lureAdd,
   09ib-survie-leurres.js) ; volé pendant la préparation, 3 morts de plus à la vague suivante. La vidéosurveillance ne se vole pas. Deux de
   chaque objet par caisse ; vide, elle affiche Épuisé, et se remplit 3 vagues plus tard.
   Holloway : la radio de la cuisine (étagère du mur est). À chaque préparation, trois offres tirées au sort ; deux commandes au plus, la
   seconde 1,25 fois plus chère que la première (le prix revient au départ à la préparation suivante). La caisse arrive en parachute 20 à
   30 s plus tard, sur les chaumes ou dans le maïs (survDropSpot, 08n-ravitaillement.js : à plus de 8 m des apparitions des morts), avec sa
   fusée et un grand bruit que les morts entendent ; ouverte, elle donne l'objet à celui qui l'ouvre (la palette, à chacun) ; pas ouverte,
   elle disparaît au bout de 2 vagues.
   Réseau : l'hôte tient les stocks, les offres, les commandes et les caisses (paquet d'état, s.sh). Un invité demande par 'sq' (a : 'buy',
   'steal', 'order', 'crate' ; o : l'objet, l'offre ou la livraison ; q : le numéro de sa demande) ; l'hôte vérifie la portée, le stock, la
   phase et la bourse de l'invité (publiée dans son état, zp, avec la dernière réponse qu'il a appliquée, zq : survPresOut), puis répond
   'sb' (q, le prix, l'objet) : l'invité ne paie qu'à cette réponse, une seule fois par numéro. Les refus passent par hudMsgTo. L'alarme
   part chez tous en 'ea'.
   ========================================================================== */
// p : le prix ; gun : l'arme (WEAPONS) ; noSteal : ne se vole pas
const SHOP_IT = {
  rem870: { p: 1500, gun: 'rem870' }, svd: { p: 2500, gun: 'svd' }, aa12: { p: 3500, gun: 'aa12' },
  adren: { p: 900 }, drink: { p: 600 }, jacket: { p: 1200 }, cctv: { p: 400, noSteal: true },
  flare: { p: 300 }, sentry: { p: 2000 }, fence: { p: 500 }, pallet: { p: 800 },
};
const SHOP_KEYS = Object.keys(SHOP_IT);
const SHOP_GUNS = ['rem870', 'svd', 'aa12'];
// ce que la radio peut offrir (gun : l'une des trois armes)
const SHOP_RADIO = ['gun', 'adren', 'drink', 'jacket', 'flare', 'sentry', 'fence', 'pallet'];
// achat et vol (s), stock d'un objet, vagues avant le réassort, alarme (s, portée m), morts de plus pour un vol pendant la préparation ; radio :
// offres, commandes par préparation, hausse d'une commande à la suivante, livraison (s), vagues avant qu'une caisse pas ouverte ne disparaisse,
// ouverture et appel (s) ; boisson (vitesse, temps des actions), veste (morsures), fusée (s), cône du regard (radians), adrénaline au plus
const SHOP_K = { buy: 0.8, steal: 2.5, stock: 2, restock: 3, alarm: 12, alarmR: 40, extra: 3, offers: 3, orders: 2, rise: 1.25, eta: [20, 30], expire: 2, open: 1, call: 0.6, fast: 1.15, actK: 0.8, bite: 0.75, flare: 60, aim: 0.36, selfMax: 3 };
// les caisses d'Halcyon : la boutique (GAL_SHOPS), la profondeur du comptoir depuis la vitrine (d), la hauteur de son plateau (h), et chaque
// objet : sa clé, son x depuis le bord ouest de la boutique
const SHOP_TILLS = [
  { s: 'sport', d: 6.8, h: 1.0, it: [['rem870', 2.95], ['svd', 3.4], ['aa12', 3.85]] },
  { s: 'pharma', d: 6.8, h: 1.0, it: [['adren', 3.65]] },
  { s: 'superette', d: 1.4, h: 1.0, it: [['drink', 7.6]] },
  // (la mode : entre la caisse enregistreuse et les cabines d'essayage, au bord du comptoir côté client)
  { s: 'mode', d: 7.45, h: 1.0, it: [['jacket', 7.18]] },
  // (le poste de sécurité : le bout ouest du pupitre, loin de la console de la sono au mur est)
  { s: 'securite', d: 7.75, h: 0.9, it: [['cctv', 1.35]] },
];
// les livraisons de la radio de Holloway : les chaumes à l'est, le maïs à l'ouest
const SHOP_RADIO_Z = [[16, 28, -4, 26], [-30, -16.5, -3.5, 29.5]];
// le bandeau de couleur de la fiche d'une offre (matières de shopMats)
const SHOP_BAND = { rem870: 'dark', svd: 'dark', aa12: 'dark', adren: 'red', drink: 'band', jacket: 'olive', flare: 'orange', sentry: 'steel', fence: 'wood', pallet: 'oliveD' };
// la descente d'une caisse : vitesse (m/s), hauteur où on la voit
const SHOP_FALL = { v: 6, h: 60 };
const SHOP_REQ = ['buy', 'steal', 'order', 'crate'];
const SHOP = {
  slots: [], tills: [], radio: null, offers: [], orders: 0, crates: [], crateId: 0, alarms: [], extra: 0, cctvW: 0, flareT: 0,
  q: 0, ackQ: 0, pend: null, mine: new Set(), drinkW: 0, jacket: false, gun: null, gunT: 0, acts: [], aim: null, mats: null, geo: null, hudT: 0, hudH: '', fxH: '', hintT: 0, lodT: 0,
};
const _shA = new V3(), _shB = new V3(), _shQ = new THREE.Quaternion();
const shopNoop = () => {};
// messages d'un seul joueur (hudMsgTo) et annonces (survSay) : les clés que les invités acceptent
survSayKeys(_tk('Pas assez de points'), _tk('Épuisé'), _tk('La vidéosurveillance ne se vole pas'), _tk('La radio ne répond qu\u0027entre les vagues'),
  _tk('Deux commandes par préparation, pas plus'), _tk('Pas de place pour la livraison'), _tk('Alarme antivol, les morts l\u0027entendent'),
  _tk('Alarme antivol, {0} morts de plus à la prochaine vague'), _tk('Commande passée par radio, livraison dans {0} s'), _tk('Caisse de la radio tombée vers {0}'),
  _tk('Vidéosurveillance, les morts sur la carte jusqu\u0027à la fin de la vague'), _tk('Fusée éclairante, les morts sur la carte pendant {0} s'),
  _tk('Kit de clôture, +4 planches et des clous pour l\u0027équipe'));

/* Le nom d'un objet, dans la langue de ce joueur (une arme : son nom) */
function shopName(k) {
  const it = SHOP_IT[k]; if (!it) return '';
  if (it.gun) return WEAPONS[it.gun].name;
  return k === 'adren' ? _t('Adrénaline') : k === 'drink' ? _t('Boisson énergisante') : k === 'jacket' ? _t('Veste matelassée') : k === 'cctv' ? _t('Vidéosurveillance')
    : k === 'flare' ? _t('Fusée éclairante') : k === 'sentry' ? _t('Tourelle') : k === 'fence' ? _t('Kit de clôture') : _t('Palette de munitions');
}

/* ---------- Le décor (à la construction de la carte) ---------- */
function shopMats() {
  if (SHOP.mats) return SHOP.mats;
  const mk = (c, r = 0.7, m = 0) => csmMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
  const bs = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
  SHOP.mats = {
    white: mk(0xe8e8e4, 0.5), red: mk(0xa01818, 0.5), orange: mk(0xd86a14, 0.5), dark: mk(0x1c1d20, 0.6, 0.2), steel: mk(0x8a8c90, 0.4, 0.7),
    olive: mk(0x4a5232, 0.9), oliveD: mk(0x30351f, 0.9), can: mk(0x15161a, 0.35, 0.6), band: mk(0x7ad02a, 0.4, 0.3), wood: mk(0x6a4a30, 0.75),
    woodD: mk(0x3e2a1a, 0.8), paper: mk(0xe8e0c8, 0.9), pin: mk(0xc02020, 0.4), canopy: mk(0x8a8f6a, 0.85),
    screen: bs(0.25, 0.55, 0.65), dial: bs(1.4, 1.1, 0.55), alarm: bs(3.2, 0.12, 0.08),
  };
  SHOP.mats.canopy.side = THREE.DoubleSide;
  return SHOP.mats;
}
function shopGeo() {
  if (!SHOP.geo) SHOP.geo = { canopy: new THREE.SphereGeometry(1, 14, 6, 0, TAU, 0, Math.PI / 2), flare: new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), alarm: new THREE.BoxGeometry(0.06, 0.05, 0.38) };
  return SHOP.geo;
}
/* Un objet posé sur un comptoir : une arme, le modèle des armes au sol (couchée sur le flanc, le canon en biais vers le fond) ; le reste, sa
   boîte. north : boutique de la rangée nord (le client est au sud du comptoir) */
function shopItemMesh(k, north) {
  const it = SHOP_IT[k], M = shopMats();
  if (it.gun) {
    const tp = dropTemplate(it.gun), g = tp.group.clone();
    _shQ.setFromAxisAngle(UP, north ? Math.PI / 4 : (3 * Math.PI) / 4); g.quaternion.copy(_shQ).multiply(tp.rest);
    setGunLod(g, false); g.userData.lift = tp.lift;
    return g;
  }
  const g = new THREE.Group();
  if (k === 'adren') {
    // l'étui de l'injecteur : boîte blanche, bande rouge, embout orange
    rb(g, M.white, 0, 0.03, 0, 0.2, 0.06, 0.12, 0.012); rb(g, M.red, 0, 0.061, 0, 0.16, 0.004, 0.035, 0.001); rb(g, M.orange, 0.088, 0.03, 0, 0.026, 0.05, 0.08, 0.006);
  } else if (k === 'drink') {
    // quatre canettes noires à bande verte
    for (let i = 0; i < 4; i++) { const x = ((i % 2) - 0.5) * 0.072, z = (Math.floor(i / 2) - 0.5) * 0.072; cy(g, M.can, x, 0.062, z, 0.033, 0.124, 0); cy(g, M.band, x, 0.07, z, 0.0336, 0.04, 0); }
  } else if (k === 'jacket') {
    // pliée : le corps matelassé, ses coutures, le col
    rb(g, M.olive, 0, 0.045, 0, 0.42, 0.09, 0.32, 0.03); rb(g, M.oliveD, 0, 0.093, -0.13, 0.4, 0.02, 0.06, 0.008);
    for (let i = 0; i < 4; i++) rb(g, M.oliveD, 0, 0.0905, -0.07 + i * 0.06, 0.4, 0.004, 0.008, 0.001);
  } else if (k === 'cctv') {
    // le pupitre des caméras : un écran, une manette, un bouton rouge
    rb(g, M.dark, 0, 0.03, 0, 0.3, 0.06, 0.2, 0.01); rb(g, M.screen, -0.05, 0.0615, -0.01, 0.14, 0.004, 0.1, 0.001);
    cy(g, M.dark, 0.09, 0.09, 0.03, 0.008, 0.06, 0); cy(g, M.red, 0.09, 0.122, 0.03, 0.016, 0.02, 0); rb(g, M.red, 0.09, 0.064, -0.06, 0.026, 0.008, 0.026, 0.003);
  }
  if (!north) g.rotation.y = Math.PI;
  return g;
}
/* Halcyon (galeriesLevel, 02yp-galerie.js) : chaque caisse, ses objets sur le comptoir, les feux rouges de ses portiques antivol (éteints) */
function shopMall() {
  const M = shopMats(), G = shopGeo();
  for (const D of SHOP_TILLS) {
    const S = GAL_SHOPS.find((q) => q.id === D.s); if (!S) continue;
    const n = S.row === 'n', y0 = S.lv ? GL.SL : 0, f = n ? GL.nf : GL.sf, sg = n ? -1 : 1, Z = (d) => f + sg * d, xc = (S.f[0] + S.f[1]) / 2;
    // lure : où piétinent les morts que l'alarme appelle (sur le mail, devant la boutique) ; pos : d'où l'on entend l'alarme (les portiques) ;
    // box : la boutique [x0, x1, z0, z1] (galShops), d'où seulement l'on se sert (pas à travers le rideau baissé de la supérette)
    const zb = Z(n ? 9 : S.lv ? 12 : 9);
    const T = { i: SHOP.tills.length, s: S.id, y0, n, slots: [], blink: null, lure: { x: xc, y: y0, z: f - sg * 2.2 }, pos: new V3(xc, y0 + 1.3, Z(0.6)), box: [S.x0, S.x1, Math.min(f, zb), Math.max(f, zb)] };
    for (const [k, dx] of D.it) {
      const x = S.x0 + dx, z = Z(D.d), y = y0 + D.h, s = { i: SHOP.slots.length, k, ti: T.i, x, y, z, y0, n: SHOP_K.stock, re: 0, mesh: null, gun: !!SHOP_IT[k].gun, hi: false, sh: true };
      const m = shopItemMesh(k, n); m.position.set(x, y + (m.userData.lift || 0), z); scene.add(m); s.mesh = m;
      const act = (kk, dur, run) => ({ k: kk, op: s, x, z, y: y0, ex: 0.6, pen: -0.35, label: '', lk: '', dur, run });
      s.buy = act('shopBuy', SHOP_K.buy, () => shopReq('buy', s.i)); s.steal = act('shopSteal', SHOP_K.steal, () => shopReq('steal', s.i)); s.none = act('shopNone', 0, shopNoop);
      SHOP.slots.push(s); T.slots.push(s);
    }
    // les portiques antivol (02yq-galerie-boutiques.js) : un feu rouge sur le néon de chacun ; il clignote pendant l'alarme
    if (GQ.eas.has(S.kind)) {
      const g = new THREE.Group(); g.visible = false;
      for (const x of [S.f[0] + 0.3, S.f[1] - 0.3]) { const m = new THREE.Mesh(G.alarm, M.alarm); m.position.set(x, y0 + 1.315, Z(0.6)); g.add(m); }
      scene.add(g); T.blink = g;
    }
    SHOP.tills.push(T);
  }
}
/* Holloway (fermeLevel, 02yo-ferme.js) : la radio sur une étagère du mur est de la cuisine, entre la fenêtre et la bibliothèque, et les fiches
   des trois offres punaisées au-dessus */
function shopRadio() {
  const M = shopMats(), g = new THREE.Group(), xw = FRM_H.x1 - FRM_H.t, y = 1.0, zc = 1.45;
  // l'étagère et ses deux équerres
  rb(g, M.wood, xw - 0.15, y + 0.015, zc, 0.3, 0.03, 0.9, 0.006);
  for (const s of [-1, 1]) rb(g, M.woodD, xw - 0.05, y - 0.09, zc + s * 0.35, 0.1, 0.18, 0.025, 0.004);
  // le poste : caisse de bois, toile du haut-parleur, cadran éclairé, deux boutons, antenne
  rb(g, M.wood, xw - 0.15, y + 0.15, zc, 0.24, 0.24, 0.46, 0.02); rb(g, M.dark, xw - 0.271, y + 0.15, zc - 0.1, 0.004, 0.17, 0.2, 0.002);
  rb(g, M.dial, xw - 0.271, y + 0.19, zc + 0.12, 0.004, 0.06, 0.15, 0.002);
  for (const dz of [0.07, 0.17]) cy(g, M.dark, xw - 0.28, y + 0.1, zc + dz, 0.018, 0.024, 0, 0, Math.PI / 2);
  cy(g, M.steel, xw - 0.1, y + 0.4, zc - 0.17, 0.004, 0.28, 0.3, 0, 0);
  const cards = [], yc = 1.74;
  for (let i = 0; i < SHOP_K.offers; i++) {
    const z = zc - 0.36 + i * 0.36, c = { isCard: true, i, x: xw - 0.01, y: yc, z, band: null, act: null, none: null };
    rb(g, M.paper, xw - 0.005, yc, z, 0.006, 0.3, 0.27, 0.002); c.band = rb(g, M.dark, xw - 0.01, yc + 0.115, z, 0.004, 0.05, 0.25, 0.001); rb(g, M.pin, xw - 0.014, yc + 0.125, z, 0.012, 0.018, 0.018, 0.004);
    c.act = { k: 'shopRadio', op: c, x: c.x, z, y: 0, ex: 0.6, pen: -0.35, label: '', lk: '', dur: SHOP_K.call, run: () => shopReq('order', c.i) };
    c.none = { k: 'shopNone', op: c, x: c.x, z, y: 0, ex: 0.6, pen: -0.35, label: '', lk: '', dur: 0, run: shopNoop };
    cards.push(c);
  }
  scene.add(g);
  // box : la cuisine [x0, x1, z0, z1], d'où seulement l'on commande (pas du dehors, à travers le mur est contre lequel est la radio)
  SHOP.radio = { x: xw - 0.15, y0: 0, z: zc, mesh: g, cards, pos: new V3(xw - 0.15, y + 0.15, zc), box: [0.9, xw, FRM_H.z0 + FRM_H.t, FRM_H.z1 - FRM_H.t] };
}
/* Un objet du stock : visible tant qu'il en reste */
function shopSlotLook(s) { if (s.mesh) s.mesh.visible = s.n > 0; }
/* Les fiches de la radio : une par offre, le bandeau à la couleur de l'objet */
function shopCardsLook() {
  const R = SHOP.radio; if (!R) return;
  const M = shopMats();
  for (const c of R.cards) { const k = SHOP.offers[c.i]; c.band.material = M[SHOP_BAND[k]] || M.dark; c.band.visible = !!k; }
}

/* ---------- Début de partie, vagues, carte déchargée ---------- */
/* Début d'une partie de survie (survStart) : stocks pleins, effets achetés perdus, caisses et alarmes effacées ; l'hôte tire les offres */
function shopReset() {
  for (const c of SHOP.crates) shopCrateMeshDrop(c);
  SHOP.crates.length = 0; SHOP.alarms.length = 0; SHOP.mine.clear(); SHOP.offers.length = 0;
  Object.assign(SHOP, { orders: 0, crateId: 0, extra: 0, cctvW: 0, flareT: 0, q: 0, ackQ: 0, pend: null, drinkW: 0, jacket: false, gun: null, gunT: 0, aim: null, hudH: '', fxH: '' });
  for (const s of SHOP.slots) { s.n = SHOP_K.stock; s.re = 0; shopSlotLook(s); }
  for (const T of SHOP.tills) if (T.blink) T.blink.visible = false;
  for (const e of NET.remotes.values()) { e.svShopQ = 0; e.svShopPend = null; }
  PL.ent.svFast = 0;
  // (l'annonce de la boutique de la carte, une fois, quelques secondes après le message de début de partie : shopTick)
  SHOP.hintT = SHOP.slots.length || SHOP.radio ? 8 : 0;
  if (survLocal()) shopRoll(); else shopCardsLook();
}
/* Carte déchargée (survClear, 08m-barricades.js) : les objets des caisses, la radio et les livraisons quittent la scène */
function shopClear() {
  for (const s of SHOP.slots) if (s.mesh) scene.remove(s.mesh);
  for (const T of SHOP.tills) if (T.blink) scene.remove(T.blink);
  if (SHOP.radio) scene.remove(SHOP.radio.mesh);
  for (const c of SHOP.crates) shopCrateMeshDrop(c);
  SHOP.slots.length = 0; SHOP.tills.length = 0; SHOP.radio = null; SHOP.crates.length = 0; SHOP.alarms.length = 0; SHOP.offers.length = 0; SHOP.aim = null;
}
/* Les offres de la radio, tirées au sort chez l'hôte : trois sortes différentes (une arme : l'une des trois) ; les commandes repartent de zéro */
function shopRoll() {
  SHOP.offers.length = 0; SHOP.orders = 0;
  if (!SHOP.radio) return;
  const pool = SHOP_RADIO.slice();
  while (SHOP.offers.length < SHOP_K.offers && pool.length) { const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; SHOP.offers.push(k === 'gun' ? SHOP_GUNS[Math.floor(Math.random() * SHOP_GUNS.length)] : k); }
  shopCardsLook();
}
/* Début d'une vague (survWaveStart, chez l'hôte) : les morts de plus que des vols ont attirés pendant la préparation */
function shopWaveStart() { const n = SHOP.extra; SHOP.extra = 0; if (n) survPub(); return n; }
/* Fin d'une vague (survWaveClear, chez l'hôte) : les objets épuisés depuis 3 vagues remis en rayon, les livraisons pas ouvertes depuis 2 vagues
   disparues, de nouvelles offres à la radio */
function shopWaveClear() {
  for (const s of SHOP.slots) if (s.n <= 0 && s.re && SV.wave >= s.re) { s.n = SHOP_K.stock; s.re = 0; shopSlotLook(s); }
  for (const c of SHOP.crates.slice()) if (SV.wave >= c.exp) shopCrateEnd(c);
  shopRoll(); survPub();
}

/* ---------- Effets achetés ---------- */
// un effet qui dure jusqu'à la fin de la vague w : en cours ?
const shopWaveOn = (w) => !!w && SV.on && (SV.wave < w || (SV.wave === w && SV.phase !== 'prep' && SV.phase !== 'over'));
/* Le temps des actions (survUse, 08m-barricades.js) : x0,8 avec la boisson */
function shopActK() { return shopWaveOn(SHOP.drinkW) ? SHOP_K.actK : 1; }
/* Une morsure sur le joueur (applyDamage, 09-game.js) : x0,75 avec la veste */
function shopBiteK() { return SV.on && SHOP.jacket ? SHOP_K.bite : 1; }
/* Les morts sur la mini-carte : la vidéosurveillance (jusqu'à la fin de la vague), une fusée (60 s) */
function shopReveal() { return shopWaveOn(SHOP.cctvW) || (SV.on && MATCH.time < SHOP.flareT); }
/* La mini-carte (drawMinimap, 09-game.js) : les morts en points rouges, quand on les voit */
function shopMinimap(g, scale) {
  if (!shopReveal()) return;
  g.fillStyle = '#e4473b';
  for (const z of ZOMBIES) { if (!z.alive || z.off) continue; g.beginPath(); g.arc(z.pos.x * scale, z.pos.z * scale, 2.8, 0, TAU); g.fill(); }
}

/* ---------- Ce qu'on peut faire ici (survActionAt, 08m-barricades.js) ---------- */
/* L'écart (radians) entre le regard (f) et la direction d'un point, depuis l'œil (e) */
function shopAngle(x, y, z, ex, ey, ez, fx, fy, fz) { const dx = x - ex, dy = y - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; return Math.acos(clamp((dx * fx + dy * fy + dz * fz) / d, -1, 1)); }
/* L'objet d'une caisse ou l'offre de la radio que l'on regarde (à moins de 20 degrés), et les livraisons à portée. Les actions sont faites une fois
   (shopMall, shopRadio) : seul leur texte change, quand ce qu'il dit change */
function shopActions(e) {
  const A = SHOP.acts; A.length = 0; SHOP.aim = null;
  if (!SV.on || SV.phase === 'over' || e !== PL.ent || !e.alive) return A;
  const ex = e.pos.x, ey = e.pos.y + (e.eyeH || 1.62), ez = e.pos.z, cp = Math.cos(PL.pitch), fx = -Math.sin(PL.yaw) * cp, fy = Math.sin(PL.pitch), fz = -Math.cos(PL.yaw) * cp, R = BARR.reach + 0.6;
  let best = null, ba = SHOP_K.aim;
  for (const s of SHOP.slots) {
    if (Math.abs(s.y0 - e.pos.y) > 1.2 || hyp(s.x - ex, s.z - ez) > R || !shopIn(SHOP.tills[s.ti], ex, ez, 0)) continue;
    const a = shopAngle(s.x, s.y + 0.06, s.z, ex, ey, ez, fx, fy, fz); if (a < ba) { ba = a; best = s; }
  }
  const Rd = SHOP.radio;
  if (Rd && Math.abs(Rd.y0 - e.pos.y) < 1.2 && hyp(Rd.x - ex, Rd.z - ez) < R + 0.3 && shopIn(Rd, ex, ez, 0)) {
    for (const c of Rd.cards) { if (!SHOP.offers[c.i]) continue; const a = shopAngle(c.x, c.y, c.z, ex, ey, ez, fx, fy, fz); if (a < ba) { ba = a; best = c; } }
  }
  if (best) { SHOP.aim = best; A.push(best.isCard ? shopCardAct(best) : shopSlotAct(best, e)); }
  for (const c of SHOP.crates) { if (!c.landed || (c.k === 'pallet' && SHOP.mine.has(c.id)) || hyp(c.x - ex, c.z - ez) > R) continue; A.push(shopCrateAct(c)); }
  return A;
}
/* Ce que ce joueur a déjà, qu'un achat ne lui donnerait pas de plus : la veste qu'il porte, l'adrénaline au plus, la boisson ou la
   vidéosurveillance de la vague qu'elle couvrirait, une tourelle prête à poser */
function shopHave(k) {
  const w = SV.phase === 'prep' ? SV.wave + 1 : SV.wave;
  if (k === 'jacket') return SHOP.jacket;
  if (k === 'adren') return SURV_DOWN.self >= SHOP_K.selfMax;
  if (k === 'drink') return shopWaveOn(SHOP.drinkW) && SHOP.drinkW >= w;
  if (k === 'cctv') return shopWaveOn(SHOP.cctvW) && SHOP.cctvW >= w;
  if (k === 'sentry') return !!PL.ks.sentry;
  return false;
}
/* Un objet d'une caisse : l'acheter ; accroupi, le voler ; épuisé, déjà à soi, ou la vidéosurveillance qu'on voudrait voler : le dire */
function shopSlotAct(s, e) {
  const it = SHOP_IT[s.k], out = s.n <= 0, have = !out && shopHave(s.k), key = out ? 'o' : have ? 'h' : e.crouch ? (it.noSteal ? 'n' : 's') : 'b';
  const a = out || have || (e.crouch && it.noSteal) ? s.none : e.crouch ? s.steal : s.buy;
  if (a.lk !== key) {
    a.lk = key;
    a.label = out ? shopName(s.k) + ' · ' + _t('Épuisé') : have ? shopName(s.k) + ' · ' + _t('Vous l\u0027avez déjà') : key === 'n' ? _t('La vidéosurveillance ne se vole pas') : key === 's' ? _t('Voler {0} (l\u0027alarme sonne)', shopName(s.k)) : _t('Acheter {0} ({1} points)', shopName(s.k), it.p);
  }
  return a;
}
/* Une offre de la radio : la commander (pendant la préparation, tant qu'il reste une commande) ; sinon le dire */
function shopCardAct(c) {
  const k = SHOP.offers[c.i], prep = SV.phase === 'prep', full = SHOP.orders >= SHOP_K.orders, p = shopOfferPrice(k), key = !prep ? 'w' : full ? 'f' : k + p;
  const a = prep && !full ? c.act : c.none;
  if (a.lk !== key) { a.lk = key; a.label = !prep ? _t('La radio ne répond qu\u0027entre les vagues') : full ? _t('Deux commandes par préparation, pas plus') : _t('Commander {0} par radio ({1} points)', shopName(k), p); }
  return a;
}
/* Une livraison tombée : l'ouvrir (la palette : y prendre ses munitions) ; ce qu'elle contient, on l'a déjà (shopHave) : le dire, et la laisser
   à un équipier */
function shopCrateAct(c) {
  if (!c.act) c.act = { k: 'shopCrate', op: c, x: c.x, z: c.z, y: c.y, ex: 0.4, pen: 0, label: c.k === 'pallet' ? _t('Prendre des munitions (palette)') : _t('Ouvrir la caisse ({0})', shopName(c.k)), dur: SHOP_K.open, run: () => shopReq('crate', c.id) };
  if (c.k !== 'pallet' && shopHave(c.k)) {
    if (!c.none) c.none = { k: 'shopNone', op: c, x: c.x, z: c.z, y: c.y, ex: 0.4, pen: 0, label: shopName(c.k) + ' · ' + _t('Vous l\u0027avez déjà'), dur: 0, run: shopNoop };
    return c.none;
  }
  return c.act;
}

/* ---------- Acheter, voler, commander, ouvrir ---------- */
/* La touche d'action : seul ou chez l'hôte, tout de suite ; un invité demande à l'hôte (q : le numéro de sa demande, que la réponse rappelle) */
function shopReq(a, o) {
  if (survLocal()) { shopDo(PL.ent, a, o, 0); return; }
  // (un invité qui n'a pas de quoi payer ne demande rien)
  if (shopReqPrice(a, o) > SVSTAT.points) { hudMsg(_t('Pas assez de points'), 'enemy', 1.6); return; }
  // (pas deux fois la même demande tant que l'hôte n'y a pas répondu, ou 1,5 s s'il a refusé : sur un lien lent, deux appuis achetaient deux
  // fois, et l'hôte ne sait pas ce qu'un invité a déjà, shopHave)
  const P = SHOP.pend, i = o | 0;
  if (P && P.a === a && P.o === i && SHOP.ackQ < P.q && Math.abs(MATCH.time - P.t) < 1.5) return;
  SHOP.pend = { a, o: i, q: ++SHOP.q, t: MATCH.time };
  netEvent({ k: 'sq', a, o: i, q: SHOP.q });
}
function shopReqPrice(a, o) {
  if (a === 'buy') { const s = SHOP.slots[o]; return s ? SHOP_IT[s.k].p : 0; }
  if (a === 'order') { const k = SHOP.offers[o]; return k ? shopOfferPrice(k) : 0; }
  return 0;
}
/* Chez l'hôte (ou seul) : la demande a de by (o, q : voir shopReq) ; vrai si elle est faite */
function shopDo(by, a, o, q) {
  if (!SV.on || !by || !by.alive || by.downed || SV.phase === 'over') return false;
  if (a === 'buy' || a === 'steal') return shopTill(by, o, a === 'steal', q);
  if (a === 'order') return shopOrder(by, o, q);
  if (a === 'crate') return shopOpen(by, o, q);
  return false;
}
// à portée (la portée des actions, avec la marge d'un invité qui a bougé entre sa demande et son arrivée)
const shopNear = (by, x, y, z) => hyp(by.pos.x - x, by.pos.z - z) <= BARR.reach + 1.4 && Math.abs(by.pos.y - y) < 1.6;
// dans la boutique de la caisse T, ou la cuisine de la radio (m : une marge, chez l'hôte celle d'un invité qui se tient sur le seuil)
const shopIn = (T, x, z, m) => !!T && x > T.box[0] - m && x < T.box[1] + m && z > T.box[2] - m && z < T.box[3] + m;
const shopNo = (by, fr, args) => { hudMsgTo(by, fr, args); return false; };
const shopOfferPrice = (k) => (k ? Math.round(SHOP_IT[k].p * Math.pow(SHOP_K.rise, SHOP.orders)) : 0);
/* Ce qu'un joueur peut dépenser : soi, sa bourse ; un invité, la sienne telle qu'il la publie, moins ce que l'hôte lui a déjà fait payer et qu'il
   n'a pas encore appliqué (les réponses en route : svShopPend) */
function shopWallet(by) {
  if (by === PL.ent) return SVSTAT.points;
  let n = by.svWallet | 0; const L = by.svShopPend;
  if (L) for (const x of L) if (x.q > (by.svShopQ | 0)) n -= x.p;
  return n;
}
/* Le paiement (déjà vérifié) : soi, tout de suite ; un invité, à sa réponse ('sb'), notée d'ici là */
function shopCharge(by, p, q) {
  if (p <= 0) return;
  if (by === PL.ent) { survSpend(p); return; }
  const L = by.svShopPend || (by.svShopPend = []);
  L.push({ q, p }); if (L.length > 16) L.shift();
}
/* La réponse à un invité : ce qu'il paie, l'objet (k ; null : rien), la palette qu'il a prise (cid) */
function shopAck(by, q, p, k, how, cid) {
  if (!by || !by.isRemote) return;
  const ev = { k: 'sb', to: netIdOf(by), q, p, j: k ? SHOP_KEYS.indexOf(k) : -1, s: how === 'steal' ? 1 : how === 'crate' ? 2 : 0 };
  if (cid !== undefined) ev.c = cid;
  netEvent(ev);
}
/* Une caisse d'Halcyon : acheter (le prix) ou voler (rien à payer, l'alarme) l'objet i */
function shopTill(by, i, steal, q) {
  const s = SHOP.slots[i]; if (!s || !shopNear(by, s.x, s.y0, s.z) || !shopIn(SHOP.tills[s.ti], by.pos.x, by.pos.z, 0.4)) return false;
  const it = SHOP_IT[s.k];
  if (s.n <= 0) return shopNo(by, _tk('Épuisé'));
  if (steal && it.noSteal) return shopNo(by, _tk('La vidéosurveillance ne se vole pas'));
  const p = steal ? 0 : it.p;
  if (shopWallet(by) < p) return shopNo(by, _tk('Pas assez de points'));
  shopCharge(by, p, q);
  s.n--; if (s.n <= 0) s.re = SV.wave + SHOP_K.restock;
  shopSlotLook(s);
  if (steal) shopAlarm(s.ti); else sfxShopTill(_shA.set(s.x, s.y, s.z));
  shopGrant(by, s.k, p, q, steal ? 'steal' : 'buy');
  survPub();
  return true;
}
/* L'objet à celui qui l'a eu : chez l'hôte ce qui sert à toute l'équipe, chez lui le reste ; un invité le reçoit avec sa réponse */
function shopGrant(by, k, p, q, how) {
  shopTeam(k);
  if (by === PL.ent) shopApply(k, how, p); else shopAck(by, q, p, k, how);
}
/* Ce qui sert à toute l'équipe, chez l'hôte (ou seul) : la vidéosurveillance, la fusée, le kit de clôture (les clous de l'équipe : SURV_RES.nails) */
function shopTeam(k) {
  if (k === 'cctv') { SHOP.cctvW = SV.phase === 'prep' ? SV.wave + 1 : SV.wave; survSay(_tk('Vidéosurveillance, les morts sur la carte jusqu\u0027à la fin de la vague'), [], 'xp'); }
  else if (k === 'flare') { SHOP.flareT = MATCH.time + SHOP_K.flare; survSay(_tk('Fusée éclairante, les morts sur la carte pendant {0} s'), [SHOP_K.flare], 'xp'); }
  else if (k === 'fence') { SURV_RES.planks += 4; SURV_RES.nails = true; survSay(_tk('Kit de clôture, +4 planches et des clous pour l\u0027équipe'), [], 'clear'); survPub('r'); }
  else return false;
  survPub();
  return true;
}
/* Chez celui qui a eu l'objet (seul, l'hôte, un invité à la réponse de l'hôte) ; how : 'buy' (p : le prix), 'steal', 'crate' */
function shopApply(k, how, p) {
  const it = SHOP_IT[k]; if (!it) return;
  xpPopup(how === 'steal' ? esc(_t('Volé')) : how === 'buy' ? '-' + p : '+1', esc(shopName(k)), how === 'steal' ? 'head' : '');
  if (it.gun) shopGun(it.gun);
  else if (k === 'adren') { SURV_DOWN.self = Math.min(SHOP_K.selfMax, SURV_DOWN.self + 1); PL.ent.health = Math.max(PL.ent.health, 100); hudMsg(_t('Adrénaline : vous vous relèverez seul une fois de plus'), 'xp', 2.4); sfxMech('pickup'); }
  else if (k === 'drink') { SHOP.drinkW = SV.phase === 'prep' ? SV.wave + 1 : SV.wave; hudMsg(_t('Boisson énergisante : plus vif jusqu\u0027à la fin de la vague'), 'xp', 2.4); sfxShopCan(PL.ent.pos); }
  else if (k === 'jacket') { SHOP.jacket = true; hudMsg(_t('Veste matelassée : les morsures font moins mal'), 'xp', 2.4); sfxMech('pickup'); }
  else if (k === 'sentry') { PL.ks.sentry = true; hudMsg(_t('Une tourelle est prête'), 'xp', 3); updateStreakHud(); }
  else if (k === 'flare') shopFlareFx(PL.ent.pos);
  // (vidéosurveillance, clôture : l'hôte les annonce à tous ; la palette : ses munitions arrivent par 'ag')
}
/* L'arme achetée : déjà portée, rechargée ; sinon échangée contre celle qu'on tient par le chemin des armes ramassées (posée à ses pieds, puis
   swapWithDrop : l'arme tenue tombe devant soi). Pendant un changement d'arme, le couteau, une grenade, on attend ; au bout de 6 s, elle reste au
   sol, à ramasser */
function shopGun(key) {
  const def = WEAPONS[key], A = PL.ent.arms; if (!def || !A) return;
  const same = A.slots.find((w) => w.def.id === def.id);
  if (same) { same.mag = same.def.mag; same.reserve = Math.max(same.reserve, ammoMaxOf(same)); sfxMech('pickup'); return; }
  SHOP.gun = key; SHOP.gunT = 6; shopGunTry();
}
function shopGunTry() {
  const def = WEAPONS[SHOP.gun], P = PL.ent;
  if (!def || !P.alive) { SHOP.gun = null; return; }
  const ok = dropSwapAllowed() && MATCH.state === 'playing';
  if (!ok && SHOP.gunT > 0) return;
  SHOP.gun = null;
  _shA.set(P.pos.x, P.pos.y + 0.5, P.pos.z); _shQ.setFromAxisAngle(UP, P.yaw);
  const d = dropWeapon(def, def.mag, def.reserve, _shA, _shQ, _shB.set(0, 0.5, 0));
  if (d && ok) { DROP.cur = d; swapWithDrop(); }
}
/* Les portiques antivol de la caisse ti (chez l'hôte, un vol) : un leurre de 12 s pour les morts, l'alarme chez tous ; pendant la préparation,
   3 morts de plus à la vague suivante */
function shopAlarm(ti) {
  const T = SHOP.tills[ti]; if (!T) return;
  lureAdd('eas', T.lure.x, T.lure.y, T.lure.z, SHOP_K.alarmR, SHOP_K.alarm, 1.5, 3.2);
  shopAlarmStart(ti, SHOP_K.alarm, true);
  if (MATCH.online) netEvent({ k: 'ea', o: ti, t: SHOP_K.alarm * 10 });
  if (SV.phase === 'prep') { SHOP.extra += SHOP_K.extra; survSay(_tk('Alarme antivol, {0} morts de plus à la prochaine vague'), [SHOP_K.extra], 'warn', T.pos); }
  else survSay(_tk('Alarme antivol, les morts l\u0027entendent'), [], 'warn', T.pos);
}
/* L'alarme chez chacun (left : les secondes qui restent ; fx : son hurlement) ; relancée pendant qu'elle sonne, elle dure d'autant plus */
function shopAlarmStart(ti, left, fx) {
  const T = SHOP.tills[ti]; if (!T || !(left > 0)) return;
  const now = MATCH.time, until = now + left;
  let A = null;
  for (const q of SHOP.alarms) if (q.ti === ti) A = q;
  if (!A) { SHOP.alarms.push({ ti, t0: until - SHOP_K.alarm, until }); if (fx) sfxShopEas(T.pos, left, 0); return; }
  if (until > A.until + 0.3) { if (fx) sfxShopEas(T.pos, until - A.until, Math.max(0, A.until - now)); A.until = until; }
}
/* La radio de Holloway : commander l'offre i (pendant la préparation, deux fois au plus) ; la caisse tombe 20 à 30 s plus tard */
function shopOrder(by, i, q) {
  const R = SHOP.radio; if (!R || !shopNear(by, R.x, R.y0, R.z) || !shopIn(R, by.pos.x, by.pos.z, 0.4)) return false;
  if (SV.phase !== 'prep') return shopNo(by, _tk('La radio ne répond qu\u0027entre les vagues'));
  if (SHOP.orders >= SHOP_K.orders) return shopNo(by, _tk('Deux commandes par préparation, pas plus'));
  const k = SHOP.offers[i]; if (!k) return false;
  const p = shopOfferPrice(k);
  if (shopWallet(by) < p) return shopNo(by, _tk('Pas assez de points'));
  const P = survDropSpot(SHOP_RADIO_Z, shopCrateOk); if (!P) return shopNo(by, _tk('Pas de place pour la livraison'));
  shopCharge(by, p, q); SHOP.orders++;
  const eta = rand(SHOP_K.eta[0], SHOP_K.eta[1]);
  shopCrateAdd(++SHOP.crateId, k, P.x, P.y, P.z, eta, SV.wave + SHOP_K.expire);
  sfxShopRadio(R.pos);
  survSay(_tk('Commande passée par radio, livraison dans {0} s'), [Math.round(eta)], 'xp');
  if (by === PL.ent) xpPopup('-' + p, esc(shopName(k))); else shopAck(by, q, p, null);
  shopCardsLook(); survPub();
  return true;
}
/* Une place de livraison : à 3 m au moins des autres caisses (celles de la radio, le largage) */
function shopCrateOk(x, y, z) {
  if (!shopDropAway(x, y, z)) return false;
  return !SV.drop || hyp(SV.drop[0] - x, SV.drop[1] - z) >= 3;
}
/* Une place de livraison ou de largage (survAirdrop, 08n-ravitaillement.js) : à 3 m au moins des caisses de la radio, tombées ou en route (le
   largage tombait sur une caisse pas encore ouverte, l'une dans l'autre) */
function shopDropAway(x, y, z) {
  for (const c of SHOP.crates) if (hyp(c.x - x, c.z - z) < 3) return false;
  return true;
}
/* Ouvrir la livraison id : l'objet à celui qui l'ouvre ; la palette, le plein à chacun qui vient (une fois), jusqu'à ce que tous l'aient pris */
function shopOpen(by, id, q) {
  let c = null;
  for (const x of SHOP.crates) if (x.id === id) c = x;
  if (!c || MATCH.time < c.land || !shopNear(by, c.x, c.y, c.z)) return false;
  if (c.k === 'pallet') {
    const key = by === PL.ent ? '@host' : netIdOf(by);
    if (c.claims.has(key)) return false;
    c.claims.add(key); survAmmoGrant(by, 'full'); sfxBarr(_shA.set(c.x, c.y + 0.3, c.z), 'take');
    if (by === PL.ent) SHOP.mine.add(c.id); else shopAck(by, q, 0, null, 'crate', c.id);
    if (c.claims.size >= survHumans().length) shopCrateEnd(c);
    survPub();
    return true;
  }
  shopCrateEnd(c); sfxBarr(_shA.set(c.x, c.y + 0.3, c.z), 'take');
  shopGrant(by, c.k, 0, q, 'crate');
  survPub();
  return true;
}

/* ---------- Les livraisons ---------- */
/* Une livraison : k ce qu'elle contient, sa place au sol, dans combien de secondes elle le touche (eta), la vague après laquelle elle disparaît */
function shopCrateAdd(id, k, x, y, z, eta, exp) {
  const c = { id, k, x, y, z, land: MATCH.time + eta, exp, landed: eta <= 0, claims: new Set(), mesh: null, act: null, fxT: 0 };
  if (id > SHOP.crateId) SHOP.crateId = id;
  shopCrateMesh(c); SHOP.crates.push(c); shopCrateLook(c);
  return c;
}
function shopCrateEnd(c) { const i = SHOP.crates.indexOf(c); if (i >= 0) SHOP.crates.splice(i, 1); shopCrateMeshDrop(c); SV.dirty = true; }
function shopCrateMeshDrop(c) { if (c.mesh) { scene.remove(c.mesh); c.mesh = null; } }
/* La caisse (celle du largage, en plus petit), sa fusée, son parachute (la voile, quatre suspentes) */
function shopCrateMesh(c) {
  const T = survAmmoMats(), M = shopMats(), G = shopGeo(), g = new THREE.Group(), ch = new THREE.Group();
  rb(g, T.olive, 0, 0.25, 0, 0.8, 0.5, 0.6, 0.02); rb(g, T.dark, 0, 0.51, 0, 0.82, 0.03, 0.62, 0.01);
  for (const sx of [-1, 1]) rb(g, T.dark, sx * 0.33, 0.25, 0, 0.05, 0.52, 0.62, 0.01);
  rb(g, T.tag, 0, 0.28, -0.302, 0.36, 0.12, 0.004, 0.001);
  const fl = new THREE.Mesh(G.flare, T.red); fl.position.set(0.5, 0.09, 0.15); fl.rotation.z = 0.5; g.add(fl);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const v = new THREE.Mesh(G.canopy, M.canopy); v.position.y = 3.4; v.scale.set(1.5, 0.8, 1.5); ch.add(v);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) shopCord(ch, M.dark, sx * 0.36, 0.52, sz * 0.26, sx * 1.4, 3.45, sz * 1.4);
  g.add(ch); g.userData.chute = ch;
  scene.add(g); c.mesh = g;
}
/* Une suspente : une boîte fine tendue de (x0, y0, z0) à (x1, y1, z1) */
function shopCord(p, mat, x0, y0, z0, x1, y1, z1) {
  const m = new THREE.Mesh(G_BOX, mat), L = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.scale.set(0.012, 0.012, L);
  m.quaternion.setFromUnitVectors(_shB.set(0, 0, 1), _shA.set(x1 - x0, y1 - y0, z1 - z0).divideScalar(L)); p.add(m);
}
/* Sa place : en l'air (10 dernières secondes de la descente, la voile qui se balance), puis au sol, la voile tombée */
function shopCrateLook(c) {
  const m = c.mesh; if (!m) return;
  const left = c.landed ? 0 : Math.max(0, c.land - MATCH.time), h = left * SHOP_FALL.v;
  m.visible = h < SHOP_FALL.h; m.position.set(c.x, c.y + h, c.z);
  m.userData.chute.visible = left > 0; m.rotation.z = left > 0 ? Math.sin(MATCH.time * 1.3 + c.id) * 0.06 : 0;
}
/* Elle touche le sol : le choc, la poussière ; chez l'hôte, le bruit que les morts entendent et l'annonce */
function shopCrateLand(c) {
  c.landed = true; shopCrateLook(c);
  const p = _shA.set(c.x, c.y + 0.3, c.z);
  sfxShopLand(p);
  for (let i = 0; i < 14; i++) FX.smoke.spawn(c.x + rand(-0.6, 0.6), c.y + 0.1, c.z + rand(-0.6, 0.6), rand(-2.5, 2.5), rand(0.2, 1.2), rand(-2.5, 2.5), rand(0.6, 1.2), 0.2, 1.2, 0.45, 0.4, 0.33, 0.5, 0, 0, 2);
  if (!survLocal()) return;
  soundEvents.push({ pos: new V3(c.x, 1, c.z), team: 0, who: null, t: MATCH.time, loud: true }); while (soundEvents.length > 60) soundEvents.shift();
  const dir = Math.abs(c.x) > Math.abs(c.z) ? (c.x > 0 ? _tk('l\u0027est') : _tk('l\u0027ouest')) : c.z > 0 ? _tk('le sud') : _tk('le nord');
  survSay(_tk('Caisse de la radio tombée vers {0}'), [{ t: dir }], 'xp', new V3(c.x, 2, c.z));
}

/* ---------- Chaque image (survTick) ---------- */
function shopTick(dt) {
  const now = MATCH.time;
  if (SHOP.gun) { SHOP.gunT -= dt; shopGunTry(); }
  // où dépenser ses points sur cette carte (chacun chez soi, dans sa langue)
  if (SHOP.hintT > 0 && (SHOP.hintT -= dt) <= 0 && PL.ent.alive) hudMsg(SHOP.radio ? _t('La radio de la cuisine livre du matériel en parachute') : _t('Les caisses des boutiques vendent armes et matériel'), 'xp', 4.5);
  // la boisson : plus vite (07c-controller.js lit svFast) ; la veste, perdue à terre
  PL.ent.svFast = shopWaveOn(SHOP.drinkW) ? SHOP_K.fast : 0;
  if (SHOP.jacket && (SURV_DOWN.me || !PL.ent.alive)) { SHOP.jacket = false; hudMsg(_t('La veste matelassée est perdue'), 'enemy', 2); }
  // les livraisons : la descente, le choc, la fumée rouge de la fusée tant qu'elles ne sont pas ouvertes
  for (let i = SHOP.crates.length - 1; i >= 0; i--) {
    const c = SHOP.crates[i];
    if (!c.landed) { if (now >= c.land) shopCrateLand(c); else shopCrateLook(c); continue; }
    if ((c.fxT -= dt) > 0 || (c.k === 'pallet' && SHOP.mine.has(c.id))) continue;
    c.fxT = 0.15;
    FX.smoke.spawn(c.x + 0.5, c.y + 0.2, c.z + 0.15, rand(-0.2, 0.2), rand(1.4, 2.2), rand(-0.2, 0.2), rand(3.5, 5), 0.25, 1.6, 0.75, 0.16, 0.12, 0.55, 0, -0.1, 0.3);
    if (Math.random() < 0.5) FX.add.spawn(c.x + 0.5, c.y + 0.18, c.z + 0.15, rand(-0.3, 0.3), rand(0.3, 1), rand(-0.3, 0.3), 0.3, 0.08, 0.02, 4, 0.8, 0.4, 1, 0, 3, 0.5);
  }
  // les portiques qui clignotent pendant l'alarme
  for (let i = SHOP.alarms.length - 1; i >= 0; i--) {
    const A = SHOP.alarms[i], T = SHOP.tills[A.ti];
    if (now >= A.until) { SHOP.alarms.splice(i, 1); if (T && T.blink) T.blink.visible = false; continue; }
    if (T && T.blink) T.blink.visible = ((now - A.t0) * 4) % 1 < 0.55;
  }
  if ((SHOP.lodT -= dt) <= 0) { SHOP.lodT = 0.25; shopLod(); }
  if ((SHOP.hudT -= dt) <= 0) { SHOP.hudT = 0.12; shopHud(); }
}
/* Les armes des comptoirs : le modèle détaillé à la taille apparente où les armes au sol le prennent (updateDrops, 08c-pickups.js), l'allégé
   au-delà et hors de la survie (shopTick n'y tourne pas) ; leur ombre jusqu'à DROP.shadowR */
function shopLod() {
  const lk = 1.8 * VIEW.h / (2 * Math.tan(camera.fov * Math.PI / 360)), th = RQ.q.lodPx, zoom = Settings.fov / camera.fov;
  for (const s of SHOP.slots) {
    if (!s.gun || !s.mesh) continue;
    const dist = camera.position.distanceTo(s.mesh.position) / zoom, hi = lk / (dist * zoom + 0.01) > th, sh = dist < DROP.shadowR;
    if (s.hi !== hi) { s.hi = hi; setGunLod(s.mesh, hi); }
    if (s.sh !== sh) { s.sh = sh; for (const m of s.mesh.children) if (m.userData.gunLod === 'lo') m.castShadow = sh; }
  }
}

/* ---------- HUD ---------- */
/* La caisse dont on est près (même niveau, à moins de 3 m d'un de ses objets, dans sa boutique) */
function shopTillNear(e) {
  for (const T of SHOP.tills) for (const s of T.slots) if (Math.abs(s.y0 - e.pos.y) < 1.2 && hyp(s.x - e.pos.x, s.z - e.pos.z) < 3 && shopIn(T, e.pos.x, e.pos.z, 0)) return T;
  return null;
}
function shopHud() {
  const H = document.getElementById('survHud'); if (!H) return;
  let el = document.getElementById('svShop');
  if (!el) {
    if (!document.getElementById('shopCss')) {
      const st = document.createElement('style'); st.id = 'shopCss';
      // (la liste sous l'invite et son anneau de 28 px (.sv-act, à --act) à toute hauteur d'écran : à 67 %, elle passait dessous sur un
      // téléphone ; les effets, au doigt, à gauche des boutons du coin, comme les points : 09ia-survie.js)
      st.textContent = '#survHud .sv-shop{position:absolute;left:50%;top:calc(var(--act) + 36px);transform:translateX(-50%);display:none;flex-direction:column;gap:2px;min-width:210px;padding:6px 10px;background:rgba(10,11,9,.55);font-size:13px;text-shadow:0 1px 3px #000}'
        + '#survHud .sv-shop.on{display:flex}#survHud .sv-shop div{display:flex;justify-content:space-between;gap:16px;opacity:.72}#survHud .sv-shop div.on{opacity:1;color:#f2d79a}#survHud .sv-shop div.out b{color:#e4473b}'
        + '#survHud .sv-shop small{opacity:.6;font-size:11px;margin-top:2px}#survHud .sv-fx{position:absolute;top:36px;right:18px;font-size:12px;color:#bfe3a0;text-shadow:0 2px 4px #000}'
        // (au doigt, la liste s'arrête au-dessus de la barre de santé, au centre en bas : contrôlé par tools/dev/visual/details.js)
        + 'body.touch #survHud .sv-shop{top:calc(var(--act) + 31px);padding:4px 10px;gap:0;font-size:12px;line-height:1.25}body.touch #survHud .sv-shop small{margin-top:1px}@media (max-height:345px){body.touch #survHud .sv-shop{padding:2px 10px;font-size:11px;line-height:1.2}body.touch #survHud .sv-shop small{margin-top:0}}'
        + 'body.touch #survHud .sv-fx{right:calc(var(--sr) + 32 * var(--u))}';
      document.head.appendChild(st);
    }
    el = document.createElement('div'); el.id = 'svShop'; el.className = 'sv-shop'; H.appendChild(el);
    const cr = document.createElement('div'); cr.id = 'svCrate'; cr.className = 'sv-drop sv-crate'; cr.innerHTML = '<i>\u2191</i><span></span>'; (document.getElementById('svStack') || H).appendChild(cr);
    const fx = document.createElement('div'); fx.id = 'svFx'; fx.className = 'sv-fx'; H.appendChild(fx);
    // (un HUD refait, à la partie suivante : tout est à réécrire)
    SHOP.hudH = null; SHOP.fxH = null;
  }
  const e = PL.ent, R = SHOP.radio; let h = '';
  if (e.alive && !SURV_DOWN.me) {
    const T = shopTillNear(e);
    if (T) {
      for (const s of T.slots) h += `<div class="${SHOP.aim === s ? 'on' : ''}${s.n > 0 ? '' : ' out'}"><span>${esc(shopName(s.k))}</span><b>${s.n > 0 ? SHOP_IT[s.k].p : esc(_t('Épuisé'))}</b></div>`;
      if (T.slots.some((s) => !SHOP_IT[s.k].noSteal)) h += `<small>${esc(_t('Accroupi, on vole (l\u0027alarme sonne)'))}</small>`;
    } else if (R && Math.abs(R.y0 - e.pos.y) < 1.2 && hyp(R.x - e.pos.x, R.z - e.pos.z) < 3 && shopIn(R, e.pos.x, e.pos.z, 0)) {
      for (const c of R.cards) { const k = SHOP.offers[c.i]; if (k) h += `<div class="${SHOP.aim === c ? 'on' : ''}"><span>${esc(shopName(k))}</span><b>${shopOfferPrice(k)}</b></div>`; }
      h += `<small>${esc(SV.phase !== 'prep' ? _t('La radio ne répond qu\u0027entre les vagues') : _t('Commandes restantes : {0}', Math.max(0, SHOP_K.orders - SHOP.orders)))}</small>`;
    }
  }
  if (h !== SHOP.hudH) { SHOP.hudH = h; el.innerHTML = h; el.classList.toggle('on', !!h); }
  // la livraison la plus proche qui nous attend : sa direction et sa distance, ou le temps avant qu'elle tombe
  const cr = document.getElementById('svCrate'); let best = null, bd = 1e9;
  for (const c of SHOP.crates) { if (c.k === 'pallet' && SHOP.mine.has(c.id)) continue; const d = hyp(c.x - e.pos.x, c.z - e.pos.z); if (d < bd) { bd = d; best = c; } }
  cr.classList.toggle('on', !!best && e.alive);
  if (best) {
    const a = Math.atan2(-(best.x - e.pos.x), -(best.z - e.pos.z)) - e.yaw;
    cr.lastChild.textContent = best.landed ? _t('Caisse de la radio : {0} m', Math.round(bd)) : _t('Caisse de la radio dans {0} s', Math.max(0, Math.ceil(best.land - MATCH.time)));
    cr.firstChild.style.transform = 'rotate(' + (-a).toFixed(2) + 'rad)';
  }
  // les effets en cours
  const L = [];
  if (shopWaveOn(SHOP.drinkW)) L.push(_t('Boisson énergisante'));
  if (SHOP.jacket) L.push(_t('Veste matelassée'));
  if (shopWaveOn(SHOP.cctvW)) L.push(_t('Vidéosurveillance'));
  if (MATCH.time < SHOP.flareT) L.push(_t('Fusée éclairante') + ' ' + Math.ceil(SHOP.flareT - MATCH.time));
  const fx = L.join(' · ');
  if (fx !== SHOP.fxH) { SHOP.fxH = fx; document.getElementById('svFx').textContent = fx; }
}

/* ---------- Réseau ---------- */
/* Événements de la survie (survNetEvent, 09ia-survie.js) : vrai s'ils sont des boutiques */
function shopNet(e, ev) {
  if (ev.k === 'sq' && SHOP_REQ.includes(ev.a)) { if (survLocal()) shopDo(e, ev.a, ev.o | 0, Math.max(0, ev.q | 0)); return true; }
  if (ev.k === 'sb') { if (ev.to === NET.me && !survLocal() && netIdOf(e) === NET.hostId) shopAckIn(ev); return true; }
  if (ev.k === 'ea') { if (!survLocal() && netIdOf(e) === NET.hostId) shopAlarmStart(ev.o | 0, clamp((+ev.t || 0) / 10, 0, SHOP_K.alarm), true); return true; }
  return false;
}
/* Chez un invité : la réponse de l'hôte à sa demande q. Il paie (une fois par demande : une réponse renvoyée, ou plus ancienne, ne refait rien),
   puis reçoit l'objet */
function shopAckIn(ev) {
  const q = ev.q | 0; if (q <= SHOP.ackQ) return;
  SHOP.ackQ = q;
  const p = clamp(ev.p | 0, 0, 1e6);
  if (p > 0 && !survSpend(p)) SVSTAT.points = 0;
  if (ev.c !== undefined) SHOP.mine.add(ev.c | 0);
  const j = ev.j | 0, k = j >= 0 ? SHOP_KEYS[j] : null;
  // (la caisse enregistreuse, la radio : l'hôte les entend chez lui, l'acheteur ici)
  if (k) { shopApply(k, ev.s === 1 ? 'steal' : ev.s === 2 ? 'crate' : 'buy', p); if (!ev.s) sfxShopTill(PL.ent.pos); }
  else if (p > 0) { xpPopup('-' + p, esc(_t('Radio'))); sfxShopRadio(SHOP.radio ? SHOP.radio.pos : PL.ent.pos); }
}
/* L'état publié par un invité (survPresOut, 09ib-survie-score.js) : sa bourse et sa dernière réponse appliquée, que l'hôte lit avant ses demandes */
function shopPresOut(e, p) { if (e !== PL.ent || survLocal()) return; p.zp = SVSTAT.points | 0; p.zq = SHOP.ackQ; }
function shopPresIn(e, P) {
  e.svWallet = clamp(P.zp | 0, 0, 1e8);
  const zq = Math.max(0, P.zq | 0), L = e.svShopPend;
  // (un numéro qui recule : l'invité a commencé une autre partie, ses demandes repartent de 1)
  if (zq < (e.svShopQ | 0)) e.svShopPend = null;
  else if (L) for (let i = L.length - 1; i >= 0; i--) if (L[i].q <= zq) L.splice(i, 1);
  e.svShopQ = zq;
}
/* Paquet d'état (survNetSnap) : stocks et réassorts, offres de la radio et commandes de la préparation, livraisons (numéro, objet, place, dixièmes
   avant le sol, vague de fin), vidéosurveillance et fusée, alarmes (caisse, dixièmes), morts de plus */
function shopNetOut() {
  if (!SHOP.slots.length && !SHOP.radio) return undefined;
  const now = MATCH.time;
  return {
    n: SHOP.slots.map((s) => s.n), r: SHOP.slots.map((s) => s.re), of: SHOP.offers.map((k) => SHOP_KEYS.indexOf(k)), oc: SHOP.orders,
    c: SHOP.crates.map((c) => [c.id, SHOP_KEYS.indexOf(c.k), Math.round(c.x * 20), Math.round(c.y * 20), Math.round(c.z * 20), c.landed ? 0 : Math.max(1, Math.round((c.land - now) * 10)), c.exp]),
    v: [SHOP.cctvW, Math.max(0, Math.round((SHOP.flareT - now) * 10))], a: SHOP.alarms.map((A) => [A.ti, Math.max(0, Math.round((A.until - now) * 10))]), x: SHOP.extra,
  };
}
/* Chez un invité : l'état de l'hôte ; une livraison qu'il n'a pas (arrivé en route) est ajoutée, une qui n'y est plus (ouverte, disparue) retirée ;
   une alarme qu'il n'a pas encore (l'état arrivé avant l'événement 'ea', ou à sa place) part avec son hurlement, pour ce qu'il en reste */
function shopNetIn(o) {
  if (!o || typeof o !== 'object' || survLocal()) return;
  const now = MATCH.time;
  if (Array.isArray(o.n)) o.n.forEach((v, i) => { const s = SHOP.slots[i]; if (!s) return; const n = clamp(v | 0, 0, SHOP_K.stock); if (n !== s.n) { s.n = n; shopSlotLook(s); } });
  if (Array.isArray(o.r)) o.r.forEach((v, i) => { const s = SHOP.slots[i]; if (s) s.re = v | 0; });
  if (Array.isArray(o.of)) { SHOP.offers.length = 0; for (const j of o.of.slice(0, SHOP_K.offers)) { const k = SHOP_KEYS[j | 0]; if (k) SHOP.offers.push(k); } shopCardsLook(); }
  SHOP.orders = clamp(o.oc | 0, 0, 9);
  if (Array.isArray(o.c)) {
    const ids = new Set();
    for (const a of o.c.slice(0, 12)) {
      if (!Array.isArray(a)) continue;
      const id = a[0] | 0, k = SHOP_KEYS[a[1] | 0], left = clamp((+a[5] || 0) / 10, 0, 60); if (!k) continue;
      ids.add(id);
      let c = null;
      for (const x of SHOP.crates) if (x.id === id) c = x;
      if (!c) shopCrateAdd(id, k, clamp((+a[2] || 0) / 20, -1e3, 1e3), clamp((+a[3] || 0) / 20, -50, 300), clamp((+a[4] || 0) / 20, -1e3, 1e3), left, a[6] | 0);
      else if (!c.landed && left > 0 && Math.abs(c.land - (now + left)) > 0.6) c.land = now + left;
      else if (!c.landed && !left) c.land = now;
    }
    for (const c of SHOP.crates.slice()) if (!ids.has(c.id)) shopCrateEnd(c);
  }
  if (Array.isArray(o.v)) { SHOP.cctvW = o.v[0] | 0; SHOP.flareT = now + clamp((+o.v[1] || 0) / 10, 0, SHOP_K.flare); }
  if (Array.isArray(o.a)) for (const a of o.a.slice(0, 8)) if (Array.isArray(a)) { const left = clamp((+a[1] || 0) / 10, 0, SHOP_K.alarm); if (left > 0.3) shopAlarmStart(a[0] | 0, left, true); }
  SHOP.extra = o.x | 0;
}

/* ---------- Sons (synthèse), fusée ---------- */
/* La caisse enregistreuse : le tiroir, la sonnette */
function sfxShopTill(p) {
  if (!AU.ready || p.distanceTo(camera.position) > 30) return;
  const t = AU.ctx.currentTime + 0.01, o = auOut(p, 0.12, 0.7, 1, 3);
  nz(o, t, 0.1, 'bandpass', 2200, 1600, 2, 0.2, 0.002); tn(o, t + 0.02, 0.05, 900, 600, 'triangle', 0.12, 0.001);
  tn(o, t + 0.12, 0.7, 2637, 2630, 'sine', 0.07, 0.002); tn(o, t + 0.12, 0.5, 3951, 3940, 'sine', 0.03, 0.002);
}
/* Les portiques antivol : deux tons aigus qui alternent, dur secondes, après delay */
function sfxShopEas(p, dur, delay) {
  if (!AU.ready) return;
  const d = p.distanceTo(camera.position); if (d > 120 || !auAfford(6, d)) return;
  const o = auOut(p, 0.35, 1.2, 0.8, 10), t0 = AU.ctx.currentTime + 0.02 + (delay || 0), n = Math.floor(dur / 0.5);
  for (let i = 0; i < n; i++) { const t = t0 + i * 0.5, f = i % 2 ? 2350 : 1950; tn(o, t, 0.42, f, f * 0.98, 'square', 0.035, 0.01); tn(o, t, 0.42, f / 2, f * 0.49, 'triangle', 0.05, 0.01); }
}
/* La radio : grésillement, trois bips, grésillement */
function sfxShopRadio(p) {
  if (!AU.ready || p.distanceTo(camera.position) > 30) return;
  const t = AU.ctx.currentTime + 0.01, o = auOut(p, 0.1, 0.6, 1, 3);
  nz(o, t, 0.5, 'bandpass', 1800, 1400, 1.2, 0.12, 0.02);
  for (let i = 0; i < 3; i++) tn(o, t + 0.55 + i * 0.16, 0.1, 1200, 1200, 'sine', 0.06, 0.005);
  nz(o, t + 1.1, 0.35, 'bandpass', 1600, 1300, 1.2, 0.09, 0.02);
}
/* Une caisse qui touche le sol : un grand choc sourd */
function sfxShopLand(p) {
  if (!AU.ready || p.distanceTo(camera.position) > 150) return;
  const t = AU.ctx.currentTime + 0.01, o = auOut(p, 0.4, 1.6, 0.7, 12);
  nz(o, t, 0.35, 'lowpass', 700, 120, 1, 0.6, 0.002); tn(o, t, 0.4, 90, 40, 'sine', 0.5, 0.002); nz(o, t + 0.05, 0.25, 'bandpass', 1400, 600, 1.5, 0.2, 0.004);
}
/* Une canette qu'on ouvre */
function sfxShopCan(p) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.01, o = auOut(null, 0.05, 0.4);
  nz(o, t, 0.05, 'highpass', 4000, 3000, 1, 0.3, 0.001); nz(o, t + 0.04, 0.3, 'bandpass', 5200, 2600, 1.5, 0.12, 0.01); void p;
}
/* La fusée éclairante ouverte : des étincelles rouges qui montent */
function shopFlareFx(p) {
  for (let i = 0; i < 24; i++) FX.add.spawn(p.x, p.y + 1.2, p.z, rand(-0.4, 0.4), rand(7, 11), rand(-0.4, 0.4), rand(1.2, 1.8), 0.12, 0.05, 4, 0.5, 0.3, 1, 0, 2, 0.2);
  sfxMech('pickup');
}
