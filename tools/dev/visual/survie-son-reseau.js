/* La nuit s'entend en ligne (src/09ib-survie-son.js, 6.4.0) : node survie-son-reseau.js   (MAP=ferme par défaut, MAP=galerie ; PAGE=autre version)
   Deux pages du jeu reliées par le faux PeerJS de survie-reseau.js (même relais : les messages passent entre deux images, tels que le jeu
   les envoie) ; l'hôte lance la survie, tient la préparation (pas de vague), s'écarte à plus de 40 m et pose ses morts à la main autour de
   l'invité, sur un coin plat et dégagé de la carte. Rien de neuf sur le réseau : l'invité fait ses sons d'après les morts qu'il reçoit
   (positions lissées, élan du paquet). Vérifie, chez l'invité :
   - PAS : un coureur de l'hôte qui fonce sur lui depuis 20 m fait au moins 6 pas chez lui en 3 s (sfxStep, sur la place de son mort à lui) et
     hurle une fois (zombieGroan 'howl', d'après sa vitesse de rapprochement lissée) ;
   - MENACE : un marcheur de l'hôte qui arme son coup dans son dos lui donne exactement une entrée ambre (th) et un souffle ; le même devant
     lui, aucune ;
   - BOURDON : huit marcheurs de l'hôte en chasse entre 13 et 18 m : son niveau passe 0,5, et son compte des morts en chasse ne tombe pas
     sous 6 (relevé à chaque manche de la dernière seconde) ; les morts rangés par l'hôte, il retombe sous 0,1 en 5 s ; huit marcheurs de
     l'hôte en chasse de lui, immobiles autour de lui à 1,8 à 2,4 m sans frapper : son compte reste à 7 au moins ;
   - NUIT (ferme) : un marcheur de l'hôte immobile à 10 m : ses grillons se taisent moins d'une seconde après l'arrivée du mort chez lui, et
     reprennent après son départ ;
   - TOUT : aucune erreur dans les pages.
   C'est une simulation : pas de vrai réseau (latence, pertes). */
const { openGame } = require('./common');
const MAP = process.env.MAP || 'ferme';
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
  const fails = [], out = { carte: MAP }, fail = (m) => { fails.push(m); console.log('ÉCHEC ' + m); };
  const settings = { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr', music: 0.5 };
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
  // une manche : trois images de chaque page (l'invité garde ses points de vie et son cap), puis les messages
  const tick = async (sec) => {
    for (let i = 0; i < Math.round(sec * 10); i++) {
      await H.evaluate(() => { for (let k = 0; k < 3; k++) { PL.ent.health = 1e6; if (MATCH.state === 'playing' || MATCH.state === 'finish') matchTick(1 / 30, true); } });
      await C.evaluate(() => { const E = PL.ent; for (let k = 0; k < 3; k++) { if (window.__hold) { E.health = 1e6; E.downed = false; PL.yaw = E.yaw = window.__hold.yaw; } if (MATCH.state === 'playing' || MATCH.state === 'finish') matchTick(1 / 30, true); } });
      await relay();
    }
  };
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
    // d'un menu neuf (machine très chargée, rendu logiciel), age : secondes depuis son chargement ; une page dont le chargement de la carte a
    // échoué quitte la partie (netLoadFailed) et le dit sur l'écran de chargement (ecran ; gpuPerdu : le contexte WebGL perdu)
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, mode: MATCH.mode, carte: CURMAP.id, phase: NET.phase, hote: survLocal(), autres: entities.filter((e) => e.isRemote).length, son: typeof SON === 'object', relances: +sessionStorage.getItem('dc_gpu_auto') || 0, age: Math.round(performance.now() / 1000), ecran: ($('mlMsg') || {}).textContent || '', gpuPerdu: !!(GPUX.lost || gpuLostNow()) }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.mode === 'zombie' && d.carte === MAP && d.son && d.autres === 1)) throw new Error('départ : ' + JSON.stringify(out.depart));
    if (!out.depart[0].hote || out.depart[1].hote) throw new Error('hôte et invité : ' + JSON.stringify(out.depart));

    // chez l'hôte : un coin plat et dégagé (ni boîte, ni rampe, ni prop, ni meuble, ni maïs) d'où part une ligne dégagée de 22 m, le plus près
    // du départ des survivants ; une place à plus de 40 m de ce coin pour lui-même (les morts prennent l'invité, le plus proche)
    out.coin = await H.evaluate(() => {
      const flat = (x, z, y0, r) => {
        const Cn = CURMAP.def.corn; if (Cn && x > Cn.x0 - r - 1 && x < Cn.x1 + r + 1 && z > Cn.z0 - r - 1 && z < Cn.z1 + r + 1) return false;
        for (let a = 0; a < 12; a++) for (const rr of [0.01, r * 0.5, r]) { const px = x + Math.cos((a * Math.PI) / 6) * rr, pz = z + Math.sin((a * Math.PI) / 6) * rr; if (Math.abs(groundHeight(px, pz, y0 + 0.4, 0.3) - y0) > 0.06) return false; }
        for (const c of queryBoxes(x - r, z - r, x + r, z + r)) { if (c.ray || c.y1 <= y0 + 0.12 || c.y0 >= y0 + 1.9) continue; if (Math.hypot(clamp(x, c.x0, c.x1) - x, clamp(z, c.z0, c.z1) - z) < r) return false; }
        for (const rp of RAMPS) if (Math.hypot(clamp(x, rp.x0, rp.x1) - x, clamp(z, rp.z0, rp.z1) - z) < r + 1) return false;
        for (const b of PHYS.bodies || []) if (b.state !== 0 && Math.abs(b.p.y - y0) < 2.5 && Math.hypot(b.p.x - x, b.p.z - z) < r + 0.6) return false;
        for (const p of SURV.props) if (p.hp > 0 && survPropDist(p, { x, z }) < r) return false;
        return true;
      };
      const lane = (x, z, len) => { for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; let ok = true; for (let s = 2; s <= len && ok; s += 1) ok = flat(x + Math.cos(a) * s, z + Math.sin(a) * s, 0, 0.5); if (ok) return a; } return null; };
      const sp = CURMAP.def.spawns[0], L = [];
      for (let x = Math.ceil(MAP.x0 + 6.5); x <= MAP.x1 - 6.5; x += 1.5) for (let z = Math.ceil(MAP.z0 + 6.5); z <= MAP.z1 - 6.5; z += 1.5) L.push([x, z, Math.hypot(x - sp[0], z - sp[1])]);
      L.sort((a, b) => a[2] - b[2]);
      let G = null;
      for (const [x, z] of L) { if (!flat(x, z, 0, 4.5)) continue; const a = lane(x, z, 22); if (a !== null) { G = [x, z, a]; break; } }
      if (!G) return null;
      let far = null;
      for (const [x, z] of L.slice().reverse()) if (Math.hypot(x - G[0], z - G[1]) > 40 && flat(x, z, 0, 0.8)) { far = [x, z]; break; }
      return far ? G.concat(far) : null;
    });
    if (!out.coin) throw new Error('aucun coin plat de 4,5 m avec une ligne dégagée de 22 m et une place à plus de 40 m');
    const [GX, GZ, GA, HX, HZ] = out.coin;

    // chez l'invité : les appels de sfxStep (le mort dont c'est la place), les grognements, comptés
    await C.evaluate(() => {
      window.__steps = []; window.__groans = [];
      const os = sfxStep;
      sfxStep = function (pos) { if (pos) window.__steps.push({ t: MATCH.time, i: ZOMBIES.findIndex((z) => z.alive && !z.off && z.pos.x === pos.x && z.pos.z === pos.z) }); return os.apply(this, arguments); };
      const og = zombieGroan;
      zombieGroan = function (e, k) { window.__groans.push({ t: MATCH.time, i: ZOMBIES.indexOf(e), k }); return og.apply(this, arguments); };
    });
    // l'hôte tient la préparation, range ses morts et s'écarte ; l'invité se pose sur le coin (cap yaw) ; chez l'invité, les corps de ces morts
    // sont rangés tout de suite (un mort que l'hôte remet dans la même case pendant que le corps y est encore ne trouve pas sa case libre)
    const setup = async (yaw) => {
      await H.evaluate(([hx, hz]) => {
        SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null;
        for (const z of ZOMBIES) zombieStow(z);
        soundEvents.length = 0; const E = PL.ent; E.pos.set(hx, groundHeight(hx, hz, 2, 0.3), hz); E.vel.set(0, 0, 0); E.health = 1e6;
      }, [HX, HZ]);
      await C.evaluate(([x, z, yaw]) => {
        const E = PL.ent; for (const k in KEYS) KEYS[k] = false;
        E.pos.set(x, groundHeight(x, z, 2, 0.3), z); E.vel.set(0, 0, 0); E.vy = 0; PL.yaw = E.yaw = yaw; PL.pitch = E.pitch = -0.08; E.health = 1e6;
        window.__hold = { yaw };
      }, [GX, GZ, yaw]);
      await tick(0.6);
      await C.evaluate(() => { for (const z of ZOMBIES) if (!z.off) zombieStow(z); PL.dmgInd = []; SON.thT = -9; window.__steps.length = 0; window.__groans.length = 0; });
    };
    // un mort de l'hôte : sorte, place, tourné vers l'invité, en chasse de lui (hunt) ou non ; vitesse imposée (spd) ; renvoie sa case
    const hostZ = (kind, x, z, hunt, spd) => H.evaluate(([kind, x, z, hunt, spd]) => {
      const g = entities.find((e) => e.isRemote), q = zombieSpawn(kind, x, z, Math.atan2(-(g.pos.x - x), -(g.pos.z - z)));
      if (!q) return -1;
      q.zHeard = null; q.zSenseT = 0; q.zLostT = MATCH.time; q.zProg.copy(q.pos);
      if (hunt) { q.zTgt = g; q.zs = 'hunt'; } else q.zTgt = null;
      if (spd !== null) q.zSpd = spd;
      return ZOMBIES.indexOf(q);
    }, [kind, x, z, hunt, spd === undefined ? null : spd]);
    // chez l'invité : sa case est-elle debout et menée par l'hôte ?
    const guestHas = (i) => C.evaluate((i) => { const z = ZOMBIES[i]; return !!(z && z.alive && !z.off && z.zNet); }, i);
    const waitGuest = async (i) => { for (let k = 0; k < 20; k++) { if (await guestHas(i)) return true; await tick(0.1); } return false; };
    const yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));

    // ---------- PAS ----------
    await setup(yawTo(GX, GZ, GX + Math.cos(GA), GZ + Math.sin(GA)));
    const ri = await hostZ('runner', GX + Math.cos(GA) * 20, GZ + Math.sin(GA) * 20, true, 5.0);
    out.pas = { case: ri, recu: await waitGuest(ri) };
    await C.evaluate(() => { window.__steps.length = 0; window.__groans.length = 0; window.__minD = 1e9; });
    for (let k = 0; k < 30; k++) { await tick(0.1); await C.evaluate((ri) => { const z = ZOMBIES[ri]; if (z.alive) window.__minD = Math.min(window.__minD, hyp(z.pos.x - PL.ent.pos.x, z.pos.z - PL.ent.pos.z)); }, ri); }
    Object.assign(out.pas, await C.evaluate((ri) => ({ appels: window.__steps.filter((s) => s.i === ri).length, autres: window.__steps.filter((s) => s.i !== ri).length, hurlements: window.__groans.filter((g) => g.i === ri && g.k === 'howl').length, plusPres: +window.__minD.toFixed(1), rapprochement: +(SON.cv[ri] || 0).toFixed(2) }), ri));
    if (!out.pas.recu) fail('pas : le coureur de l’hôte n’arrive pas chez l’invité');
    if (out.pas.appels < 6) fail('pas : le coureur de l’hôte ne fait que ' + out.pas.appels + ' pas chez l’invité en 3 s (au moins 6)');
    if (out.pas.autres) fail('pas : ' + out.pas.autres + ' pas chez l’invité ne viennent pas du coureur');
    if (out.pas.hurlements !== 1) fail('pas : le coureur qui fonce sur l’invité hurle ' + out.pas.hurlements + ' fois chez lui (une attendue)');
    if (!(out.pas.plusPres > 1.5)) fail('mise en place : le coureur arrive au contact de l’invité avant la fin (' + out.pas.plusPres + ' m)');

    // ---------- MENACE ----------
    // (cap 0 : l'invité regarde vers -z ; dz > 0 : le mort est dans son dos)
    const menace = async (dz) => {
      await setup(0);
      const mi = await hostZ('shambler', GX, GZ + dz, true, 1.1);
      const R = { case: mi, recu: await waitGuest(mi) };
      await C.evaluate(() => { PL.dmgInd = []; SON.thT = -9; window.__th0 = SON.th; window.__g0 = SON.gasp; window.__wu = 0; });
      for (let k = 0; k < 25; k++) { await tick(0.1); await C.evaluate((mi) => { if (ZOMBIES[mi].zWu > 0) window.__wu++; }, mi); }
      Object.assign(R, await C.evaluate(() => ({ entreesAmbre: PL.dmgInd.filter((k) => k.th).length, compteur: SON.th - window.__th0, souffles: SON.gasp - window.__g0, manchesEnElan: window.__wu })));
      return R;
    };
    out.menaceDos = await menace(1.0);
    if (!out.menaceDos.recu || !out.menaceDos.manchesEnElan) fail('mise en place : le marcheur de l’hôte n’arme pas son coup chez l’invité ' + JSON.stringify(out.menaceDos));
    else if (out.menaceDos.entreesAmbre !== 1 || out.menaceDos.souffles !== 1) fail('menace : ' + out.menaceDos.entreesAmbre + ' entrées ambre et ' + out.menaceDos.souffles + ' souffles chez l’invité pour un mort dans son dos (une et un attendus)');
    out.menaceFace = await menace(-1.0);
    if (!out.menaceFace.recu || !out.menaceFace.manchesEnElan) fail('mise en place : le marcheur de l’hôte n’arme pas son coup devant l’invité ' + JSON.stringify(out.menaceFace));
    else if (out.menaceFace.entreesAmbre || out.menaceFace.souffles) fail('menace : ' + out.menaceFace.entreesAmbre + ' entrées ambre chez l’invité pour un mort devant lui (aucune attendue)');

    // ---------- BOURDON ----------
    await setup(0);
    const ids = [];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2, r = 13 + (k % 3) * 2.5; ids.push(await hostZ('shambler', GX + Math.cos(a) * r, GZ + Math.sin(a) * r, true, 1.2)); }
    let got = false; for (let k = 0; k < 20 && !got; k++) { got = (await C.evaluate((ids) => ids.every((i) => ZOMBIES[i] && ZOMBIES[i].alive && !ZOMBIES[i].off), ids)); if (!got) await tick(0.1); }
    // (la dernière seconde : le compte des morts en chasse chez l'invité, à chaque manche ; leur vitesse lissée retombe entre deux paquets de
    // l'hôte, le compte ne doit pas battre avec elle)
    await tick(2);
    let dnMin = 99;
    for (let k = 0; k < 10; k++) { await tick(0.1); dnMin = Math.min(dnMin, await C.evaluate(() => SON.dn)); }
    out.bourdon = Object.assign({ recus: got, enChasseAuMoins: dnMin }, await C.evaluate(() => ({ niveau: +SON.dl.toFixed(3), enChasse: SON.dn, musique: Settings.music })));
    if (got && dnMin < 6) fail('bourdon : chez l’invité, le compte des morts en chasse tombe à ' + dnMin + ' sur 8 (au moins 6 à chaque manche)');
    await H.evaluate(() => { for (const z of ZOMBIES) if (!z.off) zombieStow(z); });
    await tick(5);
    out.bourdon.apres5s = await C.evaluate(() => +SON.dl.toFixed(3));
    out.bourdon.deboutChezInvite = await C.evaluate(() => ZOMBIES.filter((z) => z.alive && !z.off).length);
    if (!got) fail('mise en place : les huit morts de l’hôte n’arrivent pas tous chez l’invité');
    if (!(out.bourdon.niveau > 0.5)) fail('bourdon : 8 morts de l’hôte en chasse à moins de 25 m, niveau ' + out.bourdon.niveau + ' chez l’invité (plus de 0,5 attendu)');
    if (!(out.bourdon.apres5s < 0.1)) fail('bourdon : 5 s après le départ des morts, niveau ' + out.bourdon.apres5s + ' chez l’invité (moins de 0,1 attendu)');
    // (la foule immobile : huit marcheurs de l'hôte en chasse de l'invité, arrêtés autour de lui à 1,8 à 2,4 m, sans frapper ; chez lui, ni pas
    // ni élan pendant plus d'une seconde, ils comptent encore : la foule qui l'entoure ou qui défonce une fenêtre ne fait pas baisser sa nappe)
    await setup(0);
    const idsI = [];
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2, r = 1.8 + (k % 3) * 0.3; idsI.push(await hostZ('shambler', GX + Math.cos(a) * r, GZ + Math.sin(a) * r, true, 0)); }
    await H.evaluate((ids) => { for (const i of ids) if (ZOMBIES[i]) ZOMBIES[i].zAtkT = 1e9; }, idsI);
    let gotI = false; for (let k = 0; k < 20 && !gotI; k++) { gotI = await C.evaluate((ids) => ids.every((i) => ZOMBIES[i] && ZOMBIES[i].alive && !ZOMBIES[i].off), idsI); if (!gotI) await tick(0.1); }
    await tick(1.5);
    let dnI = 99;
    for (let k = 0; k < 10; k++) { await tick(0.1); dnI = Math.min(dnI, await C.evaluate(() => SON.dn)); }
    out.bourdon.immobiles = { recus: gotI, enChasseAuMoins: dnI, chezHote: await H.evaluate((ids) => ids.filter((i) => ZOMBIES[i] && ZOMBIES[i].alive && ZOMBIES[i].zTgt && ZOMBIES[i].zTgt.alive).length, idsI), niveau: await C.evaluate(() => +SON.dl.toFixed(3)) };
    if (!gotI) fail('mise en place : les huit morts immobiles de l’hôte n’arrivent pas tous chez l’invité');
    else if (dnI < 7) fail('bourdon : chez l’invité, huit morts immobiles en chasse autour de lui ne comptent plus que ' + dnI + ' (au moins 7 à chaque manche)');
    await H.evaluate(() => { for (const z of ZOMBIES) if (!z.off) zombieStow(z); });
    // (la foule, à moins de 12 m, a fait taire les grillons de l'invité : ils reprennent 2,5 s après son départ, puis montent peu à peu ;
    // la nuit, plus bas, les veut au calme avant son premier mort)
    await tick(4);

    // ---------- NUIT (ferme) ----------
    if (MAP === 'ferme') {
      await setup(0);
      await tick(4);
      const calme = await C.evaluate(() => +SON.cri.toFixed(3));
      const ni = await hostZ('shambler', GX + Math.cos(GA) * 10, GZ + Math.sin(GA) * 10, false, 0);
      let arrive = -1, tus = -1;
      for (let k = 0; k < 30 && tus < 0; k++) {
        await tick(0.1);
        const s = await C.evaluate((ni) => ({ up: !!(ZOMBIES[ni] && ZOMBIES[ni].alive && !ZOMBIES[ni].off && ZOMBIES[ni].zNet), cri: SON.cri, t: MATCH.time }), ni);
        if (s.up && arrive < 0) arrive = s.t;
        if (arrive >= 0 && s.cri < 0.05) tus = s.t - arrive;
      }
      const dist = await C.evaluate((ni) => +hyp(ZOMBIES[ni].pos.x - PL.ent.pos.x, ZOMBIES[ni].pos.z - PL.ent.pos.z).toFixed(1), ni);
      await H.evaluate(() => { for (const z of ZOMBIES) if (!z.off) zombieStow(z); });
      let retour = -1; const t0 = await C.evaluate(() => MATCH.time);
      for (let k = 0; k < 80 && retour < 0; k++) { await tick(0.1); const s = await C.evaluate(() => ({ cri: SON.cri, t: MATCH.time })); if (s.cri > 0.8) retour = s.t - t0; }
      out.nuit = { calme, distance: dist, seTaisentEn: tus < 0 ? null : +tus.toFixed(2), reprennentEn: retour < 0 ? null : +retour.toFixed(2), niveauDemande: await C.evaluate(() => AMB.gv.cri) };
      if (!(calme > 0.9)) fail('nuit : sans mort autour, les grillons de l’invité sont à ' + calme);
      if (arrive < 0) fail('nuit : le marcheur de l’hôte n’arrive pas chez l’invité');
      else if (tus < 0 || tus > 1) fail('nuit : les grillons de l’invité ne se taisent pas en 1 s (' + out.nuit.seTaisentEn + ')');
      if (retour < 0) fail('nuit : les grillons de l’invité ne reprennent pas 8 s après le départ du mort');
    }
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ÉCHECS (' + MAP + ') :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS survie-son-reseau (' + MAP + ') : la nuit s’entend chez l’invité');
})();
