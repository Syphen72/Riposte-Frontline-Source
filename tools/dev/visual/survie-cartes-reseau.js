/* Les cartes de la nuit en ligne (6.4.0 : src/09ib-survie-cartes.js, src/07gb-dormeurs.js) : node survie-cartes-reseau.js
   (MAP=galerie : Halcyon ; sinon Holloway ; PAGE=autre version)
   Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js (le vrai salon, le vrai lancement, les vrais messages), l'hôte et
   l'invité. Vérifie, pour deux cartes imposées par l'hôte :
   - CACHÉE : tirée, la carte n'est pas encore chez l'invité (s.cd vide) ;
   - ANNONCE : 5 s plus tard, l'invité a la même carte (s.cd), le même bandeau (survSay, 'an', traduit chez lui) et le même nom sous la vague ;
   - SA VAGUE : la Battue chez l'invité, rien que des coureurs ; la Coupure, le noir chez l'invité ; les Soldes, tous les rideaux des
     boutiques levés chez l'invité ; les dormeurs (Épouvantails, Vitrines) endormis chez l'invité aux mêmes cases (bit 2 de a[11]), un réveil
     chez l'hôte qui se voit chez l'invité (les autres dorment encore), puis, le dernier éveillé tombé, tous debout et le même bandeau des
     deux côtés ; la Brume, le même brouillard des deux côtés ;
   - LES SONS : chez l'un et l'autre, la carte retournée une fois à l'annonce, son signe une fois au début de sa vague ; la meute de la Battue
     hurle une fois ; des rideaux des Soldes, on en entend de un à cinq ;
   - LA HAUTEUR : chez l'invité, un dormeur, un mort des Soldes sont tout de suite à la hauteur que dit l'hôte (pas du haut d'un poteau,
     pas du rez-de-chaussée sous l'étage) ;
   - FIN : la vague tenue, la carte s'en va chez l'invité (s.cd vide, plus de nom sous la vague).
   (limite de 10 vagues : une partie en ligne sans limite (0) s'arrête dès son départ, le score des équipes de netUpdate, 09c-net.js,
   n'étant jamais sous 0)
   C'est une simulation : pas de vrai réseau (latence, pertes) ; elle vérifie les messages et leur effet de part et d'autre. */
const { openGame } = require('./common');
const MAP = process.env.MAP === 'galerie' ? 'galerie' : 'ferme';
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
  const fails = [], out = {}, fail = (m) => { fails.push(m); console.log('ECHEC ' + m); };
  const settings = { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr' };
  const A = await openGame({ w: 480, h: 270, noHdri: true, settings, init: MOCK, page: process.env.PAGE }); // hôte
  const B = await openGame({ w: 480, h: 270, noHdri: true, settings, init: MOCK, page: process.env.PAGE }); // invité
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
  // trois images par page, puis le relais ; window.__hold : ce que le banc tient en place avant chaque image
  const tick = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { for (const p of pages) await p.evaluate(() => { for (let k = 0; k < 3; k++) if (MATCH.state === 'playing' || MATCH.state === 'finish') { if (window.__hold) window.__hold(); matchTick(1 / 30, true); } }); await relay(); } };
  const spy = (P) => P.evaluate(() => {
    window.__msgs = []; const m = hudMsg; hudMsg = function (s, ...a) { window.__msgs.push(String(s)); return m(s, ...a); };
    // les sons des cartes, comptés (la page n'a pas de son)
    const S = (window.__snd = { sting: 0, wave: [], howl: 0, roll: 0 });
    { const f = sfxCardSting; sfxCardSting = function () { S.sting++; return f(); }; }
    { const f = sfxCardWave; sfxCardWave = function (id) { S.wave.push(id); return f(id); }; }
    { const f = sfxCardHowl; sfxCardHowl = function (p) { S.howl++; return f(p); }; }
    { const f = sfxBarr; sfxBarr = function (p, k) { if (k === 'roll') S.roll++; return f(p, k); }; }
  });
  const snd = (P) => P.evaluate(() => ({ sting: window.__snd.sting, wave: window.__snd.wave.join(), howl: window.__snd.howl, roll: window.__snd.roll }));
  // l'état de la carte vu d'une page
  const seen = (P) => P.evaluate(() => ({ id: SVC.id, show: SVC.show, cd: survCardNetOut(), phase: SV.phase, vague: SV.wave, hud: (document.getElementById('svCard') || {}).textContent || '', fog: Math.round((scene.fog.density / survCardFogBase()) * 100) / 100, noir: SV.blackT > 0 }));
  try {
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { await relay(); if (await H.evaluate(f)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
    await H.evaluate(() => netHost({}));
    await until(() => NET.joined, 30000);
    const code = await H.evaluate(() => NET.code);
    await C.evaluate((code) => netJoinLobby(code), code);
    await until(() => NET.players.size === 2, 60000);
    out.salon = await H.evaluate(() => NET.players.size);
    if (out.salon !== 2) fail('l’invité ne rejoint pas le salon (' + out.salon + ' joueurs)');
    await H.evaluate(() => netLaunch());
    // (machine chargée : l'invité peut manquer le compte à rebours du déploiement, et l'hôte revient au salon ; on relance, deux fois au plus)
    let relaunch = 0;
    for (let i = 0; i < 600; i++) {
      await settle(500); const st = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.state + '/' + NET.phase + '/' + (NET.on ? 'on' : 'off'))));
      if (i % 20 === 0) console.log('chargement ' + (i / 2) + ' s : ' + st.join(' | '));
      if (st.every((s) => s.startsWith('playing'))) break;
      if (i > 10 && i % 10 === 0 && relaunch < 2 && (await H.evaluate(() => NET.phase === 'lobby' && NET.players.size === 2))) {
        relaunch++; console.log('relance du départ (' + st.join(' | ') + ')');
        // (une page restée sur l'écran de fin revient d'abord au salon, comme par « Retour au salon »)
        for (const p of pages) await p.evaluate(() => { if (MATCH.state === 'ended') toMenu(); });
        await settle(1500); await H.evaluate(() => netLaunch());
      }
    }
    out.relanceDepart = relaunch;
    for (const p of pages) await p.evaluate(() => { LOCK.fallback = true; SV.phase = 'prep'; SV.t = 1e9; for (const z of ZOMBIES) if (z.alive) zombieStow(z); window.__hold = null; });
    // les deux pages n'avancent plus qu'aux images du banc
    for (const p of pages) await p.evaluate(() => { const mt = matchTick; matchTick = function (dt, bg) { return bg ? mt(dt, bg) : dt; }; });
    // chez l'invité, après chaque image : le plus grand écart de hauteur d'un dormeur (__slDy), d'un mort (__zDy) avec celle que dit l'hôte (un
    // dormeur ne glisse pas du haut d'une croix, un mort sorti à l'étage ne monte pas à travers la dalle)
    await C.evaluate(() => { window.__slDy = 0; window.__zDy = 0; const mt = matchTick; matchTick = function (dt, bg) { const r = mt(dt, bg); for (const z of ZOMBIES) if (z.alive && !z.off && z.zNet) { const d = Math.abs(z.pos.y - z.zNet.y); window.__zDy = Math.max(window.__zDy, d); if (z.zSleep) window.__slDy = Math.max(window.__slDy, d); } return r; }; });
    await tick(1);
    for (const p of pages) await spy(p);
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, carte: CURMAP.id, sv: SV.on, autres: entities.filter((e) => e.isRemote).length, hote: NET.role === 'host', relances: +sessionStorage.getItem('dc_gpu_auto') || 0, age: Math.round(performance.now() / 1000) }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.carte === MAP && d.sv && d.autres === 1)) fail('les deux pages ne jouent pas la survie sur ' + MAP + ' : ' + JSON.stringify(out.depart));
    // les deux joueurs tenus loin des dormeurs, regard au nord
    const away = MAP === 'ferme' ? [[0.5, 6.5], [-1.5, 6.5]] : [[12, -5.5], [12, -3.5]];
    for (let k = 0; k < 2; k++) await pages[k].evaluate(([x, z]) => { const y = groundHeight(x, z, 2, 0.3); window.__hold = () => { const e = PL.ent; e.pos.set(x, y, z); e.vel.set(0, 0, 0); e.health = Math.max(e.health, 100); PL.yaw = e.yaw = 0; PL.pitch = 0; }; }, away[k]);
    // une vague à carte : la préparation de la vague 3 (ou 6), la carte imposée chez l'hôte
    const cardRound = async (id, w, during, before) => {
      const R = { id };
      await H.evaluate((w) => { for (const z of ZOMBIES) zombieStow(z); Object.assign(SV, { phase: 'prep', wave: w - 1, t: 1e9, toSpawn: 0, horde: null, evT: 1e9, blackT: 0 }); SVC.spikeAt = -1e9; survPub('c'); }, w);
      await tick(0.6);
      for (const p of pages) await p.evaluate(() => { window.__msgs.length = 0; Object.assign(window.__snd, { sting: 0, howl: 0, roll: 0 }); window.__snd.wave.length = 0; });
      await H.evaluate((id) => survCardDraw(id), id);
      await tick(1);
      R.cachee = { hote: await seen(H), invite: await seen(C) };
      if (R.cachee.hote.id !== id || R.cachee.hote.show || R.cachee.invite.id) fail(id + ' : tirée, la carte n’est pas cachée chez l’invité : ' + JSON.stringify(R.cachee));
      await tick(5);
      const banner = await H.evaluate((id) => survSayText(SVCARDS[id].say, SVC.site >= 0 ? [{ h: SVC.site }] : []), id);
      R.annonce = { bandeau: banner, hote: await seen(H), invite: await seen(C), msgsHote: await H.evaluate((b) => window.__msgs.filter((m) => m === b).length, banner), msgsInvite: await C.evaluate((b) => window.__msgs.filter((m) => m === b).length, banner), derniersInvite: await C.evaluate(() => window.__msgs.slice(-3)) };
      const I = R.annonce.invite, Ho = R.annonce.hote;
      if (Ho.cd !== id || I.id !== id || !I.show) fail(id + ' : l’invité n’a pas la carte annoncée (s.cd) : ' + JSON.stringify({ hote: Ho, invite: I }));
      if (R.annonce.msgsHote !== 1 || R.annonce.msgsInvite !== 1) fail(id + ' : le bandeau n’est pas le même des deux côtés : ' + JSON.stringify(R.annonce));
      if (!Ho.hud || I.hud !== Ho.hud) fail(id + ' : le nom sous la vague diffère : ' + JSON.stringify([Ho.hud, I.hud]));
      if (before) { await before(R); await tick(0.6); }
      // sa vague
      await H.evaluate(() => { SV.t = 0.05; });
      await tick(1.5);
      R.vague = { hote: await seen(H), invite: await seen(C) };
      if (R.vague.invite.phase !== 'wave' || R.vague.invite.vague !== w) fail(id + ' : la vague ne part pas chez l’invité : ' + JSON.stringify(R.vague));
      R.sons = { hote: await snd(H), invite: await snd(C) };
      for (const k of ['hote', 'invite']) if (R.sons[k].sting !== 1 || R.sons[k].wave !== id) fail(id + ' : les sons de la carte chez l’' + (k === 'hote' ? 'hôte' : 'invité') + ' : ' + JSON.stringify(R.sons[k]));
      if (during) await during(R);
      // la vague tenue : la carte s'en va
      await H.evaluate(() => { for (const z of ZOMBIES) zombieStow(z); SV.toSpawn = 0; SV.horde = null; SVC.pack = 0; });
      await tick(1.5);
      await H.evaluate(() => { SV.t = 1e9; });
      R.fin = { hote: await seen(H), invite: await seen(C) };
      if (R.fin.invite.phase !== 'prep' || R.fin.invite.id || R.fin.invite.hud) fail(id + ' : après la vague, la carte reste chez l’invité : ' + JSON.stringify(R.fin.invite));
      out[id] = R;
    };
    // les dormeurs : mêmes cases endormies, un réveil chez l'hôte vu chez l'invité
    const sleepers = async (R) => {
      await H.evaluate(() => { SV.toSpawn = 5; SV.spawnT = 1e9; for (const z of ZOMBIES) if (z.alive && !z.zSleep) zombieStow(z); });
      await tick(1);
      const hs = await H.evaluate(() => ZOMBIES.map((z, i) => (z.alive && z.zSleep ? i : -1)).filter((i) => i >= 0));
      const cs = await C.evaluate(() => ZOMBIES.map((z, i) => (z.alive && !z.off && z.zSleep ? i : -1)).filter((i) => i >= 0));
      R.dormeurs = { hote: hs, invite: cs };
      if (hs.length < 3 || hs.join() !== cs.join()) fail(R.id + ' : les dormeurs de l’invité ne sont pas ceux de l’hôte : ' + JSON.stringify(R.dormeurs));
      R.ecartHauteur = await C.evaluate(() => Math.round(window.__slDy * 100) / 100);
      if (R.ecartHauteur > 0.15) fail(R.id + ' : chez l’invité, un dormeur n’est pas à sa hauteur (écart ' + R.ecartHauteur + ' m)');
      if (!hs.length) return;
      const w = hs[0];
      await H.evaluate((w) => zombieWake(ZOMBIES[w], 'hit'), w);
      await tick(1);
      R.reveil = { hote: await H.evaluate((w) => ZOMBIES[w].zSleep, w), invite: await C.evaluate((w) => ({ dort: !!(ZOMBIES[w] && ZOMBIES[w].zSleep), vivant: !!(ZOMBIES[w] && ZOMBIES[w].alive) }), w), autresInvite: await C.evaluate((L) => L.filter((i) => ZOMBIES[i].zSleep).length, hs.slice(1)) };
      if (R.reveil.hote || R.reveil.invite.dort || !R.reveil.invite.vivant || R.reveil.autresInvite !== hs.length - 1) fail(R.id + ' : le réveil chez l’invité : ' + JSON.stringify(R.reveil));
      // le dernier éveillé tombé (plus rien à sortir) : tous se réveillent, et le même bandeau le dit des deux côtés
      const wb = await H.evaluate((id) => survSayText(SVCARDS[id].wake, []), R.id);
      await H.evaluate(() => { SV.toSpawn = 0; for (const z of ZOMBIES) if (z.alive && !z.zSleep) zombieStow(z); });
      await tick(1);
      R.dernier = { bandeau: wb, dormentHote: await H.evaluate(() => ZOMBIES.filter((z) => z.alive && z.zSleep).length), dormentInvite: await C.evaluate(() => ZOMBIES.filter((z) => z.alive && !z.off && z.zSleep).length), debout: await C.evaluate(() => ZOMBIES.filter((z) => z.alive && !z.off).length), bandeauHote: await H.evaluate((b) => window.__msgs.filter((m) => m === b).length, wb), bandeauInvite: await C.evaluate((b) => window.__msgs.filter((m) => m === b).length, wb) };
      if (!wb || R.dernier.dormentHote || R.dernier.dormentInvite || R.dernier.debout !== hs.length - 1 || R.dernier.bandeauHote !== 1 || R.dernier.bandeauInvite !== 1) fail(R.id + ' : le dernier éveillé tombé, le réveil de tous et son bandeau des deux côtés : ' + JSON.stringify(R.dernier));
    };
    if (MAP === 'ferme') {
      await cardRound('battue', 6, async (R) => {
        await tick(1);
        R.meute = { hote: await H.evaluate(() => ZOMBIES.filter((z) => z.alive).map((z) => z.zk)), invite: await C.evaluate(() => ZOMBIES.filter((z) => z.alive && !z.off).map((z) => z.zk)) };
        const kinds = [...new Set(R.meute.invite)];
        if (R.meute.invite.length < 12 || R.meute.invite.length !== R.meute.hote.length || kinds.join() !== 'runner') fail('battue : la meute chez l’invité : ' + JSON.stringify({ hote: R.meute.hote.length, invite: R.meute.invite.length, sortes: kinds }));
        R.meute = { hote: R.meute.hote.length, invite: R.meute.invite.length, sortes: kinds };
        R.hurlements = { hote: (await snd(H)).howl, invite: (await snd(C)).howl };
        if (R.hurlements.hote !== 1 || R.hurlements.invite !== 1) fail('battue : la meute ne hurle pas une fois de part et d’autre : ' + JSON.stringify(R.hurlements));
      });
      await cardRound('epouv', 3, sleepers);
      await cardRound('brume', 3, async (R) => {
        await tick(8);
        R.brouillard = { hote: (await seen(H)).fog, invite: (await seen(C)).fog };
        if (Math.abs(R.brouillard.hote - 2.5) > 0.05 || Math.abs(R.brouillard.invite - R.brouillard.hote) > 0.05) fail('brume : le brouillard des deux côtés : ' + JSON.stringify(R.brouillard));
      });
    } else {
      await cardRound('coupure', 3, async (R) => {
        R.noir = { hote: R.vague.hote.noir, invite: R.vague.invite.noir };
        if (!R.noir.hote || !R.noir.invite) fail('coupure : le noir des deux côtés : ' + JSON.stringify(R.noir));
      });
      await cardRound('soldes', 6, async (R) => {
        await tick(1);
        R.rideaux = { hote: await H.evaluate(() => survCardShopGates().filter((op) => op.gate.down).length), invite: await C.evaluate(() => survCardShopGates().filter((op) => op.gate.down).length), n: await C.evaluate(() => survCardShopGates().length) };
        if (R.rideaux.hote || R.rideaux.invite || R.rideaux.n < 20) fail('soldes : des rideaux restent baissés : ' + JSON.stringify(R.rideaux));
        R.ecartHauteur = await C.evaluate(() => Math.round(window.__zDy * 100) / 100); R.sortisEtage = await H.evaluate(() => SVC.log.filter((e) => e.y > 2).length);
        if (R.ecartHauteur > 1) fail('soldes : chez l’invité, un mort n’est pas à sa hauteur (écart ' + R.ecartHauteur + ' m)');
        R.rideauxEntendus = { hote: (await snd(H)).roll, invite: (await snd(C)).roll };
        if (!(R.rideauxEntendus.hote >= 1 && R.rideauxEntendus.hote <= 5 && R.rideauxEntendus.invite >= 1 && R.rideauxEntendus.invite <= 5)) fail('soldes : rideaux qu’on entend se lever (de 1 à 5) : ' + JSON.stringify(R.rideauxEntendus));
      }, async () => {
        // huit rideaux baissés pendant la préparation (chez l'hôte, publiés)
        await H.evaluate(() => { for (const op of survCardShopGates().slice(0, 8)) { survGateSet(op, true); survPub('b', op.id); } });
        await C.evaluate(() => { window.__zDy = 0; });
      });
      await cardRound('vitrines', 3, sleepers);
    }
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock') || l.includes('clé non déclarée')); if (errs.length) { console.log(n + ' :'); for (const e of errs.slice(0, 8)) console.log('  ' + e); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ECHEC :'); for (const f of fails) console.log('  ' + f); process.exit(1); }
  console.log('PASS : cartes de la nuit en ligne (' + MAP + '), rien à signaler');
})();
