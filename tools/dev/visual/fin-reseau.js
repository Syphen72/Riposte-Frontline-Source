/* La fin d'une partie en ligne, à deux joueurs (src/09la-parcours.js, 09ia-survie.js, 09c-net.js) : node fin-reseau.js   (PAGE=autre version ;
   HOTE=page d'une version plus ancienne : elle tient l'hôte, et seules l'extraction et la défaite sont jouées, l'invité doit les lire comme telles)
   Deux pages du jeu, deux parties complètes, reliées par un faux PeerJS (comme survie-reseau.js, qui explique le procédé). Vérifie :
   - PAUSE EN LIGNE : le menu pause d'un joueur ne l'arrête pas (le temps avance chez lui, son personnage reste dans la partie, le son continue),
     et le menu le dit ;
   - EXTRACTION : l'hôte gagne la survie ; l'invité lit Victoire, pas Défaite (jusqu'en 6.4.0, l'annonce de fin arrivait avant le résultat),
     avec le nombre de vagues ; chacun est payé une fois, le record de l'invité est écrit ;
   - TABLEAU : à la fin, chacun voit les fois à terre, les relevés et les planches de l'autre ;
   - NIVEAU AU SALON : de retour au salon, chacun lit le niveau que l'autre vient de gagner, sans compte (jusqu'à la 6.5.1, celui de son arrivée) ; le salon
     d'une survie montre un seul camp, sans bots (jusqu'à la 6.5.1, deux équipes et dix bots qui ne jouaient pas) ;
   - RÉSULTATS EN LIGNE : le minuteur du retour au salon tourne, un geste lui redonne 15 s, 60 s en tout au plus ;
   - PARTIE ARRÊTÉE PAR L'HÔTE : « Terminer la partie » demande deux appuis ; l'invité lit « Run ended », ni victoire ni défaite, et garde son XP ;
   - RELANCE : l'hôte relance pendant que l'invité lit encore ses résultats : l'invité entre dans la nouvelle partie, l'hôte ne le perd pas ;
   - SANS FIN, ET LONGTEMPS : une survie sans limite de vagues dure (elle s'arrêtait dès la première image), et dix minutes plus tard aussi (la
     durée des autres modes, qui voyage avec le départ, l'arrêtait pour tous) ; l'invité voit combien la vague a encore de morts, et lit la durée
     de l'hôte quand tout le monde est tombé ;
   - L'INVITÉ QUITTE : « Retour au salon » en deux appuis, son XP est gardée, la partie de l'hôte continue.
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
    destroy() { this.destroyed = true; } disconnect() { this.disconnected = true; } reconnect() { this.disconnected = false; }
  }
  window.Peer = MockPeer; window.__MockConn = MockConn;
`;
(async () => {
  const fails = [], out = {}, fail = (m) => { fails.push(m); console.log('ÉCHEC ' + m); };
  const settings = { quality: 'low', map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr' };
  const A = await openGame({ w: 480, h: 270, noHdri: true, settings, init: MOCK, page: process.env.HOTE || process.env.PAGE }); // hôte
  // (l'invité joue en anglais : les annonces de l'hôte, en clés françaises, se traduisent chez lui)
  const B = await openGame({ w: 480, h: 270, noHdri: true, settings: Object.assign({}, settings, { lang: 'en' }), init: MOCK, page: process.env.PAGE }); // invité
  const H = A.page, C = B.page;
  // (6.4.0) les deux pages finissent leurs vignettes d'armes et de tenues au menu avant d'ouvrir le salon, comme un joueur qui y passe :
  // sinon l'invité, ouvert le second, les dessinait au choix de la classe d'avant le déploiement (09o-vitrine.js), chacune par une lecture
  // de pixels qui, en rendu logiciel, attend que la carte soit dessinée (plusieurs secondes sur la ferme de 6.4.0) ; il se taisait plus de
  // 30 s et l'hôte le lâchait (netHeartbeat), une fois sur deux sur la ferme
  for (const p of [H, C]) await p.waitForFunction(() => VTHUMB.ready && !VTHUMB.busy, null, { timeout: 600000, polling: 1000 }).catch(() => console.log('vignettes encore en cours'));
  // (6.4.0) puis la carte : openGame la construit sur chaque page, mais au menu elle est libérée après 60 s sans demande (MAPL_KEEP,
  // mapTick, 09a-loading.js). L'attente des vignettes faisait reconstruire celle de l'hôte au lancement (51 s en rendu logiciel) pendant
  // que l'invité, prêt, attendait sur l'écran de chargement : l'invité est retombé au salon une fois sur treize. mapEnsure la garde, ou la
  // reconstruit, sur les deux pages avant le salon, où elle reste chargée
  await Promise.all([H, C].map((p) => p.evaluate(() => mapEnsure(Settings.map))));
  for (const p of [H, C]) await p.evaluate(() => { window.__net.peerId = () => window.__net.peer && window.__net.peer.id; });
  // relais : connexions, messages, fermetures, d'une page à l'autre
  const pages = [H, C];
  const relay = async () => {
    for (let k = 0; k < 2; k++) {
      const src = pages[k], dst = pages[1 - k];
      const items = await src.evaluate(() => window.__net.out.splice(0));
      for (const it of items) {
        if (it.connect) {
          await dst.evaluate((it) => { const P = window.__net.peer; if (!P || P.id !== it.to) return; const c = new window.__MockConn(it.from, it.connect); window.__net.conns[it.connect] = c; c.open = true; P.emit('connection', c); setTimeout(() => c.emit('open'), 0); }, it);
          await src.evaluate((id) => { const c = window.__net.conns[id]; if (c) { c.open = true; setTimeout(() => c.emit('open'), 0); } }, it.connect);
        } else if (it.close) await dst.evaluate((id) => { const c = window.__net.conns[id]; if (c && c.open) { c.open = false; c.emit('close'); } }, it.c);
        else await dst.evaluate((it) => { const c = window.__net.conns[it.c]; if (c && c.open) c.emit('data', JSON.parse(it.m)); }, it);
      }
    }
  };
  const settle = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { await relay(); await new Promise((r) => setTimeout(r, 40)); } };
  const tick = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { for (const p of pages) await p.evaluate(() => { for (let k = 0; k < 3; k++) if (MATCH.state === 'playing' || MATCH.state === 'finish') matchTick(1 / 30, true); }); await relay(); } };
  try {
    // salon, arrivée, lancement
    // (attentes sur l'état, pas sur une durée : une machine chargée met plus longtemps)
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { await relay(); if (await H.evaluate(f)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
    await H.evaluate(() => netHost({}));
    await until(() => NET.joined, 30000);
    const code = await H.evaluate(() => NET.code);
    await C.evaluate((code) => netJoinLobby(code), code);
    await until(() => NET.players.size === 2, 60000);
    out.salon = await H.evaluate(() => ({ joueurs: NET.players.size, mode: NET.cfg.mode, carte: NET.cfg.map }));
    if (out.salon.joueurs !== 2) fail('l’invité ne rejoint pas le salon (' + out.salon.joueurs + ' joueurs)');
    if (out.salon.mode !== 'zombie') fail('le salon n’est pas en survie (' + out.salon.mode + ')');
    await H.evaluate(() => netLaunch());
    for (let i = 0; i < 600; i++) {
      await settle(500); const st = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.state + '/' + NET.phase + '/' + (NET.on ? 'on' : 'off'))));
      if (i % 20 === 0) console.log('chargement ' + (i / 2) + ' s : ' + st.join(' | '));
      if (st.every((s) => s.startsWith('playing'))) break;
    }
    for (const p of pages) await p.evaluate(() => { LOCK.fallback = true; });
    // (les messages affichés de part et d'autre, bannières des annonces comprises : msgs les rend et vide la liste)
    for (const p of pages) await p.evaluate(() => { window.__msgs = []; const hm = hudMsg; window.hudMsg = function (t, ...a) { window.__msgs.push(String(t)); return hm.call(this, t, ...a); }; });
    const msgs = (P) => P.evaluate(() => window.__msgs.splice(0));
    await tick(1);
    const px = (P) => P.evaluate(() => { try { return JSON.parse(localStorage.getItem('cod_arsenal') || '{}').px || 0; } catch (e) { return -1; } });
    const play = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { for (const p of pages) await p.evaluate(() => { for (let k = 0; k < 3; k++) if (['playing', 'paused', 'finish'].includes(MATCH.state)) { if (PL.ent.alive) PL.ent.health = 1e9; matchTick(1 / 30, true); } }); await relay(); } };
    // (lit : l'invité reste sur ses résultats, qu'il lit encore)
    const relaunch = async (lit) => {
      for (const p of lit ? [H] : pages) await p.evaluate(() => { if (MATCH.state === 'finish') finDone(); if (MATCH.state === 'ended') toMenu(); });
      await until(() => MATCH.state === 'menu' && NET.phase === 'lobby', 20000); await settle(1500);
      await H.evaluate(() => netLaunch());
      for (let i = 0; i < 600; i++) { await settle(400); const st = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.state))); if (st.every((s) => s === 'playing')) break; }
      await tick(1);
    };
    const seen = () => ({ etat: MATCH.state, resultat: MATCH.fin && MATCH.fin.out.result, mot: $('finWord').textContent, phrase: $('finSub').textContent, classe: $('fin').className });
    // ---------- HÔTE PLUS ANCIEN ----------
    if (process.env.HOTE) {
      for (const [fin, mot] of [['win', 'Victory'], ['loss', 'Defeat']]) {
        if (fin === 'loss') { for (const p of pages) await p.evaluate(() => { if (MATCH.state !== 'menu') toMenu(); }); await until(() => MATCH.state === 'menu' && NET.phase === 'lobby', 20000); await settle(1500); await H.evaluate(() => netLaunch()); for (let i = 0; i < 600; i++) { await settle(400); const st = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.state))); if (st.every((s) => s === 'playing')) break; } await tick(1); }
        await play(33); await C.evaluate(() => { PL.ent.zKills = 9; });
        if (fin === 'win') { await H.evaluate(() => { SV.wave = 10; SV.phase = 'extract'; SV.ext = 4.95; SV.toSpawn = 0; }); await play(0.4); } else { await H.evaluate(() => { SV.wave = 4; SV.phase = 'wave'; SV.toSpawn = 5; SVSTAT.bestWave = 3; }); await play(0.6); }
        const c0 = await px(C); await H.evaluate((f) => survOver(f), fin); await relay(); await play(0.4); const vu = await C.evaluate(seen); await C.evaluate(() => { if (MATCH.state === 'finish') finDone(); }); await new Promise((r) => setTimeout(r, 900)); vu.xp = (await px(C)) - c0; out['ancien ' + fin] = vu;
        if (vu.resultat !== fin || vu.mot !== mot || !(vu.xp >= 9 * 25 + 90)) fail(`hôte plus ancien, ${fin} : l’invité ne lit pas ${mot} ${JSON.stringify(vu)}`);
      }
      throw new Error('fini');
    }
    for (const p of pages) await p.evaluate(() => { localStorage.removeItem('bl_surv_rec_v1'); ARS.px = 0; arsSave(); });
    // ---------- GRENADE ET CHAT ---------- (dégoupillée, puis le chat s'ouvre : le relâchement de la touche ne se lira pas, elle doit partir)
    await C.evaluate(() => { PL.nadeType = 'frag'; PL.nades = 2; PL.nadeState = null; cookNade(); }); await play(0.8);
    out.grenade = await C.evaluate(() => { const a = PL.nadeState; chatOpen(); return { avant: a, apres: PL.nadeState, chat: CHAT.open }; }); await play(1.2);
    Object.assign(out.grenade, await C.evaluate(() => { const r = { fin: PL.nadeState, reste: PL.nades }; chatClose(); return r; }));
    if (out.grenade.avant !== 'cook' || !out.grenade.chat || out.grenade.apres !== 'throw' || out.grenade.reste !== 1) fail('grenade en main, puis le chat : elle n’est pas lancée ' + JSON.stringify(out.grenade));
    await play(4);
    // ---------- PAUSE EN LIGNE ----------
    await C.evaluate(() => pauseGame());
    const t0 = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.time)));
    await play(2);
    out.pause = await C.evaluate((t0) => ({ etat: MATCH.state, avance: +(MATCH.time - t0).toFixed(2), dit: $('pmSub').textContent, sortie: $('quitBtn').textContent, son: AU.world ? AU.world.gain.value : 1, chiffres: $('pmSummary').innerText.replace(/\s+/g, ' ') }), t0[1]);
    if (out.pause.etat !== 'paused' || !(out.pause.avance >= 2)) fail('pause en ligne : la partie de l’invité s’arrête ' + JSON.stringify(out.pause));
    if (!/continues while you are paused|goes on|continues/i.test(out.pause.dit) || !/The match goes on without you/.test(out.pause.sortie)) fail('pause en ligne : le menu ne dit pas que la partie continue ' + JSON.stringify(out.pause));
    if (/\d{6,}/.test(out.pause.chiffres) || !/wave/i.test(out.pause.chiffres)) fail('pause en ligne : chiffres de la survie ' + out.pause.chiffres);
    await C.evaluate(() => resumeGame());
    // ---------- EXTRACTION ----------
    await play(31);
    await H.evaluate(() => { SVSTAT.downs = 2; SVSTAT.revives = 3; SVSTAT.boards = 14; PL.ent.zKills = 21; SV.wave = 10; SVSTAT.bestWave = 9; });
    await C.evaluate(() => { SVSTAT.downs = 1; SVSTAT.revives = 4; SVSTAT.boards = 6; SVSTAT.score = 2500; PL.ent.zKills = 17; });
    await play(1.5);
    const before = await Promise.all(pages.map(px));
    await H.evaluate(() => survOver('win'));
    await relay(); await play(0.4);
    out.extraction = { hote: await H.evaluate(seen), invite: await C.evaluate(seen) };
    if (out.extraction.hote.resultat !== 'win' || out.extraction.hote.mot !== 'Victoire') fail('extraction : l’hôte ne lit pas Victoire ' + JSON.stringify(out.extraction.hote));
    if (out.extraction.invite.resultat !== 'win' || out.extraction.invite.mot !== 'Victory' || !/10 waves/.test(out.extraction.invite.phrase)) fail('extraction : l’invité ne lit pas Victory et 10 vagues ' + JSON.stringify(out.extraction.invite));
    for (const p of pages) await p.evaluate(() => { if (MATCH.state === 'finish') finDone(); });
    await relay();
    const ended = () => ({ etat: MATCH.state, titre: $('endTitle').textContent, gain: ARS.gain ? ARS.gain.xp : null, px: ARS.px, rec: JSON.parse(localStorage.getItem('bl_surv_rec_v1') || '{}')[survRecKey()], lignes: [...$('endT0').querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.innerText.trim()).join(' ; ')), cap: $('endC0').innerText.replace(/\s+/g, ' '), minuteur: getComputedStyle($('end').querySelector('.end-time')).display, bouton: $('againBtn').textContent, suivante: $('nextBtn') ? getComputedStyle($('nextBtn')).display : null, t: END.t });
    out.resultats = { hote: await H.evaluate(ended), invite: await C.evaluate(ended) };
    const rh = out.resultats.hote, rc = out.resultats.invite;
    if (rh.etat !== 'ended' || rc.etat !== 'ended' || rc.titre !== 'Victory') fail('résultats : ' + JSON.stringify(out.resultats));
    if (!(rc.gain > 0) || rc.px !== before[1] + rc.gain || rh.px !== before[0] + rh.gain) fail('XP : chacun n’est pas payé une fois ' + JSON.stringify([before, rh.px, rh.gain, rc.px, rc.gain]));
    if (!rc.rec || rc.rec.wave !== 10) fail('record de l’invité : ' + JSON.stringify(rc.rec));
    if (!rh.lignes.some((l) => /; 1 ; 4 ; 6$/.test(l)) || !rh.lignes.some((l) => /; 2 ; 3 ; 14$/.test(l))) fail('tableau de l’hôte : ' + JSON.stringify(rh.lignes));
    if (!rc.lignes.some((l) => /; 1 ; 4 ; 6$/.test(l)) || !rc.lignes.some((l) => /; 2 ; 3 ; 14$/.test(l))) fail('tableau de l’invité : ' + JSON.stringify(rc.lignes));
    if (!/^Survivants Morts abattus 38$/i.test(rh.cap) || !/^Survivors Dead put down 38$/i.test(rc.cap)) fail('tableau : le total ne dit pas ce qu’il compte ' + JSON.stringify([rh.cap, rc.cap]));
    if (rc.minuteur === 'none' || rc.bouton !== 'Back to lobby' || (rc.suivante !== null && rc.suivante !== 'none')) fail('résultats en ligne : minuteur et boutons ' + JSON.stringify(rc));
    // (updateEnd avance aussi à chaque vraie image, avant ce compte-ci : 60 s moins ce qu'elles ont pris)
    out.minuteur = await C.evaluate(() => {
      const L = []; let tot = 0, moved = 0; const r = requestAnimationFrame; window.requestAnimationFrame = () => 0;
      END.t = 15; PARC.endMax = 45; for (let i = 0; i < 200 && MATCH.state === 'ended'; i++) { updateEnd(1); tot++; if (END.t < 5) { const a = END.t; dispatchEvent(new PointerEvent('pointerdown')); if (END.t > a) moved++; } L.push(Math.round(END.t)); }
      window.requestAnimationFrame = r; r(frame); return { total: tot, gestes: moved, etat: MATCH.state };
    });
    if (!(out.minuteur.total >= 55 && out.minuteur.total <= 60) || out.minuteur.gestes < 3 || out.minuteur.etat !== 'menu') fail('minuteur : les gestes doivent donner 60 s en tout, puis le salon ' + JSON.stringify(out.minuteur));
    // ---------- NIVEAU AU SALON ----------
    await H.evaluate(() => { if (MATCH.state === 'finish') finDone(); if (MATCH.state === 'ended') toMenu(); }); await until(() => MATCH.state === 'menu' && NET.phase === 'lobby', 20000); await settle(1200);
    const niveaux = () => ({ mien: playerLevel(), salon: Object.fromEntries([...NET.players.values()].map((p) => [p.id === NET.me ? 'moi' : 'autre', p.lv])), lus: [...document.querySelectorAll('#scr-multi .lrow.k-player:not(.bot) .plv')].map((e) => e.textContent.trim()).sort().join(), camps: [...document.querySelectorAll('#scr-multi .lb-col > h3')].map((e) => e.textContent).join(), bots: document.querySelectorAll('#scr-multi .lrow.k-player.bot').length });
    out.niveaux = { hote: await H.evaluate(niveaux), invite: await C.evaluate(niveaux) };
    const nh = out.niveaux.hote, ni = out.niveaux.invite, attendu = [nh.mien, ni.mien].map(String).sort().join();
    if (!(nh.mien > 1 && ni.mien > 1) || nh.salon.moi !== nh.mien || nh.salon.autre !== ni.mien || ni.salon.moi !== ni.mien || ni.salon.autre !== nh.mien || nh.lus !== attendu || ni.lus !== attendu) fail('salon : un niveau gagné n’est pas annoncé ' + JSON.stringify(out.niveaux));
    if (nh.camps !== 'Survivants' || ni.camps !== 'Survivors' || nh.bots || ni.bots) fail('salon d’une survie : un seul camp, sans bots ' + JSON.stringify(out.niveaux));
    // ---------- L'HÔTE ARRÊTE LA PARTIE ----------
    await relaunch(); await play(31);
    await C.evaluate(() => { PL.ent.zKills = 12; SVSTAT.bestWave = 2; });
    const c0 = await px(C);
    out.arret = await H.evaluate(() => { pauseGame(); const b = $('quitBtn'), a = b.textContent; b.click(); const un = MATCH.state, q = b.textContent; b.click(); return { avant: a, un, question: q, deux: MATCH.state }; });
    await relay(); await play(0.4);
    out.arret.invite = await C.evaluate(seen);
    if (out.arret.un !== 'paused' || out.arret.deux !== 'menu' || !/Terminer la partie/.test(out.arret.avant) || !/pour tout le monde/.test(out.arret.avant)) fail('l’hôte arrête la partie : ' + JSON.stringify(out.arret));
    if (out.arret.invite.mot !== 'Run ended' || !/draw/.test(out.arret.invite.classe)) fail('l’invité d’une partie arrêtée : ' + JSON.stringify(out.arret.invite));
    await C.evaluate(() => { if (MATCH.state === 'finish') finDone(); });
    await new Promise((r) => setTimeout(r, 900));
    out.arret.xp = (await px(C)) - c0;
    if (!(out.arret.xp >= 12 * 25)) fail('l’invité d’une partie arrêtée perd son XP : ' + out.arret.xp);
    // ---------- RELANCE PENDANT LES RÉSULTATS, SANS FIN ----------
    await until(() => MATCH.state === 'menu' && NET.phase === 'lobby', 20000); await C.evaluate(() => { END.t = 55; END.shown = -1; }); await H.evaluate(() => { netSetupSet('limit', 0); }); const lit = await C.evaluate(() => MATCH.state);
    await relaunch(true); const etat = () => ({ etat: MATCH.state, ligne: MATCH.online, limite: MATCH.limit, joueurs: entities.filter((e) => e.isRemote && !e.remoteBot).length, resultats: $('end').classList.contains('show') ? 'ouverts' : 'fermés', horloge: MATCH.timeLeft > 1e8 });
    out.relance = { lit, hote: await H.evaluate(etat), invite: await C.evaluate(etat) };
    if (lit !== 'ended' || [out.relance.hote, out.relance.invite].some((e) => e.etat !== 'playing' || !e.ligne || e.joueurs !== 1 || e.resultats !== 'fermés')) fail('relance : l’invité qui lisait ses résultats n’entre pas dans la partie ' + JSON.stringify(out.relance));
    await play(33); out.sansfin = [await H.evaluate(etat), await C.evaluate(etat)];
    if (out.sansfin.some((e) => e.etat !== 'playing' || e.limite !== 0)) fail('survie sans fin : elle s’arrête ' + JSON.stringify(out.sansfin));
    // dix minutes de plus au compteur des deux pages : la survie n'en a pas
    for (const p of pages) await p.evaluate(() => { MATCH.timeLeft -= 660; }); await play(3); out.longtemps = [await H.evaluate(etat), await C.evaluate(etat)];
    if (out.longtemps.some((e) => e.etat !== 'playing' || !e.horloge)) fail('survie au-delà de dix minutes : elle s’arrête ' + JSON.stringify(out.longtemps));
    await H.evaluate(() => { if (SV.phase === 'prep') SV.t = 0.05; }); await play(3); await C.evaluate(() => pauseGame()); await play(0.6); await settle(1200);
    out.vague = await C.evaluate(() => { const b = $('pmSummary').querySelector('[data-ps="nb"]'), n = $('pmSummary').querySelector('[data-ps="n"]'); return { phase: SV.phase, reste: n && n.textContent, barre: b && b.style.transform, plein: SV.most }; }); await C.evaluate(() => resumeGame());
    if (out.vague.phase !== 'wave' || !(parseInt(out.vague.reste, 10) > 0) || !(parseFloat((/scaleX\((.+)\)/.exec(out.vague.barre) || [])[1]) > 0)) fail('pause d’un invité : la barre des morts restants est vide ' + JSON.stringify(out.vague));
    // l'hôte joue depuis une demi-heure de plus que l'invité, arrivé en route : tous deux lisent la durée de l'hôte
    await H.evaluate(() => { MATCH.time += 1800; survOver('loss'); }); await relay(); await play(0.4); const duree = (o) => { const m = /(\d+):(\d\d)/.exec(o.phrase); return m ? m[1] * 60 + +m[2] : -1; };
    out.tombes = { hote: await H.evaluate(seen), invite: await C.evaluate(seen) }; const dh = duree(out.tombes.hote), di = duree(out.tombes.invite);
    if (!(dh > 1800) || Math.abs(dh - di) > 1 || !/waves? held/.test(out.tombes.invite.mot)) fail('survie sans fin : l’invité ne lit pas la durée de l’hôte ' + JSON.stringify(out.tombes));
    for (const p of pages) await p.evaluate(() => { if (MATCH.state === 'finish') finDone(); });
    // ---------- L'INVITÉ QUITTE ----------
    await relaunch(); await play(31);
    await C.evaluate(() => { PL.ent.zKills = 8; });
    const c1 = await px(C);
    out.quitte = await C.evaluate(() => { pauseGame(); const b = $('quitBtn'); b.click(); const un = MATCH.state; b.click(); return { un, deux: MATCH.state, salon: UI.screen }; });
    const th = await H.evaluate(() => MATCH.time); await play(2); await new Promise((r) => setTimeout(r, 900));
    out.quitte.xp = (await px(C)) - c1; out.quitte.hote = await H.evaluate((t) => ({ etat: MATCH.state, avance: +(MATCH.time - t).toFixed(1), autres: entities.filter((e) => e.isRemote).length }), th);
    if (out.quitte.un !== 'paused' || out.quitte.deux !== 'menu' || !(out.quitte.xp >= 8 * 25)) fail('l’invité quitte : ' + JSON.stringify(out.quitte));
    if (out.quitte.hote.etat !== 'playing' || !(out.quitte.hote.avance >= 2) || out.quitte.hote.autres !== 0) fail('la partie de l’hôte ne continue pas sans l’invité : ' + JSON.stringify(out.quitte.hote));
  } catch (e) { if (!process.env.HOTE || !/fini/.test(String(e))) fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ÉCHECS :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('fin de partie en ligne : rien à signaler');
})();
