/* Nuits nommées de la survie en ligne (6.4.0 : src/09ib-survie-elite.js) : node survie-boss-reseau.js   (PAGE=autre version)
   Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js (le vrai salon, le vrai lancement, les vrais messages), l'hôte et
   l'invité, à la ferme. Vérifie :
   - VAGUE 10 À DEUX : l'élite de l'hôte a 1932 points de vie (460 x (2,2 + 0,08 x 10) x (0,6 + 0,4 x 2)) ; l'invité la voit élite (a[11]
     bit 3), à la même taille, et la même barre que l'hôte (nom, 100 %, puis 70 % après un coup de l'hôte) ;
   - LANTERNE : l'invité tire dans la lanterne ('zh', bit 8) : l'hôte l'embrase, la balle ne lui ôte rien ; l'invité la voit en feu (a[11]
     bit 4, s.bo), la lanterne brisée, la barre qui le dit ;
   - CLÉ : l'hôte l'abat, la clé tombe chez les deux (s.bo) ; l'invité marche dessus ('sq' key) : l'équipe l'a en poche, chez les deux ;
   - CACHE : l'invité ouvre l'armoire à l'étage ('sq' stash, 3 s) : l'hôte paie chacun une fois, l'invité compris (500 points en 'ss', le
     plein et une grenade en 'ag', la tourelle en 'eg'), quatre tôles à l'équipe, la porte ouverte chez les deux ; redemandée : refusée,
     message à l'invité, rien de plus pour personne.
   MAP=galerie : la même chose à la galerie, avec le responsable de permanence :
   - VAGUE 5 À DEUX : l'élite sort chez l'hôte, sa barre chez les deux ; devant un rideau baissé sans planche, l'invité derrière, il ouvre :
     la phase « il ouvre » (s.bo) et le trousseau dans sa main chez l'invité, la barre qui le dit ; 3 s plus tard le rideau est levé chez
     les deux, l'annonce traduite chez l'invité ;
   - CLÉ ET COFFRE : l'hôte l'abat, la clé chez les deux, l'invité la ramasse ('sq' key) puis ouvre le coffre de Lumière ('sq' stash) :
     chacun sa part, la porte du coffre ouverte et la vitrine de la boutique baissée chez les deux.
   C'est une simulation : pas de vrai réseau (latence, pertes) ; elle vérifie les messages et leur effet de part et d'autre. */
const { openGame } = require('./common');
const MAPN = process.env.MAP === 'galerie' ? 'galerie' : 'ferme';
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
  const settings = { quality: 'low', map: MAPN, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr' };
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
  // le joueur de la page tenu en place (et ce que window.__extra tient en plus)
  const place = (P, x, y, z, yaw) => P.evaluate(([x, y, z, yaw]) => { window.__at = [x, y, z, yaw]; window.__hold = () => { const e = PL.ent, a = window.__at; e.pos.set(a[0], a[1], a[2]); e.vel.set(0, 0, 0); if (a[3] !== null) e.yaw = PL.yaw = a[3]; e.health = Math.max(e.health, 100); if (window.__extra) window.__extra(); }; }, [x, y, z, yaw === undefined ? null : yaw]);
  const bar = (P) => P.evaluate(() => { const b = document.querySelector('#svBoss .svb'); return b ? { on: b.classList.contains('on'), nom: b.querySelector('.svb-n').textContent, pct: ELITE.hudPct, feu: b.classList.contains('fire'), etiquette: b.querySelector('.svb-e').textContent, h: Math.round(b.getBoundingClientRect().height) } : null; });
  const mine = (P) => P.evaluate(() => ({ points: SVSTAT.points, nades: PL.nades, tourelle: !!PL.ks.sentry, pleines: PL.ent.arms.slots.filter(ammoUsable).every((w) => w.reserve >= ammoMaxOf(w)), toles: SURV_RES.metal, enPoche: ELITE.held, ouvertes: ELITE.opened, porte: ELITE.sites[0] ? Math.round(ELITE.sites[0].open * 100) / 100 : null }));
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
    for (const p of pages) await p.evaluate(() => { LOCK.fallback = true; SV.phase = 'prep'; SV.t = 1e9; SV.evT = 1e9; for (const z of ZOMBIES) if (z.alive) zombieStow(z); window.__hold = null; window.__extra = null; });
    // les deux pages n'avancent plus qu'aux images du banc
    for (const p of pages) await p.evaluate(() => { const mt = matchTick; matchTick = function (dt, bg) { return bg ? mt(dt, bg) : dt; }; });
    await tick(1);
    await C.evaluate(() => { window.__msgs = []; const m = hudMsg; hudMsg = function (s, ...a) { window.__msgs.push(String(s)); return m(s, ...a); }; });
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, carte: CURMAP.id, sv: SV.on, autres: entities.filter((e) => e.isRemote).length, sorte: ELITE.kind, caches: ELITE.sites.map((s) => s.k).join(' '), relances: +sessionStorage.getItem('dc_gpu_auto') || 0, age: Math.round(performance.now() / 1000) }))));
    const want = MAPN === 'ferme' ? ['lantern', 'cabinet'] : ['keys', 'safe'];
    if (!out.depart.every((d) => d.etat === 'playing' && d.carte === MAPN && d.sv && d.autres === 1 && d.sorte === want[0] && d.caches === want[1])) fail('les deux pages ne jouent pas la survie (' + MAPN + ') : ' + JSON.stringify(out.depart));
    const keyOf = (P) => P.evaluate(() => ELITE.keys.map((k) => [k.id, Math.round(k.x * 100) / 100, Math.round(k.y * 100) / 100, Math.round(k.z * 100) / 100]));
    // (même clé, au vingtième de mètre près : s.bo porte ses coordonnées en vingtièmes)
    const sameKey = (a, b) => a.length === b.length && a.every((k, i) => k[0] === b[i][0] && [1, 2, 3].every((j) => Math.abs(k[j] - b[i][j]) <= 0.03));
    if (MAPN === 'ferme') {
      // ---- vague 10 à deux : l'élite, tenue à 6 m de l'invité, tournée vers lui ----
      const EX = 8, EZ = -9, GX = 8, GZ = -3;
      const HY = await H.evaluate(() => groundHeight(-3, 10, 2, 0.3));
      await place(H, -3, HY, 10);
      await place(C, GX, 0, GZ, Math.atan2(-(EX - GX), -(EZ - GZ)));
      // (le grondement de l'élite qui sort du bois : chez l'invité aussi)
      await C.evaluate(() => { window.__come = 0; const f = sfxEliteCome; sfxEliteCome = function (...a) { window.__come++; return f.apply(this, a); }; });
      await H.evaluate(([ex, ez, gx, gz]) => {
        for (const z of ZOMBIES) zombieStow(z);
        SV.wave = 9; survWaveStart(); SV.toSpawn = 0;
        // (tenue sur place, tournée vers l'invité : la lanterne pend à sa main gauche, un peu devant lui)
        window.__extra = () => { const z = ELITE.z; if (z && z.alive) { z.pos.set(ex, groundHeight(ex, ez, 2, 0.3), ez); z.vel.set(0, 0, 0); z.yaw = Math.atan2(-(gx - ex), -(gz - ez)); z.zStuck = 0; z.zProg.copy(z.pos); z.zProgT = 0; } };
      }, [EX, EZ, GX, GZ]);
      await tick(2);
      out.vague10 = {
        hote: await H.evaluate(() => { const z = ELITE.z; return z ? { pv: z.maxHp, sante: Math.round(z.health), joueurs: survHumans().length, taille: Math.round(z.zEliteK * 1000) / 1000, case: ZOMBIES.indexOf(z) } : null; }),
        invite: await C.evaluate(() => { const z = eliteZ(); return z ? { case: ELITE.slot, elite: z.zElite, taille: Math.round((z.zEliteK || 0) * 1000) / 1000, vague: ELITE.wave, grondement: window.__come } : null; }),
        barres: [await bar(H), await bar(C)],
      };
      const V = out.vague10;
      if (!V.hote || V.hote.pv !== 1932 || V.hote.joueurs !== 2) fail('vague 10 à deux : l’élite de l’hôte n’a pas 1932 points de vie : ' + JSON.stringify(V.hote));
      if (!V.invite || !V.hote || V.invite.case !== V.hote.case || !V.invite.elite || Math.abs(V.invite.taille - V.hote.taille) > 0.001) fail('l’invité ne voit pas l’élite comme l’hôte : ' + JSON.stringify(V));
      if (V.invite && V.invite.grondement !== 1) fail('l’invité n’entend pas l’élite sortir du bois (une fois) : ' + V.invite.grondement + ' grondement(s)');
      const sameBar = (b) => b[0] && b[1] && b[0].on && b[1].on && b[0].nom === b[1].nom && Math.abs(b[0].pct - b[1].pct) <= 0.2;
      if (!sameBar(V.barres) || Math.abs(V.barres[0].pct - 100) > 0.1) fail('les barres de l’hôte et de l’invité diffèrent : ' + JSON.stringify(V.barres));
      // un coup de l'hôte : 70 %
      await H.evaluate(() => { const z = ELITE.z; z.lastForce = null; applyDamage(z, z.maxHp * 0.3, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()); });
      await tick(1);
      out.vague10.barres70 = [await bar(H), await bar(C)];
      if (!sameBar(out.vague10.barres70) || Math.abs(out.vague10.barres70[0].pct - 70) > 0.2) fail('après un coup de l’hôte, les barres diffèrent : ' + JSON.stringify(out.vague10.barres70));
      // ---- l'invité tire dans la lanterne ----
      const h0 = await H.evaluate(() => ELITE.z.health);
      out.lanterne = { invite: await C.evaluate(() => {
        const z = eliteZ(); if (!z || !z.zLampP) return { lanterne: false, lampe: z ? z.zLamp : null };
        const E = PL.ent, eye = new V3(E.pos.x, E.pos.y + 1.6, E.pos.z), dir = z.zLampP.clone().sub(eye).normalize(), rh = rayEntities(eye, dir, 100, E);
        fireRay(E, eye, dir, WEAPONS.m4, null, false);
        return { lanterne: true, visee: rh ? rh.part : null, meme: rh ? rh.ent === z : false };
      }) };
      await tick(1.2);
      out.lanterne.hote = await H.evaluate((h0) => { const z = ELITE.z; return { feu: z.zBurn > 0, phase: ELITE.ph, lampe: z.zLamp, perte: Math.round((h0 - z.health) * 10) / 10 }; }, h0);
      out.lanterne.vu = await C.evaluate(() => { const z = eliteZ(); return { phase: ELITE.ph, feu: !!z && z.zBurn > 0, lampeVisible: !!(ELITE.lamp && ELITE.lamp.visible), lueurs: ELITE.glows.filter((m) => m.visible).length }; });
      out.lanterne.barres = [await bar(H), await bar(C)];
      const L = out.lanterne;
      if (!L.invite.lanterne || L.invite.visee !== 'lantern' || !L.invite.meme) fail('chez l’invité, la balle visée ne touche pas la lanterne : ' + JSON.stringify(L.invite));
      if (!L.hote.feu || L.hote.phase !== 1 || L.hote.lampe) fail('la balle de l’invité dans la lanterne n’embrase pas l’élite chez l’hôte : ' + JSON.stringify(L.hote));
      if (!(L.hote.perte >= 4 && L.hote.perte <= 10)) fail('la balle dans la lanterne ôte des points de vie (ou le feu ne brûle pas) : ' + L.hote.perte + ' en 1,2 s (attendu : le feu seul, 6 par seconde)');
      if (L.vu.phase !== 1 || !L.vu.feu || L.vu.lampeVisible || !L.vu.lueurs) fail('l’invité ne voit pas l’élite en feu : ' + JSON.stringify(L.vu));
      if (!L.barres[1] || !L.barres[1].feu || L.barres[1].etiquette !== 'En feu' || !sameBar(L.barres)) fail('la barre de l’invité ne dit pas le feu comme celle de l’hôte : ' + JSON.stringify(L.barres));
      // (le feu tient chez l'invité d'un paquet de morts à l'autre : des flammes qui ne clignotent pas)
      const flick = [];
      for (let i = 0; i < 10; i++) { await tick(0.1); flick.push(await C.evaluate(() => { const z = eliteZ(); return !!z && z.zBurn > 0 && ELITE.glows.some((m) => m.visible); })); }
      L.tenu = flick.filter(Boolean).length + '/' + flick.length;
      if (flick.some((f) => !f)) fail('chez l’invité, les flammes de l’élite clignotent : en feu ' + L.tenu + ' fois');
      // ---- l'hôte l'abat : la clé, chez les deux ; l'invité marche dessus ----
      await H.evaluate(() => { const z = ELITE.z; applyDamage(z, 1e6, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()); window.__extra = null; });
      await tick(1);
      await H.evaluate(() => { SV.t = 1e9; });
      out.cle = { hote: await keyOf(H), invite: await keyOf(C), barreInvite: await bar(C) };
      if (out.cle.hote.length !== 1 || !sameKey(out.cle.hote, out.cle.invite)) fail('la clé tombée chez l’hôte n’est pas la même chez l’invité : ' + JSON.stringify(out.cle));
      if (out.cle.barreInvite && out.cle.barreInvite.on) fail('la barre reste chez l’invité après la mort de l’élite');
      if (out.cle.invite.length) {
        const k = out.cle.invite[0];
        await place(C, k[1], k[2], k[3]);
        await tick(1.5);
        out.cle.ramassee = { hote: await H.evaluate(() => [ELITE.held, ELITE.keys.length]), invite: await C.evaluate(() => [ELITE.held, ELITE.keys.length]) };
        if (out.cle.ramassee.hote.join() !== '1,0' || out.cle.ramassee.invite.join() !== '1,0') fail('la clé ne se ramasse pas par l’invité : ' + JSON.stringify(out.cle.ramassee));
      }
      // ---- l'invité ouvre l'armoire : chacun sa part, une fois ----
      for (const p of pages) await p.evaluate(() => { for (const w of PL.ent.arms.slots) if (ammoUsable(w)) w.reserve = 0; PL.nades = 0; PL.ks.sentry = false; });
      const S = await H.evaluate(() => { const s = ELITE.sites[0]; return { x: s.x, y: s.y, z: s.z, fx: s.fx, fz: s.fz }; });
      await place(C, S.x, S.y, S.z, Math.atan2(-(S.fx - S.x), -(S.fz - S.z)));
      await tick(0.8);
      const m0 = [await mine(H), await mine(C)];
      const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a && a.k === 'stash') { SACT.cur = a; SACT.t = 0; SACT.dur = a.dur; } return a ? a.k + ' / ' + a.label + ' / ' + a.dur + ' s' : null; });
      await tick(3.4);
      await tick(1.6);
      const m1 = [await mine(H), await mine(C)];
      out.cache = { action: act, hote: m1[0], invite: m1[1], gains: m1.map((m, i) => ({ points: m.points - m0[i].points, toles: m.toles - m0[i].toles })) };
      if (!act || !act.startsWith('stash')) fail('l’invité devant l’armoire, la clé en poche : pas d’action pour l’ouvrir : ' + act);
      for (const [n, i] of [['l’hôte', 0], ['l’invité', 1]]) {
        const m = m1[i], g = out.cache.gains[i];
        if (g.points !== 500 || !m.pleines || m.nades !== 1 || !m.tourelle) fail('l’armoire ouverte par l’invité : la part de ' + n + ' n’est pas la bonne : ' + JSON.stringify({ gain: g, etat: m }));
        if (g.toles !== 4 || m.enPoche !== 0 || m.ouvertes !== 1 || !(m.porte > 0.99)) fail('l’armoire ouverte par l’invité, chez ' + n + ' : tôles, clé, porte : ' + JSON.stringify({ gain: g, etat: m }));
      }
      // redemandée : refusée, un message à l'invité, rien de plus
      await C.evaluate(() => { window.__msgs.length = 0; survNetReq('stash', 0); });
      await tick(1.5);
      await tick(1.5);
      const m2 = [await mine(H), await mine(C)];
      out.cache.encore = { points: m2.map((m, i) => m.points - m1[i].points), nades: m2.map((m) => m.nades), message: await C.evaluate(() => window.__msgs.filter((s) => s === _t(eliteDef().need))) };
      if (out.cache.encore.points.some((p) => p !== 0) || out.cache.encore.nades.some((n) => n !== 1)) fail('l’armoire redemandée sans clé paie encore : ' + JSON.stringify(out.cache.encore));
      if (!out.cache.encore.message.length) fail('l’invité refusé ne reçoit pas le message de l’armoire fermée');
    } else {
      // ---- la galerie, vague 5 à deux : le responsable de permanence lève un rideau baissé (sans planche) devant l'invité ----
      const G = await H.evaluate(() => {
        const op = SURV.open.find((q) => q.gate && q.gate.type === 'grille' && q.wing === undefined && q.fl === 0 && q.room !== 'bijoux');
        if (!op) return null;
        for (const s of op.slots) survBoardRemove(op, s); survPlateRemove(op);
        op.gate.hp = op.gate.max; survGateSet(op, true); op.gate.k = 1; survPub('b', op.id);
        const a = survOpenAnchor(op, 'out', new V3()), b = survOpenAnchor(op, 'in', new V3()), nx = op.axis === 'x' ? 0 : -op.out, nz = op.axis === 'x' ? -op.out : 0, lx = op.axis === 'x' ? 1 : 0, lz = op.axis === 'x' ? 0 : 1;
        return { id: op.id, nom: op.name, a: [a.x, a.y, a.z], g: [b.x + nx * 3.5, b.y, b.z + nz * 3.5], h: [b.x + nx * 3.5 + lx, b.y, b.z + nz * 3.5 + lz] };
      });
      if (!G) throw new Error('pas de rideau à lever dans la galerie');
      await place(H, G.h[0], G.h[1], G.h[2]);
      await place(C, G.g[0], G.g[1], G.g[2]);
      await tick(0.5);
      // l'élite sort (la vague déjà toute sortie), puis elle est posée devant le rideau, à le forcer, l'invité pour proie
      await H.evaluate((G) => {
        for (const z of ZOMBIES) zombieStow(z);
        SV.wave = 4; survWaveStart(); SV.toSpawn = 0;
        const op = SURV.open[G.id], guest = entities.find((e) => e.isRemote);
        window.__extra = () => {
          const z = ELITE.z; if (!z || !z.alive) return;
          if (!z.__set) { z.__set = 1; z.pos.set(G.a[0], G.a[1], G.a[2]); z.vel.set(0, 0, 0); z.zOb = { t: 'open', op, p: null }; z.zs = 'breach'; z.zPath = null; }
          z.zTgt = guest; z.zLostT = MATCH.time + 60; z.zRepT = 1e9; z.zStuck = 0; z.zProg.copy(z.pos); z.zProgT = 0; z.health = z.maxHp;
        };
      }, G);
      await C.evaluate(() => { window.__msgs.length = 0; });
      await tick(1.6);
      const gateOf = (P) => P.evaluate((id) => { const op = SURV.open[id]; return { baisse: op.gate.down, phase: ELITE.ph, sorte: ELITE.kind, trousseau: !!(ELITE.ring && ELITE.ring.visible) }; }, G.id);
      out.rideau = { nom: G.nom, pendant: [await gateOf(H), await gateOf(C)], barres: [await bar(H), await bar(C)] };
      const R = out.rideau, nom = 'Le responsable de permanence';
      if (!R.barres[0] || !R.barres[1] || !R.barres[0].on || !R.barres[1].on || R.barres[0].nom !== nom || R.barres[1].nom !== nom) fail('vague 5 à deux, galerie : les barres ne montrent pas le responsable chez les deux : ' + JSON.stringify(R.barres));
      if (!R.pendant.every((s) => s.baisse && s.phase === 2 && s.sorte === 'keys')) fail('pendant qu’il ouvre, le rideau n’est pas baissé ou la phase n’est pas « il ouvre » chez les deux : ' + JSON.stringify(R.pendant));
      if (!R.pendant[1].trousseau || R.barres[1].etiquette !== 'Il déverrouille') fail('l’invité ne voit pas le responsable ouvrir (trousseau, barre) : ' + JSON.stringify({ etat: R.pendant[1], barre: R.barres[1] }));
      await tick(2.4);
      R.apres = [await gateOf(H), await gateOf(C)];
      R.annonce = await C.evaluate((id) => window.__msgs.filter((s) => s === _t(ELITE_RAISE.roll, SURV.open[id].name)).length, G.id);
      if (R.apres.some((s) => s.baisse)) fail('le rideau ouvert par le responsable n’est pas levé chez les deux : ' + JSON.stringify(R.apres));
      if (!R.annonce) fail('l’invité n’a pas l’annonce du rideau ouvert par le responsable');
      // ---- l'hôte l'abat : la clé chez les deux ; l'invité la ramasse ----
      await H.evaluate(() => { window.__extra = null; const z = ELITE.z; if (z) applyDamage(z, 1e6, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()); });
      await tick(1);
      await H.evaluate(() => { SV.t = 1e9; });
      out.cle = { hote: await keyOf(H), invite: await keyOf(C), barreInvite: await bar(C) };
      if (out.cle.hote.length !== 1 || !sameKey(out.cle.hote, out.cle.invite)) fail('la clé du responsable n’est pas la même chez l’hôte et chez l’invité : ' + JSON.stringify(out.cle));
      if (out.cle.barreInvite && out.cle.barreInvite.on) fail('la barre reste chez l’invité après la mort du responsable');
      if (out.cle.invite.length) {
        const k = out.cle.invite[0];
        await place(C, k[1], k[2], k[3]);
        await tick(1.5);
        out.cle.ramassee = { hote: await H.evaluate(() => [ELITE.held, ELITE.keys.length]), invite: await C.evaluate(() => [ELITE.held, ELITE.keys.length]) };
        if (out.cle.ramassee.hote.join() !== '1,0' || out.cle.ramassee.invite.join() !== '1,0') fail('la clé du responsable ne se ramasse pas par l’invité : ' + JSON.stringify(out.cle.ramassee));
      }
      // ---- l'invité ouvre le coffre de Lumière par l'arrière : chacun sa part, la vitrine reste baissée chez les deux ----
      for (const p of pages) await p.evaluate(() => { for (const w of PL.ent.arms.slots) if (ammoUsable(w)) w.reserve = 0; PL.nades = 0; PL.ks.sentry = false; });
      const S = await H.evaluate(() => { const s = ELITE.sites[0]; return { x: s.x, y: s.y, z: s.z, fx: s.fx, fz: s.fz }; });
      await place(C, S.x, S.y, S.z, Math.atan2(-(S.fx - S.x), -(S.fz - S.z)));
      await tick(0.8);
      const m0 = [await mine(H), await mine(C)];
      const act = await C.evaluate(() => { const a = survActionAt(PL.ent); if (a && a.k === 'stash') { SACT.cur = a; SACT.t = 0; SACT.dur = a.dur; } return a ? a.k + ' / ' + a.label + ' / ' + a.dur + ' s' : null; });
      await tick(3.4);
      await tick(1.6);
      const m1 = [await mine(H), await mine(C)];
      const vit = await Promise.all(pages.map((p) => p.evaluate(() => { const f = SURV.open.find((op) => op.room === 'bijoux' && op.kind === 'portail'); return f ? survGateShut(f) : null; })));
      out.coffre = { action: act, hote: m1[0], invite: m1[1], gains: m1.map((m, i) => ({ points: m.points - m0[i].points, toles: m.toles - m0[i].toles })), vitrine: vit };
      if (!act || act !== 'stash / Ouvrir le coffre de Lumière / 3 s') fail('l’invité devant le coffre, la clé en poche : pas d’action pour l’ouvrir : ' + act);
      for (const [n, i] of [['l’hôte', 0], ['l’invité', 1]]) {
        const m = m1[i], g = out.coffre.gains[i];
        if (g.points !== 500 || !m.pleines || m.nades !== 1 || !m.tourelle || g.toles !== 4) fail('le coffre ouvert par l’invité : la part de ' + n + ' n’est pas la bonne : ' + JSON.stringify({ gain: g, etat: m }));
        if (m.enPoche !== 0 || m.ouvertes !== 1 || !(m.porte > 0.99)) fail('le coffre ouvert par l’invité, chez ' + n + ' : clé, compte, porte : ' + JSON.stringify(m));
      }
      if (!vit.every((v) => v === true)) fail('la vitrine de Lumière ne reste pas baissée chez les deux : ' + JSON.stringify(vit));
    }
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ECHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS : nuits nommées en ligne (' + MAPN + '), rien à signaler');
})();
