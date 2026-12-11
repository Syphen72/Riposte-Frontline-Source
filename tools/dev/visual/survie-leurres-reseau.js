/* Leurres et explosions du décor en ligne (6.4.0 : src/09ib-survie-leurres.js, DMG_WORLD dans 04c-degats.js) : node survie-leurres-reseau.js
   (MAP=galerie : la galerie ; sinon la ferme ; PAGE=autre version)
   Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js (le vrai salon, le vrai lancement, les vrais messages), l'hôte et
   l'invité. Vérifie :
   FERME
   - COUP DU DÉCOR : un baril rouge allumé par rien à 3,5 m de l'invité le blesse chez lui ('wd', appliqué une fois), pas l'hôte au loin ;
   - CRÉDIT : l'invité tire dans le baril de l'appentis ('prop'), puis il saute sans auteur chez l'hôte : les morts du souffle sont à
     l'invité (ses points, chez lui), pas à l'hôte ;
   - CLOCHE : l'invité la demande à 10 m : refusée ; à la corde, par l'action : l'hôte la sonne (leurre, attente de 45 s) ; chez l'invité le
     leurre ('lu'), la cloche qui se balance, l'attente, et l'action qui la dit ; redemandée pendant l'attente : refusée, l'invité reçoit le
     message ; un 'lu' perdu : le paquet d'état (s.lu) rend le leurre et l'attente à l'invité ;
   GALERIE
   - ALARME : une voiture abîmée chez l'hôte sonne chez l'invité (un coup toutes les 0,8 s, feux qui clignotent), un second coup ne la
     relance pas ;
   - SONO : l'invité au pupitre du poste de sécurité appelle la cour de livraison : l'hôte l'appelle, les morts de la cour y vont (vus aux
     mêmes places chez l'invité), le voyant rouge et l'attente chez l'invité ; l'autre zone pendant l'attente : refusée, message.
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
  // trois images par page, puis le relais ; window.__hold : ce que le banc tient en place avant chaque image (positions, mesures)
  const tick = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { for (const p of pages) await p.evaluate(() => { for (let k = 0; k < 3; k++) if (MATCH.state === 'playing' || MATCH.state === 'finish') { if (window.__hold) window.__hold(); matchTick(1 / 30, true); } }); await relay(); } };
  const spy = (P) => P.evaluate(() => {
    window.__msgs = []; window.__wd = [];
    const m = hudMsg; hudMsg = function (s, ...a) { window.__msgs.push(String(s)); return m(s, ...a); };
    const n = lureNet; lureNet = function (e, ev) { if (ev && ev.k === 'wd' && ev.to === NET.me) window.__wd.push(ev.d); return n(e, ev); };
  });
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
    for (let i = 0; i < 600; i++) {
      await settle(500); const st = await Promise.all(pages.map((p) => p.evaluate(() => MATCH.state + '/' + NET.phase + '/' + (NET.on ? 'on' : 'off'))));
      if (i % 20 === 0) console.log('chargement ' + (i / 2) + ' s : ' + st.join(' | '));
      if (st.every((s) => s.startsWith('playing'))) break;
    }
    for (const p of pages) await p.evaluate(() => { LOCK.fallback = true; SV.phase = 'prep'; SV.t = 1e9; for (const z of ZOMBIES) if (z.alive) zombieStow(z); window.__hold = null; });
    // les deux pages n'avancent plus qu'aux images du banc : leurs boucles d'affichage faisaient aussi tourner la partie, chacune à son rythme,
    // et les horloges des deux pages s'écartaient de secondes (les attentes comparées de part et d'autre avec)
    for (const p of pages) await p.evaluate(() => { const mt = matchTick; matchTick = function (dt, bg) { return bg ? mt(dt, bg) : dt; }; });
    await tick(1);
    await spy(C);
    // relances : rechargements automatiques de la page après une perte du contexte WebGL (gpuAutoRetry, 01a-gpu.js) ; une page relancée repart
    // d'un menu neuf (machine très chargée, rendu logiciel), age : secondes depuis son chargement
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, carte: CURMAP.id, sv: SV.on, autres: entities.filter((e) => e.isRemote).length, sites: LURE.sites.map((s) => s.k + s.o).join(' '), zones: LURE.zones.length, relances: +sessionStorage.getItem('dc_gpu_auto') || 0, age: Math.round(performance.now() / 1000) }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.carte === MAP && d.sv && d.autres === 1)) fail('les deux pages ne jouent pas la survie sur ' + MAP + ' : ' + JSON.stringify(out.depart));
    // l'invité tenu en place (et l'hôte), à chaque image
    const place = async (P, x, y, z) => { await P.evaluate(([x, y, z]) => { window.__at = [x, y, z]; const f = window.__hold; window.__hold = () => { const e = PL.ent; e.pos.set(window.__at[0], window.__at[1], window.__at[2]); e.vel.set(0, 0, 0); if (window.__extra) window.__extra(); }; void f; }, [x, y, z]); };
    if (MAP === 'ferme') {
      const S = await H.evaluate(() => { const s = LURE.bell; return { x: s.x, y: s.y, z: s.z, mx: s.mx, mz: s.mz }; });
      await place(H, -21, 0, -15);
      // ---- un baril allumé par rien près de l'invité : 'wd' ----
      const drum = (x, z) => H.evaluate(([x, z]) => PHYS.bodies.findIndex((b) => b.boom && b.state !== 0 && Math.hypot(b.p.x - x, b.p.z - z) < 0.8), [x, z]);
      const b1 = await drum(S.mx, S.mz);
      await place(C, S.mx + 3.5, 0, S.mz + 0.3); await C.evaluate(() => { PL.ent.health = 100; });
      await tick(0.6);
      const hpH0 = await H.evaluate(() => { PL.ent.health = 100; return 100; });
      if (b1 < 0) fail('baril rouge au pied de la cloche introuvable');
      else {
        await H.evaluate((i) => propBoomCheck(PHYS.bodies[i], null), b1);
        await tick(2.6);
        out.coupDuDecor = { invite: await C.evaluate(() => ({ sante: Math.round(PL.ent.health), vivant: PL.ent.alive, aTerre: !!PL.ent.downed, wd: window.__wd.slice() })), hote: await H.evaluate(() => Math.round(PL.ent.health)), barilHote: await H.evaluate((i) => PHYS.bodies[i].state, b1), barilInvite: await C.evaluate((i) => PHYS.bodies[i].state, b1) };
        const I = out.coupDuDecor.invite;
        if (out.coupDuDecor.barilHote !== 0 || out.coupDuDecor.barilInvite !== 0) fail('le baril n’éclate pas chez les deux : ' + JSON.stringify(out.coupDuDecor));
        if (!(I.sante < 100)) fail('l’explosion sans auteur ne blesse pas l’invité à 3,5 m : ' + JSON.stringify(I));
        if (I.wd.length !== 1) fail('l’invité reçoit ' + I.wd.length + ' coups du décor au lieu d’un : ' + JSON.stringify(I.wd));
        else if (Math.abs(100 - I.sante - I.wd[0]) > 1 && I.vivant && !I.aTerre) fail('l’invité ne perd pas le coup annoncé : ' + JSON.stringify(I));
        if (out.coupDuDecor.hote !== hpH0) fail('l’hôte, au loin, est blessé par l’explosion');
      }
      await C.evaluate(() => { PL.ent.health = 100; });
      // ---- l'invité tire dans le baril de l'appentis, il saute sans auteur chez l'hôte : les morts sont à l'invité ----
      const b2 = await drum(14.62, -14.15);
      if (b2 < 0) fail('baril rouge de l’appentis introuvable');
      else {
        await place(C, 6.4, 0, -14.6); await tick(0.5);
        const k0 = await C.evaluate(() => ({ kills: SVSTAT.kills, points: SVSTAT.points })), kh0 = await H.evaluate(() => SVSTAT.kills);
        await C.evaluate((i) => { const b = PHYS.bodies[i]; propShotLocal(b, b.p.clone(), new V3(1, 0, 0), 20, PL.ent); }, b2);
        await tick(0.5);
        const marked = await H.evaluate((i) => { const b = PHYS.bodies[i], g = entities.find((e) => e.isRemote); return !!g && b.lastBy === g; }, b2);
        await H.evaluate((i) => {
          // (dehors, du côté de la cour : le mur ouest de l'appentis est juste derrière le baril)
          const b = PHYS.bodies[i], spots = [[13.2, -14.2], [13.8, -15.3], [14.4, -12.6]];
          window.__z = spots.map(([x, z]) => zombieSpawn('shambler', x, z, 0));
          window.__extra = () => window.__z.forEach((z, k) => { if (z.alive) { z.pos.set(spots[k][0], 0, spots[k][1]); z.vel.set(0, 0, 0); } });
          propBoomCheck(b, null);
        }, b2);
        await tick(2.8);
        await H.evaluate(() => { window.__extra = null; });
        out.credit = { marque: marked, mortsHote: await H.evaluate(() => window.__z.filter((z) => !z.alive).length), invite: await C.evaluate((k) => ({ kills: SVSTAT.kills - k.kills, points: SVSTAT.points - k.points }), k0), hote: (await H.evaluate(() => SVSTAT.kills)) - kh0 };
        if (!marked) fail('le tir de l’invité ne marque pas le baril chez l’hôte (lastBy)');
        if (out.credit.mortsHote < 3) fail('le baril sans auteur ne tue que ' + out.credit.mortsHote + ' morts sur 3');
        if (out.credit.invite.kills !== out.credit.mortsHote || !(out.credit.invite.points > 0)) fail('les morts du baril ne reviennent pas à l’invité qui l’avait touché : ' + JSON.stringify(out.credit));
        if (out.credit.hote !== 0) fail('les morts du baril touché par l’invité sont comptés à l’hôte');
        await H.evaluate(() => { for (const z of ZOMBIES) zombieStow(z); });
      }
      // ---- la cloche : demandée de 10 m, refusée ----
      await place(C, S.x, 0, S.z + 10); await tick(0.6);
      await C.evaluate(() => survNetReq('bell', 0)); await tick(1);
      out.cloche = { de10m: await H.evaluate(() => ({ leurre: LURE.list.some((L) => L.k === 'bell'), attente: Math.round(LURE.cd.bell - MATCH.time) })) };
      if (out.cloche.de10m.leurre || out.cloche.de10m.attente > 0) fail('la cloche demandée par l’invité à 10 m est sonnée : ' + JSON.stringify(out.cloche.de10m));
      // ---- à la corde, par l'action ----
      await place(C, S.x + 0.4, 0, S.z - 0.35); await tick(0.6);
      await C.evaluate(() => { window.__swing = 0; window.__extra = () => { window.__swing = Math.max(window.__swing, Math.abs(LURE.bell.g.rotation.x)); }; });
      const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a && a.dur) { SACT.cur = a; SACT.t = 0; SACT.dur = a.dur; } else if (a) a.run(); return a ? a.k + ' / ' + a.label : null; });
      await tick(2.2);
      out.cloche.action = act;
      out.cloche.hote = await H.evaluate(() => ({ leurre: LURE.list.some((L) => L.k === 'bell'), attente: Math.round(LURE.cd.bell - MATCH.time) }));
      out.cloche.invite = await C.evaluate(() => { const a = survActionAt(PL.ent); return { leurre: LURE.list.some((L) => L.k === 'bell'), attente: Math.round(LURE.cd.bell - MATCH.time), balancement: +window.__swing.toFixed(2), action: a ? a.k + ' / ' + a.label : null }; });
      if (!act || !act.startsWith('bell')) fail('l’invité à la corde n’a pas l’action de la cloche : ' + act);
      if (!out.cloche.hote.leurre || Math.abs(out.cloche.hote.attente - 43) > 2) fail('la cloche demandée à la corde n’est pas sonnée chez l’hôte : ' + JSON.stringify(out.cloche.hote));
      if (!out.cloche.invite.leurre) fail('l’invité ne reçoit pas le leurre de la cloche (lu)');
      if (Math.abs(out.cloche.invite.attente - out.cloche.hote.attente) > 1) fail('l’attente de la cloche n’est pas la même chez l’invité : ' + JSON.stringify(out.cloche));
      if (!(out.cloche.invite.balancement > 0.15)) fail('la cloche ne se balance pas chez l’invité');
      if (!out.cloche.invite.action || !out.cloche.invite.action.startsWith('lureWait')) fail('pendant l’attente, l’action de l’invité ne dit pas le temps qu’il reste : ' + out.cloche.invite.action);
      // ---- redemandée pendant l'attente : refusée, message ----
      const cd1 = await H.evaluate(() => LURE.cd.bell);
      await C.evaluate(() => { window.__msgs.length = 0; survNetReq('bell', 0); }); await tick(1);
      out.cloche.pendantAttente = { attenteInchangee: (await H.evaluate(() => LURE.cd.bell)) === cd1, message: await C.evaluate(() => window.__msgs.filter((m) => m.startsWith('Cloche disponible')).slice(0, 2)) };
      if (!out.cloche.pendantAttente.attenteInchangee) fail('la cloche redemandée pendant l’attente est relancée');
      if (!out.cloche.pendantAttente.message.length) fail('l’invité refusé ne reçoit pas le message d’attente');
      // ---- un 'lu' perdu : le paquet d'état rend le leurre et l'attente ----
      await C.evaluate(() => { for (const L of LURE.list) lureEnd(L); LURE.list.length = 0; LURE.cd.bell = 0; });
      await tick(1.6);
      out.cloche.paquet = await C.evaluate(() => ({ leurre: LURE.list.some((L) => L.k === 'bell'), attente: Math.round(LURE.cd.bell - MATCH.time) }));
      if (!out.cloche.paquet.leurre || out.cloche.paquet.attente < 30) fail('le paquet d’état ne rend pas la cloche à l’invité : ' + JSON.stringify(out.cloche.paquet));
      await C.evaluate(() => { window.__extra = null; });
    } else {
      // ---- l'alarme d'une voiture abîmée chez l'hôte ----
      const car = await H.evaluate(() => { const r = DMG.veh.find((q) => q.kind === 'car' && q.state === 0 && q.pose); return r ? { id: r.id, x: r.c.x, z: r.c.z, y: r.pose.y } : null; });
      if (!car) fail('aucune voiture destructible');
      else {
        await place(H, car.x + 6, car.y, car.z); await place(C, car.x - 9, car.y, car.z);
        await tick(0.5);
        await C.evaluate((id) => { window.__lit = 0; window.__dark = 0; window.__extra = () => { const L = LURE.list.find((q) => q.k === 'car' && q.o === id); if (L && L.g) { if (L.g.visible) window.__lit++; else window.__dark++; } }; }, car.id);
        const t0 = await C.evaluate(() => MATCH.time);
        await H.evaluate((id) => { const r = DMG.veh[id]; vehDamage(r, r.hpMax * 0.2, PL.ent); }, car.id);
        await tick(5);
        await H.evaluate((id) => { vehDamage(DMG.veh[id], 8, PL.ent); }, car.id);
        await tick(9);
        out.alarme = await C.evaluate(([id, t0]) => { const b = LURE.log.filter((q) => q.k === 'car' && q.o === id).map((q) => +(q.t - t0).toFixed(2)); return { coups: b.length, premier: b[0], dernier: b[b.length - 1], feux: { allumes: window.__lit, eteints: window.__dark }, finie: !LURE.list.some((q) => q.k === 'car') }; }, [car.id, t0]);
        out.alarme.hote = await H.evaluate((id) => LURE.log.filter((q) => q.k === 'car' && q.o === id).length, car.id);
        if (out.alarme.coups < 14 || out.alarme.coups > 16) fail('alarme chez l’invité : ' + out.alarme.coups + ' coups au lieu de 15 : ' + JSON.stringify(out.alarme));
        if (out.alarme.hote < 14 || out.alarme.hote > 16) fail('alarme chez l’hôte : ' + out.alarme.hote + ' coups au lieu de 15 (relancée par le second coup ?)');
        if (!(out.alarme.feux.allumes > 20 && out.alarme.feux.eteints > 20)) fail('les feux de détresse ne clignotent pas chez l’invité : ' + JSON.stringify(out.alarme.feux));
        if (!out.alarme.finie) fail('l’alarme dure plus de 12 s chez l’invité');
        await C.evaluate(() => { window.__extra = null; });
      }
      // ---- la sono, demandée par l'invité au pupitre ----
      const P1 = await H.evaluate(() => { const s = LURE.sites.find((q) => q.k === 'pa' && q.o === 1), Z = LURE.zones[1]; return s && Z ? { x: s.x, y: s.y, z: s.z, mx: Z.mx, mz: Z.mz } : null; });
      if (!P1) fail('le pupitre de la sono est introuvable');
      else {
        await place(H, 0, 0, 2); await place(C, P1.x - 0.25, P1.y, P1.z);
        await C.evaluate(() => { PL.ent.yaw = PL.yaw = -Math.PI / 2; });
        await H.evaluate(() => { window.__z = [[-14, -34], [-30, -37], [-16, -27], [-31, -27]].map(([x, z]) => zombieSpawn('shambler', x, z, 0)); });
        await tick(0.6);
        const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a && a.dur) { SACT.cur = a; SACT.t = 0; SACT.dur = a.dur; } else if (a) a.run(); return a ? a.k + a.o + ' / ' + a.label : null; });
        await tick(1.2);
        out.sono = { action: act, hote: await H.evaluate(() => { const L = LURE.list.find((q) => q.k === 'pa'); return { zone: L ? L.o : null, attente: Math.round(LURE.cd.pa - MATCH.time) }; }), invite: await C.evaluate(() => { const L = LURE.list.find((q) => q.k === 'pa'); return { zone: L ? L.o : null, attente: Math.round(LURE.cd.pa - MATCH.time), voyant: LURE.paState }; }) };
        if (!act || !act.startsWith('pa1')) fail('l’invité au pupitre n’a pas l’action de la sono : ' + act);
        if (out.sono.hote.zone !== 1 || Math.abs(out.sono.hote.attente - 44) > 2) fail('l’hôte n’appelle pas la cour de livraison : ' + JSON.stringify(out.sono.hote));
        if (out.sono.invite.zone !== 1 || out.sono.invite.voyant !== 2 || Math.abs(out.sono.invite.attente - out.sono.hote.attente) > 1) fail('l’invité ne voit pas l’appel de la sono : ' + JSON.stringify(out.sono.invite));
        await tick(9);
        const dist = (P) => P.evaluate(([mx, mz]) => window.__z ? window.__z.map((z) => +Math.hypot(z.pos.x - mx, z.pos.z - mz).toFixed(1)) : ZOMBIES.filter((z) => z.alive).map((z) => +Math.hypot(z.pos.x - mx, z.pos.z - mz).toFixed(1)), [P1.mx, P1.mz]);
        out.sono.distances = { hote: await dist(H), invite: await dist(C) };
        if (out.sono.distances.hote.filter((d) => d < 5).length < 3) fail('la sono n’attire pas les morts de la cour chez l’hôte : ' + JSON.stringify(out.sono.distances.hote));
        if (out.sono.distances.invite.filter((d) => d < 5.5).length < 3) fail('l’invité ne voit pas les morts dans la cour : ' + JSON.stringify(out.sono.distances.invite));
        // l'autre zone pendant l'attente
        await C.evaluate(() => { window.__msgs.length = 0; survNetReq('pa', 0); }); await tick(1);
        out.sono.autreZone = { leurre: await H.evaluate(() => LURE.list.some((q) => q.k === 'pa' && q.o === 0)), message: await C.evaluate(() => window.__msgs.filter((m) => m.startsWith('Sono disponible')).slice(0, 2)) };
        if (out.sono.autreZone.leurre) fail('la sono accepte l’autre zone pendant son attente');
        if (!out.sono.autreZone.message.length) fail('l’invité refusé ne reçoit pas le message d’attente de la sono');
      }
    }
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ECHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS : leurres en ligne (' + MAP + '), rien à signaler');
})();
