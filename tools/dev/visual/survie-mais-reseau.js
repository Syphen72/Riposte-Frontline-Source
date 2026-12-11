/* Le maïs de Holloway en ligne (src/09ib-survie-mais.js, 6.4.0) : node survie-mais-reseau.js   (PAGE=autre version)
   Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js (même relais : les messages passent entre deux images, tels que le jeu
   les envoie) ; l'hôte lance la survie sur la ferme, tient la préparation (pas de vague), se met à l'abri dans la maison et pose ses morts
   à la main. Rien de neuf sur le réseau : l'hôte lit le sprint de l'invité dans son état, l'invité calcule les froissements des morts
   qu'il reçoit. Vérifie :
   - VUE : un marcheur de l'hôte (immobile) à 10 m de l'invité, du maïs entre eux, ne voit pas l'invité en 3 s ; sur les chaumes, il le
     voit en 1 s ;
   - COURSE : l'invité court 2,4 s dans le maïs : l'hôte fait pour lui au moins 4 bruits discrets, qu'un mort caché à 9-11 m entend ;
     chez l'invité, aucun (les morts ne sont pas chez lui) ; l'invité qui marche 2 s dans le maïs n'en fait aucun ;
   - FROISSEMENT : un marcheur de l'hôte qui fait 5 m dans le maïs à 10 m de l'invité froisse au moins 3 fois chez l'invité ; sur les
     chaumes, aucune ;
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
    // relances : rechargements automatiques de la page après une perte du contexte WebGL (gpuAutoRetry, 01a-gpu.js) ; une page relancée repart
    // d'un menu neuf (machine très chargée, rendu logiciel), age : secondes depuis son chargement
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, mode: MATCH.mode, carte: CURMAP.id, mais: !!(CURMAP.def && CURMAP.def.corn), hote: survLocal(), autres: entities.filter((e) => e.isRemote).length, relances: +sessionStorage.getItem('dc_gpu_auto') || 0, age: Math.round(performance.now() / 1000) }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.mode === 'zombie' && d.carte === 'ferme' && d.mais && d.autres === 1)) throw new Error('départ : ' + JSON.stringify(out.depart));
    if (!out.depart[0].hote || out.depart[1].hote) throw new Error('hôte et invité : ' + JSON.stringify(out.depart));

    // l'hôte tient la préparation, range ses morts et s'abrite dans la maison (les morts du dehors ne le voient pas). Chez l'invité, les
    // corps de ces morts sont rangés tout de suite (il le fait de lui-même au bout de 5 s) : un mort que l'hôte remet dans la même case
    // pendant que le corps y est encore chez l'invité ne trouve pas sa case libre chez lui (survNetSnapIn), ce n'est pas l'objet de ce banc
    const hostClear = async () => {
      await H.evaluate(() => {
        SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null;
        for (const z of ZOMBIES) zombieStow(z);
        soundEvents.length = 0; const E = PL.ent; E.pos.set(0, groundHeight(0, 0, 2, 0.3), 0); E.vel.set(0, 0, 0); E.health = 100;
      });
      await tick(0.4);
      await C.evaluate(() => { for (const z of ZOMBIES) if (!z.off) zombieStow(z); });
    };
    // les morts debout chez l'invité : [case, suit l'hôte]
    const guestZ = () => C.evaluate(() => ZOMBIES.map((z, i) => (z.alive && !z.off ? [i, !!z.zNet] : null)).filter(Boolean));
    const hostZ = (x, z, frozen) => H.evaluate(([x, z, frozen]) => { const q = zombieSpawn('shambler', x, z, 0); q.zTgt = null; q.zHeard = null; q.zSenseT = 0; q.zLostT = 0; if (frozen) q.zSpd = 0; window.__z = q; return ZOMBIES.indexOf(q); }, [x, z, frozen]);
    const guestPut = (x, z, yaw) => C.evaluate(([x, z, yaw]) => { const E = PL.ent; KEYS.KeyW = false; KEYS.ShiftLeft = false; E.pos.set(x, groundHeight(x, z, 2, 0.3), z); E.vel.set(0, 0, 0); PL.yaw = E.yaw = yaw; PL.pitch = 0; E.health = 100; }, [x, z, yaw]);
    const guestAt = () => H.evaluate(() => { const g = entities.find((e) => e.isRemote); return [Math.round(g.pos.x * 100) / 100, Math.round(g.pos.z * 100) / 100]; });
    // pendant sec secondes : vrai dès que pred (sur la page P) l'est ; renvoie le temps, ou -1
    const tickUntil = async (sec, P, pred) => { for (let i = 0; i < Math.round(sec * 10); i++) { await tick(0.1); if (await P.evaluate(pred)) return (i + 1) / 10; } return -1; };
    const sightLine = () => H.evaluate(() => { const z = window.__z, g = entities.find((e) => e.isRemote), eye = new V3(z.pos.x, z.pos.y + 1.55, z.pos.z), ch = entChest(g, new V3()); return { ligneLibre: lineClear(eye, ch), coupee: cornBlocks(eye, ch), distance: Math.round(hyp(z.pos.x - g.pos.x, z.pos.z - g.pos.z) * 100) / 100 }; });

    // ---------- VUE ----------
    await hostClear(); await guestPut(-14.4, 3, Math.PI / 2); await tick(0.6);
    await hostZ(-24.4, 3, true);
    out.vue = { mais: Object.assign({ invite: await guestAt() }, await sightLine()) };
    out.vue.mais.vuApres = await tickUntil(3, H, () => { const g = entities.find((e) => e.isRemote); return window.__z.zTgt === g; });
    if (!out.vue.mais.ligneLibre || !out.vue.mais.coupee) fail('mise en place : la ligne de vue à travers le maïs ' + JSON.stringify(out.vue.mais));
    if (out.vue.mais.vuApres >= 0) fail('le marcheur de l’hôte voit l’invité à travers le maïs (' + out.vue.mais.vuApres + ' s)');
    await hostClear(); await guestPut(14.4, 0, -Math.PI / 2); await tick(0.6);
    await hostZ(24.4, 0, true);
    out.vue.chaumes = Object.assign({ invite: await guestAt() }, await sightLine());
    out.vue.chaumes.vuApres = await tickUntil(1, H, () => { const g = entities.find((e) => e.isRemote); return window.__z.zTgt === g; });
    if (!out.vue.chaumes.ligneLibre || out.vue.chaumes.coupee) fail('mise en place : la ligne de vue sur les chaumes ' + JSON.stringify(out.vue.chaumes));
    if (out.vue.chaumes.vuApres < 0) fail('sur les chaumes, le marcheur de l’hôte ne voit pas l’invité en 1 s');

    // ---------- COURSE ----------
    // l'invité va et vient dans un rang (demi-tour avant la coulée et avant le bout du rang) ; un mort caché, immobile, à 9-11 m
    const lane = (run) => C.evaluate((run) => { const E = PL.ent; if (E.pos.z > 7 && PL.yaw > 1) PL.yaw = 0; else if (E.pos.z < -2.2 && PL.yaw < 1) PL.yaw = Math.PI; KEYS.KeyW = true; KEYS.ShiftLeft = run; window.__runT += E.sprinting ? 0.1 : 0; window.__inT += FRM.inCorn(E.pos.x, E.pos.z) && hyp(E.vel.x, E.vel.z) > 2 ? 0.1 : 0; }, run);
    const course = async (run, sec) => {
      await hostClear(); await guestPut(-17.05, -3.2, Math.PI); await tick(0.6);
      await hostZ(-26, 2, true);
      await H.evaluate(() => { soundEvents.length = 0; window.__q0 = MAIS.quiet; });
      await C.evaluate(() => { window.__q0 = MAIS.quiet; window.__runT = 0; window.__inT = 0; });
      for (let i = 0; i < Math.round(sec * 10); i++) { await lane(run); await tick(0.1); }
      await C.evaluate(() => { KEYS.KeyW = false; KEYS.ShiftLeft = false; });
      await tick(0.3);
      const h = await H.evaluate(() => { const g = entities.find((e) => e.isRemote); return { bruitsInvite: soundEvents.filter((s) => s.quiet && s.who === g).length, compteur: MAIS.quiet - window.__q0, entendu: !!window.__z.zHeard, vu: window.__z.zTgt === g }; });
      const c = await C.evaluate(() => ({ compteurChezInvite: MAIS.quiet - window.__q0, enSprint: Math.round(window.__runT * 100) / 100, dansLeMais: Math.round(window.__inT * 100) / 100 }));
      return Object.assign(h, c);
    };
    out.course = await course(true, 2.4);
    if (!(out.course.enSprint > 1.5) || !(out.course.dansLeMais > 1.5)) fail('mise en place : l’invité ne court pas dans le maïs ' + JSON.stringify(out.course));
    if (out.course.bruitsInvite < 4) fail('l’hôte ne fait que ' + out.course.bruitsInvite + ' bruits discrets pour l’invité qui court 2,4 s dans le maïs (au moins 4)');
    if (out.course.compteurChezInvite) fail('l’invité fait des bruits de course chez lui (' + out.course.compteurChezInvite + ')');
    if (!out.course.entendu) fail('le mort caché de l’hôte n’entend pas l’invité courir dans le maïs');
    out.marche = await course(false, 2);
    if (!(out.marche.dansLeMais > 1.2)) fail('mise en place : l’invité ne marche pas dans le maïs ' + JSON.stringify(out.marche));
    if (out.marche.compteur || out.marche.bruitsInvite) fail('l’invité qui marche dans le maïs fait du bruit chez l’hôte ' + JSON.stringify(out.marche));

    // ---------- FROISSEMENT ----------
    // un marcheur de l'hôte va vers un bruit (zHeard) ; chez l'invité, ses froissements (MAIS.n) et le chemin qu'il y voit
    const rustle = async (x0, z0, x1, z1, px, pz) => {
      await hostClear(); await guestPut(px, pz, 0); await tick(0.6);
      const zi = await hostZ(x0, z0, false);
      await H.evaluate(([x1, z1]) => { const q = window.__z; window.__goal = new V3(x1, 0, z1); q.zHeard = window.__goal.clone(); q.zHeardT = MATCH.time; window.__last = q.pos.clone(); window.__walk = 0; window.__in = 0; }, [x1, z1]);
      await C.evaluate(() => { window.__n0 = MAIS.n; window.__last = null; window.__walk = 0; window.__in = 0; window.__dmax = 0; });
      // l'hôte n'envoie ses morts qu'une image sur deux ou trois (survNetSnap) : on attend que l'invité ait le sien, au plus 1,5 s
      let gz = [];
      for (let i = 0; i < 15; i++) { await tick(0.1); gz = await guestZ(); if (gz.length === 1 && gz[0][0] === zi && gz[0][1]) break; }
      if (gz.length !== 1 || gz[0][0] !== zi || !gz[0][1]) fail('mise en place : chez l’invité, les morts debout sont ' + JSON.stringify(gz) + ' (attendu [[' + zi + ', true]])');
      // la mesure part de maintenant chez les deux (le marcheur a pu faire quelques pas pendant l'attente)
      await H.evaluate(() => { window.__last = window.__z.pos.clone(); window.__walk = 0; window.__in = 0; });
      const watchC = () => C.evaluate((zi) => { const q = ZOMBIES[zi]; if (!q.alive || q.off) return; if (window.__last) { const m = hyp(q.pos.x - window.__last.x, q.pos.z - window.__last.z); window.__walk += m; if (FRM.inCorn(q.pos.x, q.pos.z)) window.__in += m; } else window.__last = new V3(); window.__last.copy(q.pos); window.__dmax = Math.max(window.__dmax, q.pos.distanceTo(camera.position)); }, zi);
      let walked = 0;
      for (let i = 0; i < 140 && walked < 5; i++) {
        await H.evaluate(() => { const q = window.__z; q.zHeard = window.__goal.clone(); q.zHeardT = MATCH.time; });
        await tick(0.1); await watchC();
        walked = await H.evaluate(() => { const q = window.__z, m = hyp(q.pos.x - window.__last.x, q.pos.z - window.__last.z); window.__walk += m; if (FRM.inCorn(q.pos.x, q.pos.z)) window.__in += m; window.__last.copy(q.pos); return window.__walk; });
      }
      // il s'arrête : l'invité rattrape ses derniers paquets
      await H.evaluate(() => { window.__z.zSpd = 0; });
      for (let i = 0; i < 6; i++) { await tick(0.1); await watchC(); }
      const h = await H.evaluate(() => ({ marche: Math.round(window.__walk * 100) / 100, dansLeMais: Math.round(window.__in * 100) / 100 }));
      const c = await C.evaluate(() => ({ froissements: MAIS.n - window.__n0, vuMarcher: Math.round(window.__walk * 100) / 100, vuDansLeMais: Math.round(window.__in * 100) / 100, auditeurMax: Math.round(window.__dmax * 100) / 100 }));
      return Object.assign({ index: zi }, h, c);
    };
    out.froissement = { mais: await rustle(-24.4, -1.5, -24.4, 8, -14.4, 2), chaumes: await rustle(24.4, -1.5, 24.4, 8, 14.4, 2) };
    const FM = out.froissement.mais, FC = out.froissement.chaumes;
    if (!(FM.marche >= 5 && FM.dansLeMais >= 4.5 && FM.vuDansLeMais >= 4.5)) fail('mise en place : le marcheur ne fait pas 5 m dans le maïs (chez les deux) ' + JSON.stringify(FM));
    if (FM.auditeurMax > 12) fail('mise en place : le marcheur passe trop loin de l’invité ' + JSON.stringify(FM));
    if (FM.froissements < 3) fail('un marcheur de l’hôte qui fait 5 m dans le maïs ne froisse que ' + FM.froissements + ' fois chez l’invité');
    if (!(FC.marche >= 5 && FC.vuMarcher >= 4.5)) fail('mise en place : le marcheur ne fait pas 5 m sur les chaumes ' + JSON.stringify(FC));
    if (FC.froissements) fail('un marcheur de l’hôte sur les chaumes froisse chez l’invité (' + FC.froissements + ')');
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ÉCHECS :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('maïs de Holloway en ligne : rien à signaler');
})();
