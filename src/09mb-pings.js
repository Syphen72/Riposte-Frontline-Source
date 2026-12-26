/* ==========================================================================
   DÉSIGNATION ET ANNEAU DES ORDRES (Breachline 6.5)
   Une commande, deux gestes, les mêmes sur chaque appareil (X ou clic du milieu, croix gauche, bouton Désigner) :
   - un appui bref MONTRE ce que l'on regarde : une marque pour soi et son équipe (ennemi, engin, point, arme au sol, réserve, ouverture,
     endroit). Un second appui au même endroit, tout de suite, en fait un « Danger ». Un appui bref ne déplace jamais un bot ;
   - un appui tenu (PING.hold ms) COMMANDE : l'anneau de quatre ordres s'ouvre au centre. La souris, le bâton du regard ou le doigt choisissent alors
     un secteur au lieu de tourner la vue ; relâcher donne l'ordre (ordreAsk, 07db-ordres.js), revenir au centre, clic droit ou B n'en donne aucun.
   Rien en match à mort (personne n'est allié). À terre en survie, l'appui marque « Besoin d'aide » là où l'on est.
   Ce que l'on regarde est lu à l'appui (pingResolve) : jamais à travers un mur, la fumée ou le maïs. La marque d'un ennemi reste là où il était, elle
   ne le suit pas. Chaque genre a sa forme : la couleur n'est jamais le seul signe. Les marques des autres suivent le réglage « Marques de l'équipe »
   (Settings.pingShow) et les joueurs masqués (NET.muted).
   En ligne, une marque part dans l'événement 'pg' (pingAsk) ; chaque page vérifie tout ce qu'elle reçoit (pingIn).
   HUD : #pingMarks (huit marques réutilisées), #ordWheel (l'anneau, dessiné une fois), #radioLog (trois lignes réutilisées). Rien ne se crée en jouant.
   ========================================================================== */
/* hold : appui qui ouvre l'anneau (ms) ; far : portée du regard (m) ; seg, cone : écart toléré autour d'un ennemi (m, puis part de la distance) ;
   btn, t0 : commande tenue, depuis quand ; wheel, vx, vy, sec : anneau ouvert, geste (px), secteur (0 en haut, 1 à droite, 2 en bas, 3 à gauche, -1 au
   centre) ; aim : ce que l'on regardait à l'appui ; go : là où un ordre peut mener ; last, at : dernier endroit désigné, quand ; tok, tokT : jetons de
   l'anti-spam ; again : en ligne, pas d'anneau avant (ms) ; list : les marques ; rest : manette, le bâton du regard ne tourne pas la vue jusque-là ; tip : secondes avant le conseil (-1 : à armer, 0 : passé) */
const PING = { hold: 220, far: 150, seg: 0.9, cone: 0.09, btn: false, t0: 0, wheel: false, vx: 0, vy: 0, sec: -1, aim: null, go: null, last: null, tok: 3, tokT: 0, at: -1e9, again: 0, list: [], id: 0, els: [], root: null, ring: null, segs: [], tgt: null, rest: 0, arm: true, radio: [], tip: 0 };
const PING_MAX = 8, PING_EACH = 3; // marques en tout, et par auteur
/* Genre : [durée (s), hauteur de la marque au-dessus du point (m), forme et couleur (classe), libellé] */
const PING_KIND = {
  foe: [5, 2.15, 'foe', _tk('Ennemi')], danger: [10, 1.7, 'dan', _tk('Danger')], lieu: [12, 0.3, 'pt', _tk('Endroit')], dom: [15, 0.3, 'pt', ''],
  arme: [20, 0.5, 'obj', _tk('Arme')], caisse: [20, 0.9, 'obj', _tk('Caisse')], largage: [20, 1.5, 'obj', _tk('Largage')], objectif: [20, 2.2, 'obj', _tk('Objectif')],
  ouverture: [12, 1.7, 'pt', _tk('Barricade')], breche: [20, 0.4, 'obj', _tk('Panneau fragile')], aide: [15, 1.3, 'aid', _tk('Besoin d\u0027aide')],
};
/* Les réserves de la survie ont leur nom : une pile de planches n'est pas une caisse */
const PING_CACHE = { ammo: _tk('Munitions'), planks: _tk('Planches'), metal: _tk('Tôle'), med: _tk('Adrénaline'), tools: _tk('Outils'), nails: _tk('Clous') };
/* Les cinq formes : rond pointé (un endroit), losange (un ennemi), triangle (un danger), carré (un objet), croix (de l'aide) */
const PING_ICO = {
  pt: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>',
  foe: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/><path d="M12 7.5v5.2M12 15.8v.4"/>',
  dan: '<path d="M12 3 22 20.5H2z"/><path d="M12 9.6v4.8M12 17.2v.4"/>',
  obj: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12h8M12 8v8"/>',
  aid: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
};
const PING_COL = { pt: '#8FC7FF', foe: '#FF7A66', dan: '#FFA23A', obj: '#F6C445', aid: '#8FD16A' }; // sur la mini-carte (à l'écran : shell.html, .pg)
/* Icônes de l'anneau : un soldat, un viseur, une boucle, un bouclier */
const PING_ORD_ICO = [
  '<path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6"/><circle cx="12" cy="7.5" r="3.8"/>',
  '<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5V9H15"/>',
  '<path d="M12 3l7.5 3v5.5c0 4.7-3.2 8-7.5 9.5-4.3-1.5-7.5-4.8-7.5-9.5V6z"/>',
];
const _pgD = new V3(), _pgP = new V3(), _pgQ = new V3(), _pgH = new V3(), _pgS = new V3(), _pmV = new V3();

/* ---------- La commande ---------- */
/* Peut-on désigner ? En partie, en vie (à terre compris), le départ donné, et rien d'autre ne tient les commandes */
function pingOk() { return MATCH.state === 'playing' && MATCH.mode !== 'ffa' && PL.ent.alive && !playHold() && !CHAT.open && !KS.map.open && !PILOT.d && !MECHA_P.me; }
/* Quelqu'un à qui donner un ordre : un allié, bot ou joueur */
function pingMates() { for (const e of entities) if (e !== PL.ent && !e.off && !e.isZombie && allied(e, PL.ent)) return true; return false; }
/* Touche, bouton ou doigt posé (down), puis levé ; now en ms (les bancs le donnent) */
function pingButton(down, now = performance.now()) {
  if (down) {
    if (PING.btn || !pingOk()) return;
    const me = PL.ent;
    PING.btn = true; PING.t0 = now; PING.vx = PING.vy = 0; PING.sec = -1; PING.arm = hyp(PAD.lx, PAD.ly) < 0.45;
    camera.updateMatrixWorld(); // (la cible est ce que l'on avait sous le réticule à l'appui, pas au relâchement)
    PING.aim = me.downed ? { k: 'aide', x: me.pos.x, y: me.pos.y, z: me.pos.z, h: 0, ref: 0 } : pingResolve(me, camera.position, camFwd(_pgD));
    return;
  }
  if (!PING.btn) return;
  PING.btn = false;
  if (PING.wheel) {
    if (inputMode() === 'kb') { pingWheelMove(mouseDX, mouseDY); mouseDX = mouseDY = 0; } // (la souris lue une fois par image : ce qui a bougé depuis compte pour l'anneau, pas pour la vue)
    const s = PING.sec; pingWheelShow(false);
    // (en ligne, l'hôte et les coéquipiers refusent un ordre à moins de 1,5 s du précédent, 07db-ordres.js : l'anneau attend jusque-là, qui se ravise n'est pas ignoré)
    if (s >= 0 && pingOk() && ordreAsk(s, PING.go) && MATCH.online) PING.again = now + 1500;
  } else if (pingOk()) pingAsk(PING.aim, now);
}
/* À chaque image de partie tant que la commande est tenue (matchTick) : l'anneau s'ouvre, ou tout s'annule si l'on ne peut plus désigner (mort,
   discussion, carte de frappe, drone, mecha). Sans allié, un appui long ne fait que marquer au relâchement */
function pingTick(now) {
  if (!PING.btn) return;
  if (!pingOk() || (PING.wheel && PL.ent.downed)) { pingCancel(); return; }
  if (!PING.wheel && now - PING.t0 >= PING.hold && now >= PING.again && !PL.ent.downed && pingMates()) pingWheelShow(true);
}
/* Ferme tout sans rien donner (pause, perte du focus, doigt retiré par le système, clic droit, B) ; le relâchement qui suit ne fait rien */
function pingCancel() { PING.btn = false; if (PING.wheel) pingWheelShow(false); }
/* Début de partie, changement de carte, retour au menu : plus de marque, d'anneau ni de ligne de radio */
function pingClear() {
  pingBuild(); pingCancel();
  PING.list.length = 0; PING.aim = PING.go = PING.last = null; PING.tok = 3; PING.tokT = PING.again = 0; PING.at = -1e9; PING.tip = -1;
  for (const p of DOM.pts) p.ping = false;
  for (const e of entities) e.pgT = -99; // (l'heure de la partie repart de zéro ; le champ existe avant la partie)
  for (const E of PING.els) hudStyle(E.el, 'opacity', '0');
  for (const r of PING.radio) { clearTimeout(r.t1); clearTimeout(r.t2); r.el.remove(); }
}
/* Les éléments, une fois pour toutes, au premier départ */
function pingBuild() {
  if (PING.root) return;
  PING.root = $('pingMarks');
  const ico = Object.keys(PING_ICO).map((k) => `<g class="s-${k}"><g class="hl">${PING_ICO[k]}</g>${PING_ICO[k]}</g>`).join(''); // chaque forme sur son double plus épais et sombre : elle se lit sur un mur clair
  for (let i = 0; i < PING_MAX; i++) {
    const el = document.createElement('div'); el.className = 'pg'; el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ico}</svg><b></b><small></small><i></i>`;
    PING.root.appendChild(el); PING.els.push({ el, ic: el.children[0], tx: el.children[1], who: el.children[2], ar: el.children[3], id: 0, d: -1 });
  }
  for (let i = 0; i < 3; i++) { const el = document.createElement('div'); el.innerHTML = '<b></b> <span></span>'; PING.radio.push({ el, nm: el.firstChild, tx: el.lastChild, t1: 0, t2: 0 }); }
  pingWheelBuild();
}

/* ---------- Ce que l'on regarde ---------- */
/* Distance du point p au rayon (o, d) ; pingOff.t : à quelle distance de l'œil */
function pingOff(o, d, p) { const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, t = x * d.x + y * d.y + z * d.z; pingOff.t = t; return t <= 0 ? 1e9 : Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)); }
function pingVeil(o, p) { return smokeBlocks(o, p) || cornBlocks(o, p); }
function pingSee(o, p) { return lineClear(o, p) && !pingVeil(o, p); }
/* Le premier trouvé l'emporte : ennemi, engin ennemi, point de domination, objet, ouverture (survie), panneau fragile, endroit ; null dans le ciel.
   Rend { k (genre, PING_KIND), x, y, z (au sol), h (hauteur du point visé au-dessus de ce sol, une fenêtre par exemple), ref } ; ref : l'ennemi, le
   point, l'arme, la réserve, l'ouverture, le panneau ; pour un endroit, 1 si un soldat peut s'y tenir */
function pingResolve(e, o, d) {
  // le décor d'abord ; RAYHIT est partagé : tout est recopié avant le rayon suivant
  const w = rayWorld(o.x, o.y, o.z, d.x, d.y, d.z, PING.far, 1), box = w ? w.box : null, sea = !!w && w.m === 'water', nx = w ? w.nx : 0, ny = w ? w.ny : 1, nz = w ? w.nz : 0;
  let T = w ? w.t : PING.far, veil = false;
  // fumée, maïs : rien n'est désigné au-delà ; le dernier point visible, par moitiés (à 15 cm près)
  if (pingVeil(o, _pgQ.copy(o).addScaledVector(d, T))) {
    veil = true; let a = 0, b = T;
    for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (pingVeil(o, _pgQ.copy(o).addScaledVector(d, m))) b = m; else a = m; }
    T = a;
  }
  const reach = veil ? T : T + 0.3; // (un corps ou un engin appuyé contre le mur touché ; dans le nuage, non)
  // 1. un ennemi : le corps sous le réticule, sinon le plus proche du réticule dont la poitrine ou la tête est vraiment en vue (un mort de la
  //    survie qui dort encore n'est pas trahi)
  const r = rayEntities(o, d, reach, e); let foe = r && !r.ent.zSleep && !r.ent.off ? r.ent : null, bk = 1e9;
  if (!foe) for (const x of entities) {
    if (!x.alive || x.off || x.inMecha || x.zSleep || allied(x, e)) continue;
    const c = entChest(x, _pgP), off = pingOff(o, d, c), t = pingOff.t; if (t > PING.far || off > Math.min(PING.seg, t * PING.cone) || off / t >= bk) continue;
    if (pingSee(o, c) || pingSee(o, entHead(x, _pgP))) { bk = off / t; foe = x; }
  }
  if (foe) return { k: 'foe', x: foe.pos.x, y: foe.pos.y, z: foe.pos.z, h: 0, ref: foe };
  // 2. un engin ennemi : tourelle, drone, chien, mecha
  const u = rayUnits(e, o, d, reach); if (u) return { k: 'danger', x: u.u.pos.x, y: u.u.pos.y, z: u.u.pos.z, h: 0, ref: 0 };
  // 3. un point de domination : sa lettre à l'écran (elle se voit à travers les murs ; de deux lettres voisines, la plus proche du réticule), sinon le
  //    sol de sa zone
  _pgH.copy(o).addScaledVector(d, T); const hit = !!w && !veil;
  if (MATCH.mode === 'dom') {
    let pt = null, bp = 1e9;
    for (const p of DOM.pts) { const off = pingOff(o, d, _pgP.set(p.x, p.y + 3.4, p.z)), t = pingOff.t; if (off < Math.max(1.2, t * 0.045) && off / t < bp) { bp = off / t; pt = p; } }
    if (!pt && hit) for (const p of DOM.pts) if (hyp(_pgH.x - p.x, _pgH.z - p.z) < DOM.rad && Math.abs(_pgH.y - p.y) < DOM.dy) pt = p;
    if (pt) return { k: 'dom', x: pt.x, y: pt.y, z: pt.z, h: 0, ref: pt.i };
  }
  // 4. un objet à moins de 60 m : le plus près du réticule, compté en part de sa taille
  let best = null, bs = 1e9;
  const obj = (k, x, y, z, up, rad, ref) => {
    const off = pingOff(o, d, _pgP.set(x, y + up, z)), t = pingOff.t, s = off / rad; if (s >= bs || off > rad + t * 0.012 || t > Math.min(60, T + rad + 0.9)) return;
    if ((hit && hyp3(_pgH.x - x, _pgH.y - y - up, _pgH.z - z) < rad + 0.9) || pingSee(o, _pgP.set(x + (o.x - x) * 0.06, y + up + 0.05, z + (o.z - z) * 0.06))) { bs = s; best = { k, x, y, z, h: 0, ref }; }
  };
  for (const q of DROP.list) if (q.landed) obj('arme', q.obj.position.x, q.obj.position.y, q.obj.position.z, 0.1, 0.6, q.def.id);
  if (SV.on) {
    for (const c of SURV.caches) if (c.left > 0 && c.kind !== 'drop') obj('caisse', c.x, c.y || 0, c.z, 0.35, 0.7, c.id);
    for (let i = 0; i < SURV.objs.length; i++) { const q = SURV.objs[i]; if (!q.done || q.kind === 'lock') obj('objectif', q.x, q.y || 0, q.z, 0.8, q.kind === 'truck' ? 2.6 : 1.4, i); }
    if (SV.drop) obj('largage', SV.drop[0], groundHeight(SV.drop[0], SV.drop[1], 2, 0.3), SV.drop[1], 0.5, 1.2, 0);
    // 5. une ouverture à barricader : les planches, la tôle ou le vantail touchés, sinon la baie que traverse le regard (à 35 cm près) ; un objet bien
    //    centré derrière elle passe avant
    const id = hit && box ? (box.barr !== undefined ? box.barr : box.sgate) : undefined; let op = Number.isInteger(id) ? SURV.open[id] : null;
    if (!op) for (const q of SURV.open) {
      if (survOpenWalled(q)) continue;
      const X = q.axis === 'x', v = X ? d.z : d.x, t = Math.abs(v) > 1e-3 ? (q.fixed - (X ? o.z : o.x)) / v : -1; if (t < 0.3 || t > 40 || t > T + 0.6) continue;
      const a = (X ? o.x + d.x * t : o.z + d.z * t) - (q.a0 + q.a1) / 2, b = o.y + d.y * t - (q.b0 + q.b1) / 2, m = 0.35 + t * 0.012;
      const s = 0.5 + 0.5 * Math.max(Math.abs(a) / ((q.a1 - q.a0) / 2 + m), Math.abs(b) / ((q.b1 - q.b0) / 2 + m)); if (s < 1 && s < bs) { bs = s; op = q; }
    }
    if (op) { survOpenFace(op, _pgP); return { k: 'ouverture', x: _pgP.x, y: op.fl, z: _pgP.z, h: 0, ref: op.id }; } // (y : le plancher, où l'on se tient pour clouer)
  }
  if (best) return best;
  if (hit && box && box.brch && !box.brch.open) { const q = box.brch; return { k: 'breche', x: q.c.x, y: q.y0, z: q.c.z, h: q.c.y - q.y0, ref: q.id }; }
  // 6. un endroit : le sol au pied du point visé (devant le mur touché). La marque reste au point visé quand il est haut sur un mur (une fenêtre à
  //    l'étage) ; l'ordre, lui, mène au sol
  if (!w && !veil) return null;
  let x = _pgH.x, z = _pgH.z, y = _pgH.y, h = 0; const wall = hit && Math.abs(ny) < 0.5;
  if (wall) { x += nx * 0.45; z += nz * 0.45; }
  const g = groundHeight(x, z, y + 0.2, 0.2); if (y - g > 0.3 && !(hit && sea)) { if (wall && y - g > 1.6) h = y - g; y = g; } // (sur l'eau : à la surface, pas au fond)
  return { k: 'lieu', x, y, z, h, ref: ordreNode(x, y, z, null) ? 1 : 0 };
}
/* Le nom de ce que montre une marque ou l'anneau */
function pingName(k, ref) {
  if (k === 'dom') return DOM.pts[ref] ? _t('Point {0}', DOM.pts[ref].name) : '';
  if (k === 'arme' && hasKey(WEAPONS, ref)) return WEAPONS[ref].name;
  if (k === 'caisse' && SURV.caches[ref] && hasKey(PING_CACHE, SURV.caches[ref].kind)) return _t(PING_CACHE[SURV.caches[ref].kind]);
  return _t(PING_KIND[k][3]);
}

/* ---------- L'anneau des ordres ---------- */
/* Quatre secteurs de 86 degrés, dessinés une fois (viewBox de 400, rayons 122 et 195) : une icône et deux lignes chacun, la cible sous le réticule */
function pingWheelBuild() {
  const d = PING.ring = $('ordWheel'), P = (a, r) => `${(200 + Math.sin(a) * r).toFixed(1)} ${(200 - Math.cos(a) * r).toFixed(1)}`; let g = '';
  for (let i = 0; i < 4; i++) {
    const m = i * Math.PI / 2, a = m - 0.75, b = m + 0.75, x = Math.round(200 + Math.sin(m) * 158), y = Math.round(200 - Math.cos(m) * 158);
    g += `<g><path class="sg" d="M${P(a, 122)}L${P(a, 195)}A195 195 0 0 1 ${P(b, 195)}L${P(b, 122)}A122 122 0 0 0 ${P(a, 122)}z"/><g class="ic" transform="translate(${x - 13} ${y - 31}) scale(1.08)">${PING_ORD_ICO[i]}</g><text x="${x}" y="${y + 13}"></text><text x="${x}" y="${y + 30}"></text></g>`;
  }
  d.innerHTML = `<svg viewBox="0 0 400 400" aria-hidden="true">${g}<text class="tg" x="200" y="286"></text></svg>`;
  PING.segs = [...d.querySelectorAll('svg > g')]; PING.tgt = d.querySelector('.tg');
}
/* Un ordre peut-il y mener ? Un point et une ouverture toujours ; ailleurs, s'il y a où se tenir (un toit, une corniche : non) */
function pingReach(a) { return a.k === 'dom' || a.k === 'ouverture' || !!ordreNode(a.x, a.y, a.z, null); }
/* Ouvre ou ferme l'anneau. Les libellés disent ce que l'ordre fera de la cible ; droite et gauche sont grisées, et refusées, sans endroit où aller */
function pingWheelShow(on) {
  PING.wheel = on; PING.sec = -1;
  $('hud').classList.toggle('ordre', on); PING.ring.classList.toggle('show', on);
  if (!on) return;
  const a = PING.aim, me = PL.ent, pt = a && a.k === 'dom' ? DOM.pts[a.ref].name : ''; PING.go = a && pingReach(a) ? a : null;
  const T = [_t('Suivez-moi'), pt ? _t('Prenez {0}', pt) : _t('Allez là'), _t('Reprenez votre route'), pt ? _t('Tenez {0}', pt) : a && a.k === 'ouverture' ? _t('Clouez ici') : _t('Tenez ici')];
  PING.segs.forEach((g, i) => {
    const t = T[i], j = i % 2 || (TOUCH.on && t.length > 14) ? t.lastIndexOf(' ') : -1, L = g.querySelectorAll('text'); // (à droite et à gauche, le secteur est étroit : le dernier mot passe à la ligne ; au doigt, où le texte est plus grand, celui d'un long libellé aussi)
    hudText(L[0], j > 0 ? t.slice(0, j) : t); hudText(L[1], j > 0 ? t.slice(j + 1) : ''); hudCls(g, 'no', i % 2 === 1 && !PING.go); hudCls(g, 'on', false);
  });
  hudText(PING.tgt, PING.go ? `${pingName(a.k, a.ref)}, ${Math.round(hyp(a.x - me.pos.x, a.z - me.pos.z))} m` : a ? _t('Hors d\u0027atteinte') : _t('Aucun endroit visé'));
  sfxUi('open'); padRumble(0.15, 0.3, 40); touchBuzz(12);
  if (TOUCH.on) pingDrag(PING.vx, PING.vy); else pingWheelRoom(); // (le doigt a pu glisser avant l'ouverture)
}
/* Une longue ligne (éliminations, radio, discussion) à l'interface agrandie, ou le dernier de quatre bandeaux de la survie, irait jusque sur l'anneau d'un petit
   écran. Ceux-là, et eux seuls, se cachent le temps du choix (.cede, shell.html) ; au doigt, où la place manque toujours, tout se cache */
function pingWheelRoom() {
  const cx = VIEW.w / 2, cy = VIEW.h / 2, r = PING.ring.offsetWidth * 195 / 400 + 4;
  for (const id of ['killfeed', 'radioLog', 'chatLog', 'svStack']) {
    const P = $(id); if (!P) continue;
    for (const c of P.children) { const b = c.getBoundingClientRect(); c.classList.toggle('cede', hyp(Math.max(0, b.left - cx, cx - b.right), Math.max(0, b.top - cy, cy - b.bottom)) < r); }
  }
}
/* Secteur d'un geste (x vers la droite, y vers le bas), -1 en deçà de min */
function pingSector(x, y, min) { return hyp(x, y) < min ? -1 : Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y < 0 ? 0 : 2; }
function pingPick(s) {
  if (s === PING.sec) return;
  PING.sec = s; if (s >= 0) sfxUi('tick');
  PING.segs.forEach((g, i) => hudCls(g, 'on', i === s));
}
/* Souris : le geste s'ajoute à un vecteur borné, pour que revenir au centre soit court ; au centre, aucun ordre */
function pingWheelMove(dx, dy) {
  PING.vx += dx; PING.vy += dy; const l = hyp(PING.vx, PING.vy); if (l > 90) { PING.vx *= 90 / l; PING.vy *= 90 / l; }
  pingPick(pingSector(PING.vx, PING.vy, 28));
}
/* Doigt : l'écart au point d'appui, en pixels de l'écran */
function pingDrag(dx, dy) { PING.vx = dx; PING.vy = dy; if (PING.wheel) pingPick(pingSector(dx, dy, 22)); }
/* Manette : le dernier secteur poussé reste choisi quand le bâton revient (deux pouces ne se lèvent jamais ensemble) */
function pingStick(x, y) { if (hyp(x, y) > 0.45) pingPick(pingSector(x, y, 0)); }
/* À chaque image de manette (padPlay) : anneau ouvert, le bâton du regard choisit et la vue ne tourne pas. Refermé, le bâton attend d'être revenu au centre (une
   demi-seconde au plus) : la croix lâchée la première, la vue filerait sinon du côté de l'ordre choisi */
function pingPad() {
  const now = performance.now();
  if (PING.btn && hyp(PAD.lx, PAD.ly) < 0.45) PING.arm = true; // (un bâton déjà poussé à l'appui tournait la vue : il ne choisit qu'une fois revenu)
  if (PING.wheel) { if (PING.arm) pingStick(PAD.lx, PAD.ly); PING.rest = now + 500; }
  else if (now >= PING.rest || hyp(PAD.lx, PAD.ly) < 0.1) { PING.rest = 0; return; }
  PAD.lx = PAD.ly = PAD.ramp = 0;
}

/* ---------- Désigner ---------- */
/* L'appui bref. Anti-spam : trois jetons, un de plus toutes les 1,5 s, 350 ms entre deux marques ; un appui refusé l'est en silence. Dans le ciel, un
   bref son dit qu'il n'y a rien à marquer */
function pingAsk(a, now) {
  if (!a) { sfxUi('error'); return; }
  if (a.k === 'foe' && !a.ref.alive) return; // (tombé pendant l'appui)
  const me = PL.ent, L = PING.last, place = a.k === 'lieu' || a.k === 'dom';
  // deux appuis au même endroit : la marque devient un « Danger ». Elle n'en ajoute pas une : l'écart entre deux marques ne s'y applique pas (un double
  // appui dure 200 ms), ni les jetons
  const again = place && !!L && now - PING.at < 600 && hyp3(L.x - a.x, L.y - a.y, L.z - a.z) < 1.5;
  PING.tok = Math.min(3, PING.tok + Math.max(0, now - PING.tokT) / 1500); PING.tokT = now;
  if (!again) { if (PING.tok < 1 || now - PING.at < 350) return; PING.tok--; }
  PING.at = now; PING.last = place && !again ? a : null;
  const k = again || (place && PING.list.some((m) => m.by === me && m.k === 'danger' && hyp(m.x - a.x, m.z - a.z) < 1.5)) ? 'danger' : a.k; // (un danger que l'on désigne encore reste un danger)
  const y = a.y + (a.h ? a.h + 0.3 - PING_KIND[k][1] : 0), foe = k === 'foe' ? a.ref : null;
  pingAdd(me, k, a.x, y, a.z, a.ref);
  if (foe) { foe.pgT = MATCH.time; pingTell(me, a.x, a.z); }
  if (MATCH.online) netEvent({ k: 'pg', t: k, x: +a.x.toFixed(1), y: +y.toFixed(1), z: +a.z.toFixed(1), r: foe ? (foe.isZombie ? ZOMBIES.indexOf(foe) : netIdOf(foe)) : a.ref }, me);
}
/* Une marque de plus. quiet : sans son (celui de l'ordre a déjà joué, 07db-ordres.js). Le même auteur au même endroit, ou sur le même ennemi, remplace la
   sienne ; trois par auteur, huit en tout, la plus ancienne part */
function pingAdd(by, k, x, y, z, ref, quiet) {
  const K = PING_KIND[k], L = PING.list, me = PL.ent; if (!K) return null;
  for (let i = L.length - 1, n = 0; i >= 0; i--) {
    const m = L[i]; if (m.by !== by) continue;
    if ((hyp(m.x - x, m.z - z) < 1.5 && Math.abs(m.y - y - K[1]) < 2.5) || (k === 'foe' && m.ref === ref) || ++n > PING_EACH - 1) L.splice(i, 1);
  }
  while (L.length >= PING_MAX) L.shift();
  const m = { id: ++PING.id, by, k, x, y: y + K[1], z, ref, t: MATCH.time, life: K[0], vis: true, visT: 0, out: false, had: false, tx: pingName(k, ref), who: by === me ? '' : by.name };
  L.push(m);
  if (!quiet && (by === me || me.alive)) sfxMark(k, by === me ? null : _pgS.set(x, m.y, z)); // (mort, on regarde une relecture : les marques attendent le retour)
  return m;
}
/* Un ennemi désigné : les bots de l'équipe le savent, là où ils sont joués (en solo, chez l'hôte). Les deux plus proches de lui, sans cible en vue,
   tournent la tête et restent sur leurs gardes. Aucun ne court à la marque ; en domination, le plan de l'équipe (07d-squad.js) peut envoyer un défenseur de plus au
   point tenu, quand elle est à moins de 20 m de lui */
function pingTell(by, x, z) {
  if (MATCH.online && NET.role !== 'host') return;
  const now = MATCH.time, I = SQ.intel[by.team] = { x, z, t: now }; let a = null, b = null, da = 40, db = 40;
  for (const e of entities) {
    if (!ordreBot(e) || !e.alive || e.team !== by.team || (e.visible && e.target && e.target.alive)) continue;
    const d = hyp(e.pos.x - x, e.pos.z - z);
    if (d < da) { b = a; db = da; a = e; da = d; } else if (d < db) { b = e; db = d; }
  }
  if (a) { botLookAt(a, I, now, 1.5); a.warnT = Math.max(a.warnT, now + 10); }
  if (b) { botLookAt(b, I, now, 1.5); b.warnT = Math.max(b.warnT, now + 10); }
}
/* Les marques d'un autre joueur se voient et s'entendent ? */
function pingHear(e) { return Settings.pingShow && !NET.muted.has(e.peer); }
/* La référence reçue avec une marque, vérifiée ; undefined si elle ne tient pas */
function pingRefIn(e, k, r) {
  const i = Number.isInteger(r) ? r : -1;
  if (k === 'dom') return MATCH.mode === 'dom' && DOM.pts[i] ? i : undefined;
  if (k === 'arme') return hasKey(WEAPONS, r) ? r : undefined;
  if (k === 'foe') { const f = SV.on ? ZOMBIES[i] : typeof r === 'string' ? netEntity(r) : null; return f && f.alive && !f.off && !allied(f, e) ? f : undefined; }
  if (k === 'breche') return BRCH.list[i] && !BRCH.open[i] ? i : undefined;
  if (k === 'caisse' || k === 'objectif' || k === 'ouverture' || k === 'largage') {
    if (!SV.on || (k === 'largage' && !SV.drop)) return undefined;
    return k === 'largage' ? 0 : (k === 'caisse' ? SURV.caches : k === 'objectif' ? SURV.objs : SURV.open)[i] ? i : undefined;
  }
  return 0;
}
/* La marque d'un autre joueur ('pg'). Douze par 5 s et par joueur au plus : un joueur honnête, avec ses jetons et ses « Danger », n'en envoie pas plus,
   sinon les dernières, celles qui comptent, manqueraient à son équipe. L'hôte la dit aussi aux bots de l'équipe de ce joueur ; un adversaire ne la voit
   jamais, un joueur masqué garde ses bots mais rien de lui ne s'affiche */
function pingIn(e, ev) {
  if (MATCH.mode === 'ffa' || !e || !e.net || !hasKey(PING_KIND, ev.t)) return;
  const w = e.net.pgW || (e.net.pgW = { t: -9, n: 0 });
  if (MATCH.time - w.t > 5) { w.t = MATCH.time; w.n = 0; }
  if (++w.n > 12) return;
  if (!Number.isFinite(ev.x) || !Number.isFinite(ev.y) || !Number.isFinite(ev.z)) return;
  const k = ev.t, ref = pingRefIn(e, k, ev.r); if (ref === undefined) return;
  let x = clamp(ev.x, MAP.x0, MAP.x1), y = clamp(ev.y, -50, 300), z = clamp(ev.z, MAP.z0, MAP.z1);
  if (k === 'dom') { const p = DOM.pts[ref]; x = p.x; y = p.y; z = p.z; } else if (k === 'ouverture') { const op = SURV.open[ref]; survOpenFace(op, _pgP); x = _pgP.x; y = op.fl; z = _pgP.z; }
  if (k === 'foe') pingTell(e, x, z);
  if (allied(e, PL.ent) && pingHear(e)) pingAdd(e, k, x, y, z, ref);
}
/* Un allié élimine un ennemi que l'on a désigné il y a moins de 6 s : « Repérage » (killEnt). Rien si l'on a déjà l'aide, blessé par soi dans les 8 s */
function pingKillBonus(a, v) {
  const me = PL.ent, t = v.pgT; v.pgT = -99;
  if (a === me || v === me || !allied(a, me) || !(MATCH.time - t < 6)) return;
  const h = v.dmgBy.get(me); if (h !== undefined && MATCH.time - h <= 8) return;
  me.score += 25; xpPopup('+25', _t('Repérage'), 'small');
}

/* ---------- Les marques à l'écran et sur la mini-carte ---------- */
/* Ce que montre la marque n'est plus là (ennemi tombé, arme ramassée, réserve vide, panneau ouvert, blessé relevé) : elle part avec. Une arme au sol n'est
   pas au même endroit sur chaque page, un blessé peut être annoncé après sa marque : elle ne part que si l'arme, ou lui à terre, a d'abord été vue ici */
function pingGone(m) {
  if (m.k === 'foe') return !m.ref.alive || !!m.ref.off;
  if (m.k === 'caisse') return !(SURV.caches[m.ref] && SURV.caches[m.ref].left > 0);
  if (m.k === 'largage') return !SV.drop;
  if (m.k === 'objectif') { const q = SURV.objs[m.ref]; return !q || (q.done && q.kind !== 'lock'); }
  if (m.k === 'breche') return !!BRCH.open[m.ref];
  if (m.k === 'aide' && m.by.alive && m.by.downed) { m.had = true; return false; }
  if (m.k !== 'arme') return m.k === 'aide' && m.had;
  for (const q of DROP.list) if (q.def.id === m.ref && hyp(q.obj.position.x - m.x, q.obj.position.z - m.z) < 1.5) { m.had = true; return false; }
  return m.had;
}
/* Appelé par frame, la caméra à sa place : âge, visibilité (toutes les 150 ms par marque), place à l'écran. Hors de l'écran, la marque se range au bord,
   entière, avec une flèche ; au doigt, entre les pouces. Un point de domination n'a pas de marque de plus : c'est sa lettre qui s'entoure de jaune
   (domHud), et l'on ne montre le bord que si la lettre est hors de l'écran */
function pingMarksUpdate() {
  const L = PING.list, me = PL.ent, now = MATCH.time, live = MATCH.state === 'playing' || MATCH.state === 'paused', show = live && me.alive; let n = 0;
  if (PING.wheel && MATCH.state !== 'playing') pingCancel();
  if (MATCH.mode === 'dom') for (const p of DOM.pts) p.ping = false;
  if (L.length) {
    const t = performance.now(), W = VIEW.w, H = VIEW.h, cp = camera.position, touch = TOUCH.on, hu = clamp(H / 1000, 0.85, 2.2), X = touch ? 0.56 : 0.92, U = touch ? 0.6 : 0.72, D = touch ? 0.5 : 0.62;
    if (show) camera.updateMatrixWorld();
    const P = camera.projectionMatrix.elements;
    for (let i = L.length - 1; i >= 0; i--) {
      const m = L[i], dom = m.k === 'dom', q = dom ? DOM.pts[m.ref] : null;
      if (now - m.t > m.life || (m.by !== me && !pingHear(m.by))) { L.splice(i, 1); continue; }
      if (t - m.visT > 150) { m.visT = t; if (pingGone(m)) { L.splice(i, 1); continue; } m.vis = lineClear(cp, _pmV.set(m.x, m.y, m.z)); }
      if (q) q.ping = true;
      if (!show) continue;
      const d = hyp3(m.x - cp.x, m.y - cp.y, m.z - cp.z); _pmV.set(m.x, m.y, m.z).applyMatrix4(camera.matrixWorldInverse);
      const back = _pmV.z > -0.1, w = Math.max(0.1, -_pmV.z), x = _pmV.x * P[0] / w, y = _pmV.y * P[5] / w, h = m.out ? 0.97 : 1; // h : pas de va-et-vient au bord
      // (un point : à l'écran, ou rangée au bord, sa lettre le montre déjà ; et dans sa zone, il n'y a rien à chercher)
      if (dom && (!q || (!back && Math.abs(x) < 1 && Math.abs(y) < 1) || q.el.classList.contains('edge') || hyp(m.x - me.pos.x, m.z - me.pos.z) < DOM.rad)) { m.out = false; continue; }
      m.out = back || dom || Math.abs(x) > 0.92 * h || y > 0.72 * h || y < -0.62 * h;
      const E = PING.els[n++], k = m.out ? 1 / Math.max(Math.abs(x) / X, y > 0 ? y / U : -y / D, 1e-3) : 1, ex = x * k, ey = y * k, px = (ex * 0.5 + 0.5) * W, py = (-ey * 0.5 + 0.5) * H;
      const s = lerp(1, 0.62, clamp((d - 14) / 70, 0, 1)) * (1 + 0.35 * clamp(1 - (now - m.t) / 0.18, 0, 1)); // elle arrive un peu grosse, puis se tasse ; seule l'icône rapetisse au loin, le texte reste lisible
      let a = (m.vis || m.out ? 0.95 : 0.55) * clamp(m.life - (now - m.t), 0, 1) * clamp((d - 1.5) / 1.5, 0, 1);
      if (!m.out && hyp(px - W / 2, py - 28 * hu - H / 2) < 70 * hu) a *= VM.ads > 0.4 ? 0.2 : 0.45; // au centre, elle laisse voir ce que l'on vise
      if (E.id !== m.id) { E.id = m.id; E.d = -1; hudText(E.who, m.who); const c = 'pg ' + PING_KIND[m.k][2]; if (E.el.className !== c) E.el.className = c; }
      const r = Math.round(d); if (E.d !== r) { E.d = r; hudText(E.tx, m.k === 'lieu' ? `${r} m` : `${m.tx} ${r} m`); }
      hudStyle(E.el, 'transform', `translate3d(${Math.round(px)}px,${Math.round(py)}px,0) translate(${m.out ? Math.round(-50 - 50 * ex / X) : -50}%,${m.out ? Math.round(-50 + 50 * ey / (ey > 0 ? U : D)) : -100}%)`);
      hudStyle(E.ic, 'transform', `scale(${s.toFixed(2)})`); hudStyle(E.el, 'opacity', a.toFixed(2)); hudStyle(E.ar, 'opacity', m.out ? '1' : '0');
      if (m.out) { const ax = ex * W, ay = ey * H, q = Math.max(Math.abs(ax), Math.abs(ay), 1e-3); hudStyle(E.ar, 'transform', `translate(${Math.round(ax / q * 50)}%,${Math.round(-ay / q * 50)}%) rotate(${Math.round(Math.atan2(ax, ay) * 57.3)}deg)`); }
    }
  }
  for (let i = n; i < PING.els.length; i++) hudStyle(PING.els[i].el, 'opacity', '0');
}
/* Sur la mini-carte (drawMinimap) : losange, triangle ou rond, droits quelle que soit la vue (les sommets tournent à la main, moitié moins cher que
   le repère) ; un point de domination s'entoure de jaune */
const PING_MM = { foe: [0, -6, 6, 0, 0, 6, -6, 0], dan: [0, -6.5, 6.5, 5, -6.5, 5] };
function pingMinimap(g, scale) {
  if (!PING.list.length) return;
  const c = Math.cos(PL.yaw), s = Math.sin(PL.yaw);
  for (const m of PING.list) {
    const k = PING_KIND[m.k][2], q = PING_MM[k], x = m.x * scale, z = m.z * scale, dom = m.k === 'dom'; g.beginPath();
    if (q && !dom) { for (let i = 0; i < q.length; i += 2) { const px = x + q[i] * c + q[i + 1] * s, pz = z - q[i] * s + q[i + 1] * c; if (i) g.lineTo(px, pz); else g.moveTo(px, pz); } g.closePath(); } else g.arc(x, z, dom ? DOM.rad * scale + 3.5 : 4.6, 0, TAU);
    if (!dom) { g.fillStyle = PING_COL[k]; g.fill(); }
    g.strokeStyle = dom ? PING_COL.obj : 'rgba(0,0,0,0.75)'; g.lineWidth = dom ? 2.5 : 1.2; g.stroke();
  }
}

/* ---------- Conseil, radio, sons ---------- */
/* Au doigt, sans bouton Désigner : le joueur l'a retiré, ou sa disposition n'avait pas de place pour lui (touchLayoutPing) */
const pingNoBtn = () => inputMode() === 'touch' && !!(TC.lay && TC.lay.ping && TC.lay.ping[3]);
/* Les trois premières parties avec des alliés : 10 s après le départ (25 s en survie), une phrase dit la commande. Elle attend si l'on est mort ou si un
   autre message est à l'écran. Settings.ordTip compte ; le premier ordre donné la fait taire pour toujours (ordreAsk) */
function pingHintTick(dt) {
  if (!PING.tip || MATCH.state !== 'playing' || playHold()) return;
  if (PING.tip < 0) PING.tip = SV.on ? 25 : 10;
  if ((PING.tip -= dt) > 0) return;
  PING.tip = 0;
  if (Settings.ordTip >= 3 || MATCH.mode === 'ffa' || !pingMates()) return;
  if (!PL.ent.alive || PL.ent.downed || HUD.msgT > 0 || PING.btn) { PING.tip = 5; return; }
  Settings.ordTip++; saveSettings();
  const g = actGlyph('ping');
  if (!g && pingNoBtn()) { hudMsg(_t('Votre écran n\u0027a pas de bouton Désigner. Ajoutez-le dans Options, Jeu, Disposition des commandes tactiles.'), 'tip', 7); return; }
  hudMsg(g ? _t('{0} désigne ce que vous regardez. Maintenez pour donner un ordre à votre équipe.', g) : _t('Le bouton Désigner montre ce que vous regardez. Appui long pour donner un ordre à votre équipe.'), 'tip', 6, !!g);
}
/* Une phrase courte d'un allié, signée, 5 s. À l'ordinateur, au-dessus de la discussion (#radioLog) ; au doigt, une rangée du fil des éliminations : la
   discussion y couvre le fil. Trois lignes, réutilisées : la plus ancienne cède sa place */
function radioLine(e, text) {
  pingBuild();
  const T = TOUCH.on, r = PING.radio.shift(), box = $(T ? 'killfeed' : 'radioLog'); PING.radio.push(r);
  clearTimeout(r.t1); clearTimeout(r.t2);
  r.el.className = T ? 'kf radio' : 'rl'; r.nm.className = e ? teamCls(e) : ''; r.nm.textContent = e ? e.name : ''; r.tx.textContent = text;
  box.appendChild(r.el); if (T) while (box.children.length > 5) box.firstChild.remove();
  r.t1 = setTimeout(() => r.el.classList.add('fade'), 5000); r.t2 = setTimeout(() => r.el.remove(), 5700);
}
/* Le son d'une marque ou d'un ordre : l'endroit monte, l'ennemi descend, le danger bat deux coups graves, l'objet est clair, l'ordre fait trois notes.
   pos : un vecteur, là où est la marque d'un autre ; rien pour les miennes */
const PING_SND = { pt: [880, 1175], foe: [1320, 1175, 990], dan: [220, 220], obj: [660, 990], aid: [660, 880, 660], ordre: [660, 880, 1100] };
function sfxMark(kind, pos) {
  if (!AU.ready) return;
  const c = kind === 'ordre' ? 'ordre' : PING_KIND[kind][2], t = AU.ctx.currentTime, o = pos ? auOut(pos, 0.12, 0.9, 0.5, 14) : uiOut(0.6), N = PING_SND[c];
  for (let i = 0; i < N.length; i++) tn(o, t + i * 0.075, 0.12, N[i], N[i], c === 'dan' ? 'square' : 'sine', c === 'dan' ? 0.05 : 0.09, 0.004);
}
