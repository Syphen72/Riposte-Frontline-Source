/* Arriver en cours de partie, et perdre l'hôte (src/09c-net.js, 09la-parcours.js) : node arrivee-reseau.js   (PAGE=autre version)
   Deux pages du jeu, deux parties complètes, reliées par un faux PeerJS (comme survie-reseau.js, qui explique le procédé). Vérifie :
   - ARRIVÉE EN ROUTE : l'hôte joue seul avec des bots ; l'invité prend la place d'un bot qui avait déjà des éliminations. Même score chez les deux à
     l'arrivée, puis après des éliminations de l'invité (jusqu'à la 6.5.1, celles du bot parti manquaient chez lui) ; le salon lui dit que la partie est en
     cours, pas d'attendre ;
   - MÊME VAINQUEUR : dans une partie que ces éliminations décident, et avec une élimination de l'invité encore en route, les deux annoncent le même score ;
     l'horloge de l'invité arrive la première à zéro, il attend l'annonce de l'hôte (jusqu'à la 6.5.1, il concluait avec son propre score) ;
   - DOMINATION : le point qui atteint la limite part avec l'annonce ; même score, même vainqueur (jusqu'à la 6.5.1, l'invité en était resté au point d'avant),
     et chacun reçoit l'XP de son résultat ;
   - CHACUN POUR SOI : l'hôte gagne en abattant l'invité ; sa dernière élimination part avant l'annonce ;
   - PARTIE ARRÊTÉE par l'hôte avant la fin : l'invité lit que c'est lui, pas que le temps est écoulé ; la suivante, finie au temps, le dit ;
   - RÉSULTATS : l'hôte ferme le salon pendant que l'invité lit ses résultats ; ils restent, la raison remplace le minuteur, le bouton mène au menu
     (jusqu'à la 6.5.1, l'invité se retrouvait au menu principal) ; comme en solo, l'image derrière n'est plus dessinée au bout de 15 s ;
   - LANCEMENT ANNULÉ : la carte de l'hôte ne se charge pas ; l'invité lit qu'il a annulé la partie, pas qu'elle s'est finie sans lui ; phrase effacée ensuite ;
   - PARTIE FINIE SANS LUI : elle se décide pendant que l'invité y entre, ou l'attend au salon. Dès l'annonce de l'hôte, elle ne se rejoint plus, et celui qui y
     entrait lit pourquoi ; il le lit encore quand l'hôte est revenu au salon. La suivante part avec les deux ;
   - MESSAGES CROISÉS : l'invité touche « Rejoindre » à l'instant où la partie se décide ; il entre au salon pendant l'annonce ; il quitte ses résultats à
     l'instant où l'hôte relance (jusqu'à la 6.5.1, l'hôte le retirait alors de la nouvelle partie, où il restait figé) ;
   - PARTI LE PREMIER : l'invité retourne au salon pendant l'annonce ; les résultats de l'hôte le montrent avec ses éliminations, sans bot à zéro ;
   - ONGLET CACHÉ : la dernière relecture de l'hôte n'avance pas ; un court instant, elle l'attend ; plus longtemps, la partie se ferme sans lui ;
   - DISCUSSION : les messages lus en partie ne sont pas annoncés comme non lus au salon ; un message reçu pendant la pause, ou au salon, l'est ; le sien jamais ;
   - EXCLU pendant qu'il lit ses résultats : de même que l'hôte parti ;
   - ANNONCE : l'hôte se tait, puis disparaît ; l'invité, son temps écoulé, l'attend trois secondes, annonce lui-même la fin, et les résultats s'ouvrent dès que
     la liaison est perdue, avec les douze soldats ;
   - EN PLEINE PARTIE : l'hôte disparaît ; l'invité garde son XP, lit pourquoi il est revenu au menu, et son Profil ne parle pas d'abandon ;
   - ORDINATEUR LENT : une étape de la carte bloque un onglet plus de trente secondes ; ni l'hôte ni l'invité ne le croit parti. Muet deux minutes, ou carte
     prête et muet trente secondes : si.
   C'est une simulation : pas de vrai réseau (latence, pertes) ; elle vérifie les messages et leur effet de part et d'autre. */
const { openGame } = require('./common');
const MOCK = `
  window.NET_RELAY_URL = '';
  window.__net = { out: [], conns: {}, peer: null };
  class MockConn {
    constructor(remote, id) { this.peer = remote; this.open = false; this._h = {}; this._id = id; this.metadata = {}; this.reliable = true; this.serialization = 'json'; this.label = id; }
    on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; }
    off() { return this; }
    emit(e, ...a) { for (const f of this._h[e] || []) { try { f(...a); } catch (err) { console.error('mock ' + e + ' ' + (err && err.stack || err)); } } }
    send(m) { if (this.open) window.__net.out.push({ c: this._id, m: JSON.stringify(m) }); }
    close() { if (!this.open) return; this.open = false; window.__net.out.push({ c: this._id, close: 1 }); this.emit('close'); }
  }
  class MockPeer {
    constructor(id, opts) { if (typeof id !== 'string') id = 'cli' + Math.random().toString(36).slice(2, 8); this.id = id; this._h = {}; this.destroyed = false; this.disconnected = false; window.__net.peer = this; setTimeout(() => this.emit('open', id), 30); }
    on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; }
    off() { return this; }
    emit(e, ...a) { for (const f of this._h[e] || []) { try { f(...a); } catch (err) { console.error('mockpeer ' + e + ' ' + (err && err.stack || err)); } } }
    connect(remote) { const id = 'k' + Math.random().toString(36).slice(2, 9), c = new MockConn(remote, id); window.__net.conns[id] = c; window.__net.out.push({ connect: id, from: this.id, to: remote }); return c; }
    destroy() { this.destroyed = true; for (const c of Object.values(window.__net.conns)) c.close(); } disconnect() { this.disconnected = true; } reconnect() { this.disconnected = false; }
  }
  window.Peer = MockPeer; window.__MockConn = MockConn;
`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const fails = [], ok = (c, m, d) => { if (!c) fails.push(m); console.log(`${c ? 'ok    :' : 'ECHEC :'} ${m}${d === undefined ? '' : ' ' + JSON.stringify(d)}`); };
  const ouvre = (lang) => openGame({ w: 480, h: 270, noHdri: true, init: MOCK, page: process.env.PAGE, settings: { quality: 'low', map: 'sable', mode: 'tdm', limit: 75, minutes: 10, difficulty: 1, killcam: 'none', lang } });
  const [A, B] = await Promise.all([ouvre('fr'), ouvre('en')]), H = A.page, C = B.page, pages = [H, C]; // l'hôte joue en français, l'invité en anglais
  for (const p of pages) await p.waitForFunction(() => VTHUMB.ready && !VTHUMB.busy, null, { timeout: 600000, polling: 1000 }).catch(() => console.log('vignettes encore en cours')); // (fin-reseau.js)
  await Promise.all(pages.map((p) => p.evaluate(() => mapEnsure(Settings.map))));
  const relay = async () => {
    for (let k = 0; k < 2; k++) {
      const src = pages[k], dst = pages[1 - k];
      for (const it of await src.evaluate(() => window.__net.out.splice(0))) {
        if (it.connect) {
          await dst.evaluate((it) => { const P = window.__net.peer; if (!P || P.id !== it.to) return; const c = new window.__MockConn(it.from, it.connect); window.__net.conns[it.connect] = c; c.open = true; P.emit('connection', c); setTimeout(() => c.emit('open'), 0); }, it);
          await src.evaluate((id) => { const c = window.__net.conns[id]; if (c) { c.open = true; setTimeout(() => c.emit('open'), 0); } }, it.connect);
        } else if (it.close) await dst.evaluate((id) => { const c = window.__net.conns[id]; if (c && c.open) { c.open = false; c.emit('close'); } }, it.c);
        else await dst.evaluate((it) => { const c = window.__net.conns[it.c]; if (c && c.open) c.emit('data', JSON.parse(it.m)); }, it);
      }
    }
  };
  const until = async (p, f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { await relay(); if (await p.evaluate(f)) return true; await wait(60); } console.log('attente dépassée : ' + String(f)); return false; };
  const both = (f) => Promise.all(pages.map((p) => p.evaluate(f)));
  /* Les parties avancent par matchTick, sans image (GPUX.halt) ; personne ne tue les deux joueurs, qui ne bougent pas */
  const play = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { await both(() => { for (let k = 0; k < 3; k++) if (['playing', 'paused', 'finish'].includes(MATCH.state)) { if (PL.ent.alive) PL.ent.health = 1e9; matchTick(1 / 30, true); } }); await relay(); } };
  /* Chargement, choix de la classe : ceux de L se déploient ; rend vrai une fois en jeu */
  const enJeu = async (L) => {
    for (let i = 0; i < 1200; i++) {
      await relay(); const S = await Promise.all(L.map((p) => p.evaluate(() => { if (MATCH.state === 'menu') { GPUX.halt = false; if (UI.screen === 'deploy' && !UI.busy) menuDeploy(); } return MATCH.state === 'playing' && NET.on; })));
      if (S.every(Boolean)) { for (const p of L) await p.evaluate(() => { GPUX.halt = true; LOCK.fallback = true; }); return true; }
      await wait(150);
    }
    return false;
  };
  const salon = async () => { await both(() => { if (MATCH.state !== 'menu') toMenu('main'); if (NET.role !== 'off') netReset(); }); await relay(); await H.evaluate(() => netHost({})); await until(H, () => NET.joined, 30000); return H.evaluate(() => NET.code); };
  const rejoint = async (code) => { await C.evaluate((c) => netJoinLobby(c), code); return until(C, () => NET.joined, 30000); };
  /* Une partie à deux, jusqu'à l'annonce de sa fin (au temps) */
  const partie = async () => { await rejoint(await salon()); await until(H, () => NET.players.size === 2, 30000); await H.evaluate(() => netLaunch()); ok(await enJeu(pages), 'la partie démarre chez les deux'); await play(1); };
  const auTemps = async () => { await H.evaluate(() => { MATCH.timeLeft = 0.01; }); for (let i = 0; i < 20 && (await C.evaluate(() => MATCH.state)) === 'playing'; i++) await play(0.1); };
  const score = () => ({ score: MATCH.score.slice(), partis: NET.goneK.slice(), n: entities.filter((e) => e === PL.ent || e.isRemote || e.netBot).length });
  /* Le score part de l'hôte toutes les 66 ms, en temps réel : ce banc, qui avance le jeu par à-coups, lui laisse deux secondes au plus pour arriver (ms : ce qu'il a fallu) */
  const memes = async (quand) => {
    const t = Date.now(); let h, c; for (;;) { [h, c] = await both(score); if ((h.score.join() === c.score.join() && h.n === c.n) || Date.now() - t > 2000) break; await wait(20); await play(0.1); }
    ok(h.score.join() === c.score.join() && h.n === c.n, `${quand} : même score chez les deux, mêmes participants`, { hote: h, invite: c, ms: Date.now() - t }); return h;
  };
  const resultats = () => ({ etat: MATCH.state, fige: endStill(PARC.endT + 1), ecran: UI.screen, ouverts: $('end').classList.contains('show'), annonce: $('fin').classList.contains('show'), texte: $('endTimer').textContent, barre: getComputedStyle($('end').querySelector('.end-tbar')).display, bouton: $('againBtn').textContent, soldats: $('endT0').querySelectorAll('tbody tr').length + $('endT1').querySelectorAll('tbody tr').length, score: MATCH.score.slice() });
  /* L'invité qui lit ses résultats : ils ne se ferment pas, même longtemps après ; le bouton mène au menu principal */
  const lit = async (quoi, raison) => {
    await until(C, () => !$('fin').classList.contains('show'), 2000); // (l'annonce s'efface en une demi-seconde ; si elle restait, r.annonce le dirait)
    const r = await C.evaluate(resultats), apres = await C.evaluate(() => { for (let i = 0; i < 90; i++) updateEnd(1); return MATCH.state; });
    const menu = await C.evaluate(() => { $('againBtn').click(); return [MATCH.state, UI.screen]; });
    ok(r.etat === 'ended' && r.fige && r.ouverts && !r.annonce && raison.test(r.texte) && r.barre === 'none' && r.bouton === 'Main menu' && apres === 'ended', `${quoi} : les résultats de l'invité restent, et disent pourquoi`, { ...r, apres });
    ok(menu.join() === 'menu,main', `${quoi} : le bouton mène au menu`, menu); return r;
  };
  const PERDU = /^The host closed the lobby or the connection was lost\.$/;
  try {
    // ---------- ARRIVÉE EN ROUTE ----------
    const code = await salon(); await H.evaluate(() => netLaunch()); ok(await enJeu([H]), 'l\'hôte joue seul, avec des bots'); await play(1);
    await H.evaluate(() => { for (const e of entities) if (e.netBot) e.kills = e.team ? 4 : 3; }); await play(0.3);
    await rejoint(code); await until(C, () => NET.phase === 'playing', 20000); const bouton = await C.evaluate(() => { const b = $('netStart'); const r = [b.textContent, b.disabled, $('netStatus').textContent]; b.click(); return r; });
    ok(bouton[0] === 'Join the match' && !bouton[1] && /^A match is running in this lobby\./.test(bouton[2]), 'l\'invité au salon lit que la partie est en cours, et peut la rejoindre', bouton); ok(await enJeu([C]), 'l\'invité entre dans la partie en cours'); await play(1);
    const s0 = await memes('à l\'arrivée'); ok(s0.partis[1] >= 4, 'le bot remplacé avait bien des éliminations', s0.partis);
    await C.evaluate(() => { PL.ent.kills += 3; }); await play(0.6); await memes('après trois éliminations de l\'invité');
    // ---------- MÊME VAINQUEUR ----------
    // (Bravo gagne de deux points, dont les quatre du bot parti ; et l'invité vient d'en faire une que l'hôte ne sait pas encore)
    await H.evaluate(() => { const d = MATCH.score[1] - 2 - MATCH.score[0], b = entities.find((e) => e.netBot && e.team === (d >= 0 ? 0 : 1)); b.kills += Math.abs(d); }); await play(0.4); const avant = await memes('avant la fin');
    const at = await C.evaluate(() => { PL.ent.kills++; MATCH.timeLeft = 0.001; for (let i = 0; i < 6; i++) matchTick(1 / 30, true); return MATCH.state; }); ok(at === 'playing', 'l\'invité, son temps écoulé, attend l\'annonce de l\'hôte', at);
    await H.evaluate(() => { MATCH.timeLeft = 0.001; matchTick(1 / 30, true); }); await relay(); await play(0.2);
    const F = await both(() => ({ etat: MATCH.state, mot: $('finWord').textContent, vainqueur: MATCH.fin && MATCH.fin.out.winner, score: MATCH.score.slice(), phrase: $('finSub').textContent }));
    ok(F[0].vainqueur === 1 && F[1].vainqueur === 1 && F[0].mot === 'Défaite' && F[1].mot === 'Victory' && F[0].score.join() === F[1].score.join(), 'la fin : même score, même vainqueur', { avant: avant.score, hote: F[0], invite: F[1] });
    // ---------- L'HÔTE FERME LE SALON PENDANT LES RÉSULTATS ----------
    await both(() => { if (MATCH.state === 'finish') finDone(); }); const mi = await C.evaluate(resultats); ok(mi.etat === 'ended' && !mi.fige && mi.bouton === 'Back to lobby' && mi.barre !== 'none' && /^Back to lobby in \d+ s$/.test(mi.texte), 'résultats : le minuteur du retour au salon', mi);
    await H.evaluate(() => { toMenu(); netQuit(); }); await relay(); await wait(200); await lit('l\'hôte ferme le salon', PERDU);
    // ---------- DOMINATION ----------
    await both(() => { Settings.mode = 'dom'; }); await partie(); await H.evaluate(() => { MATCH.score = [MATCH.limit - 1, MATCH.limit - 1]; DOM.acc[0] = DOM.acc[1] = 0; for (const p of DOM.pts) { p.v = -1; p.owner = 1; } }); await play(0.3);
    const d0 = await C.evaluate(() => [MATCH.mode, MATCH.score.join(), MATCH.limit].join()); await both(() => { window.__px = ARS.px; ARS.t0 = MATCH.time - 65; PL.ent.kills = 2; PL.ent.assists = 0; PL.hsKills = 0; }); await H.evaluate(() => { DOM.acc[1] = 0.999; for (let i = 0; i < 6 && MATCH.state === 'playing'; i++) matchTick(1 / 30, true); }); await relay(); await play(0.2);
    const D = await both(() => [$('finWord').textContent, $('finKick').textContent, MATCH.score.join('-')]); await both(() => { Settings.mode = 'tdm'; });
    ok(/^dom,(\d+),\1,/.test(d0) && D[0][0] === 'Défaite' && D[1][0] === 'Victory' && D[0][1] === 'Score atteint' && D[1][1] === 'Score reached' && D[0][2] === D[1][2], 'domination : le dernier point est au score des deux, même vainqueur', { avant: d0, hote: D[0], invite: D[1] });
    await both(() => { if (MATCH.state === 'finish') finDone(); }); const gx = await both(() => [MATCH.state, ARS.px - window.__px, carr().r[0].result, carr().r[0].xp].join());
    ok(gx.join(' ') === 'ended,220,loss,220 ended,370,win,370', 'chacun a l\'XP de son résultat (deux éliminations, une minute, la partie finie, la victoire)', gx); // (2 x 50 + 20 + 100, et 150 pour le vainqueur)
    // ---------- CHACUN POUR SOI ----------
    // (l'hôte apprend de sa victime qu'il l'a tuée ; son dernier état vient de partir, le suivant n'est dû que dans 66 ms : l'annonce, elle, part à l'image d'après)
    await both(() => { Settings.mode = 'ffa'; }); await partie(); const lim = await H.evaluate(() => { PL.ent.kills = MATCH.limit - 1; return [MATCH.mode, MATCH.limit].join(); }); await play(0.6);
    await C.evaluate(() => { killEnt(PL.ent, NET.remotes.get(NET.hostId), 'M4A1', false, new V3(0, 0, 1)); matchTick(1 / 30, true); }); await relay(); await H.evaluate(() => { for (let i = 0; i < 6 && MATCH.state === 'playing'; i++) { NET.lastPub = performance.now(); matchTick(1 / 30, true); } }); await relay(); await play(0.2);
    const U = await both(() => [MATCH.fin && MATCH.fin.out.result, $('finKick').textContent, $('finSub').textContent].join(' | ')), N = lim.split(',')[1], nh = await H.evaluate(() => NET.nick); await both(() => { Settings.mode = 'tdm'; if (MATCH.state === 'finish') finDone(); });
    ok(lim.startsWith('ffa,') && U[0] === `win | Limite d'éliminations atteinte | Vous gagnez avec ${N} éliminations` && U[1].startsWith(`loss | Kill limit reached | ${nh} wins with ${N} kills, you finish `), 'chacun pour soi, l\'hôte gagne en abattant l\'invité : même vainqueur, même compte chez les deux', { limite: lim, hote: U[0], invite: U[1] });
    // ---------- LANCEMENT ANNULÉ ----------
    await rejoint(await salon()); await until(H, () => NET.players.size === 2, 30000);
    await H.evaluate(() => { MATCH.score = [75, 60]; window.__me = mapEnsure; mapEnsure = () => Promise.reject(new Error('essai')); NET.players.get(NET.me).ld = 40; netLaunch(); }); /* (un hôte à 40 % : sinon l'invité, prêt, ferait partir la partie) */ await until(C, () => /canceled|before you got in/.test($('netStatus').textContent), 30000);
    const ann = await C.evaluate(() => [$('netStatus').textContent, UI.screen, NET.phase]), msg = await H.evaluate(() => { const m = netEndMsg(); mapEnsure = window.__me; menuLoadBack(); return [UI.screen, NET.phase, m.fs === undefined, (m.sr || []).join()]; });
    ok(ann.join() === 'The host canceled the match.,multi,lobby' && msg.join() === 'multi,lobby,true,,0,0', 'la carte de l\'hôte ne se charge pas : l\'invité lit que la partie est annulée, sans le score d\'avant', { invite: ann, hote: msg });
    // ---------- LA PARTIE FINIT PENDANT QUE L'INVITÉ Y ENTRE ----------
    // (sa partie décidée, l'hôte la dit encore en cours le temps de son annonce et de la dernière relecture : ce moment, que finDone saute ailleurs, est gardé ici)
    const dit = () => [$('netStatus').textContent, $('netStart').textContent, $('netStart').disabled, UI.screen, MATCH.state, !!UI.flow].join(' | '), EN_COURS = 'A match is running in this lobby. You can join it. | Join the match | false | multi | menu | false';
    const ATTEND = 'You are in the lobby. Waiting for the host to start. | Waiting for the host | true | multi | menu | false', TARD = ATTEND.replace(/^[^|]+/, 'The match ended before you got in. ');
    const rangs = () => [0, 1].flatMap((t) => netPlayerRows(t, false)).filter((r) => r.k === 'player' && !r.bot).map((r) => (r.me ? 'moi' : 'hôte') + ' ' + r.tags.join('+')).sort().join(' | ');
    const quitte = async (quoi) => { await H.evaluate(() => netLaunch()); ok(await enJeu(pages), quoi + ' : la partie démarre chez les deux'); await play(0.5); await C.evaluate(() => toMenu()); await until(C, () => UI.screen === 'multi' && !$('netStart').disabled, 20000); return C.evaluate(dit); };
    // ce qu'il lit : dès la fin, puis après un battement de l'hôte (toutes les 2 s) pendant son annonce, puis l'hôte revenu au salon
    const finit = async () => {
      await H.evaluate(() => { MATCH.timeLeft = 0.01; for (let i = 0; i < 6 && MATCH.state === 'playing'; i++) matchTick(1 / 30, true); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); } const l = [await C.evaluate(dit)], r = [await C.evaluate(rangs)];
      for (let i = 0; i < 25; i++) { await wait(100); await relay(); } const h = await H.evaluate(() => { const r = [MATCH.state, NET.phase].join(); if (MATCH.state === 'finish') finDone(); return r; }); l.push(await C.evaluate(dit));
      await H.evaluate(() => { if (MATCH.state === 'ended') toMenu(); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); } l.push(await C.evaluate(dit)); r.push(await C.evaluate(rangs)); return { h, l, r };
    };
    const q1 = await quitte('après un lancement annulé'), f1 = await finit(); ok(q1 === EN_COURS && f1.h === 'finish,playing' && f1.l.every((x) => x === ATTEND), 'la partie finit pendant que l\'invité est au salon : elle ne se rejoint plus, dès l\'annonce', { avant: q1, ...f1 });
    const q2 = await quitte('après une partie finie sans lui'); await C.evaluate(() => $('netStart').click()); await until(C, () => UI.flow && UI.flow.online, 20000); const f2 = await finit(); ok(q2 === EN_COURS && f2.h === 'finish,playing' && f2.l.every((x) => x === TARD), 'la partie finit pendant que l\'invité y entre : il lit pourquoi, et le lit encore après', { avant: q2, ...f2 });
    const RANGS = 'hôte host+in match | moi ,hôte host | moi '; ok(f1.r.join() === RANGS && f2.r.join() === RANGS, 'pendant ce temps le salon montre l\'hôte en partie, et lui non', [f1.r, f2.r]);
    // ---------- MESSAGES CROISÉS ----------
    const q3 = await quitte('après une partie finie sous ses yeux'); await C.evaluate(() => $('netStart').click()); const f3 = await finit(); // (« Rejoindre » n'a pas quitté sa page quand l'hôte décide la fin)
    ok(q3 === EN_COURS && f3.h === 'finish,playing' && f3.l.every((x) => x === TARD) && f3.r[0] === 'hôte host+in match | moi ', '« Rejoindre » croise l\'annonce de la fin : il reste au salon, et lit pourquoi', { avant: q3, ...f3 });
    const q4 = await quitte('après un croisement'); await H.evaluate(() => { MATCH.timeLeft = 0.01; for (let i = 0; i < 6 && MATCH.state === 'playing'; i++) matchTick(1 / 30, true); }); await relay();
    await C.evaluate(() => netQuit()); await relay(); await wait(200); await relay(); await rejoint(await H.evaluate(() => NET.code)); for (let i = 0; i < 30; i++) { await relay(); await wait(100); } // (deux secondes : un battement de l'hôte est passé)
    const n1 = [await C.evaluate(dit), await C.evaluate(rangs), await H.evaluate(() => [MATCH.state, NET.phase, NET.players.size].join())]; await H.evaluate(() => { finDone(); toMenu(); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); } n1.push(await C.evaluate(dit));
    ok(q4 === EN_COURS && n1[0] === ATTEND && n1[1] === 'hôte host+in match | moi ' && n1[2] === 'finish,playing,2' && n1[3] === ATTEND, 'il entre au salon pendant l\'annonce de la fin : on ne lui propose pas une partie déjà jouée', n1);
    await H.evaluate(() => netLaunch()); ok(await enJeu(pages), 'la suivante démarre chez les deux'); await play(1); await auTemps(); await both(() => { if (MATCH.state === 'finish') finDone(); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); }
    const lu0 = await both(() => [MATCH.state, NET.phase].join()); await H.evaluate(() => { toMenu(); netLaunch(); }); await C.evaluate(() => toMenu()); // (il quitte ses résultats quand le lancement est déjà en route)
    ok(lu0.join(' ') === 'ended,lobby ended,lobby' && await enJeu(pages), 'l\'hôte relance à l\'instant où l\'invité quitte ses résultats : la partie démarre chez les deux', lu0); await play(1);
    const la = [await H.evaluate(() => [...NET.players.values()].map((p) => p.ig).join()), await C.evaluate(() => [CD.wait, CD.done || MATCH.cd > 0].join())]; ok(la.join(' ') === 'true,true false,true', 'et l\'invité y joue : l\'hôte ne l\'a pas retiré, il n\'attend plus personne', la); await memes('après une relance croisée');
    // ---------- PARTI LE PREMIER ----------
    await C.evaluate(() => { PL.ent.kills += 5; }); await play(0.6); const nom = await C.evaluate(() => NET.nick); await auTemps(); const neuf = await H.evaluate(() => netPresence(entities.find((e) => e.netBot), performance.now())), bot = await C.evaluate((neuf) => { netClientMsg({ t: 'ps', l: [['zz~b99', neuf]] }); /* (le bot qu'un hôte en 6.5.1 mettrait à sa place) */ const id = [...NET.remotes.keys()].find((k) => k !== NET.hostId); netClientMsg({ t: 'gone', id }); return [MATCH.state, NET.remotes.has(id), entities.filter((e) => e === PL.ent || e.isRemote).length].join(); }, neuf);
    ok(bot === 'finish,true,12', 'un joueur s\'en va pendant l\'annonce : il reste dans les résultats de l\'invité, et aucun bot n\'y entre', bot); await C.evaluate(() => { finDone(); toMenu(); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); }
    const T = await H.evaluate(() => { const la = [MATCH.state, NET.phase, [...NET.players.values()].filter((p) => p.ig).length].join(); finDone(); return { la, lignes: [...document.querySelectorAll('#end tbody tr')].filter((r) => r.getClientRects().length).map((r) => [...r.children].map((d) => d.textContent.trim())) }; }), L5 = T.lignes.find((r) => r[1].startsWith(nom));
    ok(T.la === 'finish,playing,1' && T.lignes.length === 12 && !!L5 && +L5[3] >= 5, 'l\'invité est retourné au salon le premier : les résultats de l\'hôte le montrent, avec ses éliminations', { la: T.la, nom, ligne: L5, lignes: T.lignes.length });
    // ---------- ONGLET DE L'HÔTE CACHÉ ----------
    await H.evaluate(() => toMenu()); for (let i = 0; i < 6; i++) { await relay(); await wait(50); } await H.evaluate(() => netLaunch()); ok(await enJeu(pages), 'la partie démarre chez les deux'); await play(1);
    await H.evaluate(() => { // (il tue, la limite est atteinte, et il passe à un autre onglet : son petit worker fait avancer la partie)
      window.__kc = Settings.killcam; Settings.killcam = 'all'; for (let i = 0; i < 40; i++) matchTick(1 / 30, false);
      const v = entities.find((e) => e.netBot && e.team !== PL.ent.team && e.alive); killEnt(v, PL.ent, 'M4A1', false, new V3(0, 0, 1)); MATCH.limit = MATCH.score[PL.ent.team] + 1; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    });
    const k1 = await until(H, () => MATCH.state === 'killcam', 20000); await wait(1500); const k2 = await H.evaluate(() => [MATCH.state, NET.phase, KC.final].join()); await H.evaluate(() => { MATCH.fin.t0 -= 15000; }); const k3 = await until(H, () => MATCH.state === 'ended', 8000), k4 = await H.evaluate(() => { const r = [MATCH.state, NET.phase, document.querySelectorAll('#end tbody tr').length].join(); delete document.hidden; Settings.killcam = window.__kc; return r; });
    ok(k1 && k2 === 'killcam,playing,true' && k3 && k4 === 'ended,lobby,12', 'onglet de l\'hôte caché : la dernière relecture l\'attend un instant, puis la partie se ferme pour tout le salon', [k1, k2, k3, k4]);
    await relay(); await both(() => { if (MATCH.state === 'finish') finDone(); if (MATCH.state === 'ended') toMenu(); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); }
    // ---------- L'HÔTE ARRÊTE LA PARTIE ----------
    await H.evaluate(() => netLaunch()); ok(await enJeu(pages), 'une partie que l\'hôte va arrêter démarre chez les deux'); await play(1); await C.evaluate(() => { PL.ent.kills += 2; }); await play(0.6); const sa = await memes('avant l\'arrêt');
    await H.evaluate(() => toMenu()); for (let i = 0; i < 6; i++) { await relay(); await wait(50); }
    const ar = await C.evaluate(() => { const r = [MATCH.state, $('finKick').textContent, MATCH.timeLeft > 60, MATCH.score.join('-')]; if (MATCH.state === 'finish') finDone(); r.push(MATCH.state, $('endKick').textContent); toMenu(); return r.join(); }); for (let i = 0; i < 6; i++) { await relay(); await wait(50); }
    ok(ar === `finish,The host ended the match,true,${sa.score.join('-')},ended,The host ended the match`, 'l\'hôte arrête la partie : l\'invité lit que c\'est lui, à l\'annonce et aux résultats', ar);
    // ---------- DISCUSSION ----------
    await H.evaluate(() => netLaunch()); ok(await enJeu(pages), 'relancée, la partie démarre chez les deux'); await play(1);
    await H.evaluate(() => chatSend('Salut')); await relay(); await wait(500); await C.evaluate(() => chatSend('Yes')); await relay(); await relay(); await wait(300); const lus = await both(() => CHAT.log.map((m) => m.x).join());
    await C.evaluate(() => pauseGame()); await wait(500); await H.evaluate(() => chatSend('Tu viens ?')); await relay(); await wait(200); const pause = await C.evaluate(() => { const r = [MATCH.state, CHAT.unread | 0]; resumeGame(); return r.join(); });
    await auTemps(); const tp = await C.evaluate(() => $('finKick').textContent); ok(tp === 'Time is up', 'et la partie suivante, finie au temps, le dit', tp);
    await both(() => { if (MATCH.state === 'finish') finDone(); if (MATCH.state === 'ended') toMenu(); }); await until(C, () => MATCH.state === 'menu' && NET.phase === 'lobby', 20000); const nl = await both(() => [UI.screen, CHAT.unread | 0]), attend = await C.evaluate(() => $('netStatus').textContent);
    await wait(500); await H.evaluate(() => chatSend('On relance ?')); await relay(); await wait(200); const n2 = await both(() => CHAT.unread | 0), rang = await C.evaluate(() => { const e = document.querySelector('#scr-multi .lrow[data-key="chat"] .lt'); return e && e.textContent; });
    ok(lus.every((x) => x === 'Salut,Yes') && pause === 'paused,1' && nl.join() === 'multi,0,multi,1' && n2.join() === '0,2' && rang === '2', 'messages lus en partie : rien au salon ; ceux de la pause et du salon annoncés, à l\'autre seulement', { lus, pause, nl, n2, rang }); ok(/^You are in the lobby\. Waiting for the host to start\.$/.test(attend), 'de retour au salon : en attente du lancement', attend);
    // ---------- EXCLU PENDANT LES RÉSULTATS ----------
    await partie(); await auTemps(); await both(() => { if (MATCH.state === 'finish') finDone(); }); await H.evaluate(() => { toMenu(); netKick([...NET.players.keys()].find((id) => id !== NET.me)); }); await relay(); await wait(700); await relay(); await lit('exclu', /^The host removed you from the lobby\.$/);
    // ---------- L'HÔTE DISPARAÎT PENDANT L'ANNONCE ----------
    await partie(); const an = await C.evaluate(() => { MATCH.timeLeft = 0.01; const r = []; for (let i = 0; i < 100; i++) { matchTick(1 / 30, true); if (i === 45 || i === 99) r.push(MATCH.state); } return r.join(); }); await H.evaluate(() => NET.peer.destroy()); await relay(); await wait(200); const ra = await lit('l\'hôte disparaît pendant l\'annonce', PERDU); ok(an === 'playing,finish' && ra.soldats === 12, 'l\'hôte s\'est tu à la fin du temps : l\'invité l\'attend, puis annonce lui-même ; le tableau garde les douze soldats', [an, ra.soldats]);
    // ---------- L'HÔTE DISPARAÎT EN PLEINE PARTIE ----------
    await partie(); await C.evaluate(() => { window.__px = ARS.px; PL.ent.kills += 5; ARS.t0 -= 60; }); /* (une partie de plus de trente secondes : elle compte) */ await play(0.5); const xp = await C.evaluate(() => arsLiveXp());
    await C.evaluate(() => { // à l'instant de la coupure, l'invité presse Échap (à la manette B, qui accroupit), puis saute : un appui, et la touche restée enfoncée (répétée)
      const f = netLost, tape = (key, code, repeat) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, repeat })), saute = (repeat) => tape(' ', 'Space', repeat);
      netLost = (m) => { netLost = f; f(m); const reste = Math.round(LM.hold - performance.now()), sur = document.activeElement.dataset.key; tape('Escape', 'Escape', false); const la = UI.screen; saute(false); LM.hold = 0; saute(true); LM.hold = performance.now() + reste; window.__saut = [sur, NET.role, LM.scr.multi.stack.map((x) => x.id).join('>'), reste, la]; };
    });
    await H.evaluate(() => NET.peer.destroy()); await relay(); await wait(200);
    const L = await C.evaluate(() => ({ etat: MATCH.state, ecran: UI.screen, role: NET.role, message: $('netStatus').textContent, vu: $('netStatus').checkVisibility(), xp: ARS.px - window.__px, profil: (carr().r[0] || {}).result, dit: carrGames(carr().r.slice(0, 1)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') }));
    ok(L.etat === 'menu' && L.ecran === 'multi' && L.role === 'off' && PERDU.test(L.message) && L.vu, 'l\'hôte disparaît en pleine partie : l\'invité lit pourquoi, au menu Multijoueur', L); const S = await C.evaluate(() => window.__saut); ok(S && S[0] === 'create' && S[1] === 'off' && S[2] === 'home' && S[3] > 900 && S[4] === 'multi', 'Échap (ou B) et Espace encore pressés, ou restés enfoncés : l\'écran ne se quitte pas, aucun salon ne s\'ouvre, la raison reste', S);
    await wait(1700); const rj = await C.evaluate(() => { document.querySelector('#scr-multi .lrow[data-key="join"]').click(); return LM.scr.multi.stack.map((x) => x.id).join('>'); }); ok(rj === 'home>join', 'un instant plus tard, le menu répond', rj);
    ok(L.xp >= xp && xp >= 250, 'et garde l\'XP de sa partie', [L.xp, xp]); ok(L.profil === 'cut' && /Cut short/.test(L.dit) && !/Forfeit/.test(L.dit), 'et son Profil dit que la partie s\'est coupée, pas qu\'il a abandonné', L.dit);
    // ---------- UN ORDINATEUR LENT ----------
    const lent = await C.evaluate(() => { // (un battement, l'autre muet depuis s secondes, sa carte à ld ; à l'hôte puis à l'invité de juger)
      const r = [], juge = (role, ld, s, ig = true) => {
        const now = performance.now(), conn = { peer: 'autre', open: true, send() {}, close() {}, on() {} }, moi = { id: 'moi', n: 'Moi', lv: 1, t: 0, ig: true, ld: 100, seen: now, conn: null }, autre = { id: 'autre', n: 'Autre', lv: 1, t: 1, ig, ld, seen: now - s * 1000, conn };
        netReset(''); Object.assign(NET, { role, joined: true, me: 'moi', code: 'AB12C', phase: 'loading', startT: now, t0: now, hbT: now, lastSend: now, lastPing: now, hostSeen: now - s * 1000 }); (role === 'host' ? moi : autre).h = true; NET.players.set('moi', moi); NET.players.set('autre', autre);
        netHeartbeat(); r.push(role + ' ' + ld + (ig ? '' : ' au salon') + ' ' + s + ' s : ' + (NET.role === role && NET.players.has('autre') ? 'là' : 'parti')); netReset('');
      };
      for (const role of ['host', 'client']) { juge(role, 30, 31); juge(role, 30, 115); juge(role, 30, 125); juge(role, 100, 31); juge(role, 0, 31, false); } return r;
    });
    ok(['host', 'client'].every((q, i) => lent.slice(i * 5, i * 5 + 5).map((x) => x.split(' : ')[1]).join() === 'là,là,parti,parti,parti'), 'une étape de la carte bloque un onglet plus de trente secondes : on ne le croit pas parti ; muet deux minutes, ou carte prête, si', lent);
  } catch (e) { ok(false, 'exception : ' + String(e && e.stack || e).slice(0, 500)); }
  for (const [n, G] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = G.filter((l) => l.includes('pageerror') || l.includes('mock')); ok(!errs.length, `aucune erreur dans la page de l'${n}`, errs.slice(0, 4)); }
  await Promise.all([A, B].map((x) => x.browser.close()));
  console.log(fails.length ? `${fails.length} échec(s)` : 'tout est bon'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
