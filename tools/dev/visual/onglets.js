/* Le jeu ouvert plusieurs fois dans le même navigateur (un lien d'invitation ouvre un onglet) : node onglets.js [page.html]
   De vraies pages, A, B et C, un même stockage. Ce que l'une gagne se lit dans l'autre, et ce que l'une enregistre n'efface rien de l'autre :
   - l'XP du joueur et des armes, les défis, une classe personnalisée retouchée ; A au menu, puis A en pleine partie (les chiffres seulement) ;
   - la part d'une partie en cours, écrite quand la page se cache, n'est comptée qu'une fois, même par un onglet ouvert pendant cette partie (C) ; page
     fermée en pleine partie, elle reste ;
   - un niveau gagné dans l'autre onglet ne s'annonce pas ici ; les parties du Profil s'ajoutent ; l'atelier ouvert suit une classe supprimée ailleurs ;
   - les réglages : l'écriture d'un onglet ne remet pas les anciens par-dessus ceux de l'autre ;
   - un seul onglet : relire sa propre copie ne change rien, même au milieu d'une retouche de classe (300 gestes au hasard), et les réglages écrits sont les siens. */
const { openGame } = require('./common');
let bad = 0, n = 0;
const say = (ok, m, d) => { n++; if (!ok) bad++; console.log((ok ? 'ok     ' : 'ECHEC  ') + m + (d !== undefined ? ' : ' + (typeof d === 'string' ? d : JSON.stringify(d)) : '')); };
const PAGE = process.argv[2] || process.env.PAGE;
(async () => {
  const t0 = Date.now(), { browser, page: A, logs } = await openGame({ page: PAGE, w: 800, h: 450, settings: { quality: 'low', lang: 'fr' }, noMap: true, noHdri: true });
  const prete = (p) => p.waitForFunction(() => typeof MATCH !== 'undefined' && MATCH.state === 'menu', null, { timeout: 600000, polling: 300 }), url = A.url();
  const lu = (p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem(ARS_KEY) || '{}'); return { px: ARS.px, m4: ARS.wxp.m4 | 0, range: s.px | 0, rangeM4: (s.wxp || {}).m4 | 0, classe: CLASSES[PRESETS].made ? CLASSES[PRESETS].name : '', puce: document.getElementById('acctAv').textContent.trim() }; });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // l'autre page est prévenue quand le navigateur le veut bien (onglet en arrière-plan, machine chargée) : 20 s au plus, puis le relevé dit ce qu'il en est
  const jusqua = (p, f, x) => p.waitForFunction(f, x, { timeout: 20000, polling: 100 }).catch(() => null);
  try {
    await A.evaluate(() => { GPUX.halt = true; ARS.px = 1000; ARS.wxp = { m4: 500 }; ARS.ch = {}; arsSave(); });
    await wait(500);
    // B s'ouvre comme un lien le fait : un onglet de plus, sans rien partager que le stockage
    const ctx = A.context(); await ctx.addInitScript('window.GAME_STRICT = true; window.MATCH_COUNTDOWN = 0'); await ctx.route('**/*', (r) => (/fonts\.g|peerjs|@pmndrs|\.mp3|version\.json/.test(r.request().url()) ? r.abort() : r.continue()));
    const ouvre = async (de, nom) => { const [p] = await Promise.all([ctx.waitForEvent('page', { timeout: 240000 }), de.evaluate((u) => { window.open(u, '_blank', 'noopener'); }, url)]); p.on('pageerror', (e) => logs.push('[pageerror] ' + nom + ' ' + e)); await prete(p); await p.evaluate(() => { GPUX.halt = true; }); return p; };
    const B = await ouvre(A, 'B'); let r = await lu(B); say(r.px === 1000 && r.m4 === 500, 'B lit ce que A a rangé', r);

    // B gagne, A est au menu : A le montre, puis enregistre autre chose sans rien effacer
    await B.evaluate(() => { ARS.px += 9000; ARS.wxp.m4 += 700; ARS.wxp.mp5 = 300; const c = CLASSES[PRESETS]; Object.assign(c, { made: true, name: 'Depuis B', primary: 'mp5', secondary: 'm9' }); arsLoadoutEdit(); arsSave(); }); await jusqua(A, () => ARS.px === 10000);
    const a1 = await lu(A), niv = await A.evaluate(() => levelOfXp(10000)); say(a1.px === 10000 && a1.m4 === 1200 && a1.classe === 'Depuis B' && a1.puce === String(niv), 'A au menu : l\u0027XP, les armes, la classe et le niveau affiché suivent', a1);
    await A.evaluate(() => { ARS.wxp.m4 += 50; arsSave(); }); r = await lu(A); say(r.range === 10000 && r.rangeM4 >= 1250, 'A enregistre : rien de ce que B a gagné ne disparaît', r);

    // la copie rangée a changé sans que la page en soit avertie (page gelée en arrière-plan) : relue avant d'écrire
    r = await A.evaluate(() => { const s = JSON.parse(localStorage.getItem(ARS_KEY)); s.px = 12000; s.wxp.m4 = 5000; localStorage.setItem(ARS_KEY, JSON.stringify(s)); arsSaveSoon(); clearTimeout(ARS.saveT); arsSave(); return JSON.parse(localStorage.getItem(ARS_KEY)); }); say(r.px === 12000 && r.wxp.m4 === 5000, 'un gain que la page n\u0027avait pas vu passer est relu avant d\u0027écrire', [r.px, r.wxp.m4]);

    // A en pleine partie ; B gagne pendant ce temps et retouche la classe ; A se cache, revient, finit
    const partie = await A.evaluate(async () => { const o = {}; await mapEnsure('sable'); Object.assign(Settings, { map: 'sable', mode: 'tdm' }); startMatch({}); const E = PL.ent; for (let i = 0; i < 40 * 30; i++) { E.health = 1e9; if (!E.alive) E.alive = true; matchTick(1 / 30, false); } E.kills = 12; PL.hsKills = 3; o.base = ARS.px; o.direct = arsLiveXp(); arsFlush(); const s = JSON.parse(localStorage.getItem(ARS_KEY)); o.cache = s.px; o.etat = MATCH.state; return o; });
    say(partie.etat === 'playing' && partie.direct > 100 && partie.cache === partie.base + partie.direct, 'A en partie se cache : sa partie jusqu\u0027ici est rangée', partie); await jusqua(B, () => ARS.wxp.m4 === 5000);
    const b2 = await lu(B); say(b2.px === partie.cache, 'B compte la partie de A jusqu\u0027ici', b2);
    // C s'ouvre pendant la partie de A, retouche une classe, se ferme : la part de A, déjà dans ce que C a lu, ne doit pas compter deux fois à la fin
    const C = await ouvre(B, 'C'); r = await lu(C); say(r.px === partie.cache, 'C, ouvert pendant la partie de A, lit la même chose', r);
    await C.evaluate(() => { CLASSES[PRESETS].name = 'Depuis C'; arsLoadoutEdit(); arsSave(); }); r = await lu(C); say(r.range === partie.cache, 'C enregistre : le total ne bouge pas', r.range); await C.close();
    // B gagne plus d'un niveau et joue une partie de son Profil
    await A.evaluate(() => { window.__ann = []; arsNotifyLevel = (l) => { __ann.push(l); }; });
    await B.evaluate(() => { ARS.px += 3000; ARS.wxp.m4 += 400; CLASSES[PRESETS].name = 'Encore B'; arsLoadoutEdit(); arsSave(); const d = JSON.parse(JSON.stringify(carr())); d.st.matches++; d.st.kills += 30; localStorage.setItem(CARR_KEY, JSON.stringify(d)); }); await jusqua(A, (px) => ARS.px === px + 3000, partie.base);
    r = await A.evaluate((av) => { for (let i = 0; i < 90; i++) { PL.ent.health = 1e9; if (!PL.ent.alive) PL.ent.alive = true; matchTick(1 / 30, false); } return { classe: CLASSES[PRESETS].name, etat: MATCH.state, live: arsLiveXp(), avant: levelOfXp(av), niveau: playerLevel(), annonces: __ann }; }, partie.base);
    say(r.classe === 'Depuis B' && r.etat === 'playing', 'A en partie : ses classes ne changent pas sous ses doigts', r); say(r.niveau > r.avant && !r.annonces.length, 'A en partie : les niveaux gagnés dans B, qui comptait déjà la partie de A, n\u0027y sont pas annoncés', [r.avant, r.niveau, r.annonces]);
    const fin = await A.evaluate(() => { const live = arsLiveXp(); toMenu(); clearTimeout(ARS.saveT); arsSave(); const s = JSON.parse(localStorage.getItem(ARS_KEY)); return { gain: ARS.gain && ARS.gain.xp, live, px: ARS.px, range: s.px, m4: s.wxp.m4, classe: CLASSES[PRESETS].name, etat: MATCH.state, prof: [carr().st.matches, carr().st.kills, carr().r.length] }; });
    say(fin.gain > 0 && fin.px === partie.base + 3000 + fin.gain && fin.range === fin.px, 'A finit : son gain s\u0027ajoute à celui de B, une seule fois', fin); say(fin.classe === 'Encore B', 'A au menu : la classe retouchée dans B arrive', fin.classe);
    say(fin.prof[0] === 1 && fin.prof[1] === 42 && fin.prof[2] === 1, 'Profil : la partie de B et celle de A, chacune une fois (parties, éliminations, dernières parties)', fin.prof);
    // l'atelier ouvert dans A sur une classe que B supprime
    await A.evaluate(() => { arsOpen(PRESETS); }); const ouvert = await A.evaluate(() => UI.screen); await B.evaluate(() => { classDelete(PRESETS); arsSave(); }); await jusqua(A, () => UI.screen !== 'arsenal'); r = await A.evaluate(() => UI.screen); say(ouvert === 'arsenal' && r !== 'arsenal', 'A dans l\u0027atelier : la classe supprimée dans B l\u0027en fait sortir', [ouvert, r]);
    // les réglages : chacun change les siens, dans le désordre
    await B.evaluate(() => { Settings.sens = 2.7; Settings.volume = 0.35; saveSettings(); }); await A.evaluate(() => { toMenu(); Settings.fov = 71; Settings.loadout = 2; saveSettings(); }); await B.evaluate(() => { Settings.difficulty = 3; saveSettings(); }); await A.evaluate(() => { Settings.music = 0.1; saveSettings(); });
    r = await A.evaluate(() => { const s = JSON.parse(localStorage.getItem('dc_settings')); return [s.sens, s.volume, s.fov, s.loadout, s.difficulty, s.music]; }); say(JSON.stringify(r) === '[2.7,0.35,71,2,3,0.1]', 'réglages : aucun onglet ne remet les anciens de l\u0027autre', r);
    await A.evaluate(() => { Object.assign(CLASSES[PRESETS], { made: true, name: 'Choisie', primary: 'mp5', secondary: 'm9' }); arsLoadoutEdit(); Settings.loadout = PRESETS; saveSettings(); arsSave(); }); await jusqua(B, () => CLASSES[PRESETS].made); await B.evaluate(() => { Settings.loadout = PRESETS; saveSettings(); classDelete(PRESETS); arsSave(); }); await jusqua(A, () => !CLASSES[PRESETS].made);
    await B.evaluate(() => { Settings.loadout = 3; saveSettings(); }); r = await A.evaluate(() => { Settings.music = 0.2; saveSettings(); return [Settings.loadout, JSON.parse(localStorage.getItem('dc_settings')).loadout]; }); say(r[0] === 0 && r[1] === 3, 'la classe choisie dans A est supprimée dans B, qui en choisit une autre : A revient à la première sans toucher au choix de B', r);

    // page fermée en pleine partie : ce qu'elle valait reste
    const quit = await A.evaluate(async () => { startMatch({}); const E = PL.ent; for (let i = 0; i < 40 * 30; i++) { E.health = 1e9; if (!E.alive) E.alive = true; matchTick(1 / 30, false); } E.kills = 8; PAGE_LEAVE.ok = true; return { base: ARS.px, live: arsLiveXp() }; });
    await A.reload(); await prete(A); r = await lu(A); say(quit.live > 100 && r.px === quit.base + quit.live, 'page fermée en pleine partie : elle compte, au retour', [quit, r.px]);
    await A.evaluate(() => { GPUX.halt = true; arsSave(); }); r = await lu(A); say(r.range === quit.base + quit.live, 'et le reste ensuite', r.range);

    // les parties du Profil
    await A.evaluate(() => { localStorage.removeItem(CARR_KEY); CARR.d = null; carr(); }); await B.evaluate(() => { localStorage.setItem(CARR_KEY, JSON.stringify({ st: { matches: 7, kills: 90 }, z: {}, r: [], old: true })); }); await jusqua(A, () => carr().st.matches === 7);
    r = await A.evaluate(() => carr().st.matches); say(r === 7, 'les parties jouées dans B se lisent dans le Profil de A', r);
    await B.close();

    // un seul onglet : relire sa propre copie ne change rien, à aucun moment d'une retouche
    r = await A.evaluate(() => {
      let s = 7; const R = (k) => { s = (s * 16807) % 2147483647; return s % k; }, W = Object.keys(WEAPONS).filter((w) => WEAPONS[w].cat), P = CLASSES.map((c) => c.primary), ecarts = []; ARS.px = 2e6; for (const w of W) ARS.wxp[w] = 1e6;
      for (let i = 0; i < 300; i++) {
        const k = PRESETS + R(CUSTOM_MAX), c = CLASSES[k], g = R(9);
        if (g === 0) Object.assign(c, { made: true, primary: P[R(4)], secondary: 'm9', pa: [], sa: [] }), arsLoadoutEdit(); else if (g === 1) { c.made = false; arsLoadoutEdit(); } else if (g === 2) { ARS.px += R(400); arsSaveSoon(); } else if (g === 3) { ARS.wxp.m4 += R(90); ARS.k.m4 = (ARS.k.m4 | 0) + 1; arsSaveSoon(); }
        else if (g === 4) { c.ks = c.ks.slice(0, R(3)); arsLoadoutEdit(); } else if (g === 5) { c.name = 'N' + i; arsLoadoutEdit(); } else if (g === 6) arsRemember('m4', [], null); else if (g === 7) { c.nade = 'smoke'; arsLoadoutEdit(); } else { ARS.ch.essai = (ARS.ch.essai | 0) + 1; arsSaveSoon(); }
        const v = () => JSON.stringify([arsSnapshot(), CLASSES.map((c) => [c.made, c.name, c.primary, c.secondary, c.pa, c.sa, c.pc, c.sc, c.ks, c.nade]), Settings.loadout]), a = v(); clearTimeout(ARS.saveT); arsSave(); const b = v(); if (a !== b) ecarts.push([i, g]);
      }
      return ecarts;
    }); say(!r.length, 'un seul onglet : 300 gestes, chacun enregistré, rien ne change', r.slice(0, 5));
    r = await A.evaluate(() => { const K = ['sens', 'fov', 'volume', 'music', 'loadout', 'difficulty', 'pingKey', 'invertY'], ecarts = []; for (let i = 0; i < 80; i++) { const k = K[(i * 5) % 8]; Settings[k] = k === 'pingKey' ? 'Key' + 'XBNH'[i % 4] : k === 'invertY' ? !Settings[k] : (i * 7) % 4; if (i % 3 === 0) Settings.binds['essai' + (i % 5)] = 'Key' + i; saveSettings(); if (localStorage.getItem('dc_settings') !== JSON.stringify(Settings)) ecarts.push([i, k]); } return ecarts; });
    say(!r.length, 'un seul onglet : 80 changements de réglages, le texte rangé est exactement celui de la page', r.slice(0, 5));
    const e = logs.filter((l) => /pageerror/.test(l)); say(!e.length, 'aucune erreur de page', e.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { bad++; console.log('ECHEC  le banc s\u0027est arrêté : ' + String((e && e.stack) || e).slice(0, 900)); } finally { await browser.close(); }
  console.log(bad ? `\n${bad} échec(s) sur ${n}` : `\ntout est bon : ${n} vérifications (${((Date.now() - t0) / 1000).toFixed(0)} s)`); process.exit(bad ? 1 : 0);
})();
