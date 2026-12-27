/* Petits défauts vus en jouant (6.5.2), un contrôle pour chacun, pour qu'aucun ne revienne : node tools/dev/visual/details.js [tel|bureau] [en|fr] [dossier de captures]
   (sans argument : les quatre ; PAGE=autre version). Les polices du jeu viennent du réseau ; sans lui (ou POLICES=0), celles de l'appareil, souvent plus larges : rien
   ne doit être coupé non plus, mais la pause des plus petits téléphones peut alors défiler un peu.
   TÉLÉPHONE, réglages d'un nouveau joueur :
   - pause (six tailles de téléphone, trois de tablette) : en survie, les quatre chiffres tiennent dans leur carte, même avec un score à six chiffres, aucun mot n'est coupé, pendant la vague,
     avant la suivante et à l'extraction, et le panneau tient sans défiler ; en équipe, en domination et chacun pour soi (tablettes comprises), les noms et
     l'étiquette « Vous » sont entiers ;
   - Options : pas de titre sans réglage dessous, pas de réglage du plein écran (le jeu s'y met de lui-même quand le navigateur le permet) ; la page des commandes décrit les boutons que le joueur a
     vraiment (sa disposition), et suit ses réglages de course, de tir et de visée, même changés ailleurs (la pause) quand elle est ouverte ; le bouton Courir
     choisi dans les Options est à l'écran, et l'éditeur le met et le retire ;
   - l'éditeur de la disposition : des boutons d'au moins 33 px, dans l'écran, sans recouvrement, des mots d'au moins 11 px ;
   - Solo, Survie, cartes, salon, atelier de classe : aucun texte sous 11 px, et les emplacements de l'atelier lisent leur nom entier ;
   - choix de la classe : une flèche tant que le détail continue plus bas, plus rien une fois au bout ;
   - quitter une partie ne quitte pas le plein écran ; un nom choisi dans un autre onglet est repris ici, dans un salon en le quittant ; un niveau gagné dans un
     autre onglet s'annonce au salon.
   ORDINATEUR :
   - le nom des touches quand le navigateur ne donne pas la disposition du clavier (Firefox, Safari), et quand il la donne ; sans elle, le signe d'une touche
     pressée est retenu (AZERTY, QWERTZ), pas sous un autre alphabet ;
   - survie : chaque mort entre au compte de l'arme, et une arme d'un seul mort est dans les résultats ;
   - Profil : le temps joué compte aussi la survie, et se lit même pour qui ne joue qu'à elle ; un record dit « avec des équipiers », et aucune partie « solo » ;
   - un nom vide ou refusé devient aussitôt un nom avec un numéro, que le champ du Profil montre ;
   - quitter une partie quitte le plein écran demandé par les Options ;
   - un code de salon refusé (introuvable, salon plein) : la page Rejoindre revient avec la raison, le code prêt à retaper, et Entrée essaie le nouveau ;
   - le salon d'une survie en ligne : ses réglages parlent de survivants, un seul camp, pas de bots ; les étiquettes d'un joueur ne sont jamais coupées ;
   - l'invite de rechargement et celle d'une action (relever, clouer) ne s'écrivent pas l'une sur l'autre (ordinateur et téléphone) ;
   - Nouveautés : toutes les mises à jour pas encore lues sont ouvertes, celles d'avant repliées.
   Sort avec un code d'erreur au premier échec. */
const { openGame, REPO } = require('./common');
const { probe, posed, netMock, pauseSurv, pauseSurvFin } = require('./menus');
const path = require('path'), fs = require('fs');
const SEL = process.argv.slice(2), out = SEL.find((x) => /[\\/]/.test(x));
if (out) fs.mkdirSync(out, { recursive: true });
const pick = (all) => { const s = all.filter((x) => SEL.includes(x)); return s.length ? s : all; };
let fails = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PEER = `window.Peer = class { constructor(id) { this.id = id; this.h = {}; setTimeout(() => this.h.open && this.h.open(id), 80); } on(e, f) { this.h[e] = f; return this; } off() {} connect() { return new window.Peer('x'); } reconnect() {} disconnect() {} destroy() { this.destroyed = true; } send() {} close() {} };`;
const VERS = JSON.parse(fs.readFileSync(path.join(REPO, 'changelog.json'), 'utf8')).map((r) => r.version); // (la troisième : déjà lue par ce joueur, les deux d'après non)

/* Exécutés dans la page */
const horsCarte = () => [...document.querySelectorAll('#pmSummary .ps-card')].flatMap((c) => { // ce qui dépasse de sa carte
  const q = c.getBoundingClientRect(), s = getComputedStyle(c), R = q.right - parseFloat(s.paddingRight) + 1, L = q.left + parseFloat(s.paddingLeft) - 1, B = q.bottom + 1, o = [], w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.nodeValue.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); for (const x of r.getClientRects()) if (x.width > 1 && (x.right > R || x.left < L || x.bottom > B)) o.push(`${n.nodeValue.trim().slice(0, 18)} (${Math.round(Math.max(x.right - R, x.bottom - B))} px)`); }
  return o;
});
const petits = () => { // les textes visibles de l'écran sous 11 px
  const scr = [...document.querySelectorAll('.scr')].find((e) => getComputedStyle(e).display !== 'none'), L = new Set(), w = document.createTreeWalker(scr, NodeFilter.SHOW_TEXT); let n = 0;
  for (let x = w.nextNode(); x; x = w.nextNode()) { const e = x.parentElement; if (!x.nodeValue.trim() || !e.getClientRects().length || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue; n++; const f = parseFloat(getComputedStyle(e).fontSize); if (f < 10.95) L.add(`${x.nodeValue.trim().slice(0, 16)} ${f.toFixed(1)}`); }
  return { n, l: [...L] };
};
const pleinEcran = () => { // quitter une partie, plein écran demandé par les Options : le jeu en sort-il ?
  let n = 0; const k = Settings.fsGame; Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.documentElement }); document.exitFullscreen = () => { n++; return Promise.resolve(); };
  Settings.fsGame = true; MATCH.state = 'ended'; toMenu(); Settings.fsGame = k; delete document.fullscreenElement; delete document.exitFullscreen; return n + ' ' + MATCH.state;
};

/* L'atelier de la première classe à soi (créée le temps de l'ouvrir) : armes, séries (k) ou grenade (g) */
const atelier = (o) => { const c = CLASSES[PRESETS], made = c.made; c.made = true; uiOpen('classes', ['main']); arsOpen(PRESETS); if (o) { ARSUI.tab = o; renderArsenal(); } c.made = made; };
/* La pause d'un match (mode, limite, score) ; puis ce qui y coupe un nom d'équipe ou son étiquette, ou le met sur le score */
const pauseMatch = ([mode, limit, score]) => { Object.assign(MATCH, { state: 'paused', online: false, mode, timeLeft: 400, limit, score }); document.getElementById('ui').classList.add('hidden'); document.getElementById('pause').classList.add('show'); pmOpen(); pmView('home'); };
const nomsPause = () => [...document.querySelectorAll('#pmSummary .ps-t')].flatMap((t) => {
  const s = t.querySelector(':scope > span'), n = t.querySelector(':scope > b').getBoundingClientRect(), q = s.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(s);
  if (s.scrollWidth > s.clientWidth + 1) return [`${s.textContent} coupé (${s.scrollWidth - s.clientWidth} px)`];
  return [...r.getClientRects()].some((x) => x.width > 1 && (x.right > q.right + 1 || x.left < q.left - 1 || (Math.min(x.right, n.right) - Math.max(x.left, n.left) > 1 && Math.min(x.bottom, n.bottom) - Math.max(x.top, n.top) > 1))) ? [s.textContent + ' sort de sa place'] : [];
});
/* Les étiquettes d'un joueur du salon (hôte, en partie, relais), à côté d'un nom court ou très long : entières, dans leur rangée, pas sur le nom */
const etiquettes = () => {
  Object.assign(NET, { role: 'client', joined: true, me: 'me', code: 'AB12C', phase: 'playing', hostSeen: performance.now() + 1e6, t0: performance.now() }); NET.cfg = netCfg({ mode: 'tdm', map: 'sable', bots: 1 }); NET.players.clear();
  for (const [id, n, t, h, r] of [['me', 'Soldat-921', 1, false, false], ['h', 'Soldier-490', 0, true, false], ['w', 'WWWWWWWWWWWWWWWW', 0, false, true]]) NET.players.set(id, { id, n, lv: 100, t, h, ig: id !== 'me', r, ld: 100 });
  uiOpen('multi', ['main']); netRender({ fresh: true }); const mal = []; let n = 0;
  for (const row of document.querySelectorAll('#scr-multi .lrow.k-player:not(.bot)')) {
    const q = row.getBoundingClientRect(), l = row.querySelector('.ll').getBoundingClientRect();
    for (const e of row.querySelectorAll('.ptag')) { n++; const b = e.getBoundingClientRect(), v = e.parentElement.getBoundingClientRect(); if (b.left < l.right - 1 || b.left < v.left - 1 || b.right > q.right + 1 || b.top < q.top - 1 || b.bottom > q.bottom + 1 || e.scrollWidth > e.clientWidth + 1) mal.push(`${e.textContent} (${row.querySelector('.ll').textContent})`); }
    if (l.width < 30) mal.push(row.querySelector('.ll').textContent + ' illisible');
  }
  return { n, mal };
};
/* Les invites de rechargement et d'action, affichées ensemble comme en survie, l'interface à la taille k : l'écart entre les deux textes, en pixels ; et la
   liste d'une boutique qui vend trois objets, sous elles : ce qui la sépare de l'invite, de la barre de santé (au doigt, au centre en bas) et du bord */
/* Une autre taille de fenêtre : le navigateur ne l'annonce à la page qu'à son image suivante, qui peut tarder ici (rendu logiciel) ; on attend que le jeu l'ait prise */
const prend = async (page, w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(([w, h]) => VIEW.w === w && VIEW.h === h, [w, h], { timeout: 30000, polling: 50 }); };
const invites = (k) => {
  document.documentElement.style.setProperty('--hud-k', k);
  survHudMake(); const h = document.getElementById('hud'), r = document.getElementById('reloadHint'), a = document.getElementById('svAct'), ui = document.getElementById('ui'); h.classList.remove('hidden'); ui.classList.add('hidden');
  const g = actGlyph('reload'), u = actGlyph('use'); r.innerHTML = g ? _t('{0} Recharger', g) : _t('Recharger'); r.style.opacity = 1; a.classList.add('on'); a.lastChild.innerHTML = (u ? u + ' ' : '') + _t('Relever {0}', 'Soldier-530');
  const x = r.getBoundingClientRect(), y = a.lastChild.getBoundingClientRect(), z = a.getBoundingClientRect(), e = { k, haut: Math.round(x.top), ecart: Math.round((y.top - x.bottom) * 10) / 10, dans: z.bottom <= innerHeight && x.top > innerHeight / 2, vus: x.height > 8 && y.height > 8 };
  const p = PL.ent, al = p.alive, T = { box: [-1e4, 1e4, -1e4, 1e4], slots: ['rem870', 'svd', 'aa12'].map((k) => ({ k, n: 2, x: p.pos.x, z: p.pos.z, y0: p.pos.y })) }; p.alive = true; SHOP.tills.push(T); shopHud(); SHOP.tills.pop(); p.alive = al;
  const L = document.getElementById('svShop'), l = L.getBoundingClientRect(), v = document.getElementById('hp').getBoundingClientRect(), cote = v.right <= l.left || v.left >= l.right; Object.assign(e, { liste: [L.children.length, Math.round(l.top - z.bottom), cote ? 'à côté' : Math.round(v.top - l.bottom), Math.round(innerHeight - l.bottom)] });
  document.documentElement.style.removeProperty('--hud-k'); r.style.opacity = 0; survHudRemove(); h.classList.add('hidden'); ui.classList.remove('hidden'); return e;
};

async function tel(LG) {
  const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok    :' : 'ECHEC :', `tel ${LG}`, m); }, en = LG === 'en';
  const { browser, page, logs } = await openGame({ mobile: true, dpr: 1, w: 667, h: 375, noMap: true, noHdri: true, init: PEER, page: process.env.PAGE, fonts: process.env.POLICES !== '0', settings: { quality: 'low', lang: LG, map: 'sable' } });
  const shot = async (n) => { if (out) await page.screenshot({ path: path.join(out, `details-tel-${LG}-${n}.png`), timeout: 180000 }); };
  const taille = async (w, h) => { await prend(page, w, h); await wait(250); };
  try {
    const polices = async () => page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter((f) => f.status === 'loaded').length));
    const t0 = await page.evaluate(() => [TOUCH.on, Settings.tcAuto, Settings.tcDblAds]);
    ok(t0.every(Boolean), 'nouveau joueur au doigt : tir automatique, visée au double toucher');
    // ---- la pause
    for (const [w, h] of [[1180, 820], [1080, 810], [1024, 768], [915, 412], [844, 390], [740, 360], [667, 375], [667, 331], [640, 360]]) {
      await taille(w, h);
      await page.evaluate(`(${pauseSurv})({})`); const vraies = await polices(); await posed(page, '#pause'); let r = await page.evaluate(probe, [true, '#pause', '.pm-panel']); const h1 = await page.evaluate(horsCarte), d = await page.evaluate(() => { const s = document.getElementById('pmSummary'); return s.scrollHeight - s.clientHeight; });
      if (w !== 740) await shot(`pause-survie-${w}x${h}`);
      const lg = w > 700 ? 0 : await page.evaluate(() => { MATCH.online = true; SV.limit = 25; SV.diff = 2; pmOpen(); pmView('home'); const s = document.getElementById('pmSummary'), r = [document.querySelector('#pmSummary .ps-mt').innerText.replace(/\s+/g, ' '), s.scrollHeight - s.clientHeight]; MATCH.online = false; SV.limit = 0; SV.diff = 1; pmOpen(); pmView('home'); return r; }); if (lg) ok(lg[1] <= 1 || !vraies, `${w}x${h} pause en ligne, l'intitulé le plus long : rien à faire défiler (${lg})`);
      ok(!h1.length && !r.bad.length && !(r.cut || []).length && (d <= 1 || !vraies), `${w}x${h} pause d'une survie : chaque chiffre dans sa carte, rien à faire défiler${vraies ? '' : ' (polices de l\'appareil)'} ${JSON.stringify([h1, r.bad.slice(0, 3), r.cut, d])}`);
      await page.evaluate(() => { SV.phase = 'prep'; SV.t = 23; pmSummaryTick(); }); await wait(60); r = await page.evaluate(probe, [true, '#pause', '.pm-panel']); const h3 = await page.evaluate(horsCarte); if (w === 667 && h === 375) await shot('pause-survie-avant-la-vague');
      ok(!h3.length && !r.bad.length && !(r.cut || []).length, `${w}x${h} pause avant la vague suivante : de même ${JSON.stringify([h3, r.bad.slice(0, 3), r.cut])}`);
      await page.evaluate(() => { SV.phase = 'extract'; SV.limit = 10; SV.wave = 10; pmSummaryTick(); }); await wait(60); r = await page.evaluate(probe, [true, '#pause', '.pm-panel']); const h4 = await page.evaluate(horsCarte); if (w === 667 && h === 375) await shot('pause-survie-extraction');
      ok(!h4.length && !r.bad.length && !(r.cut || []).length, `${w}x${h} pause à l'extraction : de même ${JSON.stringify([h4, r.bad.slice(0, 3), r.cut])}`);
      await page.evaluate(`(${pauseSurvFin})()`);
      const v = await page.evaluate(() => { Object.assign(MATCH, { state: 'paused', online: false, mode: 'tdm', timeLeft: 400, limit: 75, score: [37, 29] }); document.getElementById('ui').classList.add('hidden'); document.getElementById('pause').classList.add('show'); pmOpen(); pmView('home'); return 0; }); await posed(page, '#pause');
      const y = await page.evaluate(() => { const e = document.querySelector('#pmSummary .ps-t em'), s = e.closest('.ps-t > span'), a = e.getBoundingClientRect(), b = s.getBoundingClientRect(); return { mot: e.textContent, vu: a.width > 8 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1 && s.scrollWidth <= s.clientWidth + 1 }; });
      r = await page.evaluate(probe, [true, '#pause', '.pm-panel']); const h2 = await page.evaluate(horsCarte), d2 = await page.evaluate(() => { const s = document.getElementById('pmSummary'); return s.scrollHeight - s.clientHeight; }); if (w === 667 && h === 375) await shot('pause-equipe');
      ok(v === 0 && y.vu && !h2.length && !r.bad.length && !(r.cut || []).length && (d2 <= 1 || !vraies), `${w}x${h} pause d'un match : l'étiquette « ${y.mot} » est entière ${JSON.stringify([h2, r.bad.slice(0, 3), r.cut, d2])}`);
      await page.evaluate(() => { document.getElementById('pause').classList.remove('show'); MATCH.state = 'menu'; document.getElementById('ui').classList.remove('hidden'); });
    }
    for (const [w, h] of [[1080, 810], [1024, 768], [844, 390], [667, 375], [640, 360]]) {
      await taille(w, h); const M = [];
      for (const [mode, limit, score] of [['tdm', 75, [37, 29]], ['dom', 200, [148, 121]], ['ffa', 30, [17, 22]]]) {
        await page.evaluate(pauseMatch, [mode, limit, score]); await posed(page, '#pause'); if ((w === 1024 && mode === 'tdm') || (w === 640 && mode === 'ffa')) await shot(`pause-${mode}-${w}x${h}`);
        const r = await page.evaluate(probe, [true, '#pause', '.pm-panel']); M.push(...(await page.evaluate(nomsPause)).concat(await page.evaluate(horsCarte), r.bad.slice(0, 2), r.cut || []).map((x) => `${mode} : ${x}`));
      }
      ok(!M.length, `${w}x${h} pause d'un match (équipe, domination, chacun pour soi) : les noms sont entiers (${M.slice(0, 4).join(' ; ')})`);
    }
    await page.evaluate(() => { document.getElementById('pause').classList.remove('show'); Object.assign(MATCH, { state: 'menu', mode: 'tdm', score: [0, 0] }); document.getElementById('ui').classList.remove('hidden'); });
    // ---- Options
    await taille(667, 375); await page.evaluate(() => uiOpen('options', ['main'])); const vides = [], textes = [];
    for (let i = 0; i < 4; i++) {
      await page.evaluate((i) => document.querySelectorAll('#optMenu .tabs button')[i].click(), i); await wait(80);
      vides.push(...await page.evaluate(() => [...document.querySelectorAll('#optMenu .orows h4')].filter((h) => h.checkVisibility()).filter((h) => { for (let e = h.nextElementSibling; e && e.tagName !== 'H4'; e = e.nextElementSibling) if (e.checkVisibility()) return false; return true; }).map((h) => h.textContent)));
      textes.push(await page.evaluate(() => document.querySelector('#optMenu .orows').innerText.replace(/\s+/g, ' ')));
    }
    ok(!vides.length, `Options : aucun titre sans réglage dessous (${vides.join(', ')})`);
    ok(!textes.some((t) => (en ? /Fullscreen in match/i : /Plein écran en partie/i).test(t)), 'Options : pas de réglage du plein écran au doigt');
    const kb = async () => page.evaluate(() => { const T = document.querySelectorAll('#optMenu .tabs button'); T[0].click(); T[T.length - 1].click(); for (const t of T) { t.click(); const d = document.querySelector('#optMenu dl.keys'); if (d) return d.innerText.replace(/\s+/g, ' '); } return ''; });
    const c1 = await kb(); await wait(350); await shot('commandes'); const c2 = await page.evaluate(() => { const a = [Settings.tcAuto, Settings.tcDblAds]; Settings.tcAuto = false; Settings.tcDblAds = false; return a; }).then(async (a) => { const t = await kb(); await page.evaluate((a) => { [Settings.tcAuto, Settings.tcDblAds] = a; }, a); return t; });
    const T = en ? { auto: /fires on its own when the crosshair is on an enemy/, dbl: /Tap the right side of the screen twice/, tir: /FIRE BUTTONS/i, un: /One tap shoulders/, bas: /at the bottom of the screen/, grap: /Grapple/, souffle: /Hold your breath/, cercle: /Pushed past the circle/, courir: /Run button/i } : { auto: /Le tir part tout seul quand le réticule est sur un ennemi/, dbl: /Toucher deux fois l'écran à droite/, tir: /BOUTONS DE TIR/i, un: /Un appui épaule/, bas: /en bas de l'écran/, grap: /Grappin/, souffle: /Retenir son souffle/, cercle: /Poussé au-delà du cercle/, courir: /Bouton Courir/i };
    ok(T.auto.test(c1) && T.dbl.test(c1) && !T.tir.test(c1) && !T.un.test(c1) && T.bas.test(c1) && T.grap.test(c1) && !T.souffle.test(c1) && T.cercle.test(c1), `commandes d'un nouveau joueur : ${c1.slice(0, 330)}`);
    ok(!T.auto.test(c2) && !T.dbl.test(c2) && T.tir.test(c2) && T.un.test(c2), 'commandes, tir et visée à la main : les boutons Tirer et Viser y sont décrits');
    const suit = await page.evaluate(() => { // ouverte dans les Options du menu, pendant qu'un réglage change dans celles de la pause ; puis les commandes tactiles coupées, et rendues
      for (const t of document.querySelectorAll('#optMenu .tabs button')) { t.click(); if (document.querySelector('#optMenu dl.keys')) break; }
      const lit = () => document.querySelector('#optMenu .orows').innerText.replace(/\s+/g, ' '), a = [Settings.tcAuto, Settings.tcDblAds, Settings.touch, Settings.tcRun], av = lit();
      const cours = () => { touchModeSync(); return !TC.el.run.classList.contains('off'); }, c0 = cours(), G = TC.lay; // (le bouton Courir est-il à l'écran ?)
      Settings.tcAuto = Settings.tcDblAds = false; Settings.tcRun = 'button'; G.breath[3] = 0; G.grapple[3] = 1; syncOptions(); const ap = lit(), c1 = cours(); G.breath[3] = 1; G.grapple[3] = 0;
      Settings.touch = 'off'; touchDetect(); const ordi = [!!document.querySelector('#optMenu dl.binds'), lit()]; [Settings.tcAuto, Settings.tcDblAds, Settings.touch, Settings.tcRun] = a; touchDetect(); syncOptions(); const c2 = cours(); touchEditSelect('run'); const b = TC.el.ed.querySelector('[data-ed=toggle]'), E = [b.textContent]; b.click(); E.push(Settings.tcRun, cours(), b.textContent); b.click(); E.push(Settings.tcRun, cours()); b.click(); TC.el.ed.querySelector('[data-ed=reset]').click(); E.push(Settings.tcRun, cours()); touchEditSelect(null); return { av, ap, ordi, fin: lit(), cours: [c0, c1, c2, ...E] };
    });
    ok(T.auto.test(suit.av) && !T.auto.test(suit.ap) && T.tir.test(suit.ap) && T.courir.test(suit.ap.replace(T.cercle, '')) && !T.cercle.test(suit.ap) && T.souffle.test(suit.ap) && !T.grap.test(suit.ap) && !T.souffle.test(suit.fin) && suit.ordi[0] && !T.tir.test(suit.ordi[1]) && T.auto.test(suit.fin), `commandes ouvertes : elles suivent un réglage changé ailleurs, et des commandes tactiles coupées (${[suit.ap, suit.ordi[1]].map((x) => x.slice(0, 60)).join(' ; ')})`);
    ok(suit.cours.join() === `false,true,false,${en ? 'Put back,button,true,Remove' : 'Remettre,button,true,Retirer'},stick,false,stick,false`, `option « Bouton Courir » : le bouton est à l'écran, l'éditeur le met et le retire, et « Réinitialiser » rend la course au joystick (${suit.cours.join()})`);
    // ---- l'éditeur de la disposition
    for (const [w, h] of [[844, 390], [667, 375], [640, 360]]) {
      await taille(w, h); const e = await page.evaluate(() => {
        MATCH.state = 'menu'; if (!TC.edit) touchEditOpen(); touchEditSelect('jump'); const lire = () => [...document.querySelectorAll('#tcEd button')].filter((b) => b.checkVisibility()).map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), w: r.width, h: r.height, f: parseFloat(getComputedStyle(b).fontSize), dans: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, l: r.left, r: r.right, y: r.top, b: r.bottom, coupe: b.scrollWidth > b.clientWidth + 1 }; });
        const a = lire(); TC.el.ed.querySelector('[data-ed=share]').click(); const b = lire(); TC.el.ed.querySelector('[data-ed=share]').click(); const p = document.querySelector('#tcEd p'), t0 = p.textContent; p.textContent = t0 || 'Message';
        const mots = [...document.querySelectorAll('#tcEd p, #tcEd b')].filter((x) => x.textContent.trim()).map((x) => [x.textContent.trim().slice(0, 16), parseFloat(getComputedStyle(x).fontSize)]); p.textContent = t0; return [a, b, mots];
      }); if (w === 667) await shot('editeur'); const mots = e.pop(); ok(mots.length >= 2 && mots.every((x) => x[1] >= 10.95), `${w}x${h} éditeur : le nom du bouton et le message se lisent (${mots.map((x) => x.join(' ')).join(' ; ')})`);
      const mal = e.flatMap((L) => L.filter((b) => b.w < 33 || b.h < 33 || b.f < 10.95 || !b.dans || b.coupe).map((b) => `${b.t} ${Math.round(b.w)}x${Math.round(b.h)} ${b.f.toFixed(1)}px${b.dans ? '' : ' hors écran'}${b.coupe ? ' coupé' : ''}`).concat(L.flatMap((a, i) => L.slice(i + 1).filter((b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 1).map((b) => `${a.t} sur ${b.t}`))));
      ok(e[0].length >= 6 && e[1].length > e[0].length && !mal.length, `${w}x${h} éditeur de la disposition : ${e[0].length} boutons faciles à toucher (${mal.slice(0, 4).join(' ; ')})`);
    }
    await page.evaluate(() => { if (TC.edit) touchEditClose(); });
    // ---- petits textes
    for (const [w, h] of [[844, 390], [667, 375], [640, 360]]) {
      await taille(w, h); await page.evaluate(() => soloFamily(false)); const L = [];
      for (const [nom, ouvre] of [['solo', () => uiOpen('solo', ['main'])], ['cartes', () => lmPush(LM.scr.solo, 'map')], ['survie', () => { lmReset(LM.scr.solo); uiOpen('main'); uiGo('survie'); }], ['cartes de survie', () => lmPush(LM.scr.solo, 'map')], ['salon', `(${netMock})('host', '')`], ['joueur du salon', `(${netMock})('host', 'player')`], ['cartes du salon', `(${netMock})('host', 'map')`],
        ['classes', () => { NET.role = 'off'; NET.joined = false; NET.players.clear(); uiOpen('classes', ['main']); }], ...['', 'k', 'g'].map((o) => ['atelier' + o, `(${atelier})('${o}')`])]) {
        await page.evaluate(ouvre); await wait(150); await posed(page); const p = await page.evaluate(petits), u = await page.evaluate(() => [document.querySelector('#scr-solo h2').textContent === _t('Solo'), [...document.querySelectorAll('#arsTabs .sl')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)]); if ((nom === 'solo' || nom === 'cartes') && !u[0]) L.push(nom + ' : ce n\'est pas le Solo'); if (/^atelier/.test(nom)) L.push(...u[1].map((x) => `${nom} : ${x} coupé`)); if (w === 667 && /^(cartes|salon|solo|atelier\w?)$/.test(nom)) await shot(nom); if (!p.n) L.push(nom + ' : rien de lisible'); L.push(...p.l.map((x) => `${nom} : ${x}`));
      }
      ok(!L.length, `${w}x${h} Solo, Survie, cartes, salon et atelier de classe : aucun texte sous 11 px (${L.slice(0, 5).join(' ; ')}${L.length > 5 ? ` et ${L.length - 5} autres` : ''})`);
      await page.evaluate(() => { NET.role = 'off'; NET.joined = false; NET.players.clear(); lmReset(LM.scr.solo); soloFamily(false); uiOpen('main'); });
    }
    // ---- le détail de la classe avant de déployer
    for (const [w, h] of [[844, 390], [667, 375], [1024, 768]]) {
      await taille(w, h); await page.evaluate(() => { UI.flow = { online: false, map: 'sable', deploy() {} }; UI.busy = false; uiOpen('deploy', ['main']); }); await wait(350); await posed(page);
      const f = async () => page.evaluate(() => { const d = document.querySelector('#cpDeploy .cp-detail'), a = getComputedStyle(d, '::after'); return { reste: d.scrollHeight - d.clientHeight - d.scrollTop, haut: d.scrollHeight, signe: d.classList.contains('suite') && a.content !== 'none' && a.position === 'sticky' && /svg/.test(a.backgroundImage) }; });
      const a = await f(); if (w === 667) await shot('classe'); await page.evaluate(() => { document.querySelector('#cpDeploy .cp-detail').scrollTop = 1e5; }); await wait(250); const b = await f(); if (w === 667) await shot('classe-bout');
      ok(a.signe === a.reste > 6 && (w !== 667 || a.signe) && b.reste <= 6 && !b.signe && a.haut === b.haut, `${w}x${h} détail de la classe : la flèche dit s'il en reste (${JSON.stringify([a, b])})`);
    }
    await page.evaluate(() => { UI.flow = null; uiOpen('main'); }); await taille(667, 375);
    // ---- étiquettes du salon, invites
    for (const [w, h] of [[844, 390], [667, 375], [667, 331], [640, 360]]) {
      await taille(w, h); const e = await page.evaluate(etiquettes); if (w === 667) { await wait(250); await shot('salon-en-partie'); } await page.evaluate(() => { netReset(); uiOpen('main'); }); ok(e.n >= 4 && !e.mal.length, `${w}x${h} salon, partie en cours : les étiquettes sont entières (${e.n}, ${e.mal.join(' ; ')})`);
      const i = await page.evaluate(invites, 1); ok(i.vus && i.ecart >= 3 && i.dans, `${w}x${h} recharger et relever : deux invites, l'une sous l'autre (${JSON.stringify(i)})`); const [ln, li, lv, lb] = i.liste; ok(ln === 4 && li >= 0 && (lv === 'à côté' || lv >= 0) && lb >= 0, `${w}x${h} la liste d'une boutique : sous l'invite, sans toucher la santé, entière (${i.liste})`);
    }
    await taille(667, 375);
    // ---- plein écran, nom changé ailleurs
    const pe = await page.evaluate(pleinEcran); ok(pe === '0 menu', `quitter une partie : le téléphone reste en plein écran (${pe})`);
    const autre = await page.context().newPage(); await autre.goto(new URL('version.json', page.url()).href);
    const change = async (n) => { await autre.evaluate((n) => localStorage.setItem('cod_nick', n), n); await wait(700); return page.evaluate(() => [NET.nick, document.getElementById('netName').value, document.getElementById('acctName').textContent].join('|')); };
    const n1 = await change('Lou'); await page.evaluate(() => { NET.role = 'host'; }); const n2 = await change('Max'), n3 = await page.evaluate(() => { netReset(); return [NET.nick, document.getElementById('netName').value, document.getElementById('acctName').textContent].join('|'); }), n4 = await change('Zoé');
    ok(n1 === 'Lou|Lou|Lou' && n2 === n1 && n3 === 'Max|Max|Max' && n4 === 'Zoé|Zoé|Zoé', `nom changé dans un autre onglet : repris ici, dans un salon en le quittant (${[n1, n2, n3, n4].join(' ; ')})`);
    const v0 = await page.evaluate(() => { Object.assign(NET, { role: 'host', joined: true, me: 'me', code: 'AB12C', phase: 'lobby' }); NET.players.clear(); NET.players.set('me', { id: 'me', n: 'Zoé', lv: playerLevel(), t: 0, h: true, ig: false, ld: 0 }); return [playerLevel(), ARS_KEY, JSON.stringify({ ...arsSnapshot(), px: 5000 })]; });
    await autre.evaluate((v) => localStorage.setItem(v[1], v[2]), v0); await wait(700); const v1 = await page.evaluate(() => { const r = [playerLevel(), NET.players.get('me').lv]; netReset(); return r; }); await autre.close();
    ok(v1[0] > v0[0] && v1[1] === v1[0], `niveau gagné dans un autre onglet : le salon le montre aussi (${v0[0]}, puis ${v1.join(' et ')})`);
    if (en) { const m = await page.evaluate(() => [...I18N_MISS]); ok(!m.length, `aucune clé sans traduction (${m.slice(0, 3).join(' ; ')})`); }
    const err = logs.filter((l) => /error/i.test(l) && !/ERR_|GPU stall|404|peer/i.test(l)); ok(!err.length, `aucune erreur (${err.slice(0, 3).join(' | ')})`);
  } finally { await browser.close(); }
}

async function bureau(LG) {
  const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok    :' : 'ECHEC :', `bureau ${LG}`, m); }, en = LG === 'en', maint = Date.now();
  const carr = { st: { matches: 3, wins: 2, losses: 1, kills: 40, deaths: 20, assists: 4, shots: 900, hits: 300, headshots: 9, bestStreak: 6, seconds: 3600 }, z: { runs: 2, kills: 90, wave: 7, seconds: 7500 }, r: [{ map: 'ferme', mode: 'zombie', online: false, result: 'quit', wave: 4, kills: 31, deaths: 1, xp: 400, played_at: maint - 1e7 }, { map: 'sable', mode: 'tdm', online: true, result: 'win', wave: 0, kills: 12, deaths: 5, xp: 900, played_at: maint - 2e7 }], old: false };
  const rec = { 'ferme|1|team|10': { wave: 7, score: 3600 }, 'galerie|1|solo|0': { wave: 3, score: 900 } };
  const init = `${PEER} try { localStorage.setItem('cod_seen_version', ${JSON.stringify(VERS[2])}); localStorage.setItem('bl_carriere_v1', ${JSON.stringify(JSON.stringify(carr))}); localStorage.setItem('bl_surv_rec_v1', ${JSON.stringify(JSON.stringify(rec))}); } catch (e) { /* ignoré */ }`;
  const { browser, page, logs } = await openGame({ w: 1280, h: 720, noMap: true, noHdri: true, init, page: process.env.PAGE, fonts: process.env.POLICES !== '0', settings: { quality: 'low', lang: LG, map: 'sable' } });
  const shot = async (n) => { if (out) await page.screenshot({ path: path.join(out, `details-bureau-${LG}-${n}.png`), timeout: 180000 }); };
  try {
    // ---- nom des touches
    const K = await page.evaluate(() => { const L = BIND.layout, C = ['Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'KeyX', 'Digit4']; BIND.layout = null; const sans = C.map(keyLabel).join(' '); BIND.layout = new Map([['BracketLeft', 'ü'], ['Backquote', '^'], ['Digit4', '\'']]); const avec = ['BracketLeft', 'Backquote', 'Digit4'].map(keyLabel).join(' '); BIND.layout = L; return { sans, avec }; });
    ok(K.sans === (en ? '`' : '²') + " - = [ ] \\ ; ' , . / X 4", `touches sans la disposition du clavier : ${K.sans}`); ok(K.avec === 'Ü ^ 4', `touches avec elle, les chiffres par leur chiffre : ${K.avec}`);
    const Y = await page.evaluate(() => {
      const L = BIND.layout, V = Settings.keyVu, tape = (code, key, o = {}) => dispatchEvent(new KeyboardEvent('keydown', { code, key, ...o })), lit = (...C) => C.map(keyLabel).join(' '); BIND.layout = null; Settings.keyVu = {}; BIND.alt = false;
      tape('BracketLeft', 'ü'); tape('Minus', 'ß'); tape('Digit4', '$', { shiftKey: true }); tape('Digit5', '('); tape('Numpad1', '1'); tape('KeyW', 'Z', { shiftKey: true }); tape('KeyM', ','); tape('KeyQ', '/'); tape('KeyR', 'r', { ctrlKey: true }); const a = lit('BracketLeft', 'Minus', 'Digit4', 'Digit5', 'KeyW', 'KeyM', 'KeyQ'), n = keyLabel('Numpad1'), garde = JSON.stringify(JSON.parse(localStorage.getItem('dc_settings')).keyVu);
      tape('KeyA', 'ש'); tape('Quote', ','); const b = lit('KeyA', 'Quote'); BIND.layout = new Map([['KeyW', 'w']]); BIND.alt = false; tape('KeyE', 'é'); const c = lit('KeyW', 'KeyE') + ' ' + ('KeyE' in Settings.keyVu); BIND.layout = L; Settings.keyVu = V; BIND.alt = false; saveSettings(); return { a, n, b, c, garde };
    });
    ok(Y.a === 'Ü ß 4 5 Z , Q' && Y.n.length > 2 && Y.b === "A '" && Y.c === 'W E false' && Y.garde === '{"BracketLeft":"Ü","Minus":"ß","KeyW":"Z","KeyM":","}', `le signe d'une touche pressée est retenu, sauf sous un autre alphabet (${JSON.stringify(Y)})`);
    // ---- le compte des armes en survie
    const W = await page.evaluate(() => {
      const ids = ['M4A1', 'M1014'].map((n) => WEAPON_ID_BY_NAME[n]), av = ids.map((i) => [ARS.k[i] | 0, ARS.h[i] | 0]), m = MATCH.mode, S = ARS.sess, K = SVSC.wk; MATCH.mode = 'zombie'; ARS.sess = {}; SVSC.wk = {}; for (let i = 0; i < 5; i++) survKillXp('M4A1', i === 1); survKillXp('M1014', false);
      const r = { txt: arsSessionHtml().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), k: ids.map((i, j) => [(ARS.k[i] | 0) - av[j][0], (ARS.h[i] | 0) - av[j][1]].join('/')).join(' ') }; MATCH.mode = m; ARS.sess = S; SVSC.wk = K; return r;
    });
    ok(W.k === '5/1 1/0' && /M4A1 \+\d+ XP · 5 (kills|éliminations)/.test(W.txt) && /M1014 \+\d+ XP · 1 (kill|élimination)\b/.test(W.txt), `survie : chaque mort compte pour son arme, même un seul (${W.k} ; ${W.txt})`);
    // ---- Profil
    await page.evaluate(() => uiOpen('profile', ['main'])); await wait(300); await shot('profil');
    const P = await page.evaluate(() => { const t = (s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()); return { temps: t('#scr-profile .ac-more > div').filter((x) => /\d h \d\d/.test(x)).join(), rec: t('#scr-profile .cr-row').filter((x) => /Holloway|Halcyon/.test(x)), jeux: t('#scr-profile .ac-recent tbody tr') }; });
    ok(/3 h 05/.test(P.temps), `Profil : le temps joué compte la survie, 1 h 00 et 2 h 05 (${P.temps})`);
    ok(P.rec.length === 2 && P.rec.some((x) => /Holloway/.test(x) && (en ? /with teammates/ : /avec des équipiers/).test(x)) && P.rec.some((x) => /Halcyon/.test(x) && (en ? /without teammates/ : /sans équipier/).test(x)), `Profil : records avec ou sans équipiers (${P.rec.join(' ; ')})`);
    ok(P.jeux.length === 2 && !(en ? /online/i : /en ligne/i).test(P.jeux[0]) && (en ? /online/i : /en ligne/i).test(P.jeux[1]) && !P.jeux.some((x) => /solo/i.test(x)), `Profil : seules les parties en ligne le disent, aucune n'est dite solo (${P.jeux.join(' ; ')})`);
    const Z = await page.evaluate(() => { const k = 'bl_carriere_v1', v = localStorage.getItem(k), o = JSON.parse(v); for (const x in o.st) o.st[x] = 0; o.r.length = 1; localStorage.setItem(k, JSON.stringify(o)); uiOpen('main'); uiOpen('profile', ['main']); const t = document.getElementById('scr-profile').innerText.replace(/\s+/g, ' '), b = !!document.querySelector('#scr-profile .ac-more'); localStorage.setItem(k, v); uiOpen('main'); uiOpen('profile', ['main']); return { b, t: (/90 [^.]*?2 h 05[^.]{0,14}/.exec(t) || [''])[0] }; });
    ok(!Z.b && !!Z.t, `Profil de qui ne joue qu'à la survie : son temps joué se lit aussi (${Z.t})`);
    // ---- un nom vide, refusé, ou le mot de secours seul
    const N = await page.evaluate(() => ['Combat 18', '', 'Soldier', 'Soldat', 'Lou', 'Soldier-7'].map((v) => { const i = document.getElementById('crName'); i.value = v; i.dispatchEvent(new Event('change')); return { v, nom: NET.nick, garde: localStorage.getItem('cod_nick'), champ: i.value, indice: i.placeholder, puce: document.getElementById('acctName').textContent }; }));
    const num = new RegExp(`^${en ? 'Soldier' : 'Soldat'}-\\d{3}$`); await shot('profil-nom');
    ok(N.slice(0, 4).every((x) => num.test(x.nom) && x.garde === x.nom && x.champ === '' && x.indice === x.nom), `nom vide ou refusé : un nom avec un numéro, tout de suite (${N.slice(0, 4).map((x) => `${x.v || 'vide'} : ${x.nom}, indice ${x.indice}`).join(' ; ')})`);
    ok(N[4].nom === 'Lou' && N[4].champ === 'Lou' && N[4].puce === 'Lou' && N[5].nom === 'Soldier-7' && N[5].puce === 'Soldier-7', `nom choisi : gardé tel quel (${N.slice(4).map((x) => x.nom + ' ' + x.puce).join(' ; ')})`);
    const pe = await page.evaluate(pleinEcran); ok(pe === '1 menu', `quitter une partie : l'ordinateur quitte le plein écran demandé par les Options (${pe})`);
    // ---- un code de salon refusé
    const rej = async (dit) => { await wait(250); return page.evaluate((dit) => { const i = document.getElementById('netCodeIn'), s = document.getElementById('netStatus'), L = LM.scr.multi, a = document.activeElement; return { page: UI.screen + '/' + L.stack[L.stack.length - 1].id, role: NET.role, vu: s.checkVisibility() && s.getBoundingClientRect().height > 0, champ: a === i, pris: i.value.slice(i.selectionStart, i.selectionEnd), txt: s.textContent.slice(0, 60), rapport: document.getElementById('netDiag').checkVisibility() }; }, dit); };
    await page.evaluate(() => { uiOpen('multi', ['main']); lmOpen(LM.scr.multi, 'join'); const i = document.getElementById('netCodeIn'); i.value = ''; i.focus(); });
    await page.keyboard.type('abcde'); await page.keyboard.press('Enter'); await wait(300); const c0 = await page.evaluate(() => [NET.role, NET.code]); await page.evaluate(() => NET.peer.h.error({ type: 'peer-unavailable' })); const c1 = await rej(); await shot('code-refuse');
    ok(c0.join() === 'client,ABCDE' && c1.page === 'multi/join' && c1.role === 'off' && c1.vu && c1.champ && c1.pris.toUpperCase() === 'ABCDE' && (en ? /not found/ : /introuvable/).test(c1.txt) && c1.rapport, `code refusé : la page Rejoindre revient, prête (${JSON.stringify(c1)})`);
    await page.keyboard.type('xyz23'); await page.keyboard.press('Enter'); await wait(300); const c2 = await page.evaluate(() => [NET.role, NET.code]); await page.evaluate(() => netClientMsg({ t: 'deny', why: 'full' })); const c3 = await rej();
    ok(c2.join() === 'client,XYZ23' && c3.page === 'multi/join' && c3.role === 'off' && c3.vu && c3.champ && /8/.test(c3.txt), `code retapé, Entrée : on essaie ce salon, pas d'en ouvrir un ; salon plein : de même (${JSON.stringify([c2, c3])})`);
    await page.evaluate(() => { uiOpen('main'); netJoinCode('ABCDE'); }); await wait(300); await page.evaluate(() => { uiOpen('multi', ['main']); NET.peer.h.error({ type: 'peer-unavailable' }); }); const c4 = await rej(); ok(c4.page === 'multi/home' && c4.vu, `lien d'invitation refusé : la raison au menu Multijoueur (${c4.page}, ${c4.txt})`);
    // ---- salon d'une survie, étiquettes, invites
    const sv = await page.evaluate(() => { Object.assign(NET, { role: 'host', joined: true, me: 'me', code: 'AB12C', phase: 'lobby', hostSeen: performance.now() + 1e6 }); NET.cfg = netCfg({ mode: 'zombie', map: 'ferme', bots: 1, diff: 1 }); NET.players.clear(); for (const [id, t] of [['me', 0], ['f', 1]]) NET.players.set(id, { id, n: id + '-1', lv: 3, t, h: id === 'me', ig: false, ld: 0 }); uiOpen('multi', ['main']); netRender({ fresh: true }); lmPush(LM.scr.multi, 'setup'); const r = { camps: [...document.querySelectorAll('#scr-multi .lb-col > h3')].map((e) => e.textContent), rangs: document.querySelectorAll('#scr-multi .lrow.k-player').length, bots: document.querySelectorAll('#scr-multi .lrow.k-player.bot').length, regles: document.getElementById('netPanel').innerText.replace(/\s+/g, ' ') }; return r; }); await wait(300); await shot('salon-survie'); await page.evaluate(() => { netReset(); uiOpen('main'); });
    ok(sv.camps.length === 1 && /Surviv/.test(sv.camps[0]) && sv.rangs === 2 && !sv.bots && (en ? /Up to 8 survivors against the dead/ : /Jusqu'à 8 survivants contre les morts/).test(sv.regles) && !/6 (vs|contre) 6/.test(sv.regles), `salon d'une survie : un seul camp, sans bots, des règles vraies (${JSON.stringify([sv.camps, sv.rangs, sv.bots, sv.regles.slice(0, 160)])})`);
    for (const [w, h] of [[1280, 720], [1100, 640], [1920, 1080], [800, 450]]) {
      await prend(page, w, h); await wait(200); const e = await page.evaluate(etiquettes); if (w === 1100) { await wait(250); await shot('salon-en-partie'); } await page.evaluate(() => { netReset(); uiOpen('main'); });
      const I = [await page.evaluate(invites, 1), await page.evaluate(invites, 1.3)]; ok(e.n >= 4 && !e.mal.length && I.every((i) => i.vus && i.ecart >= 1 && i.dans), `${w}x${h} étiquettes du salon entières, invites l'une sous l'autre (${e.mal.join(' ; ')} ${JSON.stringify(I)})`);
    }
    await prend(page, 1280, 720);
    // ---- Nouveautés
    await page.evaluate(() => uiOpen('news', ['main'])); await wait(300); await shot('nouveautes');
    const A = await page.evaluate(() => [document.querySelector('#newsList article b').textContent, ...[...document.querySelectorAll('#newsList details.rel')].map((d) => d.querySelector('b').textContent + (d.open ? '+' : ''))]);
    ok(A.length > 3 && A[1].endsWith('+') && A.slice(2).every((x) => !x.endsWith('+')), `Nouveautés : la dernière lue était la ${VERS[2]}, les suivantes sont ouvertes (${A.join(' ')})`);
    if (en) { const m = await page.evaluate(() => [...I18N_MISS]); ok(!m.length, `aucune clé sans traduction (${m.slice(0, 3).join(' ; ')})`); }
    const err = logs.filter((l) => /error/i.test(l) && !/ERR_|GPU stall|404|peer/i.test(l)); ok(!err.length, `aucune erreur (${err.slice(0, 3).join(' | ')})`);
  } finally { await browser.close(); }
}

(async () => {
  for (const K of pick(['tel', 'bureau'])) for (const LG of pick(['en', 'fr'])) await (K === 'tel' ? tel : bureau)(LG);
  console.log(fails ? `${fails} échec(s)` : 'tout est bon');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
