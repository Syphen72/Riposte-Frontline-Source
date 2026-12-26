/* Désignation et ordres en ligne (src/09mb-pings.js, src/07db-ordres.js, src/09c-net.js) : node tools/dev/visual/ordres-reseau.js   (PAGE=autre version)
   Trois pages du jeu, trois parties complètes et indépendantes, reliées par un faux PeerJS (comme survie-reseau.js) : un hôte (Alpha) et deux
   invités (Bravo), Khamsin en domination, avec des bots. Tout le reste est le vrai chemin : salon, équipes, lancement, événements des états publiés.
   Vérifie :
   - MARQUE : un invité désigne un ennemi, puis le point B ; la marque arrive chez son coéquipier, à la même place (0,1 m), avec son nom ; jamais
     chez l'hôte, qui est un adversaire ; l'hôte la dit pourtant aux bots de l'équipe de l'invité, qu'il simule ; celle de l'hôte n'arrive ni chez
     l'un ni chez l'autre invité ;
   - MASQUÉ : le coéquipier masque l'invité, ou coupe « Marques de l'équipe » : ni marque, ni son, ni ligne de radio ; remis, tout revient ;
   - ORDRE : l'invité ordonne « Prenez B » par l'anneau ; trois bots de son équipe, et d'elle seule, portent l'ordre chez l'hôte et se rapprochent
     de B ; l'invité lit la réponse d'un bot et ses trois bots ont le chevron jaune ; son coéquipier lit l'ordre dans sa langue, signé de son
     nom, et voit la lettre entourée ; l'hôte, adversaire, ne lit ni ne voit rien ; « Reprenez votre route » rend tout le monde ;
     l'invité lit « En position » quand le premier de ses bots arrive, une fois ; un hôte d'avant les ordres ne répond pas : l'invité l'apprend ;
   - RAFALE : cinq ordres en une seconde comptent pour un ; trente marques d'un coup : douze reçues au plus, trois gardées ;
   - FORGÉ : des événements 'pg', 'or' et 'oa' mal formés, sur les trois pages, à la main et par un état publié : aucune erreur, aucune marque,
     aucun ordre ; un adversaire ne reçoit pas d'ordre par 'oa' ; une marque loin hors de la carte est ramenée au bord ;
   - TOUT : aucune erreur de page.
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
const T0 = Date.now(), WHO = ['hôte', 'invité un', 'invité deux'];
let fails = 0;
const ok = (c, msg, x) => { if (!c) fails++; console.log((c ? 'ok    : ' : 'ECHEC : ') + msg + (x === undefined ? '' : ' ' + JSON.stringify(x))); };
(async () => {
  const set = (lang) => ({ quality: 'low', map: 'sable', mode: 'dom', limitDom: 200, minutes: 20, difficulty: 1, lang });
  const G = []; for (const lang of ['fr', 'fr', 'en']) G.push(await openGame({ w: 480, h: 270, noHdri: true, settings: set(lang), init: MOCK, page: process.env.PAGE }));
  const pages = G.map((g) => g.page), [H, A, B] = pages;
  // (comme survie-reseau.js : vignettes du menu finies, carte gardée, avant d'ouvrir le salon)
  for (const p of pages) await p.waitForFunction(() => VTHUMB.ready && !VTHUMB.busy, null, { timeout: 600000, polling: 1000 }).catch(() => console.log('vignettes encore en cours'));
  await Promise.all(pages.map((p) => p.evaluate(() => mapEnsure(Settings.map))));
  // relais : chaque connexion joint deux pages (qui l'a ouverte, qui l'a reçue)
  const link = {};
  const relay = async () => {
    for (let k = 0; k < pages.length; k++) {
      const items = await pages[k].evaluate(() => window.__net.out.splice(0));
      for (const it of items) {
        if (it.connect) {
          const ids = await Promise.all(pages.map((p) => p.evaluate(() => window.__net.peer && window.__net.peer.id))), d = ids.indexOf(it.to); if (d < 0) continue;
          link[it.connect] = [k, d];
          await pages[d].evaluate((it) => { const P = window.__net.peer, c = new window.__MockConn(it.from, it.connect); window.__net.conns[it.connect] = c; c.open = true; P.emit('connection', c); setTimeout(() => c.emit('open'), 0); }, it);
          await pages[k].evaluate((id) => { const c = window.__net.conns[id]; if (c) { c.open = true; setTimeout(() => c.emit('open'), 0); } }, it.connect); continue;
        }
        const L = link[it.c]; if (!L) continue; const dst = pages[L[0] === k ? L[1] : L[0]];
        if (it.close) await dst.evaluate((id) => { const c = window.__net.conns[id]; if (c && c.open) { c.open = false; c.emit('close'); } }, it.c);
        else await dst.evaluate((it) => { const c = window.__net.conns[it.c]; if (c && c.open) c.emit('data', JSON.parse(it.m)); }, it);
      }
    }
  };
  const until = async (p, f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { await relay(); if (await p.evaluate(f)) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
  // sec secondes de partie sur les trois pages, les messages portés tous les dixièmes ; HOLD (plus bas) garde chaque joueur en vie, à sa place, et les bots de l'hôte debout
  const tick = async (sec) => { for (let i = 0; i < Math.round(sec * 10); i++) { await Promise.all(pages.map((p) => p.evaluate(() => { for (let k = 0; k < 3; k++) if (MATCH.state === 'playing') { if (window.HOLD) window.HOLD(); matchTick(1 / 30, true); } }))); await relay(); } };
  try {
    // ---------- salon, équipes, lancement ----------
    await H.evaluate(() => netHost({})); await until(H, () => NET.joined, 30000);
    const code = await H.evaluate(() => NET.code);
    for (const p of [A, B]) { const n = await H.evaluate(() => NET.players.size); await p.evaluate((c) => netJoinLobby(c), code); await until(H, `NET.players.size === ${n + 1}`, 60000); }
    await H.evaluate(() => { NET.cfg.bots = 1; for (const [id, p] of NET.players) if ((id === NET.me ? 0 : 1) !== p.t) netTeamSwap(id); }); await until(B, () => NET.players.size === 3, 20000);
    // Le relais passe par ce script, qui attend la page occupée à construire sa carte : machine chargée, les deux autres ne s'entendent plus pendant
    // plus de trente secondes, et l'hôte exclurait un invité muet (netHeartbeat). Cette règle n'est pas l'objet du banc : personne n'est jugé muet
    for (const p of pages) await p.evaluate(() => { setInterval(() => { NET.hostSeen = performance.now(); for (const q of NET.players.values()) q.seen = NET.hostSeen; }, 500); });
    await H.evaluate(() => netLaunch());
    const t1 = Date.now(), parti = 'hors du salon'; let st = [];
    for (let i = 0; Date.now() - t1 < 900000; i++) {
      for (const t = Date.now(); Date.now() - t < 500;) { await relay(); await new Promise((r) => setTimeout(r, 40)); }
      st = await Promise.all(pages.map((p) => p.evaluate((x) => (NET.role === 'off' ? x : MATCH.state), parti))); if (i % 20 === 0) console.log(`chargement ${Math.round((Date.now() - t1) / 1000)} s : ${st.join(' | ')}`);
      if (st.every((s) => s === 'playing') || st.includes(parti)) break;
    }
    if (!st.every((s) => s === 'playing')) throw new Error('les trois joueurs ne sont pas en partie : ' + st.join(' | '));
    for (const p of pages) await p.evaluate(() => {
      GPUX.halt = true; LOCK.fallback = true; window.SND = []; const s0 = sfxMark; window.sfxMark = function (k, pos) { window.SND.push(k); return s0.call(this, k, pos); };
      window.radio = () => [...document.querySelectorAll('.rl')].map((e) => e.textContent.trim()); window.marks = () => { pingMarksUpdate(1 / 30); return PING.list.map((m) => ({ k: m.k, par: m.who, x: m.x, z: m.z, ref: typeof m.ref === 'object' ? 1 : m.ref })); };
      window.zero = () => { PING.list.length = 0; PING.tok = 3; PING.at = -1e9; PING.last = null; window.SND.length = 0; for (const r of PING.radio) r.el.remove(); };
    });
    await tick(1);
    const dep = await Promise.all(pages.map((p) => p.evaluate(() => ({ mode: MATCH.mode, eq: PL.ent.team, vivant: PL.ent.alive, joueurs: entities.filter((e) => e.isRemote && !e.remoteBot).map((e) => e.name + ' ' + e.team).sort(), bots: entities.filter((e) => e.netBot || e.remoteBot).length, moi: NET.me }))));
    const nom = await H.evaluate((id) => NET.players.get(id).n, dep[1].moi); // le nom de l'invité un, au salon
    ok(dep.every((d) => d.mode === 'dom' && d.vivant) && dep.map((d) => d.eq).join() === '0,1,1' && dep.every((d) => d.joueurs.length === 2 && d.bots >= 6), 'DÉPART : trois joueurs en domination, l\'hôte chez Alpha, les deux invités chez Bravo, avec des bots', dep.map((d) => [d.eq, d.joueurs, d.bots]));
    // l'hôte en vue de l'invité un, qui le regarde ; l'invité deux à côté du premier
    const S = await A.evaluate(() => {
      let s = 9; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, node = () => { for (;;) { const id = Math.floor(R() * NAV.count); if (NAV.comp[id] === NAV.mainComp) return new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]); } }, D = DOM.pts[1], e = new V3(), t = new V3();
      for (let q = 0; q < 20000; q++) { const a = node(), b = node(), d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 14 || d > 24 || Math.hypot(a.x - D.x, a.z - D.z) < 25 || Math.hypot(b.x - D.x, b.z - D.z) < 12) continue; e.set(a.x, a.y + 1.6, a.z); if (lineClear(e, t.set(b.x, b.y + 1.4, b.z)) && lineClear(e, t.set(b.x, b.y + 0.5, b.z))) return { a: [a.x, a.y, a.z], b: [b.x, b.y, b.z] }; } return null;
    });
    const hold = (p, at, to) => p.evaluate(([at, to]) => { window.HOLD = () => { const E = PL.ent; E.pos.set(at[0], at[1], at[2]); E.vel.set(0, 0, 0); E.vy = 0; E.health = 100; E.protT = 1e9; for (const e of entities) if (e.netBot && e.alive) e.health = 100; if (to) { PL.yaw = E.yaw = Math.atan2(-(to[0] - at[0]), -(to[2] - at[2])); PL.pitch = Math.atan2(to[1] + 1.2 - (at[1] + 1.6), Math.hypot(to[0] - at[0], to[2] - at[2])); } }; }, [at, to]);
    await hold(H, S.b, null); await hold(A, S.a, S.b); await hold(B, [S.a[0] + 1, S.a[1], S.a[2] + 1], S.b); await tick(1.5);
    const press = (p) => p.evaluate(() => { const t = performance.now(); camera.updateMatrixWorld(); pingButton(true, t); pingButton(false, t + 60); });

    // ---------- MARQUE ----------
    for (const p of pages) await p.evaluate(() => { zero(); }); await H.evaluate(() => { SQ.intel[1] = null; });
    await press(A); await tick(1);
    let m = await Promise.all(pages.map((p) => p.evaluate(() => marks())));
    ok(m[1].length === 1 && m[1][0].k === 'foe' && m[1][0].par === '', 'MARQUE : l\'invité un désigne l\'hôte, un ennemi en vue', m[1]);
    ok(m[2].length === 1 && m[2][0].k === 'foe' && m[2][0].par === nom && m[2][0].ref === 1 && Math.hypot(m[2][0].x - m[1][0].x, m[2][0].z - m[1][0].z) < 0.15, 'MARQUE : elle arrive chez son coéquipier, à la même place, avec son nom', m[2]);
    const snd = await Promise.all(pages.map((p) => p.evaluate(() => SND.slice()))); ok(snd[2].join() === 'foe' && !snd[0].length, 'MARQUE : le coéquipier l\'entend, l\'adversaire non', snd);
    ok(!m[0].length, 'MARQUE : rien chez l\'hôte, son adversaire', m[0]);
    const intel = await H.evaluate(() => { const I = SQ.intel[1], E = PL.ent.pos; return I ? +Math.hypot(I.x - E.x, I.z - E.z).toFixed(2) : -1; }); ok(intel >= 0 && intel < 0.5, 'MARQUE : l\'hôte le dit aux bots de Bravo, qu\'il simule', intel);
    for (const p of pages) await p.evaluate(() => { zero(); }); await H.evaluate(() => { const p = DOM.pts[0]; pingAsk({ k: 'dom', x: p.x, y: p.y, z: p.z, h: 0, ref: 0 }, performance.now()); }); await tick(1); m = await Promise.all(pages.map((p) => p.evaluate(() => marks())));
    ok(m[0].length === 1 && !m[1].length && !m[2].length, 'MARQUE : celle de l\'hôte n\'arrive chez aucun de ses adversaires', m.map((x) => x.length));
    // ---------- MASQUÉ ----------
    const ask = (p, k, i) => p.evaluate(([k, i]) => { const q = DOM.pts[i], E = PL.ent.pos; zero(); pingAsk(k === 'dom' ? { k: 'dom', x: q.x, y: q.y, z: q.z, h: 0, ref: i } : { k: 'lieu', x: E.x + 4, y: E.y, z: E.z + i, h: 0, ref: 1 }, performance.now()); }, [k, i]);
    const seen = () => B.evaluate(() => { pingMarksUpdate(1 / 30); return [PING.list.map((q) => q.k).join(), SND.join(), DOM.pts[1].ping, radio().length].join(' / '); });
    await B.evaluate((id) => { zero(); NET.muted.add(id); }, dep[1].moi); await ask(A, 'dom', 1); await A.evaluate(() => ordreAsk(0, null)); await tick(1); const mu = await seen();
    await B.evaluate((id) => { zero(); NET.muted.delete(id); Settings.pingShow = false; }, dep[1].moi); await tick(1.5); await ask(A, 'lieu', 2); await A.evaluate(() => ordreAsk(0, null)); await tick(1); const op = await seen();
    await B.evaluate(() => { zero(); Settings.pingShow = true; }); await tick(3.5); await ask(A, 'dom', 1); await A.evaluate(() => ordreAsk(0, null)); await tick(1); const re = await seen();
    ok(mu === ' /  / false / 0' && op === ' /  / false / 0', 'MASQUÉ : joueur masqué, puis réglage coupé : ni marque, ni son, ni lettre entourée, ni ligne de radio', [mu, op]);
    ok(re === 'dom / dom / true / 1', 'MASQUÉ : remis, la marque et l\'ordre se voient de nouveau', re);

    // ---------- ORDRE ----------
    await A.evaluate(() => ordreAsk(2, null)); await tick(2); for (const p of pages) await p.evaluate(() => { zero(); });
    const dist = () => H.evaluate(() => { const D = DOM.pts[1], L = entities.filter((e) => e.ord && e.alive).map((e) => +Math.hypot(e.pos.x - D.x, e.pos.z - D.z).toFixed(1)).sort((a, b) => a - b); return L; });
    // les bots de Bravo loin de B, au départ : on les ramène à leur base
    await H.evaluate(() => { for (const e of entities) if (e.netBot && e.team === 1 && e.alive) { spawnEntity(e); } window.neutre = () => { const q = DOM.pts[1]; q.owner = -1; q.v = 0; }; neutre(); }); await tick(0.5); // (B n'est à personne : un point déjà tenu demanderait moins de bots)
    await A.evaluate(() => { const q = DOM.pts[1], t = performance.now(); pingButton(true, t); PING.aim = { k: 'dom', x: q.x, y: q.y, z: q.z, h: 0, ref: 1 }; pingTick(t + 260); window.OUVERT = PING.wheel; pingWheelMove(70, 0); pingButton(false, t + 400); });
    const open_ = await A.evaluate(() => window.OUVERT); await tick(0.4);
    const oh = await H.evaluate(() => entities.filter((e) => e.ord).map((e) => ({ eq: e.team, par: e.ord.by.name, k: e.ord.k, dom: e.ord.dom, bot: !!e.netBot }))), d0 = await dist(); await tick(1.2);
    ok(open_ && oh.length === 3 && oh.every((x) => x.eq === 1 && x.par === nom && x.k === 'attack' && x.dom === 1 && x.bot), 'ORDRE : « Prenez B » de l\'invité un : trois bots de Bravo le portent chez l\'hôte, aucun d\'Alpha', oh);
    const ra = await A.evaluate(() => ({ radio: radio(), jaunes: entities.filter((e) => ordreMine(e)).map((e) => [e.isRemote, e.team, !!e.remoteBot]), chev: (() => { const c = camera.position, w = (e) => Math.abs(hyp(e.pos.x - c.x, e.pos.z - c.z) - 15), b = entities.filter((e) => ordreMine(e) && e.alive).sort((p, q) => w(p) - w(q))[0]; if (b) camera.lookAt(b.pos.x, b.pos.y + 1.4, b.pos.z); allyMarksUpdate(); return document.querySelectorAll('.am.ord').length; })() /* (il regarde l'un d'eux : au départ, ils peuvent être derrière lui) */, marque: marks() }));
    ok(ra.radio.length === 1 && /En route vers B$/.test(ra.radio[0]) && ra.jaunes.length === 3 && ra.jaunes.every((x) => x[0] && x[1] === 1 && x[2]), 'ORDRE : l\'invité un lit la réponse d\'un bot, ses trois bots sont à lui (chevron jaune)', ra);
    ok(ra.chev >= 1, 'ORDRE : le chevron jaune est à l\'écran pour ceux qui sont dans la vue', ra.chev);
    const rb = await B.evaluate(() => { const m = marks(), q = DOM.pts[1]; camera.position.set(q.x + 9, q.y + 3, q.z); camera.lookAt(q.x, q.y + 3.4, q.z); camera.updateMatrixWorld(); domHud(1 / 30); return { radio: radio(), m, lettre: DOM.pts[1].el.className, son: SND.join() }; });
    ok(rb.radio.length === 1 && rb.radio[0].replace(/\s+/g, ' ') === `${nom} Take B` && rb.m.length === 1 && rb.m[0].k === 'dom' && rb.m[0].par === nom && /\bping\b/.test(rb.lettre), 'ORDRE : son coéquipier le lit en anglais, signé, et voit la lettre entourée', rb);
    const rh = await H.evaluate(() => ({ radio: radio(), m: marks() })); ok(!rh.radio.length && !rh.m.length, 'ORDRE : rien chez l\'hôte, leur adversaire', rh);
    await A.evaluate(() => { window.DITS = []; const r = radioLine; window.radioLine = function (e, t) { window.DITS.push(String(t)); return r.apply(this, arguments); }; window.NB = 0; const n = ordreNobody; window.ordreNobody = () => { window.NB++; n(); }; });
    await tick(12); const d1 = await dist(); const med = (L) => (L.length ? L[L.length >> 1] : -1); ok(d1.length >= 1 && Math.min(...d1) < med(d0) - 10 && Math.max(...d1) < Math.max(...d0) + 6, 'ORDRE : les bots se rapprochent du point, celui de tête d\'au moins 10 m, aucun ne s\'en va (m, au départ puis 13 s après ; un autre peut être pris dans un combat, ou abattu)', [d0, d1]);
    // (le plus proche est posé sur le point, à deux reprises : une seule annonce)
    for (let i = 0; i < 2; i++) { await H.evaluate(() => { const D = DOM.pts[1], b = entities.filter((e) => e.ord && e.alive && e.ord.by !== PL.ent).sort((p, q) => hyp(p.pos.x - D.x, p.pos.z - D.z) - hyp(q.pos.x - D.x, q.pos.z - D.z))[0]; if (b) { b.pos.set(D.x + 1, D.y, D.z); b.vel.set(0, 0, 0); b.tactic = 'roam'; } }); await tick(1); }
    const ep = [await A.evaluate(() => window.DITS.filter((t) => t === 'En position').length), await A.evaluate(() => entities.filter((e) => ordreMine(e)).length), await H.evaluate(() => entities.filter((e) => e.ord && e.ord.by !== PL.ent).length), await A.evaluate(() => window.NB)];
    ok(ep[0] === 1 && ep[1] === ep[2] && ep[3] === 0, 'ORDRE : l\'invité lit « En position » une seule fois, et garde ses chevrons', ep);
    await A.evaluate(() => { zero(); ordreAsk(2, null); }); await tick(1.6); const fr = [await H.evaluate(() => entities.filter((e) => e.ord).length), await A.evaluate(() => entities.filter((e) => ordreMine(e)).length), await A.evaluate(() => radio())];
    ok(fr[0] === 0 && fr[1] === 0 && fr[2].some((x) => /Je reprends ma route$/.test(x)), 'ORDRE : « Reprenez votre route » les rend, un bot répond', fr);
    // un hôte dont la page date d'avant les ordres : il ne répond pas, l'invité l'apprend au bout de 3 s (et rien de tel quand il répond)
    await H.evaluate(() => { window.OI = ordreIn; window.ordreIn = () => {}; }); await A.evaluate(() => { window.NB = 0; ordreAsk(0, null); }); await tick(2); const v2 = await A.evaluate(() => window.NB); await tick(1.5); const v3 = await A.evaluate(() => window.NB); await H.evaluate(() => { window.ordreIn = window.OI; });
    ok(v2 === 0 && v3 === 1, 'ORDRE : sans réponse de l\'hôte, « Personne de libre » au bout de 3 s', [v2, v3]); await tick(1.6);
    // un ordre qui finit plus tôt que prévu chez l'hôte : les chevrons de l'invité le suivent, sans un mot à la radio
    await tick(1); await A.evaluate(() => { zero(); ordreAsk(0, null); }); await tick(1.6); const both = async () => [await H.evaluate(() => entities.filter((e) => e.ord).length), await A.evaluate(() => entities.filter((e) => ordreMine(e)).length)], f0 = await both(); await A.evaluate(() => { zero(); });
    await H.evaluate(() => { const L = entities.filter((e) => e.ord && e.alive); if (L[0]) L[0].ord.until = 0; }); await tick(1.2); const f1 = await both(); await H.evaluate(() => { for (const e of entities) if (e.ord) { if (!e.alive) ordreDrop(e); else e.ord.until = 0; } }); await tick(1.2); const f2 = await both(), mot = await A.evaluate(() => radio().length);
    ok(f0.join() === '3,3' && f1[0] < 3 && f1[1] === f1[0] && f2.join() === '0,0' && !mot, 'ORDRE : fini plus tôt chez l\'hôte, les chevrons de l\'invité le suivent, sans réponse à la radio', [f0, f1, f2, mot]);
    // l'ordre de l'hôte : ses bots à lui, rien chez les adversaires
    for (const p of pages) await p.evaluate(() => { zero(); }); await H.evaluate(() => ordreAsk(0, null)); await tick(1.5); const oh2 = await H.evaluate(() => entities.filter((e) => e.ord).map((e) => e.team)), autre = await Promise.all([A, B].map((p) => p.evaluate(() => radio().length + marks().length)));
    ok(oh2.length === 3 && oh2.every((t) => t === 0) && autre.join() === '0,0', 'ORDRE : celui de l\'hôte va à trois bots d\'Alpha, ses adversaires n\'en savent rien', [oh2, autre]); await H.evaluate(() => ordreFree(PL.ent));

    // ---------- RAFALE ----------
    await tick(2); const v0 = await H.evaluate(() => ORDRE.rev); await A.evaluate(() => { for (let i = 0; i < 5; i++) ordreAsk(1, { k: 'dom', x: DOM.pts[i % 3].x, y: DOM.pts[i % 3].y, z: DOM.pts[i % 3].z, h: 0, ref: i % 3 }); }); await tick(1); const v1 = await H.evaluate(() => ORDRE.rev);
    ok(v1 - v0 > 0 && v1 - v0 <= 3, 'RAFALE : cinq ordres dans la même seconde, un seul exécuté (trois bots au plus)', v1 - v0);
    // se raviser : l'anneau ne se rouvre qu'une fois l'hôte prêt à entendre le nouvel ordre, qui est alors suivi (heures données : celles de la partie, en ms)
    await tick(1); const rav = await A.evaluate(() => { PING.again = 0; const t = MATCH.time * 1000 + 1e6, go = (t0, sec) => { pingButton(true, t0); PING.aim = { k: 'dom', x: DOM.pts[1].x, y: DOM.pts[1].y, z: DOM.pts[1].z, h: 0, ref: 1 }; pingTick(t0 + 260); const o = PING.wheel; if (o) { pingWheelMove([0, 60, 0, -60][sec], [-60, 0, 60, 0][sec]); pingButton(false, t0 + 300); } else pingCancel(); return o; }; window.GO = go; window.TT = t; return [go(t, 0), go(t + 400, 1)]; });
    await tick(1.7); await H.evaluate(() => neutre()); const rav2 = await A.evaluate(() => window.GO(window.TT + 1750, 1)); await tick(1); const suivi = await H.evaluate(() => entities.filter((e) => e.ord).map((e) => e.ord.k));
    ok(rav[0] && !rav[1] && rav2 && suivi.length === 3 && suivi.every((k) => k === 'attack'), 'RAFALE : un second ordre trop tôt n\'ouvre pas l\'anneau ; dès qu\'il s\'ouvre, l\'hôte suit le nouvel ordre', [rav, rav2, suivi]);
    await tick(1); await A.evaluate(() => ordreAsk(2, null)); await tick(5.5);
    for (const p of pages) await p.evaluate(() => { zero(); }); await A.evaluate(() => { const E = PL.ent.pos; for (let i = 0; i < 30; i++) netEvent({ k: 'pg', t: 'lieu', x: E.x + i * 2, y: E.y, z: E.z, r: 1 }, PL.ent); }); await tick(1.5); const fl = await B.evaluate(() => [SND.length, PING.list.length]);
    ok(fl[0] > 0 && fl[0] <= 12 && fl[1] === 3, 'RAFALE : trente marques d\'un coup, douze reçues au plus, trois gardées', fl);

    // ---------- FORGÉ ----------
    await tick(5.5);
    const BAD = [{ k: 'pg' }, { k: 'pg', t: 'constructor', x: 0, y: 0, z: 0, r: 0 }, { k: 'pg', t: '__proto__', x: 0, y: 0, z: 0 }, { k: 'pg', t: 'foe', x: 0, y: 0, z: 0, r: 'constructor' }, { k: 'pg', t: 'foe', x: 0, y: 0, z: 0, r: -1 }, { k: 'pg', t: 'foe', x: 0, y: 0, z: 0, r: { a: 1 } },
      { k: 'pg', t: 'dom', x: 0, y: 0, z: 0, r: 99 }, { k: 'pg', t: 'dom', x: 0, y: 0, z: 0, r: 'A' }, { k: 'pg', t: 'arme', x: 0, y: 0, z: 0, r: '__proto__' }, { k: 'pg', t: 'arme', x: 0, y: 0, z: 0, r: 7 }, { k: 'pg', t: 'caisse', x: 0, y: 0, z: 0, r: 0 }, { k: 'pg', t: 'ouverture', x: 0, y: 0, z: 0, r: 0 }, { k: 'pg', t: 'breche', x: 0, y: 0, z: 0, r: 1e9 },
      { k: 'pg', t: 'lieu', x: 'a', y: 0, z: 0 }, { k: 'pg', t: 'lieu', x: null, y: 0, z: 0 }, { k: 'pg', t: 'lieu', x: 0, y: [], z: 0 }, { k: 'pg', t: ['foe'], x: 0, y: 0, z: 0, r: 1 }, { k: 'pg', t: 5, x: 1, y: 1, z: 1 },
      { k: 'or' }, { k: 'or', o: 'constructor', x: 0, y: 0, z: 0 }, { k: 'or', o: 'attack' }, { k: 'or', o: 'attack', x: 'a', y: 0, z: 0, p: 1 }, { k: 'or', o: ['attack'], x: 0, y: 0, z: 0 }, { k: 'or', o: 'hold', x: null, y: 0, z: 0, p: {}, q: [] },
      { k: 'oa' }, { k: 'oa', to: 'MOI' }, { k: 'oa', to: 'MOI', o: 'attack', b: 'x' }, { k: 'oa', to: 'MOI', o: 'constructor', b: [] }, { k: 'oa', to: 'MOI', o: 'free', p: 'x', q: {}, b: [null, {}, 5, '__proto__', 'constructor'] }];
    const forge = await Promise.all(pages.map((p, i) => p.evaluate(([L, i]) => {
      zero(); const errs = [], n0 = PING.id, from = [...NET.remotes.values()].filter((e) => !e.remoteBot), n1 = entities.filter((e) => e.ord || e.ordUntil > MATCH.time).length;
      for (const e of from) for (const x of L) for (const inf of [0, 1]) { const ev = JSON.parse(JSON.stringify(x)); if (ev.to === 'MOI') ev.to = NET.me; if (inf && typeof ev.x === 'number') ev.x = Infinity; if (e.net.pgW) e.net.pgW.n = 0; e.net.ordT = -9; try { netEventIn(e, ev); } catch (er) { errs.push(JSON.stringify(x) + ' ' + er.message); } }
      for (const e of [null, undefined, {}]) for (const x of L.filter((q) => q.k !== 'oa')) { try { (x.k === 'pg' ? pingIn : ordreIn)(e, x); } catch (er) { errs.push('sans auteur ' + er.message); } }
      // le même lot dans un état publié
      try { netApply('forge', { n: 'Forge', t: PL.ent.team, w: 'm4', g: 'm4', s: [3, 0.2, 3, 0, 0, 0, 0, 0, 0, 1, 0, 100], f: 0, k: 0, d: 0, a: 0, sc: 0, sk: 'assault', ev: L.map((x, j) => ({ ...x, i: j + 1 })) }); } catch (er) { errs.push('état publié ' + er.message); }
      for (let j = 0; j < 30; j++) { try { matchTick(1 / 30, true); pingMarksUpdate(1 / 30); domHud(1 / 30); allyMarksUpdate(); } catch (er) { errs.push('ensuite ' + er.message); } }
      return { errs: [...new Set(errs)].slice(0, 5), marques: PING.id - n0, ordres: entities.filter((e) => e.ord || e.ordUntil > MATCH.time).length - n1, essais: L.length * from.length * 2 };
    }, [BAD, i])));
    ok(forge.every((f) => !f.errs.length), 'FORGÉ : événements mal formés sur les trois pages, à la main et par un état publié : aucune erreur', forge.map((f) => [f.essais, f.errs]));
    ok(forge.every((f) => !f.marques && !f.ordres), 'FORGÉ : ni marque ni ordre', forge.map((f) => [f.marques, f.ordres]));
    const far = await B.evaluate(([id, a]) => { zero(); const e = NET.remotes.get(a); if (e.net.pgW) e.net.pgW.n = 0; netEventIn(e, { k: 'pg', t: 'lieu', x: 1e7, y: 1e7, z: -1e7, r: 1 }); const m = PING.list[0]; const r = m ? [m.x === MAP.x1, m.y < 301, m.z === MAP.z0] : []; for (const q of entities) q.ordUntil = 0; netEventIn(e, { k: 'oa', to: id, o: 'attack', p: 1, q: -1, b: [...NET.remotes.keys()] }); return [r, entities.filter((q) => q.ordUntil > MATCH.time).length]; }, [dep[2].moi, dep[1].moi]);
    ok(far[0].length === 3 && far[0].every(Boolean), 'FORGÉ : une marque à dix mille kilomètres est ramenée au bord de la carte', far[0]); ok(far[1] === 0, 'FORGÉ : une réponse d\'ordre qui ne vient pas de l\'hôte est ignorée', far[1]);
  } catch (e) { ok(false, 'le banc s\'arrête : ' + (e && e.stack || e)); } finally {
    const er = [].concat(...G.map((g, i) => g.logs.filter((l) => /pageerror|mock/.test(l)).map((l) => `${WHO[i]} ${l}`))); ok(!er.length, 'TOUT : aucune erreur de page', er.length ? er.slice(0, 4) : undefined);
    await Promise.all(G.map((g) => g.browser.close()));
  }
  console.log(`${fails ? fails + ' échec(s)' : 'tout est bon'} (${Math.round((Date.now() - T0) / 1000)} s)`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('ERREUR', e); process.exit(2); });
