/* Boutiques de la survie en ligne (6.4.0 : src/09ib-survie-boutiques.js) : node survie-boutiques-reseau.js
   (MAP=ferme : la radio de Holloway ; sinon les caisses d'Halcyon ; PAGE=autre version)
   Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js (le vrai salon, le vrai lancement, les vrais messages), l'hôte et
   l'invité. Le relais peut retenir les messages de l'hôte vers l'invité : on voit ce que l'invité a avant la réponse de l'hôte. Vérifie :
   GALERIE
   - ACHAT : l'invité achète le Remington 870 par l'action ; l'hôte le vend (stock, paiement noté en attente), mais tant que sa réponse
     n'est pas arrivée, l'invité n'a rien payé ni rien reçu ; arrivée : 1500 points de moins, une seule fois (les renvois de l'événement ne
     refont rien), le Remington 870 en main chez l'invité, et chez l'hôte (l'arme qu'il voit) ; le stock baisse chez l'invité aussi ;
   - FAUX ACHAT : un achat demandé sans les points (l'événement envoyé à la main, sans la vérification de l'invité) : refusé, ni réponse,
     ni stock, ni points ; l'invité reçoit le message ;
   - DEHORS : un achat demandé depuis le mail devant la supérette (la boisson à portée, hors de la boutique) : refusé ;
   - DEUX DEMANDES : deux achats d'adrénaline demandés d'un coup avec de quoi n'en payer qu'un : un seul passe, payé une fois ;
   - VOL : l'invité vole l'AA-12, accroupi : rien à payer, l'AA-12 en main, l'alarme chez les deux (les feux clignotent chez l'invité), le
     leurre chez l'hôte, 3 morts de plus à la vague suivante ;
   FERME
   - RADIO : l'invité commande la veste ; payée à la réponse de l'hôte seulement ; la livraison est vue chez lui, tombe 20 à 30 s plus tard
     chez les deux ; il l'ouvre par l'action : la veste est à lui, la caisse disparaît chez les deux.
   C'est une simulation : pas de vrai réseau (latence, pertes) ; elle vérifie les messages et leur effet de part et d'autre. */
const { openGame } = require('./common');
const MAP = process.env.MAP === 'ferme' ? 'ferme' : 'galerie';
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
  // dirs : les sens relayés (0 : de l'hôte vers l'invité, 1 : de l'invité vers l'hôte) ; un sens retenu garde ses messages pour plus tard
  const relay = async (dirs = [0, 1]) => {
    for (const k of dirs) {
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
  // trois images par page, puis le relais ; window.__hold : ce que le banc tient en place avant chaque image (positions, regard, mesures)
  const tick = async (sec, dirs) => { for (let i = 0; i < Math.round(sec * 10); i++) { for (const p of pages) await p.evaluate(() => { for (let k = 0; k < 3; k++) if (MATCH.state === 'playing' || MATCH.state === 'finish') { if (window.__hold) window.__hold(); matchTick(1 / 30, true); } }); await relay(dirs); } };
  // un joueur tenu en (x, y, z), le regard sur (tx, ty, tz) (rien : regard inchangé), accroupi ou non
  const place = (P, x, y, z, t, crouch) => P.evaluate(([x, y, z, t, crouch]) => {
    PL.crouchToggle = !!crouch;
    window.__hold = () => {
      const E = PL.ent; E.pos.set(x, y, z); E.vel.set(0, 0, 0); E.health = Math.max(E.health, 100);
      if (t) { const ey = E.pos.y + (E.eyeH || 1.62), dx = t[0] - x, dy = t[1] - ey, dz = t[2] - z, d = Math.hypot(dx, dy, dz); PL.yaw = E.yaw = Math.atan2(-dx, -dz); PL.pitch = Math.asin(dy / d); }
      if (window.__extra) window.__extra();
    };
  }, [x, y, z, t || null, !!crouch]);
  // devant l'objet k d'une caisse d'Halcyon, côté client, le regard dessus
  const SIDE = { sport: 1, pharma: 1, superette: 1, mode: -1, securite: 1 };
  const atSlot = async (k, crouch) => {
    const s = await C.evaluate((k) => { const s = SHOP.slots.find((q) => q.k === k); return s ? { i: s.i, x: s.x, y: s.y, z: s.z, y0: s.y0, till: SHOP.tills[s.ti].s } : null; }, k);
    if (!s) { fail('objet ' + k + ' introuvable chez l’invité'); return null; }
    await place(C, s.x, s.y0, s.z + SIDE[s.till] * 0.95, [s.x, s.y + 0.06, s.z], crouch);
    await tick(crouch ? 0.7 : 0.4);
    return s;
  };
  const stock = (P, k) => P.evaluate((k) => { const s = SHOP.slots.find((q) => q.k === k); return s ? s.n : null; }, k);
  const guest = () => C.evaluate(() => ({ points: SVSTAT.points, arme: PL.ent.arms.slots[PL.ent.arms.cur].def.id, ack: SHOP.ackQ }));
  const remote = () => H.evaluate(() => { const g = entities.find((e) => e.isRemote && !e.remoteBot); return g ? { arme: g.weapon && g.weapon.key, bourse: g.svWallet, attente: (g.svShopPend || []).map((x) => x.q + ':' + x.p), reponse: g.svShopQ } : null; });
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
    for (const p of pages) await p.evaluate(() => { LOCK.fallback = true; SV.phase = 'prep'; SV.t = 1e9; for (const z of ZOMBIES) if (z.alive) zombieStow(z); window.__hold = null; window.__extra = null; });
    // les deux pages n'avancent plus qu'aux images du banc (voir survie-leurres-reseau.js)
    for (const p of pages) await p.evaluate(() => { const mt = matchTick; matchTick = function (dt, bg) { return bg ? mt(dt, bg) : dt; }; });
    await tick(1);
    await C.evaluate(() => { window.__msgs = []; const m = hudMsg; hudMsg = function (s, ...a) { window.__msgs.push(String(s)); return m(s, ...a); }; });
    // relances : rechargements automatiques d'une page après une perte du contexte WebGL (gpuAutoRetry, 01a-gpu.js)
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, carte: CURMAP.id, sv: SV.on, autres: entities.filter((e) => e.isRemote).length, objets: SHOP.slots.length, radio: !!SHOP.radio, relances: +sessionStorage.getItem('dc_gpu_auto') || 0, age: Math.round(performance.now() / 1000) }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.carte === MAP && d.sv && d.autres === 1)) fail('les deux pages ne jouent pas la survie sur ' + MAP + ' : ' + JSON.stringify(out.depart));
    if (MAP === 'galerie') {
      await place(H, 0, 0, 2);
      // ---------- ACHAT ----------
      await C.evaluate(() => { SVSTAT.points = 2000; });
      const s870 = await atSlot('rem870', false);
      if (s870) {
        const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a) survUse(); return a ? a.k + ' / ' + a.label : null; });
        out.achat = { action: act, avant: await guest() };
        // l'action finit chez l'invité (0,8 s), l'hôte reçoit la demande ; ses messages vers l'invité sont retenus
        await tick(1.4, [1]);
        out.achat.sansReponse = { invite: await guest(), stockHote: await stock(H, 'rem870'), hote: await remote() };
        await tick(1.0);
        out.achat.reponse = { invite: await guest(), stockInvite: await stock(C, 'rem870') };
        await tick(2.0);
        out.achat.apres = { invite: await guest(), hote: await remote() };
        const R = out.achat;
        if (!act || !act.startsWith('shopBuy')) fail('l’invité devant le Remington 870 n’a pas l’action d’achat : ' + act);
        if (R.sansReponse.stockHote !== 1) fail('l’hôte ne vend pas le Remington 870 demandé par l’invité : ' + JSON.stringify(R.sansReponse));
        if (!R.sansReponse.hote || !R.sansReponse.hote.attente.includes('1:1500')) fail('l’hôte ne note pas le paiement en attente : ' + JSON.stringify(R.sansReponse.hote));
        if (R.sansReponse.invite.points !== 2000 || R.sansReponse.invite.arme === 'rem870') fail('l’invité paie ou reçoit avant la réponse de l’hôte : ' + JSON.stringify(R.sansReponse.invite));
        if (R.reponse.invite.points !== 500 || R.reponse.invite.ack !== 1) fail('à la réponse, l’invité ne paie pas 1500 points : ' + JSON.stringify(R.reponse.invite));
        if (R.reponse.invite.arme !== 'rem870') fail('l’invité n’a pas le Remington 870 en main : ' + R.reponse.invite.arme);
        if (R.reponse.stockInvite !== 1) fail('le stock ne baisse pas chez l’invité : ' + R.reponse.stockInvite);
        if (R.apres.invite.points !== 500) fail('l’invité paie encore après les renvois : ' + R.apres.invite.points);
        if (!R.apres.hote || R.apres.hote.arme !== 'rem870') fail('l’hôte ne voit pas le Remington 870 de l’invité : ' + JSON.stringify(R.apres.hote));
        if (R.apres.hote && R.apres.hote.attente.length) fail('l’hôte garde un paiement en attente déjà appliqué : ' + JSON.stringify(R.apres.hote));
      }
      // ---------- FAUX ACHAT ----------
      await C.evaluate(() => { SVSTAT.points = 100; window.__msgs.length = 0; });
      await tick(0.5);
      const svd0 = await stock(H, 'svd');
      await C.evaluate(() => { const s = SHOP.slots.find((q) => q.k === 'svd'); netEvent({ k: 'sq', a: 'buy', o: s.i, q: ++SHOP.q }); });
      await tick(1.5);
      out.fauxAchat = { stockHote: await stock(H, 'svd'), avant: svd0, invite: await guest(), hote: await remote(), message: await C.evaluate(() => window.__msgs.filter((m) => m.includes('Pas assez de points')).length) };
      if (out.fauxAchat.stockHote !== svd0) fail('un achat sans les points est vendu : ' + JSON.stringify(out.fauxAchat));
      if (out.fauxAchat.invite.points !== 100 || out.fauxAchat.invite.arme !== 'rem870') fail('le faux achat change l’invité : ' + JSON.stringify(out.fauxAchat.invite));
      if (out.fauxAchat.hote && out.fauxAchat.hote.attente.length) fail('le faux achat laisse un paiement en attente : ' + JSON.stringify(out.fauxAchat.hote));
      if (!out.fauxAchat.message) fail('l’invité refusé ne reçoit pas le message');
      // ---------- DEHORS ----------
      // l'invité sur le mail devant la supérette, la boisson à portée mais hors de la boutique : une demande d'achat (à la main) est refusée
      const sDk = await C.evaluate(() => { const s = SHOP.slots.find((q) => q.k === 'drink'); return s ? { i: s.i, x: s.x, y0: s.y0, z: s.z, zo: GL.sf - 1.4 } : null; });
      if (sDk) {
        await C.evaluate(() => { SVSTAT.points = 5000; });
        await place(C, sDk.x - 0.4, sDk.y0, sDk.zo, [sDk.x, sDk.y0 + 1.06, sDk.z]);
        await tick(0.6);
        const dk0 = await stock(H, 'drink');
        await C.evaluate((i) => { netEvent({ k: 'sq', a: 'buy', o: i, q: ++SHOP.q }); }, sDk.i);
        await tick(1.5);
        out.dehors = { stockHote: await stock(H, 'drink'), avant: dk0, invite: await guest(), hote: await remote(), distance: +Math.hypot(0.4, sDk.z - sDk.zo).toFixed(2) };
        if (out.dehors.stockHote !== dk0 || out.dehors.invite.points !== 5000) fail('un achat demandé depuis le mail, hors de la boutique, passe : ' + JSON.stringify(out.dehors));
        if (out.dehors.hote && out.dehors.hote.attente.length) fail('l’achat refusé depuis le mail laisse un paiement en attente : ' + JSON.stringify(out.dehors.hote));
      }
      // ---------- DEUX DEMANDES ----------
      const sAd = await atSlot('adren', false);
      if (sAd) {
        await C.evaluate(() => { SVSTAT.points = 1600; window.__msgs.length = 0; window.__self = SURV_DOWN.self; });
        await tick(0.5);
        await C.evaluate(() => { const s = SHOP.slots.find((q) => q.k === 'adren'); netEvent({ k: 'sq', a: 'buy', o: s.i, q: ++SHOP.q }); netEvent({ k: 'sq', a: 'buy', o: s.i, q: ++SHOP.q }); });
        await tick(2.0);
        out.deuxDemandes = { stockHote: await stock(H, 'adren'), invite: await guest(), releves: await C.evaluate(() => SURV_DOWN.self - window.__self), refus: await C.evaluate(() => window.__msgs.filter((m) => m.includes('Pas assez de points')).length) };
        const D = out.deuxDemandes;
        if (D.stockHote !== 1 || D.invite.points !== 700 || D.releves !== 1) fail('deux demandes pour un seul paiement : ' + JSON.stringify(D));
        if (!D.refus) fail('deux demandes : la seconde refusée ne le dit pas');
      }
      // ---------- VOL ----------
      const sAa = await atSlot('aa12', true);
      if (sAa) {
        const pv = (await guest()).points, x0 = await H.evaluate(() => SHOP.extra);
        const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a) survUse(); return a ? a.k + ' / ' + a.label : null; });
        await C.evaluate(() => { const T = SHOP.tills.find((q) => q.s === 'sport'); window.__lit = 0; window.__dark = 0; window.__extra = () => { if (SHOP.alarms.length && T.blink) { if (T.blink.visible) window.__lit++; else window.__dark++; } }; });
        await tick(3.2);
        out.vol = {
          action: act, stockHote: await stock(H, 'aa12'), stockInvite: await stock(C, 'aa12'), invite: await guest(), paye: pv - (await guest()).points,
          hote: await H.evaluate(() => ({ alarme: SHOP.alarms.map((A) => +(A.until - MATCH.time).toFixed(1)), leurre: LURE.list.some((q) => q.k === 'eas'), mortsDePlus: SHOP.extra })),
          alarmeInvite: await C.evaluate(() => SHOP.alarms.map((A) => +(A.until - MATCH.time).toFixed(1))),
        };
        // (les feux, comptés image par image chez l'invité, encore 1,5 s)
        await tick(1.5);
        out.vol.feux = await C.evaluate(() => ({ allumes: window.__lit, eteints: window.__dark }));
        await C.evaluate(() => { window.__extra = null; });
        const V = out.vol;
        if (!act || !act.startsWith('shopSteal')) fail('l’invité accroupi devant l’AA-12 n’a pas l’action de vol : ' + act);
        if (V.stockHote !== 1 || V.stockInvite !== 1) fail('vol de l’invité : stocks ' + V.stockHote + ' / ' + V.stockInvite);
        if (V.paye !== 0 || V.invite.arme !== 'aa12') fail('vol de l’invité : ' + JSON.stringify(V.invite) + ', payé ' + V.paye);
        if (!V.hote.alarme.length || !V.hote.leurre || V.hote.mortsDePlus - x0 !== 3) fail('vol de l’invité, chez l’hôte : ' + JSON.stringify(V.hote));
        if (!V.alarmeInvite.length || Math.abs(V.alarmeInvite[0] - V.hote.alarme[0]) > 1.2) fail('l’alarme ne sonne pas chez l’invité : ' + JSON.stringify(V.alarmeInvite));
        if (!(V.feux.allumes > 5 && V.feux.eteints > 5)) fail('les feux des portiques ne clignotent pas chez l’invité : ' + JSON.stringify(V.feux));
      }
    } else {
      // ---------- RADIO ----------
      await place(H, -2.5, 0, -2);
      await H.evaluate(() => { SHOP.offers.splice(0, 3, 'jacket', 'fence', 'pallet'); shopCardsLook(); survPub(); });
      await C.evaluate(() => { SVSTAT.points = 5000; });
      await tick(0.6);
      const card = await C.evaluate(() => { const c = SHOP.radio && SHOP.radio.cards[0]; return c ? [c.x, c.y, c.z] : null; });
      const offres = await C.evaluate(() => SHOP.offers.slice());
      if (!card) fail('pas de radio chez l’invité');
      else {
        await place(C, 4.75, 0, 1.45, card); await tick(0.4);
        const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a) survUse(); return a ? a.k + ' / ' + a.label : null; });
        await tick(1.2, [1]);
        out.radio = { offres, action: act, sansReponse: { invite: await guest(), hote: await H.evaluate(() => ({ commandes: SHOP.orders, livraisons: SHOP.crates.map((c) => ({ id: c.id, k: c.k, dans: +(c.land - MATCH.time).toFixed(1) })) })) } };
        await tick(1.0);
        out.radio.reponse = { invite: await guest(), livraisons: await C.evaluate(() => SHOP.crates.map((c) => ({ id: c.id, k: c.k, dans: +(c.land - MATCH.time).toFixed(1) }))) };
        const R = out.radio;
        if (!act || !act.startsWith('shopRadio')) fail('l’invité devant la radio n’a pas l’action de commande : ' + act);
        if (JSON.stringify(offres) !== JSON.stringify(['jacket', 'fence', 'pallet'])) fail('l’invité ne voit pas les offres de l’hôte : ' + JSON.stringify(offres));
        if (R.sansReponse.hote.commandes !== 1 || R.sansReponse.hote.livraisons.length !== 1) fail('l’hôte ne prend pas la commande de l’invité : ' + JSON.stringify(R.sansReponse.hote));
        if (R.sansReponse.invite.points !== 5000) fail('l’invité paie la commande avant la réponse de l’hôte : ' + R.sansReponse.invite.points);
        if (R.reponse.invite.points !== 3800) fail('l’invité ne paie pas la veste (1200) à la réponse : ' + R.reponse.invite.points);
        if (R.reponse.livraisons.length !== 1 || (R.sansReponse.hote.livraisons[0] && Math.abs(R.reponse.livraisons[0].dans - (R.sansReponse.hote.livraisons[0].dans - 1)) > 1.5)) fail('l’invité ne voit pas la livraison en route : ' + JSON.stringify(R.reponse.livraisons));
        // la chute, chez les deux
        let landed = null;
        for (let i = 0; i < 32 && !landed; i++) {
          await tick(1);
          const st = await Promise.all(pages.map((p) => p.evaluate(() => SHOP.crates.map((c) => c.landed))));
          if (st[0][0] && st[1][0]) landed = i + 1;
        }
        const crate = await H.evaluate(() => { const c = SHOP.crates[0]; return c ? { x: c.x, y: c.y, z: c.z, landed: c.landed } : null; });
        out.radio.chute = { secondes: landed, caisse: crate, invite: await C.evaluate(() => SHOP.crates.map((c) => ({ landed: c.landed, x: +c.x.toFixed(1), z: +c.z.toFixed(1) }))) };
        if (!landed || landed < 19 || landed > 31) fail('la livraison ne tombe pas 20 à 30 s après la commande chez les deux : ' + JSON.stringify(out.radio.chute));
        if (crate) {
          await place(C, crate.x + 0.9, crate.y, crate.z, [crate.x, crate.y + 0.3, crate.z]); await tick(0.5);
          const op = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a) survUse(); return a ? a.k + ' / ' + a.label : null; });
          await tick(1.8);
          out.radio.ouverture = { action: op, veste: await C.evaluate(() => SHOP.jacket), hote: await H.evaluate(() => ({ livraisons: SHOP.crates.length, veste: SHOP.jacket })), invite: await C.evaluate(() => SHOP.crates.length), points: (await guest()).points };
          const O = out.radio.ouverture;
          if (!op || !op.startsWith('shopCrate')) fail('l’invité près de la caisse n’a pas l’action pour l’ouvrir : ' + op);
          if (!O.veste || O.hote.veste) fail('la veste de la livraison ne va pas à l’invité qui l’ouvre : ' + JSON.stringify(O));
          if (O.hote.livraisons || O.invite) fail('la caisse ouverte reste : ' + JSON.stringify(O));
          if (O.points !== 3800) fail('l’ouverture coûte des points à l’invité : ' + O.points);
        }
      }
    }
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ECHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS : boutiques en ligne (' + MAP + '), rien à signaler');
})();
