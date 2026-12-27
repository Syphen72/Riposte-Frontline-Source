/* Un joueur de la 6.4.0 ouvre la 6.5.0 : node ancien.js [page.html] [dossier d'images]
   La page s'ouvre avec ce que la 6.4.0 avait gardé dans le navigateur (des réglages tous changés, X prise par une autre action, 18 970 XP) :
   - rien ne change de ce qu'il avait choisi : la difficulté, la souris, et la lunette, qui garde sa vitesse d'avant ;
   - Désigner prend une touche libre, rangée à part : parmi les touches enregistrées, aucune action que la 6.4.0 ne connaît pas (elle s'arrêtait dessus) ;
   - l'éditeur des touches répond à la deuxième visite comme à la première, dit qu'une touche est réservée, et une ligne quittée sans choisir ne prend
     pas la touche suivante, ni au menu ni en reprenant la partie ; les deux listes (menu et pause) se relisent l'une l'autre ; échange et remise à zéro ;
     une action inconnue, écrite par une version plus récente, ne le bloque pas ;
   - revenu un temps à la 6.4.0, il a donné la touche de Désigner à une autre action : Désigner va ailleurs ;
   - au décompte du départ il lit un conseil ; un débutant lit les commandes, trois fois ;
   - aucune erreur de page. */
const { openGame } = require('./common');
let bad = 0, n = 0;
const say = (ok, m, d = '') => { n++; if (!ok) bad++; console.log((ok ? 'ok     ' : 'ECHEC  ') + m + (d !== '' ? ' : ' + d : '')); };
// les réglages d'un joueur de la 6.4.0 (version 9), loin des valeurs par défaut ; X sert à « Action »
const S640 = { sv: 9, quality: 'low', dynres: false, eco: false, sens: 1.35, fov: 74, adsMul: 1.4, difficulty: 2, mode: 'dom', map: 'givre', limit: 100, limitDom: 250, minutes: 15, limitZombie: 20, survMates: 1, survNoir: true, volume: 0.35, music: 0.1, voice: false,
  nadeArc: false, invertY: true, allyMarks: false, hudScale: '1.15', killcam: 'final', adsToggle: true, padSens: 1.6, padRun: 'hold', padCurve: 'linear', padVib: false, aimAssist: 'off', loadout: 2, lang: 'en', binds: { use: 'KeyX', knife: 'KeyB', nade: 'KeyN' } };
const ACT640 = ['fwd', 'back', 'left', 'right', 'jump', 'sprint', 'crouch', 'crouchT', 'reload', 'w1', 'w2', 'swap', 'knife', 'nade', 'use', 'inspect', 'grapple', 'ks1', 'ks2', 'ks3', 'board'];
(async () => {
  const t0 = Date.now(), { browser, page, logs } = await openGame({ page: process.argv[2] || process.env.PAGE, w: 1280, h: 720, settings: S640, noMap: true });
  page.setDefaultTimeout(120000); // (la première image d'une partie prépare ses matériaux : plus de 30 s sans carte graphique, sur un PC chargé)
  const E = (f, a) => page.evaluate(f, a), prete = () => page.waitForFunction(() => typeof MATCH !== 'undefined' && MATCH.state === 'menu', null, { timeout: 600000, polling: 300 });
  try {
    // son XP, comme la 6.4.0 l'écrivait ; ni carrière ni compte de décomptes : ils n'existaient pas. Puis il revient
    await E(() => { GPUX.halt = true; ARS.px = 18970; localStorage.setItem(ARS_KEY, JSON.stringify(arsSnapshot())); localStorage.removeItem(CARR_KEY); localStorage.removeItem(TIP.key); });
    await page.waitForTimeout(800); // (machine très chargée : une page neuve peut lire le stockage avant que l'ancienne ait fini de l'écrire)
    await page.reload(); await prete(); await E(() => { GPUX.halt = true; });

    let r = await E((S) => ({ autres: Object.keys(S).filter((k) => JSON.stringify(Settings[k]) !== JSON.stringify(S[k])).map((k) => k + ' ' + JSON.stringify(S[k]) + ' devenu ' + JSON.stringify(Settings[k])), lunette: Settings.scopeMul, debut: FIRST_RUN, xp: ARS.px, range: (JSON.parse(localStorage.getItem(ARS_KEY) || '{}')).px }), S640);
    say(!r.autres.length, 'chacun de ses ' + Object.keys(S640).length + ' réglages est resté le sien', r.autres.join(', '));
    say(r.lunette === 1 && !r.debut && r.xp === 18970, 'la lunette garde sa vitesse, il n\u0027est pas pris pour un nouveau, son XP est là', JSON.stringify(r));

    const rangees = () => E((L) => { const s = JSON.parse(localStorage.getItem('dc_settings') || '{}'); return { inconnues: Object.keys(s.binds || {}).filter((k) => !L.includes(k)), binds: s.binds, ping: bindOf('ping'), autres: L.filter((a) => bindOf(a) === bindOf('ping')) }; }, ACT640);
    await E(() => saveSettings()); r = await rangees();
    say(r.ping !== 'KeyX' && !r.autres.length && !r.inconnues.length, 'X reste à « Action », Désigner va sur une touche libre, et la 6.4.0 peut relire ces touches', JSON.stringify(r));

    // l'éditeur des touches : la rangée d'une action, l'onglet montré autant de fois qu'on veut, de vraies touches
    const onglet = (fin) => E((fin) => { const T = [...OPTS[0].root.querySelector('.tabs').children]; T[fin ? T.length - 1 : 0].click(); }, fin), visite = async () => { await onglet(false); await onglet(true); };
    const clic = (a) => E((a) => { const i = BIND_DEFS.findIndex((d) => d[0] === a); document.querySelectorAll('#optMenu .binds .kp button')[i].click(); }, a);
    const lit = (a) => E((a) => { const i = BIND_DEFS.findIndex((d) => d[0] === a), b = document.querySelectorAll('#optMenu .binds .kp button')[i]; return { affiche: b.textContent, touche: bindOf(a), attend: BIND.capture }; }, a);
    await E(() => { bindReset(); uiGo('options'); });
    for (const [k, c] of [['j', 'KeyJ'], ['k', 'KeyK'], ['y', 'KeyY']]) { await visite(); await clic('reload'); await page.keyboard.press(k); r = await lit('reload'); say(r.affiche === k.toUpperCase() && r.touche === c && !r.attend, `éditeur, visite ${'jky'.indexOf(k) + 1} : la ligne prend la touche et l'affiche`, JSON.stringify(r)); }
    await visite(); await clic('reload'); await page.keyboard.press('p'); r = await E(() => [...document.querySelectorAll('#optMenu .hint')].some((e) => e.textContent === _t('Cette touche est réservée (Échap, P, T, Entrée, flèches et touches de fonction).')) && BIND.capture === 'reload' && document.querySelector('#optMenu .kb.wait').textContent === _t('Touche réservée')); say(r, 'une touche réservée : la ligne le dit, le bas de la liste aussi, et elle attend encore');
    if (process.argv[3]) { require('fs').mkdirSync(process.argv[3], { recursive: true }); await page.screenshot({ path: process.argv[3] + '/touches.png' }); }
    await page.keyboard.press('Escape'); r = await lit('reload'); say(r.touche === 'KeyY' && !r.attend && r.affiche === 'Y', 'Échap annule', JSON.stringify(r));
    await E(() => bindReset()); await visite(); await clic('reload'); await onglet(false); await E(() => uiGo('main')); await page.keyboard.press('w');
    r = await E(() => ({ avancer: bindOf('fwd'), recharger: bindOf('reload'), attend: BIND.capture })); say(r.avancer === 'KeyW' && r.recharger === 'KeyR' && !r.attend, 'une ligne quittée sans choisir ne prend pas la touche suivante', JSON.stringify(r));
    await E(() => uiGo('options')); await visite(); r = await lit('reload'); say(r.affiche === 'R', 'et elle ne dit plus « Appuyez sur une touche »', JSON.stringify(r));

    // les Options rouvertes sur le même onglet : la liste n'est pas refaite
    await clic('reload'); await E(() => uiGo('main')); await page.keyboard.press('w'); await E(() => uiGo('options')); r = await lit('reload'); await clic('reload'); await page.keyboard.press('l'); const suite = await lit('reload');
    say(r.affiche === 'R' && !r.attend && suite.affiche === 'L' && suite.touche === 'KeyL', 'Options rouvertes sur le même onglet : la ligne quittée montre sa touche, et se change', JSON.stringify([r, suite])); await E(() => bindReset()); await visite();

    // Désigner : changée, échangée, remise ; toujours hors des touches que lit la 6.4.0
    await clic('ping'); await page.keyboard.press('j'); const un = await rangees(); await visite(); await clic('reload'); await page.keyboard.press('j'); const deux = await rangees(), rech = await E(() => bindOf('reload')); await E(() => bindReset()); const trois = await rangees();
    say(un.ping === 'KeyJ' && deux.ping === 'KeyR' && rech === 'KeyJ' && trois.ping === 'KeyX' && ![...un.inconnues, ...deux.inconnues, ...trois.inconnues].length, 'Désigner se change, s\u0027échange avec une autre action et se remet, rangée à part', JSON.stringify([un.ping, deux.ping, rech, trois.ping]));
    r = await E(() => { Settings.binds.demain = 'KeyO'; const ok = bindSet('reload', 'KeyL'), out = [ok, bindOf('reload'), Settings.binds.demain]; bindReset(); return out; }); say(r[0] === true && r[1] === 'KeyL' && r[2] === 'KeyO', 'une action inconnue, venue d\u0027une version plus récente, ne bloque rien', JSON.stringify(r));

    // le décompte du départ
    r = await E(() => {
      const go = (px) => { localStorage.removeItem(TIP.key); localStorage.removeItem(CARR_KEY); CARR.d = null; ARS.px = px; MATCH.mode = 'tdm'; const L = []; for (let i = 0; i < 4; i++) { tipCountdown(); L.push($('cdKeys').classList.contains('one') ? 'conseil' : 'commandes'); } return L.join(' '); };
      const out = [go(0), go(18970)]; ARS.px = 18970; CARR.d = null; return out;
    });
    say(r[0] === 'commandes commandes commandes conseil', 'un débutant lit les commandes à ses trois premiers décomptes', r[0]); say(r[1] === 'conseil conseil conseil conseil', 'un habitué lit tout de suite un conseil', r[1]);
    // les vignettes d'armes d'abord : sans carte graphique, la première bloque la page une demi-minute, et elle se dessine aussi pendant la pause
    await E(() => uiGo('main')); await page.waitForFunction(() => VTHUMB.ready && !VTHUMB.busy, null, { timeout: 600000, polling: 1000 }).catch(() => console.log('vignettes encore en cours'));
    // en partie, avec de vrais clics : la pause a sa propre liste
    const rang = (o, a) => E(([o, a]) => `#${o} .binds .kp:nth-child(${BIND_DEFS.findIndex((d) => d[0] === a) + 1}) .kb`, [o, a]), lu = async (o, a) => { const q = await rang(o, a); return E(([q, a]) => ({ affiche: document.querySelector(q).textContent, touche: bindOf(a), attend: BIND.capture }), [q, a]); };
    await E(async () => { LOCK.fallback = true; bindReset(); Object.assign(Settings, { map: 'sable', mode: 'tdm' }); await mapEnsure('sable'); startMatch({}); pauseGame(); });
    await page.click('#pause [data-pm="options"]'); await page.click('#optPause .tabs button:last-child'); await page.click(await rang('optPause', 'reload')); await page.click('#resumeBtn'); await page.keyboard.down('w');
    r = await E(() => { const A = PL.ent, p = A.pos.clone(); let m = 0; for (let i = 0; i < 45; i++) { A.health = 1e9; A.alive = true; matchTick(1 / 30, true); m = Math.max(m, Math.hypot(A.pos.x - p.x, A.pos.z - p.z)); } return { etat: MATCH.state, metres: +m.toFixed(1), avancer: bindOf('fwd'), recharger: bindOf('reload') }; }); await page.keyboard.up('w');
    say(r.etat === 'playing' && r.metres > 3 && r.avancer === 'KeyW' && r.recharger === 'KeyR', 'une ligne en attente, puis « Reprendre » : W fait avancer', JSON.stringify(r));
    await E(() => pauseGame()); await page.click('#pause [data-pm="options"]'); await page.click(await rang('optPause', 'reload')); await page.keyboard.press('j'); const pause = await lu('optPause', 'reload');
    await E(() => toMenu()); await page.click('#scr-main [data-go="options"]'); const menu = await lu('optMenu', 'reload'); await page.click(await rang('optMenu', 'reload')); await page.keyboard.press('k'); const apres = await lu('optMenu', 'reload');
    say(pause.affiche === 'J' && menu.affiche === 'J' && apres.affiche === 'K' && apres.touche === 'KeyK' && !apres.attend, 'la touche changée en pause se lit au menu, où la liste répond encore', JSON.stringify([pause, menu, apres]));

    // revenu un temps à la 6.4.0 : la touche de Désigner y a été donnée à une autre action
    const retour = []; for (const plus of [{ binds: { use: 'KeyX', reload: 'KeyB' }, pingKey: 'KeyB' }, { binds: { reload: 'KeyB' }, pingKey: 'KeyB' }, { binds: { use: 'KeyX' }, pingKey: 'KeyJ' }]) { await page.addInitScript((s) => localStorage.setItem('dc_settings', s), JSON.stringify(Object.assign({}, S640, plus))); await page.reload(); await prete(); retour.push(await E(() => bindOf('ping') + ' ' + keyCanon(bindOf('ping')) + ' ' + bindOf('reload'))); }
    say(retour.join() === 'KeyN KeyX KeyB,KeyX KeyX KeyB,KeyJ KeyX KeyR', 'Désigner cède la touche prise entre-temps, et garde la sienne sinon', retour.join(', '));
    const e = logs.filter((l) => /pageerror/.test(l)); say(!e.length, 'aucune erreur de page', e.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { bad++; console.log('ECHEC  le banc s\u0027est arrêté : ' + String((e && e.stack) || e).slice(0, 900)); } finally { await browser.close(); }
  console.log(bad ? `\n${bad} échec(s) sur ${n}` : `\ntout est bon : ${n} vérifications (${((Date.now() - t0) / 1000).toFixed(0)} s)`); process.exit(bad ? 1 : 0);
})();
