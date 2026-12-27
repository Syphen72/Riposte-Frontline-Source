/* Le parcours d'une partie (src/09la-parcours.js, src/09ib-survie-bilan.js) : node parcours.js [equipe|survie|garde]   (PAGE=autre version)
   ÉQUIPE (Khamsin, match à mort par équipe) :
   - pause du solo : ni le chrono, ni le score, ni un seul soldat ne bouge, par la vraie boucle d'images comme par matchTick ; la reprise continue ;
     le son de la partie s'éteint et revient, les sons du menu restent audibles ;
   - pause toute seule quand la fenêtre est quittée ou l'onglet caché (son endormi, puis réveillé) ; un son coupé en jeu revient au premier geste ;
   - quitter : un appui demande, s'efface après 4 s, deux appuis quittent ; l'XP annoncée est gardée, une seule fois, et la puce du Profil au menu la
     montre aussitôt (jusqu'à la 6.5.1, elle gardait le niveau et l'XP d'avant la partie) ; une page fermée en
     pleine partie garde l'XP sans clore la partie ;
   - annonce du résultat : pas de rechargement automatique, page protégée ; résultats : aucun minuteur en solo, « Carte suivante » charge la suivante ;
   - une élimination avant une série : elle s'annonce ;
   - la grenade dégoupillée part quand la pause s'ouvre (elle éclatait dans la main) ; Échap, ou la fenêtre quittée, pendant la relecture d'une mort : la
     pause s'ouvre à la fin de la relecture ; une partie coupée pendant une relecture (en ligne, l'hôte parti) laisse à la suivante tout son HUD ; une annonce
     en attente se tait pendant la pause et passe après ;
   - à la fin, l'avion de reconnaissance s'en va, et l'image derrière les résultats du solo n'est plus dessinée au bout de 15 s.
   SURVIE (Holloway) :
   - la pause arrête les morts et montre les chiffres de la survie (plus de temps absurde ni d'Alpha contre Bravo) ;
   - terminer la survie montre ses résultats (le nombre de morts de chaque arme est le vrai, pas la moitié), garde le record et l'XP, que la puce du
     Profil montre au menu ; sans fin, le titre dit les vagues tenues ; avec une limite, Défaite ;
   - le record avance à chaque vague tenue, et le bandeau du nouveau record vient quand même à la fin ;
   - l'invite d'action montre sa touche ; à la manette, X bref recharge et X maintenu agit quand le chargeur est entamé.
   GARDE : une erreur répétée dans un morceau du jeu n'arrête ni l'image ni le reste, un bot en faute n'arrête pas les autres ; en mode banc
   (GAME_STRICT) la même erreur passe. */
const { openGame } = require('./common');
const want = process.argv[2] || '';
const fails = [], ok = (c, m) => { console.log((c ? 'ok    ' : 'ÉCHEC ') + m); if (!c) fails.push(m); };
const near = (a, b, e) => Math.abs(a - b) <= e;

/* Outils posés dans la page */
const TOOLS = () => {
  LOCK.fallback = true;
  window.__run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f && f() === false) break; matchTick(1 / 30, false); } };
  window.__photo = () => ({ t: MATCH.time, left: MATCH.timeLeft, score: MATCH.score.join('-'), pos: entities.filter((e) => e.alive).map((e) => [e.pos.x, e.pos.y, e.pos.z, e.health].map((v) => +v.toFixed(4)).join(',')).join(';') });
  window.__px = () => { try { return JSON.parse(localStorage.getItem('cod_arsenal') || '{}').px || 0; } catch (e) { return -1; } };
  // niveau du son qui sort vraiment (bus principal et bus des armes), moyenne sur ms
  window.__rms = async (ms) => {
    const A = AU.ctx.createAnalyser(); A.fftSize = 2048; AU.master.connect(A); const b = new Float32Array(2048); let s = 0, n = 0, c = 0; const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 80)); // (le premier relevé d'un analyseur neuf est vide)
    while (performance.now() - t0 < ms || c < 5) { c++; A.getFloatTimeDomainData(b); for (const v of b) s += v * v; n += b.length; await new Promise((r) => setTimeout(r, 30)); }
    AU.master.disconnect(A); return Math.sqrt(s / Math.max(1, n));
  };
  // la puce du Profil au menu, et ce qu'elle doit dire (le niveau et l'XP du moment)
  window.__puce = () => { const L = carrXp(); return { ecran: UI.screen, dit: $('acctSub').textContent, rond: $('acctAv').textContent.trim(), vrai: _t('Niveau {0}, {1} / {2} XP', L.level, fmtNum(L.into), fmtNum(L.need)), niveau: L.level, xp: ARS.px }; };
  window.__hidden = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); };
};

async function equipe() {
  const g = await openGame({ w: 960, h: 540, noHdri: true, settings: { quality: 'low', lang: 'fr', map: 'sable', mode: 'tdm', limitTdm: 50, minutes: 10, difficulty: 1 }, page: process.env.PAGE });
  const { page, logs } = g;
  await page.evaluate(TOOLS);
  await page.mouse.click(5, 5); // un geste : le son peut démarrer
  await page.evaluate(() => { ARS.px = 0; arsSave(); startMatch({}); __run(8); });
  // ---- la pause
  const p = await page.evaluate(async () => {
    pauseGame(); const a = __photo(); await new Promise((r) => setTimeout(r, 2500)); const b = __photo(); for (let i = 0; i < 300; i++) matchTick(1 / 30, false); const c = __photo();
    const sub = $('pmSub').textContent, voile = () => getComputedStyle($('hud')).opacity, h0 = voile(); resumeGame(); const h1 = voile(), t0 = MATCH.time; __run(2); const d = __photo();
    return { etat: MATCH.state, a, b, c, d, sub, hud: h0 + h1, avance: MATCH.time - t0 };
  });
  ok(p.a.t === p.b.t && p.a.left === p.b.left && p.a.score === p.b.score && p.a.pos === p.b.pos, `pause : rien ne bouge en 2,5 s de vraies images (${p.a.t.toFixed(2)} s)`);
  ok(p.c.pos === p.a.pos && p.c.t === p.a.t, 'pause : rien ne bouge en dix secondes de matchTick');
  ok(p.etat === 'playing' && near(p.avance, 2, 0.01) && p.d.pos !== p.a.pos && !/NaN/.test(p.d.pos), 'reprise : la partie continue (' + p.avance.toFixed(2) + ' s)');
  ok(p.sub === 'Partie en pause', 'pause : le menu dit « ' + p.sub + ' »');
  ok(p.hud === '01', 'pause : le HUD se retire derrière le menu, et revient (' + p.hud + ')');
  // ---- le son
  const s = await page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 2500));
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), gains = () => [AU.world.gain.value, AU.wpnG.gain.value, AU.hud.gain.value].map((v) => +v.toFixed(3));
    // un son continu dans le monde, pour mesurer sans dépendre de l'ambiance
    const o = AU.ctx.createOscillator(), v = AU.ctx.createGain(); v.gain.value = 0.2; o.frequency.value = 300; o.connect(v); v.connect(AU.bus); o.start();
    await w(200); const jeu = await __rms(500), g0 = gains(); pauseGame(); await w(300); const pause = await __rms(500), g1 = gains();
    const out = uiOut(1); out.gain.value = 1; const o2 = AU.ctx.createOscillator(), v2 = AU.ctx.createGain(); v2.gain.value = 0.2; o2.frequency.value = 500; o2.connect(v2); v2.connect(out); o2.start();
    await w(150); const menu = await __rms(400); o2.stop(); resumeGame(); await w(500); const apres = await __rms(500), g2 = gains(); o.stop();
    return { etat: AU.ctx.state, jeu, pause, menu, apres, g0, g1, g2 };
  });
  console.log('      son : ' + JSON.stringify(s));
  ok(s.etat === 'running' && s.jeu > 0.02 && s.pause < s.jeu * 0.03, `son : la partie se tait en pause (${s.jeu.toFixed(4)} puis ${s.pause.toFixed(5)})`);
  ok(s.menu > 0.02, 'son : un son du menu s’entend dans la pause (' + s.menu.toFixed(4) + ')');
  ok(s.apres > s.jeu * 0.6, 'son : il revient à la reprise (' + s.apres.toFixed(4) + ')');
  // ---- fenêtre quittée, onglet caché, son coupé
  const f = await page.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const foc = (v) => Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => v });
    foc(true); window.dispatchEvent(new Event('blur')); await w(400); out.focus = MATCH.state;
    foc(false); window.dispatchEvent(new Event('blur')); await w(400); out.quittee = MATCH.state; foc(true); resumeGame();
    __hidden(true); await w(200); out.cachee = MATCH.state; out.son = AU.ctx.state; __hidden(false); for (let i = 0; i < 80 && AU.ctx.state !== 'running'; i++) await w(100); out.revenue = AU.ctx.state; delete document.hidden; resumeGame();
    await AU.ctx.suspend(); out.coupe = AU.ctx.state; window.dispatchEvent(new PointerEvent('pointerdown'));
    for (let i = 0; i < 80 && AU.ctx.state !== 'running'; i++) await w(100); // (rendu logiciel : la réponse du son peut tarder)
    out.geste = AU.ctx.state; out.jeu = MATCH.state;
    return out;
  });
  ok(f.focus === 'playing' && f.quittee === 'paused', `fenêtre quittée : pause (${f.quittee}), rien si le focus reste (${f.focus})`);
  ok(f.cachee === 'paused' && f.son === 'suspended' && f.revenue === 'running', `onglet caché : ${f.cachee}, son ${f.son} puis ${f.revenue}`);
  ok(f.coupe === 'suspended' && f.geste === 'running' && f.jeu === 'playing', 'son coupé en pleine partie : le premier geste le relance');
  // ---- une élimination avant une série
  const ks = await page.evaluate(async () => {
    const E = PL.ent, id = PL.ksSel[0], n = KSDEF[id].n; E.alive = true; E.health = 100; E.streak = n - 2; const v = entities.find((e) => !e.isPlayer && e.team !== E.team && e.alive);
    killEnt(v, E, 'M4A1', false, new V3(0, 0, 1)); await new Promise((r) => setTimeout(r, 700));
    return { serie: KSDEF[id].name, streak: E.streak, n, texte: $('xpbox').textContent };
  });
  ok(ks.streak === ks.n - 1 && ks.texte.includes(ks.serie) && ks.texte.includes('Encore une élimination'), `à une élimination de la série : « ${ks.texte} »`);
  // ---- la grenade, la relecture, les annonces et la pause
  const v = await page.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}, E = PL.ent, bien = () => { if (E.alive) E.health = 100; }, foc = (v) => Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => v });
    if (!E.alive) respawnPlayer(); __run(1, bien); PL.nadeType = 'frag'; PL.nades = 2; cookNade(); __run(NADE_ANIM.pull + 0.3, bien); out.main = PL.nadeState; pauseGame(); out.pause = PL.nadeState; resumeGame(); __run(1.5, bien); out.apres = PL.nadeState; out.reste = PL.nades;
    // la relecture d'une mort : rien, Échap, puis la fenêtre quittée
    const relecture = (geste) => { const b = entities.find((e) => !e.isPlayer && e.team !== E.team && e.alive && e.model); if (!startKillcam({ killer: b, victim: E, tEnd: MATCH.time - 0.3, info: killInfo(b, E, 'AK-47') })) return 'pas de relecture'; const dans = MATCH.state; if (geste) geste(); const encore = MATCH.state; kcSkip(); const r = dans + ' ' + encore + ' ' + MATCH.state; if (MATCH.state === 'paused') resumeGame(); __run(1, bien); return r; };
    __run(5, bien); out.rien = relecture(null); out.echap = relecture(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })));
    foc(false); out.quittee = relecture(() => window.dispatchEvent(new Event('blur'))); foc(true); out.ensuite = relecture(null);
    // une phrase radio attend son tour quand la pause s'ouvre
    const dit = [], P0 = sfxPlay; window.sfxPlay = function (k) { if (k === 'v_essai') dit.push(MATCH.state); return P0.apply(this, arguments); };
    // (sans l'image, la voix battue ici même : une phrase en retard de quatre secondes est abandonnée, et une image peut durer plus que ça quand la machine cale)
    const im = GPUX.halt, bat = setInterval(annTick, 50); GPUX.halt = true;
    ANN.until = 0; const t0 = AU.ctx.currentTime; ANN.q.length = 0; ANN.q.push({ line: 'essai', t: t0, at: t0 + 0.4, sg: null }); pauseGame(); await w(5500); out.tait = [dit.length, ANN.q.length, +(AU.ctx.currentTime - t0).toFixed(1)]; resumeGame();
    for (let i = 0; i < 100 && !dit.length; i++) await w(100); out.dit = dit.slice(); window.sfxPlay = P0; clearInterval(bat); GPUX.halt = im; return out;
  });
  ok(v.main === 'cook' && v.pause === 'throw' && !v.apres && v.reste === 1, 'grenade en main : elle part quand la pause s’ouvre ' + JSON.stringify([v.main, v.pause, v.apres, v.reste]));
  ok(v.rien === 'killcam killcam playing' && v.echap === 'killcam killcam paused' && v.quittee === 'killcam killcam paused' && v.ensuite === 'killcam killcam playing', 'relecture d’une mort : Échap ou la fenêtre quittée, la pause s’ouvre à son terme ' + JSON.stringify([v.rien, v.echap, v.quittee, v.ensuite]));
  ok(v.tait[0] === 0 && v.tait[1] === 1 && v.tait[2] > 4 && v.dit.join() === 'playing', 'annonce en attente : muette pendant la pause, dite ensuite ' + JSON.stringify([v.tait, v.dit]));
  // ---- quitter
  const q = await page.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}, E = PL.ent;
    __run(36, () => { E.health = 100; }); E.kills = 6; PL.hsKills = 2; E.assists = 1; const live = arsLiveXp(), px0 = ARS.px;
    pauseGame(); const b = $('quitBtn'), txt = () => b.firstElementChild.textContent + ' | ' + b.lastElementChild.textContent;
    out.avant = txt(); b.click(); out.un = txt(); out.etat1 = MATCH.state; await w(4300); out.efface = txt(); b.click(); b.click(); out.etat2 = MATCH.state; out.live = live; out.gagne = ARS.px - px0; await w(900); out.garde = __px() - px0; out.puce = __puce();
    toMenu(); out.encore = ARS.px - px0; out.ancien = carr().old;
    return out;
  });
  ok(q.ancien === false, 'première partie d’un nouveau joueur : le profil ne le prend pas pour un ancien');
  ok(q.avant.startsWith('Quitter le match | ') && q.avant.includes(String(q.live)), 'quitter : le bouton dit l’XP gardée (' + q.avant + ')');
  ok(q.un.startsWith('Confirmer ?') && q.etat1 === 'paused' && q.efface === q.avant, `quitter : un appui demande (${q.un}), la question s’efface`);
  ok(q.etat2 === 'menu' && q.live > 0 && q.gagne === q.live && q.garde === q.live && q.encore === q.live, `quitter : ${q.gagne} XP gardés une seule fois (annoncés ${q.live}, écrits ${q.garde})`);
  ok(q.puce.ecran === 'main' && q.puce.xp > 0 && q.puce.dit === q.puce.vrai && q.puce.rond === String(q.puce.niveau), `quitter : la puce du menu montre l’XP gagnée (${q.puce.dit}, attendu ${q.puce.vrai})`);
  // ---- partie coupée pendant une relecture, puis une autre
  const c = await page.evaluate(() => {
    const E = PL.ent, vu = () => ['.ammo', '#hp', '.mm', '.score'].filter((s) => { const e = document.querySelector(s); return e && e.getClientRects().length; }).length;
    startMatch({}); __run(6, () => { E.health = 100; }); const n = [vu()], b = entities.find((e) => !e.isPlayer && e.team !== E.team && e.alive && e.model), k = startKillcam({ killer: b, victim: E, tEnd: MATCH.time - 0.3, info: killInfo(b, E, 'AK-47') }); n.push(vu()); toMenu(); startMatch({}); n.push(vu()); toMenu(); return [k, ...n];
  });
  ok(c.join() === 'true,4,0,4', 'partie coupée pendant une relecture : la suivante a ses munitions, sa santé, sa carte et son score ' + JSON.stringify(c));
  // ---- page fermée en pleine partie, puis fin normale
  const h = await page.evaluate(async () => {
    const out = {}, E = PL.ent; startMatch({}); __run(33, () => { E.health = 100; }); E.kills = 4; PL.hsKills = 0; E.assists = 0; const px0 = ARS.px, live = arsLiveXp();
    window.dispatchEvent(new Event('pagehide')); out.live = live; out.ecrit = __px() - px0; out.memoire = ARS.px - px0;
    MATCH.score = [0, 0]; matchFinish(); out.maj = updSafe(); const ev = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(ev); out.protege = ev.defaultPrevented; out.etat = MATCH.state;
    callHeli(E); rocketFire(E, E.pos.clone().setY(E.pos.y + 1.6), new V3(0, 0.4, -1).normalize(), WEAPONS.rpg7); out.vol = [KS.helis.length, ROCKETS.length]; MATCH.uav = [9, 9]; finDone(); out.avion = MATCH.uav.join(); out.vol.push(KS.helis.length, ROCKETS.length); out.fin = ARS.px - px0; out.gain = ARS.gain && ARS.gain.xp; out.ecran = MATCH.state; out.note = $('endXp').textContent;
    return out;
  });
  ok(h.live > 0 && h.ecrit === h.live && h.memoire === 0, `page fermée : ${h.ecrit} XP écrits, la partie n’est pas close`);
  ok(h.etat === 'finish' && h.maj === false && h.protege === true, 'annonce du résultat : pas de rechargement, page protégée');
  ok(h.ecran === 'ended' && h.fin === h.gain && h.fin > h.live, `fin normale : ${h.fin} XP, payés une fois`);
  ok(h.avion === '0,0', 'fin de partie : l’avion de reconnaissance s’en va');
  ok(h.vol[0] > 0 && h.vol[1] > 0 && !h.vol[2] && !h.vol[3], `fin de partie en solo : ni hélicoptère ni roquette laissés avec leur bruit derrière les résultats (${h.vol.join(' ')})`);
  ok(/XP réduite de moitié/.test(h.note), 'résultats : la note dit que l’XP du solo est réduite de moitié');
  // ---- écran de résultats
  const e = await page.evaluate(() => {
    for (let i = 0; i < 100; i++) updateEnd(1); const nx = $('nextBtn'), T = $('end').querySelector('.end-time');
    return { etat: MATCH.state, minuteur: getComputedStyle(T).display, suivante: getComputedStyle(nx).display, texte: nx.textContent, map: nx.dataset.map, avant: Settings.map, larg: $('end').scrollWidth <= innerWidth };
  });
  ok(e.etat === 'ended' && e.minuteur === 'none', 'résultats : aucun minuteur en solo, l’écran reste');
  ok(e.suivante !== 'none' && !!e.map && e.map !== e.avant, `résultats : « ${e.texte} »`);
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '/fin-equipe.png' });
  const im = await page.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), R0 = composer.render; let n = 0, f = 0, on = true; composer.render = () => { n++; }; const c = () => { f++; if (on) requestAnimationFrame(c); }; requestAnimationFrame(c);
    const wf = async (k) => { const a = f; for (let i = 0; i < 900 && f - a < k; i++) await w(100); }; // (des images, pas des secondes : la machine peut n'en faire qu'une par seconde)
    PARC.endT = performance.now() + 1e7; await wf(2); n = 0; await wf(6); const avant = n; PARC.endT = 0; await wf(2); n = 0; f = 0; await wf(6); const apres = n, images = f; on = false; composer.render = R0; return { avant, apres, images };
  });
  ok(im.avant > 0 && im.apres === 0 && im.images > 2, 'résultats du solo : la carte n’est plus dessinée derrière au bout d’un moment ' + JSON.stringify(im));
  await page.click('#nextBtn');
  const nxOk = await page.waitForFunction((m) => UI.screen === 'deploy' && CURMAP.id === m && Settings.map === m, e.map, { timeout: 420000, polling: 500 }).then(() => true, () => false);
  ok(nxOk, 'carte suivante : ' + e.map + ' chargée, choix de la classe ouvert');
  const er = logs.filter((l) => l.includes('pageerror')); ok(!er.length, 'aucune erreur de page' + (er.length ? ' : ' + er[0] : ''));
  await g.browser.close();
}

async function survie() {
  const g = await openGame({ w: 960, h: 540, noHdri: true, settings: { quality: 'low', lang: 'fr', map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 1, difficulty: 1 }, page: process.env.PAGE });
  const { page, logs } = g;
  await page.evaluate(TOOLS);
  const p = await page.evaluate(async () => {
    const out = {}, E = PL.ent; localStorage.removeItem('bl_surv_rec_v1'); ARS.px = 0; arsSave();
    startMatch({}); SV.t = 0.05; __run(14, () => { E.health = 1e9; });
    const mates = entities.filter((e) => !e.isPlayer && !e.isZombie && !e.off).length;
    pauseGame(); const a = __photo(); for (let i = 0; i < 450; i++) matchTick(1 / 30, false); await new Promise((r) => setTimeout(r, 1500)); const b = __photo();
    out.fige = a.pos === b.pos && a.t === b.t; out.morts = zombiesUp().length; out.mates = mates; out.texte = $('pmSummary').innerText.replace(/\s+/g, ' ');
    const box = $('pmSummary'); out.deborde = [...box.querySelectorAll('b, span, p')].filter((q) => q.scrollWidth > q.clientWidth + 1 && getComputedStyle(q).display !== 'inline' && getComputedStyle(q).overflow !== 'hidden').map((q) => q.textContent);
    return out;
  });
  ok(p.fige && p.morts > 0, `pause : quinze secondes, ${p.morts} morts debout, rien ne bouge`);
  ok(!/\d{6,}/.test(p.texte) && !/Alpha|Bravo/.test(p.texte) && /Vague/i.test(p.texte) && /Points/i.test(p.texte) && /À la tête/i.test(p.texte), 'pause : les chiffres de la survie (' + p.texte.slice(0, 260) + ')');
  ok(!p.deborde.length, 'pause : rien ne déborde de sa tuile ' + JSON.stringify(p.deborde));
  ok(p.mates > 0 && /avec des équipiers/i.test(p.texte) && !/solo/i.test(p.texte), 'pause : une survie avec des compagnons ne se dit pas solo');
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '/pause-survie.png' });
  // ---- terminer la survie
  const q = await page.evaluate(async () => {
    const out = {}, E = PL.ent; resumeGame(); SVSTAT.bestWave = 3; SV.wave = 4; SVSTAT.score = 1840; SVSTAT.kills = 31; E.zKills = 31; SVSTAT.heads = 9; SVSTAT.downs = 1; SVSTAT.boards = 12;
    out.tues = 0; // (cinq morts au M4A1, par le vrai chemin : l'arme gagne de l'XP pour un mort sur deux, l'écran doit dire cinq)
    __run(25, () => { E.health = 1e9; E.alive = true; if (SV.phase === 'wave') SV.toSpawn = Math.max(SV.toSpawn, 1); const z = out.tues < 5 && zombiesUp()[0]; if (z) { killEnt(z, E, 'M4A1', false, new V3(0, 0, 1)); out.tues++; } }); const live = arsLiveXp(); out.live = live; out.zk = E.zKills;
    // un compagnon cloue deux planches, relève le joueur et meurt une fois : le tableau le dit
    const mate = entities.find((e) => !e.isPlayer && !e.isZombie && !e.off && e.team === E.team); if (mate) { survStat(mate, 'boards'); survStat(mate, 'boards'); survStat(mate, 'repairs'); survStat(mate, 'revives'); mate.deaths = 1; out.mate = mate.name; }
    const A0 = acctMatchEnd; window.acctMatchEnd = (r, s) => { out.compte = r; return A0(r, s); };
    pauseGame(); const b = $('quitBtn'); out.nom = b.firstElementChild.textContent; b.click(); b.click(); out.annonce = MATCH.state; out.mot = $('finWord').textContent; if (MATCH.state === 'finish') finDone();
    const R = JSON.parse(localStorage.getItem('bl_surv_rec_v1') || '{}'); out.etat = MATCH.state; out.titre = $('endTitle').textContent; out.cls = $('endTitle').className; out.sous = $('endScore').textContent; out.rec = R[survRecKey()]; out.cle = survRecKey(); out.gain = ARS.px;
    out.table = $('endT0').innerText.replace(/\s+/g, ' '); out.tuiles = $('endStats').innerText.replace(/\s+/g, ' '); out.cap = $('endC0').innerText.replace(/\s+/g, ' '); out.meta = $('endMeta').textContent; out.note = $('endXp').textContent; out.armes = $('endArs').innerText.replace(/\s+/g, ' ');
    return out;
  });
  ok(q.live >= 31 * 12, `niveau en cours : les morts abattus comptent (${q.live} XP pour ${q.zk} morts)`);
  ok(q.nom === 'Terminer la survie' && q.etat === 'ended' && q.titre === 'Partie arrêtée' && /draw/.test(q.cls) && /3 vagues tenues/.test(q.sous), `terminer : résultats affichés, « ${q.titre} », « ${q.sous} »`);
  ok(q.rec && q.rec.wave >= 3 && q.rec.score >= 1840, 'terminer : le record est gardé ' + JSON.stringify(q.rec) + ' sous ' + q.cle);
  ok(q.gain >= q.live && q.gain > 0, `terminer : ${q.gain} XP gardés`);
  ok(q.compte === 'quit', 'terminer : le compte la note comme une partie quittée, pas perdue (' + q.compte + ')');
  ok(/Survivants/i.test(q.cap) && /Abattus/i.test(q.table) && /Fois à terre/i.test(q.table) && !/Ratio/i.test(q.table) && !/Alpha/.test(q.cap), 'résultats : ' + q.cap + ' / ' + q.table.slice(0, 120));
  ok(!!q.mate && new RegExp(q.mate + ' \\d+ \\d+ 1 1 ([2-9]|\\d\\d)').test(q.table), 'résultats : le compagnon a ses chutes, ses relevés et ses planches ' + q.mate);
  ok(q.tues === 5 && /M4A1 \+\d+ XP · 5 éliminations/.test(q.armes), `résultats : les ${q.tues} morts du M4A1 sont tous comptés (${q.armes.slice(0, 90)})`);
  ok(/Avec des équipiers$/.test(q.meta) && /Partie hors ligne : XP réduite de moitié/.test(q.note) && !/solo/i.test(q.note), 'résultats : pas solo non plus, ni dans la note de l’XP (' + q.meta + ')');
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '/fin-survie.png' });
  // ---- sans fin, avec limite, record au fil des vagues, page cachée
  const r = await page.evaluate(async () => {
    const out = {}, E = PL.ent, KEY = 'bl_surv_rec_v1', rec = () => JSON.parse(localStorage.getItem(KEY) || '{}')[survRecKey()] || null;
    const go = (lim) => { toMenu(); Settings.limitZombie = lim; startMatch({}); SV.t = 1e9; __run(1, () => { E.health = 1e9; }); };
    const end = () => { if (MATCH.state === 'finish') finDone(); return { titre: $('endTitle').textContent, cls: $('endTitle').className, sous: $('endScore').textContent, ruban: !!document.querySelector('#endStats .sv-rec'), ligne: (document.querySelector('#endStats .sv-old') || {}).textContent || '' }; };
    toMenu(); out.puce = __puce();
    go(0); SV.wave = 9; SVSTAT.bestWave = 8; SVSTAT.score = 4720; MATCH.time = 1100; out.s0 = MATCH.limit; survOver('loss'); out.sansFin = end();
    go(10); SV.wave = 3; SVSTAT.bestWave = 2; SVSTAT.score = 700; survOver('loss'); out.limite = end();
    // le record avance à la vague tenue ; à la fin, le bandeau du nouveau record quand même
    localStorage.removeItem(KEY); go(10); out.r0 = rec(); SV.wave = 2; SVSTAT.bestWave = 2; SVSTAT.score = 600; survOver('loss'); end(); out.r1 = rec();
    go(10); SV.wave = 5; SV.phase = 'wave'; SVSTAT.score = 1500; survWaveClear(); out.r2 = rec(); out.pasClos = SVSC.rec === null; survOver('loss'); out.bat = end(); out.r3 = rec();
    // seul pour de bon : solo partout ; et l'écran de chargement, avec et sans compagnons
    Settings.survMates = 0; go(10); pauseGame(); out.seul = $('pmSummary').querySelector('.ps-mt').innerText.replace(/\s+/g, ' '); resumeGame(); survOver('loss'); end(); out.seulFin = $('endMeta').textContent; toMenu();
    out.charge = [0, 2].map((n) => { Settings.survMates = n; const F = UI.flow = { online: false, map: CURMAP.id, deploy() {} }; menuLoading(F).catch(() => {}); UI.flow = null; return $('mlMode').textContent; }); $('matchload').classList.add('hidden'); Settings.survMates = 1;
    // page cachée en pleine vague : record et XP écrits, la partie continue
    go(10); SV.wave = 7; SV.phase = 'wave'; SV.comp = survWaveComp(7); SV.toSpawn = 3; SVSTAT.bestWave = 6; SVSTAT.score = 2600; E.zKills = 40; MATCH.time += 60; const px0 = ARS.px, live = arsLiveXp();
    window.dispatchEvent(new Event('pagehide')); out.cache = { rec: rec(), px: __px() - px0, live, memoire: ARS.px - px0, etat: MATCH.state };
    return out;
  });
  ok(r.puce.ecran === 'main' && r.puce.niveau > 1 && r.puce.dit === r.puce.vrai && r.puce.rond === String(r.puce.niveau), `retour au menu : la puce montre le niveau gagné (${r.puce.dit}, attendu ${r.puce.vrai})`);
  ok(r.s0 === 0 && r.sansFin.titre === '8 vagues tenues' && /draw/.test(r.sansFin.cls), `sans fin : « ${r.sansFin.titre} », « ${r.sansFin.sous} »`);
  ok(r.limite.titre === 'Défaite' && /enemy/.test(r.limite.cls), `dix vagues : « ${r.limite.titre} », « ${r.limite.sous} »`);
  ok(!r.r0 && r.r1 && r.r1.wave === 2 && r.r2 && r.r2.wave === 5 && r.r2.score >= 1500 && r.pasClos, 'record : il avance à la vague tenue ' + JSON.stringify([r.r1, r.r2]));
  ok(/solo/i.test(r.seul) && / · Solo$/.test(r.seulFin) && / · solo$/.test(r.charge[0]) && / · avec des équipiers$/.test(r.charge[1]), 'seul, ou avec des équipiers : le chargement, la pause et les résultats le disent pareil ' + JSON.stringify([r.seul, r.seulFin, r.charge]));
  ok(r.bat.ruban && r.r3.wave === 5, 'record : le bandeau vient quand même à la fin');
  ok(r.cache.rec.wave === 6 && r.cache.live > 0 && r.cache.px === r.cache.live && r.cache.memoire === 0 && r.cache.etat === 'playing', 'page cachée : record et XP écrits, la partie continue ' + JSON.stringify(r.cache));
  // ---- l'invite d'action et X à la manette
  const a = await page.evaluate(() => {
    const out = {}, E = PL.ent; toMenu(); Settings.limitZombie = 10; startMatch({}); SV.t = 1e9; __run(0.5, () => { E.health = 100; });
    // devant une ouverture sans vantail, en la regardant : on cherche une place d'où l'action de clouer est proposée
    SURV_RES.planks = 6; let found = false; const m = new V3();
    for (const op of SURV.open) {
      if (found || op.gate || survOpenWalled(op)) continue;
      survOpenNear(op, E.pos, m); const mx = m.x, mz = m.z;
      for (let k = 0; k < 24 && !found; k++) for (const d of [0.7, 1.1, 1.5]) {
        const an = k / 24 * TAU; E.pos.set(mx + Math.cos(an) * d, op.fl, mz + Math.sin(an) * d); PL.yaw = E.yaw = Math.atan2(E.pos.x - mx, E.pos.z - mz);
        const c = survActionAt(E); if (c && c.k === 'nail') { found = true; break; }
      }
    }
    E.vel.set(0, 0, 0);
    out.found = found; survActTick(0); out.hint = SACT.hint; survHud(); out.clavier = $('svAct').lastChild.innerHTML;
    // manette : chargeur entamé, puis plein
    const m0 = window.inputMode; PAD.seen = true; PAD.drive = true; const keep = TOUCH.on; out.mode = inputMode(); const w = curW();
    w.mag = Math.max(1, w.def.mag - 5); w.reserve = 90; survHud(); out.manette = $('svAct').lastChild.innerHTML;
    SACT.cur = null; E.arms.reload = null; PL.reload = null; padReloadUse(true); out.appui = { useT: PAD.useT, action: !!SACT.cur }; padReloadUse(false); out.bref = { recharge: !!(E.arms.reload || PL.reload), action: !!SACT.cur };
    E.arms.reload = null; PL.reload = null; E.busy = false; padReloadUse(true); padUseTick(0.2); padUseTick(0.2); out.tenu = { action: !!SACT.cur, k: SACT.cur && SACT.cur.k }; padReloadUse(false); out.relache = { recharge: !!(E.arms.reload || PL.reload), action: !!SACT.cur };
    SACT.cur = null; w.mag = w.def.mag; survHud(); out.plein = $('svAct').lastChild.innerHTML; padReloadUse(true); out.direct = !!SACT.cur; padReloadUse(false); PAD.drive = false; TOUCH.on = keep;
    return out;
  });
  ok(a.found && /<kbd/.test(a.clavier) && a.clavier.includes('E') && /Clouer/.test(a.clavier), 'invite au clavier : ' + a.clavier);
  ok(a.mode === 'pad' && /Maintenir/.test(a.manette) && /<kbd/.test(a.manette), 'invite à la manette, chargeur entamé : ' + a.manette);
  ok(a.appui.useT === 0 && !a.appui.action && a.bref.recharge && !a.bref.action, 'manette : X bref recharge devant une fenêtre à clouer ' + JSON.stringify([a.appui, a.bref]));
  ok(a.tenu.action && a.tenu.k === 'nail' && !a.relache.recharge, 'manette : X maintenu cloue ' + JSON.stringify([a.tenu, a.relache]));
  ok(!/Maintenir/.test(a.plein) && a.direct, 'manette : chargeur plein, X cloue tout de suite');
  const er = logs.filter((l) => l.includes('pageerror')); ok(!er.length, 'aucune erreur de page' + (er.length ? ' : ' + er[0] : ''));
  await g.browser.close();
}

async function garde() {
  const g = await openGame({ w: 640, h: 360, noHdri: true, settings: { quality: 'low', lang: 'fr', map: 'sable', mode: 'tdm', difficulty: 1 }, page: process.env.PAGE });
  const { page } = g;
  await page.evaluate(TOOLS);
  const r = await page.evaluate(() => {
    const out = {}; startMatch({}); __run(2); let dessins = 0; const R0 = composer.render; composer.render = () => { dessins++; };
    const step = (n) => { let boum = 0; for (let i = 0; i < n; i++) { try { frame(performance.now()); } catch (e) { boum++; } } return boum; };
    out.strict = window.GAME_STRICT; const U0 = updateUnits; window.updateUnits = () => { throw new Error('panne simulée'); };
    out.bancs = step(3); window.GAME_STRICT = false; dessins = 0; const t0 = MATCH.time; $('msg').textContent = '';
    out.levees = step(70); out.dessins = dessins; out.temps = MATCH.time - t0; out.message = $('msg').textContent; window.updateUnits = U0;
    // un bot en faute : les autres bougent, lui revient
    const B0 = updateBot, bad = entities.find((e) => !e.isPlayer && e.alive), others = entities.filter((e) => !e.isPlayer && e !== bad && e.alive), p0 = others.map((e) => e.pos.clone());
    window.updateBot = (b, d, t) => { if (b === bad && b.failN !== undefined && !out.retire) throw new Error('bot en panne'); if (b === bad && !out.vu) { out.vu = 1; b.failN = 0; throw new Error('bot en panne'); } B0(b, d, t); };
    for (let i = 0; i < 45; i++) { matchTick(1 / 30, false); if (!bad.alive && !out.retire) out.retire = i; }
    out.bougent = others.filter((e, i) => e.pos.distanceTo(p0[i]) > 0.3).length; out.autres = others.length; window.updateBot = B0;
    __run(5); out.revenu = bad.alive; composer.render = R0; window.GAME_STRICT = true;
    return out;
  });
  ok(r.strict === true && r.bancs === 3, 'mode banc : l’erreur passe (' + r.bancs + ' sur 3)');
  ok(r.levees === 0 && r.dessins === 70 && r.temps > 0, `garde : 70 images dessinées malgré la panne, le temps avance (${r.temps.toFixed(2)} s)`);
  ok(/Un problème est survenu/.test(r.message), 'garde : le joueur est prévenu (« ' + r.message + ' »)');
  ok(r.bougent >= r.autres - 3 && r.retire >= 20, `bot en faute : ${r.bougent} des ${r.autres} autres avancent, il est retiré après ${r.retire} images`);
  ok(r.revenu, 'bot en faute : il réapparaît');
  await g.browser.close();
}

(async () => {
  if (!want || want === 'equipe') { console.log('ÉQUIPE'); await equipe(); }
  if (!want || want === 'survie') { console.log('SURVIE'); await survie(); }
  if (!want || want === 'garde') { console.log('GARDE'); await garde(); }
  console.log(fails.length ? 'ÉCHEC (' + fails.length + ')\n  ' + fails.join('\n  ') : 'parcours : rien à signaler');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
