/* Les cases des morts en ligne (survNetSnapIn, src/09ia-survie.js ; zombieSpawn, src/07g-zombies.js) : node survie-cases-reseau.js
   (PAGE=autre version). Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js ; l'hôte tient la préparation et pose ses morts
   à la main. Vérifie :
   - CASE : un marcheur de l'hôte meurt ; son corps reste chez l'invité (5 s) ; l'hôte range le sien tout de suite et pose un coureur dans
     la même case. Chez l'invité, le coureur prend cette case (suivi par le réseau, à sa place) et aucun autre mort ne se lève : l'ancien
     code prenait la première case libre de l'invité et y réveillait un mort fantôme, mené par l'IA de l'invité ;
   - TOUT : aucune erreur dans les pages.
   C'est une simulation : pas de vrai réseau (latence, pertes). */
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
  // une manche : trois images de chaque page, puis les messages
  const tick = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { for (const p of pages) await p.evaluate(() => { for (let k = 0; k < 3; k++) if (MATCH.state === 'playing' || MATCH.state === 'finish') matchTick(1 / 30, true); }); await relay(); } };
  try {
    // salon, arrivée, lancement (attentes sur l'état, pas sur une durée : une machine chargée met plus longtemps)
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { await relay(); if (await H.evaluate(f)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
    await H.evaluate(() => netHost({}));
    await until(() => NET.joined, 30000);
    const code = await H.evaluate(() => NET.code);
    await C.evaluate((code) => netJoinLobby(code), code);
    await until(() => NET.players.size === 2, 60000);
    if ((await H.evaluate(() => NET.players.size)) !== 2) throw new Error('l’invité ne rejoint pas le salon');
    await H.evaluate(() => netLaunch());
    for (let i = 0; i < 600; i++) {
      await settle(500); const st = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.state + '/' + NET.phase + '/' + (NET.on ? 'on' : 'off'))));
      if (i % 20 === 0) console.log('chargement ' + (i / 2) + ' s : ' + st.join(' | '));
      if (st.every((s) => s.startsWith('playing'))) break;
    }
    for (const p of pages) await p.evaluate(() => { LOCK.fallback = true; });
    await tick(1);
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, mode: MATCH.mode, carte: CURMAP.id, mais: !!(CURMAP.def && CURMAP.def.corn), hote: survLocal(), autres: entities.filter((e) => e.isRemote).length }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.mode === 'zombie' && d.carte === 'ferme' && d.mais && d.autres === 1)) throw new Error('départ : ' + JSON.stringify(out.depart));
    if (!out.depart[0].hote || out.depart[1].hote) throw new Error('hôte et invité : ' + JSON.stringify(out.depart));

    // l'hôte tient la préparation (pas de vague), range ses morts et les pose lui-même ; chez l'invité, rien n'est rangé à la main
    await H.evaluate(() => {
      SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null;
      for (const z of ZOMBIES) zombieStow(z);
      const E = PL.ent; E.pos.set(0, groundHeight(0, 0, 2, 0.3), 0); E.vel.set(0, 0, 0); E.health = 100;
    });
    await tick(0.6);
    await C.evaluate(() => { for (const z of ZOMBIES) if (!z.off) zombieStow(z); });
    // les morts debout chez l'invité : [case, sorte, suit l'hôte]
    const guestZ = () => C.evaluate(() => ZOMBIES.map((z, i) => (z.alive && !z.off ? [i, z.zk, !!z.zNet] : null)).filter(Boolean));
    const hostZ = () => H.evaluate(() => ZOMBIES.map((z, i) => (z.alive && !z.off ? [i, z.zk] : null)).filter(Boolean));
    const hostPut = (kind, x, z) => H.evaluate(([kind, x, z]) => { const q = zombieSpawn(kind, x, z, 0); q.zSpd = 0; q.zTgt = null; q.zHeard = null; window.__z = q; return ZOMBIES.indexOf(q); }, [kind, x, z]);

    // ---------- CASE ----------
    // 1. un marcheur de l'hôte, immobile loin de tout, arrive chez l'invité dans la même case
    out.pose = { caseHote: await hostPut('shambler', 20, 22) };
    await tick(0.5);
    out.pose.invite = await guestZ();
    if (JSON.stringify(out.pose.invite) !== JSON.stringify([[out.pose.caseHote, 'shambler', true]])) fail('mise en place : l’invité ne reçoit pas le marcheur dans sa case ' + JSON.stringify(out.pose));
    // 2. il meurt chez l'hôte : l'invité garde son corps (5 s chez lui)
    await H.evaluate(() => { const q = window.__z; q.alive = false; q.health = 0; q.respawnT = 5; q.zTgt = null; q.zPath = null; });
    await tick(0.4);
    out.mort = await C.evaluate((i) => { const q = ZOMBIES[i]; return { vivant: q.alive, range: q.off }; }, out.pose.caseHote);
    if (out.mort.vivant || out.mort.range) fail('mise en place : le corps n’est pas resté chez l’invité ' + JSON.stringify(out.mort));
    // 3. l'hôte range le corps tout de suite et pose un coureur, qui prend la même case (la première libre chez lui)
    await H.evaluate(() => zombieStow(window.__z));
    out.reprise = { caseHote: await hostPut('runner', -20, 22) };
    if (out.reprise.caseHote !== out.pose.caseHote) fail('mise en place : l’hôte n’a pas repris la même case ' + JSON.stringify([out.pose, out.reprise]));
    await tick(0.6);
    out.reprise.hote = await hostZ(); out.reprise.invite = await guestZ();
    // chez l'invité : le coureur dans la case de l'hôte, suivi par le réseau, et aucun autre mort debout (l'ancien code en réveillait un
    // dans une autre case, mené par l'IA de l'invité, à chaque paquet tant que le corps restait)
    if (JSON.stringify(out.reprise.invite) !== JSON.stringify([[out.reprise.caseHote, 'runner', true]])) fail('l’invité ne met pas le coureur de l’hôte dans sa case (mort fantôme) ' + JSON.stringify(out.reprise));
    await tick(1.5);
    out.reprise.inviteApres = await guestZ();
    if (out.reprise.inviteApres.length !== 1) fail('des morts fantômes apparaissent chez l’invité ' + JSON.stringify(out.reprise.inviteApres));
    out.reprise.place = await C.evaluate((i) => { const q = ZOMBIES[i]; return [Math.round(q.pos.x * 10) / 10, Math.round(q.pos.z * 10) / 10]; }, out.reprise.caseHote);
    if (Math.abs(out.reprise.place[0] + 20) > 1 || Math.abs(out.reprise.place[1] - 22) > 1) fail('le coureur n’est pas à sa place chez l’invité ' + JSON.stringify(out.reprise.place));
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ÉCHECS :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('cases des morts en ligne : rien à signaler');
})();
