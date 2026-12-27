/* Les cinq premières minutes d'un nouveau joueur : node tools/dev/visual/accueil.js [bureau|tel] [en|fr] [dossier de captures]
   (sans argument : les quatre). Aucun réglage enregistré, la langue vient du navigateur, vrais clics (ou touchers). A chaque écran du menu jusqu'au
   départ de la première partie :
   - rien ne se chevauche, rien n'est coupé, rien ne déborde (relevé de menus.js) ; au doigt, tout bouton fait au moins 34 px de haut ;
   - en anglais, aucun mot français (détection de langues.js) ni clé sans traduction ;
   et ce qu'une première visite doit trouver : pas de pastille « Nouveau », des cartes Jouer qui disent vrai sans serveur, un salon privé ouvert d'un toucher,
   la page du code, Solo et Survie avec chacun leurs cartes et leur choix gardé, le record et la durée en vagues, la page Profil sans compte, les textes
   légaux courts, une astuce pendant le chargement, les commandes pendant le décompte, un décompte qui attend l'aide tactile.
   Sort avec un code d'erreur au premier échec. */
const { openGame } = require('./common');
const { probe, posed } = require('./menus');
const { FR, FR_OK, NEWS_EN } = require('./langues');
const path = require('path');
const SEL = process.argv.slice(2), out = SEL.find((x) => /[\\/]/.test(x));
if (out) require('fs').mkdirSync(out, { recursive: true });
const pick = (all) => { const s = all.filter((x) => SEL.includes(x)); return s.length ? s : all; };
let fails = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Doublure de PeerJS (coupé dans les outils) : le salon s'ouvre, personne n'y vient */
const PEER = `window.Peer = class { constructor(id) { this.id = id; this.h = {}; setTimeout(() => this.h.open && this.h.open(id), 80); } on(e, f) { this.h[e] = f; return this; } off() {} connect() { return new window.Peer('x'); } reconnect() {} disconnect() {} destroy() { this.destroyed = true; } send() {} close() {} };`;

async function visite(K, LG) {
  const tel = K === 'tel', who = `${K} ${LG}`;
  const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok    :' : 'ECHEC :', who, m); };
  // aucun réglage : la première visite (01-core.js, FIRST_RUN) ; la langue est celle du navigateur
  const init = `try { localStorage.removeItem('dc_settings'); } catch (e) { /* ignoré */ }
    for (const [k, v] of [['language', '${LG === 'fr' ? 'fr-FR' : 'en-US'}'], ['languages', ['${LG === 'fr' ? 'fr-FR' : 'en-US'}']]]) Object.defineProperty(Navigator.prototype, k, { get: () => v });
    ${PEER}`;
  const g = await openGame(Object.assign({ page: process.env.PAGE, noMap: true, noHdri: true, countdown: 30, init }, tel ? { mobile: true, dpr: 1, w: 915, h: 412 } : { w: 1280, h: 720 })), { page, logs } = g;
  let n = 0;
  const press = (sel) => (tel ? page.tap(sel) : page.click(sel));
  const seen = new Set();
  /* relevé d'un écran : recouvrements, coupures, débordements, boutons trop petits, français resté en anglais */
  const look = async (name, o = {}) => {
    await wait(450); await posed(page, o.root); // (un écran encore invisible n'a rien à relire)
    if (out) await page.screenshot({ path: path.join(out, `accueil-${K}-${LG}-${String(++n).padStart(2, '0')}-${name}.png`), timeout: 180000 });
    const r = await page.evaluate(probe, [false, o.root || null, null]), why = [];
    if (r.hscroll > 1 && !o.calque) why.push(`défilement horizontal de ${r.hscroll}px`);
    if (r.cut && r.cut.length) why.push('texte coupé : ' + r.cut.slice(0, 4).join(' ; '));
    if (r.bad.length) why.push('recouvrements : ' + [...new Set(r.bad)].slice(0, 4).join(' ; '));
    const t = await page.evaluate(([root, tel]) => {
      const scr = root ? document.querySelector(root) : [...document.querySelectorAll('.scr')].find((e) => getComputedStyle(e).display !== 'none'); if (!scr) return { txt: [], small: ['aucun écran'] };
      const vis = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } return true; };
      const txt = [], w = document.createTreeWalker(scr, NodeFilter.SHOW_TEXT);
      for (let x = w.nextNode(); x; x = w.nextNode()) { const v = x.nodeValue.trim(); if (v && x.parentElement && !/SCRIPT|STYLE/.test(x.parentElement.tagName) && vis(x.parentElement)) txt.push(v); }
      const small = !tel ? [] : [...scr.querySelectorAll('button, select, a[href]')].filter((b) => vis(b) && b.getClientRects().length && !b.closest('.la, .lg-body, .mfoot')).map((b) => [b.getBoundingClientRect(), b]).filter(([q]) => q.height < (q.width > 200 ? 30 : 33.5) || q.width < 33.5).map(([q, b]) => `${(b.textContent || b.id).trim().slice(0, 16)} ${Math.round(q.width)}x${Math.round(q.height)}`);
      return { txt, small };
    }, [o.root || null, tel]);
    if (!t.txt.length) why.push('aucun texte lisible');
    if (t.small.length) why.push('boutons trop petits au doigt : ' + t.small.slice(0, 5).join(' ; '));
    if (LG === 'en') { const fr = t.txt.filter((v) => FR.test(v) && !FR_OK.test(v) && !seen.has(v) && !NEWS_EN.includes(v)); fr.forEach((v) => seen.add(v)); if (fr.length) why.push('français : ' + fr.slice(0, 4).map((v) => v.slice(0, 60)).join(' ; ')); }
    ok(!why.length, `${name}${why.length ? ' : ' + why.join(' | ') : ''}`);
    return t.txt.join(' ');
  };
  const back = async () => { await page.evaluate(() => uiBack()); await wait(250); };
  try {
    await page.evaluate(() => ACCT.ready); await wait(500);
    const p0 = await page.evaluate(() => ({ title: document.title, lang: document.documentElement.lang, first: FIRST_RUN, diff: Settings.difficulty, lun: Settings.scopeMul, badge: [...document.querySelectorAll('.nnew, .badge, #newsBadge')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim()).map((e) => e.textContent.trim()), eco: !document.getElementById('ecoAsk').classList.contains('hidden'), wn: document.getElementById('whatsnew') ? !document.getElementById('whatsnew').classList.contains('hidden') : false }));
    ok(p0.first && p0.lang === LG, `première visite, langue du navigateur (${p0.lang})`);
    ok(LG === 'en' ? /free/i.test(p0.title) : /gratuit/i.test(p0.title), `titre de l'onglet (${p0.title})`);
    ok(p0.diff === 1, `bots de niveau Régulier au départ (${p0.diff})`);
    ok(p0.lun === 0.6, `visée en lunette à 60 % pour un nouveau joueur (${p0.lun})`);
    ok(!p0.badge.length && !p0.eco && !p0.wn, `ni pastille Nouveau, ni fenêtre de nouveautés, ni question d'économie (${p0.badge.join(' ')})`);
    await page.evaluate(() => { Settings.quality = 'low'; Settings.dynres = false; }); // (la carte se construit plus vite ; rien d'autre ne change)
    // ce qui dépasse à droite des chiffres d'une classe (colonnes étroites du téléphone)
    const deborde = () => page.evaluate(() => [...document.querySelectorAll('.cp-b')].filter((b) => b.offsetWidth).flatMap((b) => { const m = b.getBoundingClientRect().right + 1; return [...b.querySelectorAll('.kit > div, .kit dd, .kit dt, .stat')].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right > m; }).map((e) => e.textContent.trim().slice(0, 24)); }).join(', '));
    await look('menu');
    await press('#scr-main [data-go="play"]');
    ok(!/internet|serveur|server|matchmaking/i.test(await look('jouer')), "cartes Jouer : rien qui n'existe pas sans serveur");
    await press('#playGrid [data-play="code"]'); await look('code');
    ok(await page.evaluate(() => UI.screen === 'multi' && document.activeElement && document.activeElement.id === 'netCodeIn' || !!document.querySelector('#scr-multi #netCodeIn')), 'rejoindre : le champ du code est ouvert');
    // un code trop court : la page le dit, à l'écran, et le champ garde ce qu'on a tapé
    await page.evaluate(() => { const i = document.getElementById('netCodeIn'); i.value = ''; i.focus(); }); await page.keyboard.type('AB'); await page.keyboard.press('Enter'); await wait(400);
    const court = await page.evaluate(() => { const i = document.getElementById('netCodeIn'), s = document.getElementById('netStatus'), r = s.getBoundingClientRect(), h = i.getBoundingClientRect(); return { val: i.value, focus: document.activeElement === i, vu: r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight, champ: h.width > 0, txt: s.textContent }; });
    ok(court.val === 'AB' && court.focus && court.vu && court.champ && /5/.test(court.txt), `code trop court : dit sur la page même, le champ garde la frappe (${JSON.stringify(court)})`); await look('code-court');
    await page.evaluate(() => uiOpen('play', ['main'])); await wait(250);
    await press('#playGrid [data-play="prive"]'); await wait(400); await look('salon');
    ok(await page.evaluate(() => NET.role === 'host' && NET.code.length === 5 && UI.screen === 'multi'), 'entre amis : le salon privé est ouvert, avec son code');
    const nk = await page.evaluate(() => { const k = 'cod_nick', v = localStorage.getItem(k), r = [NET.nick, [...NET.players.values()].map((x) => x.n).join(), v]; for (const s of ['Soldier', 'Soldat', '', 'Soldier-123', 'Lou']) { localStorage.setItem(k, s); r.push(netNickSaved()); } localStorage.setItem(k, v); return r; });
    ok(new RegExp(`^${LG === 'en' ? 'Soldier' : 'Soldat'}-\\d{3}$`).test(nk[0]) && nk[1] === nk[0] && nk[2] === nk[0] && nk.slice(3).join() === ',,,Soldier-123,Lou', `un nouveau joueur a en ligne un nom à lui, dans sa langue (${JSON.stringify(nk)})`);
    await page.evaluate(() => { netQuit(); uiOpen('play', ['main']); }); await wait(300);
    // Solo et Survie : chacun ses cartes, chacun son choix
    await press('#playGrid [data-play="solo"]'); await look('solo');
    const s1 = await page.evaluate(() => { const m = Settings.map; lmPush(LM.scr.solo, 'map'); return { map: m, mode: Settings.mode, cards: [...document.querySelectorAll('#scr-solo .mapcard')].map((e) => e.dataset.map || e.dataset.id || e.textContent.trim()) }; });
    await look('solo-cartes'); await page.evaluate(() => { lmReset(LM.scr.solo); lmPush(LM.scr.solo, 'setup'); }); await look('solo-reglages');
    await page.evaluate(() => { lmReset(LM.scr.solo); Settings.map = 'meltem'; soloKeep(); uiOpen('main'); }); await wait(250);
    await page.evaluate(() => uiGo('survie')); const surv = await look('survie');
    const s2 = await page.evaluate(() => { const m = Settings.map; lmPush(LM.scr.solo, 'map'); return { map: m, mode: Settings.mode, cards: document.querySelectorAll('#scr-solo .mapcard').length }; });
    await look('survie-cartes'); await page.evaluate(() => { lmReset(LM.scr.solo); lmPush(LM.scr.solo, 'setup'); }); await look('survie-reglages');
    ok(s2.mode === 'zombie' && s2.cards === 2 && s1.cards.length > 8 && s1.mode !== 'zombie', `Solo a ses cartes (${s1.cards.length}), Survie les siennes (${s2.cards})`);
    ok(/vagues|waves/i.test(surv) && !/10 min/.test(surv), `Survie : une partie se compte en vagues (${(surv.match(/\d+ (?:vagues|waves|min)/) || [surv.slice(0, 80)])[0]})`);
    await page.evaluate(() => { lmReset(LM.scr.solo); uiOpen('play', ['main']); }); await wait(250); await press('#playGrid [data-play="solo"]'); await wait(400);
    ok(await page.evaluate(() => Settings.map === 'meltem' && Settings.mode !== 'zombie'), 'retour en Solo : la carte choisie là est toujours là');
    // ce que l'on règle pour un salon reste au salon : ni la carte du Solo, ni celle de la Survie ne changent
    await page.evaluate(() => { lmReset(LM.scr.solo); uiOpen('play', ['main']); }); await wait(250); await press('#playGrid [data-play="prive"]'); await wait(500);
    const sal = await page.evaluate(() => { netSetupSet('map', 'galerie'); return [NET.cfg.map, NET.cfg.mode, Settings.mode]; }); await page.evaluate(() => { netQuit(); uiOpen('play', ['main']); }); await wait(300);
    await press('#playGrid [data-play="solo"]'); await wait(400); const rs = await page.evaluate(() => [Settings.map, Settings.mode]); await page.evaluate(() => uiGo('survie')); await wait(250); const rz = await page.evaluate(() => [Settings.map, Settings.mode]);
    ok(sal[0] === 'galerie' && sal[1] === 'zombie' && rs[0] === 'meltem' && rs[1] !== 'zombie' && rz[0] === s2.map && rz[1] === 'zombie', `un salon réglé sur Halcyon ne change ni le Solo ni la Survie (${[sal, rs, rz].map((x) => x.join(' ')).join(', ')})`);
    // les autres pages du menu
    for (const s of ['classes', 'skins', 'profile', 'news']) { await page.evaluate((s) => uiOpen(s, ['main']), s); const t = await look(s); if (s === 'classes') ok(!(await deborde()), `Classes : les détails tiennent dans leur colonne (${await deborde()})`); if (s === 'profile') ok(!/n'est pas enregistr|not saved|unavailable/i.test(t), 'Profil : aucune phrase fausse'); }
    // le service des comptes répond tard, ou jamais : le nom en cours de frappe n'est pas effacé
    const nom = await page.evaluate(() => { uiOpen('profile', ['main']); const i = document.getElementById('crName'); if (!i) return null; i.focus(); i.value = 'Lou'; acctChanged(); const j = document.getElementById('crName'); return { meme: i === j, focus: document.activeElement === j, val: j.value }; });
    ok(nom && nom.meme && nom.focus && nom.val === 'Lou', `Profil : le nom que l'on tape reste (${JSON.stringify(nom)})`); await page.evaluate(() => { const i = document.getElementById('crName'); i.value = ''; i.blur(); });
    await page.evaluate(() => uiOpen('options', ['main']));
    for (let i = 0; i < 4; i++) { await page.evaluate((i) => document.querySelectorAll('#optMenu .tabs button')[i].click(), i); await look('options-' + i); }
    await page.evaluate(() => uiOpen('legal', ['main']));
    for (const t of ['terms', 'notice', 'privacy']) { await page.evaluate((t) => { LEGAL.tab = t; legalRender(); }, t); const x = await look('legal-' + t); ok(!/\[|Vercel|Hetzner|Neon/.test(x), `texte légal ${t} : rien à compléter, rien qui n'existe pas`); }
    // la première partie : astuce au chargement, classe, commandes pendant le décompte
    await page.evaluate(() => { Settings.map = 'sable'; Settings.mode = 'tdm'; uiOpen('solo', ['main']); menuLaunch({ online: false, map: Settings.map, deploy: () => startMatch() }); });
    await wait(400);
    ok((await page.evaluate(() => document.getElementById('mlTip').textContent.trim().length)) > 10, 'une astuce pendant le chargement'); await look('chargement', { root: '#matchload', calque: true });
    await page.waitForFunction(() => UI.screen === 'deploy' && document.getElementById('matchload').classList.contains('hidden'), null, { timeout: 900000, polling: 500 });
    await look('classe'); ok(!(await deborde()), `choix de la classe : les détails tiennent dans leur colonne (${await deborde()})`);
    await press('#scr-deploy .deploy'); await page.waitForFunction(() => MATCH.state === 'playing' && CD.shown > 0, null, { timeout: 240000, polling: 200 }); await wait(300); // (le premier chiffre est écrit : l'image d'avant peut durer plusieurs secondes en rendu logiciel)
    const cd = await page.evaluate(() => ({ txt: document.getElementById('cdKeys').innerText.replace(/\n/g, ' '), cd: MATCH.cd, aide: touchHelpOn() }));
    ok(tel ? cd.aide : cd.txt.length > 20, tel ? "au doigt : l'aide des boutons est ouverte" : `commandes sous le décompte (${cd.txt.slice(0, 90)})`);
    await look('decompte', { root: tel ? '#touch' : '#cdKeys', calque: true });
    if (tel) {
      await wait(1500); const a = await page.evaluate(() => MATCH.cd); await wait(1500); const b = await page.evaluate(() => MATCH.cd);
      ok(a === b, `le décompte attend que l'aide soit lue (${a.toFixed(1)}, ${b.toFixed(1)})`);
      if (LG === 'fr') { const s = await page.evaluate(() => touchStickGeom()); await page.touchscreen.tap(s.cx, s.cy); } else await page.tap('#tcHelp'); // (sur elle, ou n'importe où : ici le joystick)
      await wait(2500); ok((await page.evaluate(() => MATCH.cd)) < b && !(await page.evaluate(() => touchHelpOn())), 'aide fermée : le décompte repart');
    }
    if (LG === 'en') { const miss = await page.evaluate(() => [...I18N_MISS]); ok(!miss.length, `aucune clé sans traduction (${miss.slice(0, 3).join(' ; ')})`); }
    const err = logs.filter((l) => /error/i.test(l) && !/ERR_|GPU stall|404|peer/i.test(l)); ok(!err.length, `aucune erreur (${err.slice(0, 3).join(' | ')})`);
  } finally { await g.browser.close(); }
}
(async () => {
  for (const K of pick(['bureau', 'tel'])) for (const LG of pick(['en', 'fr'])) await visite(K, LG);
  console.log(fails ? `${fails} échec(s)` : 'tout est bon');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
