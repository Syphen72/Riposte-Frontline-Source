/* Survie en ligne à deux joueurs (src/09ia-survie.js, 09c-net.js) : node survie-reseau.js   (PAGE=autre version)
   Deux pages du jeu, deux parties complètes et indépendantes, reliées par un faux PeerJS (Peer et DataConnection remplacés avant le
   chargement) : ce banc porte les messages d'une page à l'autre, tels que le jeu les envoie (JSON). Tout le reste est le vrai chemin :
   l'hôte ouvre un salon (netHost), l'invité le rejoint par son code (netJoinLobby), l'hôte lance la survie sur la ferme (netLaunch),
   chacun charge la carte et joue ; les deux pages avancent image par image (matchTick), les messages passent entre deux images.
   Vérifie :
   - DÉPART : les deux en survie, sur la ferme, dans le même camp, l'invité voit l'hôte et l'inverse ;
   - MORTS : la vague de l'hôte apparaît chez l'invité, aux mêmes places (à 1,5 m près) ; l'invité en abat un : l'hôte le tue (une seule
     simulation), l'invité le voit tomber et reçoit ses points ; CHAÎNE : il en abat trois autres en moins de 1,5 s, l'hôte lui crédite sa
     chaîne une fois (Doublé puis Triplé), rien à lui-même, et voit son score et ses morts abattus au tableau des scores (6.4) ;
   - BARRICADE : l'invité demande une planche, l'hôte la cloue, elle apparaît chez les deux ; les réserves (planches) suivent ;
   - COUPS : un mort de l'hôte collé à l'invité arme son coup (l'invité voit l'élan : bit 1 de a[11]) puis le frappe, chez l'invité ;
   - BOURRADE : la bourrade de l'invité ('zv') repousse d'au moins 1 m le mort de l'hôte ; annoncée sur un mort à 4 m de lui, l'hôte la refuse ;
   - À TERRE : l'invité tombe à terre ; l'hôte le voit à terre, le relève ; l'invité est relevé ;
   - FIN DE VAGUE : la préparation suivante chez les deux ; l'invité, à sec, est ravitaillé chez lui ;
   - MUNITIONS : l'invité prend à une caisse (l'hôte décompte la prise, l'invité reçoit sa part, la caisse suit chez les deux) ; une cartouchière
     posée par l'hôte apparaît chez l'invité, qui la ramasse en marchant dessus (disparue des deux côtés, munitions chez lui) ; l'invité annonce
     sa réserve à l'hôte ;
   - TÔLE ET MEUBLE : l'invité demande une tôle, posée chez les deux ; l'hôte la cabosse, l'invité le voit ; un meuble éclaté chez l'hôte
     éclate chez l'invité (plus de collision) ;
   - LARGAGE : vu chez l'invité, qui le prend (le plein chez lui, une seule fois) ; l'hôte le prend à son tour, il disparaît chez les deux ;
   - ANNONCES (6.4) : l'hôte joue en français, l'invité en anglais ; la vague (Wave 1, puis Wave 3), une horde (son nom lu chez l'invité,
     dans sa langue) et le largage s'affichent chez l'invité en anglais, une seule fois chez l'hôte ; des annonces forgées (clé inconnue,
     renvoi hors liste, paramètre texte, sorte inconnue, message 'sm' aux paramètres illisibles) n'affichent rien ; celle qu'envoie
     l'invité n'affiche rien chez l'hôte ; un message d'un seul joueur (hudMsgTo) arrive traduit, un texte qui n'est pas une clé (appel
     d'avant 6.4) tel quel ; un invité qui arrive en cours de partie (NET.seen vidé) ne revoit pas les anciennes, mais voit la suivante ;
   - SPÉCIALITÉS : l'hôte en Nettoyeur (médecin), l'invité en Brèche (ingénieur) : chacun voit celle de l'autre (dans la liste de
     l'équipe aussi) ; l'hôte, médecin, relève l'invité en 1,8 s ;
   - FLASH (6.4) : une grenade aveuglante lancée par l'invité éblouit les morts chez l'hôte, qui les mène ;
   - RETOUR AU COMBAT (6.4.0) : l'hôte à terre, l'invité tient le dernier carré (chez lui : bandeau, couleur, points doublés, actions plus
     rapides, coups des morts réduits) jusqu'à ce qu'il relève l'hôte ; l'invité mort pendant la vague revient dès la préparation ; son vote
     à la cloche compte chez l'hôte, et le second vote appelle la vague chez les deux, les mêmes points pour chacun ; la dernière vague
     tenue mène à la fuite : l'invité mort revient et se ravitaille comme l'hôte.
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
  const A = await openGame({ w: 480, h: 270, noHdri: true, settings, init: MOCK, page: process.env.PAGE }); // hôte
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
    out.depart = await Promise.all(pages.map((p) => p.evaluate(() => ({ etat: MATCH.state, mode: MATCH.mode, sv: SV.on, equipe: PL.ent.team, autres: entities.filter((e) => e.isRemote).map((e) => ({ n: e.name, t: e.team, vivant: e.alive })), reserve: ZOMBIES.length }))));
    if (!out.depart.every((d) => d.etat === 'playing' && d.mode === 'zombie' && d.sv)) fail('les deux pages ne jouent pas la survie : ' + JSON.stringify(out.depart));
    if (!out.depart.every((d) => d.autres.length === 1 && d.autres[0].t === d.equipe)) fail('chaque page ne voit pas l’autre joueur dans son camp : ' + JSON.stringify(out.depart.map((d) => d.autres)));
    // la vague : l'hôte la lance, ses morts apparaissent chez l'invité, aux mêmes places
    await H.evaluate(() => { SV.t = 0.05; for (const e of [PL.ent]) { e.pos.set(-3, 0, 0); } });
    await C.evaluate(() => { PL.ent.pos.set(2.5, 0, 1); });
    await tick(8);
    const zh = await H.evaluate(() => ZOMBIES.map((z, i) => z.alive ? [i, +z.pos.x.toFixed(2), +z.pos.z.toFixed(2)] : null).filter(Boolean));
    const zc = await C.evaluate(() => ZOMBIES.map((z, i) => z.alive ? [i, +z.pos.x.toFixed(2), +z.pos.z.toFixed(2), !!z.zNet] : null).filter(Boolean));
    let maxD = 0; for (const a of zh) { const b = zc.find((q) => q[0] === a[0]); maxD = Math.max(maxD, b ? Math.hypot(a[1] - b[1], a[2] - b[2]) : 99); }
    out.morts = { hote: zh.length, invite: zc.length, invitePilotes: zc.filter((q) => q[3]).length, ecartMax: +maxD.toFixed(2), phaseInvite: await C.evaluate(() => SV.phase + ' ' + SV.wave) };
    if (!zh.length) fail('l’hôte ne lance pas la vague');
    if (zc.length !== zh.length) fail(`morts debout : ${zh.length} chez l’hôte, ${zc.length} chez l’invité`);
    if (zc.some((q) => !q[3])) fail('un mort de l’invité est simulé chez lui (il doit suivre l’hôte)');
    if (maxD > 1.5) fail('les morts ne sont pas aux mêmes places chez l’invité (écart ' + maxD.toFixed(2) + ' m)');
    // l'annonce de la vague : une fois chez l'hôte (en français), en anglais chez l'invité
    {
      const mh = await msgs(H), mc = await msgs(C);
      out.morts.annonce = { hote: mh.filter((m) => /^(Vague|Wave)/.test(m)), invite: mc.filter((m) => /^(Vague|Wave)/.test(m)) };
      if (mh.filter((m) => m === 'Vague 1').length !== 1) fail('vague 1 : l’annonce ne s’affiche pas une fois chez l’hôte : ' + JSON.stringify(mh));
      if (!mc.includes('Wave 1') || mc.some((m) => m.startsWith('Vague'))) fail('vague 1 : l’invité ne l’a pas en anglais : ' + JSON.stringify(mc));
    }
    // l'invité en abat un : l'hôte le tue, l'invité le voit tomber et gagne ses points
    const target = zc.length ? zc[0][0] : -1; if (target < 0) throw new Error('aucun mort chez l’invité');
    const pts0 = await C.evaluate(() => SVSTAT.points);
    await C.evaluate((i) => { const z = ZOMBIES[i]; applyDamage(z, 500, PL.ent, 'M4A1', true, new V3(0, 0, -1), PL.ent.pos.clone()); }, target);
    await tick(1.5);
    out.abattu = { hote: await H.evaluate((i) => ZOMBIES[i].alive, target), invite: await C.evaluate((i) => ZOMBIES[i].alive, target), points: (await C.evaluate(() => SVSTAT.points)) - pts0 };
    if (out.abattu.hote) fail('la touche de l’invité ne tue pas le mort chez l’hôte');
    if (out.abattu.invite) fail('le mort abattu reste debout chez l’invité');
    if (!(out.abattu.points > 0)) fail('l’invité ne reçoit pas les points de son mort');
    // CHAÎNE D'UN INVITÉ (6.4, src/09ib-survie-score.js) : trois autres morts abattus par l'invité à 0,3 s d'écart ; l'hôte compte la chaîne
    // et la lui crédite une fois (Doublé +20 puis Triplé +40, par 'ss'), rien à l'hôte ; chez l'invité, son score, ses morts abattus et l'XP
    // de son arme (un mort sur deux) ; l'hôte voit son score et ses morts à son tableau des scores (état publié : zk, zs) ; les deux pages
    // rangent la partie parmi les records en équipe
    await tick(0.5);
    const need = await C.evaluate(() => 3 - ZOMBIES.filter((z) => z.alive && z.zNet && z.zk !== 'brute').length);
    if (need > 0) { await H.evaluate((n) => { const g = entities.find((e) => e.isRemote); for (let k = 0; k < n; k++) zombieSpawn('shambler', g.pos.x + 4 + k, g.pos.z + 4, 0); }, need); await tick(1); }
    const ch0 = await C.evaluate(() => {
      window.__pops = []; window.__xp0 = xpPopup;
      xpPopup = (b, s, c) => { window.__pops.push([b, s, c || '']); return window.__xp0(b, s, c); };
      const wid = WEAPON_ID_BY_NAME.M4A1, S = ARS.sess[wid];
      return { score: SVSTAT.score, morts: PL.ent.zKills | 0, k: S ? S.k : 0, w: SVSC.wk[wid] | 0, cibles: ZOMBIES.map((z, i) => (z.alive && z.zNet && z.zk !== 'brute' ? i : -1)).filter((i) => i >= 0).slice(0, 3) };
    });
    const hs0 = await H.evaluate(() => { window.__hpops = []; window.__hxp0 = xpPopup; xpPopup = (b, s, c) => { window.__hpops.push([b, s, c || '']); return window.__hxp0(b, s, c); }; return SVSTAT.score; });
    try {
      for (const i of ch0.cibles) { await C.evaluate((i) => applyDamage(ZOMBIES[i], 999, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()), i); await tick(0.3); }
      await tick(1.5);
    } finally {
      await C.evaluate(() => { xpPopup = window.__xp0; });
      await H.evaluate(() => { xpPopup = window.__hxp0; });
    }
    const ch1 = await C.evaluate(() => {
      const S = ARS.sess[WEAPON_ID_BY_NAME.M4A1];
      return { score: SVSTAT.score, morts: PL.ent.zKills | 0, k: S ? S.k : 0, crans: window.__pops.filter((p) => p[2] === 'chain').map((p) => p[0] + ' ' + p[1]), gains: window.__pops.reduce((s, p) => s + (+p[0] || 0), 0), attendu: ['+20 ' + _t('Doublé'), '+40 ' + _t('Triplé')], cle: survRecKey() };
    });
    await tick(1);
    const hs1 = await H.evaluate(() => {
      const g = entities.find((e) => e.isRemote); fillScoreboard();
      const lignes = [...document.querySelectorAll('#board0 tbody tr')].map((r) => [...r.children].map((c) => c.textContent));
      return { score: SVSTAT.score, crans: window.__hpops.filter((p) => p[2] === 'chain').length, invite: [survBoardScore(g), survBoardKills(g)], lignes, cle: survRecKey() };
    });
    const gw = await C.evaluate(() => [SVSTAT.score, PL.ent.zKills | 0]);
    const xpWant = Math.floor((ch0.w + ch0.cibles.length) / 2) - Math.floor(ch0.w / 2);
    out.chaine = { cibles: ch0.cibles.length, invite: { score: ch1.score - ch0.score, gains: ch1.gains, crans: ch1.crans, morts: ch1.morts - ch0.morts, xpArme: [ch1.k - ch0.k, xpWant], cle: ch1.cle }, hote: { score: hs1.score - hs0, crans: hs1.crans, voitInvite: hs1.invite, invite: gw, lignes: hs1.lignes.length, cle: hs1.cle } };
    if (ch0.cibles.length !== 3) fail('chaîne : ' + ch0.cibles.length + ' morts debout chez l’invité au lieu de 3');
    else {
      if (ch1.crans.join('|') !== ch1.attendu.join('|')) fail('chaîne de l’invité : ' + JSON.stringify(ch1.crans) + ' au lieu de ' + JSON.stringify(ch1.attendu) + ', une fois chacun');
      if (ch1.morts - ch0.morts !== 3) fail('chaîne : ' + (ch1.morts - ch0.morts) + ' morts abattus comptés à l’invité au lieu de 3');
      if (ch1.score - ch0.score !== ch1.gains || !(ch1.gains > 60)) fail('chaîne : le score de l’invité monte de ' + (ch1.score - ch0.score) + ' pour ' + ch1.gains + ' points gagnés');
      if (ch1.k - ch0.k !== xpWant) fail('chaîne : ' + (ch1.k - ch0.k) + ' morts comptés à l’XP de la M4A1 de l’invité au lieu de ' + xpWant);
      if (hs1.score !== hs0 || hs1.crans) fail('chaîne : l’hôte gagne ' + (hs1.score - hs0) + ' points et ' + hs1.crans + ' crans des morts de l’invité');
      if (hs1.invite[0] !== gw[0] || hs1.invite[1] !== gw[1]) fail('chaîne : l’hôte voit l’invité à ' + JSON.stringify(hs1.invite) + ' (score, morts) au lieu de ' + JSON.stringify(gw));
      if (hs1.lignes.length !== 2 || !hs1.lignes.some((l) => +l[1] === gw[0] && +l[2] === gw[1])) fail('chaîne : tableau des scores de l’hôte ' + JSON.stringify(hs1.lignes));
      if (!/\|team\|\d+$/.test(ch1.cle) || !/\|team\|\d+$/.test(hs1.cle)) fail('chaîne : clés des records ' + ch1.cle + ', ' + hs1.cle + ' au lieu de parties en équipe');
    }
    // barricade demandée par l'invité
    const op = await H.evaluate(() => SURV.open.findIndex((o) => o.kind === 'fenetre' && o.room === 'maison'));
    const pl0 = await H.evaluate(() => SURV_RES.planks);
    await C.evaluate((id) => survReq('nail', id), op);
    await tick(1.2);
    out.barricade = { hote: await H.evaluate((id) => SURV.open[id].slots.filter((s) => s.hp > 0).length, op), invite: await C.evaluate((id) => SURV.open[id].slots.filter((s) => s.hp > 0).length, op), planchesHote: await H.evaluate(() => SURV_RES.planks), planchesInvite: await C.evaluate(() => SURV_RES.planks), avant: pl0 };
    if (out.barricade.hote !== 1 || out.barricade.invite !== 1) fail('la planche demandée par l’invité n’est pas clouée chez les deux : ' + JSON.stringify(out.barricade));
    if (out.barricade.planchesHote !== pl0 - 1 || out.barricade.planchesInvite !== pl0 - 1) fail('les réserves de planches ne suivent pas : ' + JSON.stringify(out.barricade));
    // un mort de l'hôte frappe l'invité ; avant, l'invité voit son élan (bit 1 de a[11])
    const hp0 = await C.evaluate(() => { PL.ent.health = 100; return PL.ent.health; });
    const bix = await H.evaluate(() => { const g = entities.find((e) => e.isRemote); const z = zombiesUp()[0] || zombieSpawn('shambler', g.pos.x + 0.8, g.pos.z, 0); z.pos.set(g.pos.x + 0.8, g.pos.y, g.pos.z); z.zTgt = g; z.zAtkT = 0; window.__biter = z; return ZOMBIES.indexOf(z); });
    let wuSeen = 0;
    for (let i = 0; i < 25; i++) {
      await H.evaluate(() => { const g = entities.find((e) => e.isRemote), z = window.__biter; if (z && z.alive) { z.pos.set(g.pos.x + 0.8, g.pos.y, g.pos.z); z.zTgt = g; } }); await tick(0.1);
      if (await C.evaluate((i) => { const z = ZOMBIES[i]; return !!(z && z.zNet && z.zNet.fl & 2 && z.zWu > 0); }, bix)) wuSeen++;
    }
    out.coup = { avant: hp0, apres: await C.evaluate(() => Math.round(PL.ent.health)), elanVuParInvite: wuSeen };
    if (!(out.coup.apres < hp0)) fail('le coup d’un mort de l’hôte ne touche pas l’invité');
    if (!wuSeen) fail('l’invité ne voit pas l’élan du mort de l’hôte (bit 1 de a[11])');
    await H.evaluate(() => { const z = window.__biter; if (z && z.alive) applyDamage(z, 999, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()); });
    // la bourrade de l'invité : chez l'hôte, son mort recule ; annoncée sur un mort à 4 m de l'invité, elle est refusée
    // (l'invité sur un coin dégagé de la ferme, regard vers -z ; le mort de l'hôte tenu à 1,1 m devant lui, sans frapper, le temps que l'invité le voie)
    {
      await C.evaluate(() => { PL.ent.pos.set(-16, 0, 3); PL.ent.yaw = PL.yaw = 0; PL.ent.health = 100; PL.shoveCd = 0; }); await tick(0.5);
      const hold = (dz) => H.evaluate((dz) => { const g = entities.find((e) => e.isRemote), z = window.__shoved; if (z && z.alive) { z.pos.set(g.pos.x, g.pos.y, g.pos.z - dz); z.zTgt = g; z.zAtkT = 9; z.zWu = 0; z.zClimb = 0; z.zStag = 0; z.vel.set(0, 0, 0); } }, dz);
      const si = await H.evaluate(() => { const g = entities.find((e) => e.isRemote); const z = zombiesUp().find((q) => q.zk === 'shambler') || zombieSpawn('shambler', g.pos.x, g.pos.z - 1.1, 0); window.__shoved = z; return ZOMBIES.indexOf(z); });
      for (let i = 0; i < 8; i++) { await hold(1.1); await C.evaluate(() => { PL.ent.health = 100; }); await tick(0.1); }
      const g0 = await C.evaluate((i) => { const z = ZOMBIES[i]; PL.ent.yaw = PL.yaw = 0; const ok = survShove(); return { geste: ok, cibles: ZMQ.list.map((q) => ZOMBIES.indexOf(q)), ecart: +Math.hypot(z.pos.x - PL.ent.pos.x, z.pos.z - PL.ent.pos.z).toFixed(2) }; }, si);
      const h0 = await H.evaluate(() => { const z = window.__shoved; window.__p0 = z.pos.clone(); return { ok: ZMSTAT.zvOk, far: ZMSTAT.zvFar }; });
      let moved = 0;
      for (let i = 0; i < 12; i++) { await C.evaluate(() => { PL.ent.health = 100; }); await tick(0.1); moved = Math.max(moved, await H.evaluate(() => { const z = window.__shoved; return Math.hypot(z.pos.x - window.__p0.x, z.pos.z - window.__p0.z); })); }
      const h1 = await H.evaluate(() => ({ ok: ZMSTAT.zvOk, far: ZMSTAT.zvFar, at: window.__shoved.zShoveAt }));
      // la même, annoncée sur ce mort tenu à 4 m de l'invité (un invité en retard ou tricheur) : l'hôte la refuse
      for (let i = 0; i < 6; i++) { await hold(4); await tick(0.1); }
      await C.evaluate((i) => netEvent({ k: 'zv', z: [i], x: 0, zz: -1 }), si);
      for (let i = 0; i < 6; i++) { await hold(4); await tick(0.1); }
      const h2 = await H.evaluate(() => ({ ok: ZMSTAT.zvOk, far: ZMSTAT.zvFar, at: window.__shoved.zShoveAt, ecart: +Math.hypot(window.__shoved.pos.x - entities.find((e) => e.isRemote).pos.x, window.__shoved.pos.z - entities.find((e) => e.isRemote).pos.z).toFixed(2) }));
      out.bourrade = { invite: g0, recul: +moved.toFixed(2), acceptees: h1.ok - h0.ok, aQuatreMetres: { ecart: h2.ecart, refusees: h2.far - h1.far, acceptees: h2.ok - h1.ok, poussee: h2.at !== h1.at } };
      if (!g0.geste || !g0.cibles.includes(si)) fail('la bourrade de l’invité ne vise pas le mort devant lui : ' + JSON.stringify(g0));
      else if (h1.ok - h0.ok < 1 || moved < 1) fail('la bourrade de l’invité ne repousse pas le mort de l’hôte d’au moins 1 m : ' + JSON.stringify(out.bourrade));
      if (h2.far - h1.far < 1 || h2.ok !== h1.ok || h2.at !== h1.at) fail('une bourrade annoncée sur un mort à 4 m de l’invité n’est pas refusée : ' + JSON.stringify(out.bourrade.aQuatreMetres));
      await H.evaluate(() => { const z = window.__shoved; if (z && z.alive) applyDamage(z, 999, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()); });
      await C.evaluate(() => { PL.ent.health = 100; }); await tick(0.3);
    }
    // à terre chez l'invité, vu par l'hôte, relevé par l'hôte
    await C.evaluate(() => { SURV_DOWN.self = 0; PL.ent.health = 5; applyDamage(PL.ent, 50, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), PL.ent.pos.clone()); });
    await tick(1);
    out.aTerre = { invite: await C.evaluate(() => !!PL.ent.downed), vuParHote: await H.evaluate(() => !!entities.find((e) => e.isRemote).downed), phaseHote: await H.evaluate(() => SV.phase) };
    if (!out.aTerre.invite) fail('l’invité ne tombe pas à terre');
    if (!out.aTerre.vuParHote) fail('l’hôte ne voit pas l’invité à terre');
    if (out.aTerre.phaseHote === 'over') fail('un joueur à terre et l’autre debout : la survie finit quand même');
    await H.evaluate(() => { const g = entities.find((e) => e.isRemote); PL.ent.pos.set(g.pos.x + 0.6, g.pos.y, g.pos.z); PL.ent.yaw = Math.atan2(0.6, 0); const a = survReviveAction(PL.ent); window.__rv = !!a; if (a) a.run(); });
    await tick(1);
    out.releve = { action: await H.evaluate(() => window.__rv), invite: await C.evaluate(() => !PL.ent.downed && PL.ent.alive), sante: await C.evaluate(() => PL.ent.health), releveParHote: await H.evaluate(() => SVSTAT.revives) };
    if (!out.releve.action) fail('l’hôte n’a pas d’action pour relever l’invité');
    if (!out.releve.invite) fail('l’invité n’est pas relevé');
    // fin de vague : on abat tout chez l'hôte, la préparation suivante chez les deux (l'invité à sec d'abord)
    await C.evaluate(() => { for (const w of PL.ent.arms.slots.filter(ammoUsable)) { w.mag = 0; w.reserve = 0; } });
    for (let i = 0; i < 40; i++) { await H.evaluate(() => { for (const z of zombiesUp()) applyDamage(z, 999, PL.ent, 'M4A1', false, new V3(0, 0, -1), PL.ent.pos.clone()); }); await tick(0.5); if (await H.evaluate(() => SV.phase === 'prep')) break; }
    await tick(1.5);
    out.finVague = { hote: await H.evaluate(() => SV.phase + ' ' + SV.wave), invite: await C.evaluate(() => SV.phase + ' ' + SV.wave) };
    if (!out.finVague.hote.startsWith('prep') || out.finVague.hote !== out.finVague.invite) fail('la fin de vague ne suit pas chez l’invité : ' + JSON.stringify(out.finVague));
    out.finVague.munitionsInvite = await C.evaluate(() => PL.ent.arms.slots.filter(ammoUsable).map((w) => w.reserve + '/' + ammoMaxOf(w)));
    if (await C.evaluate(() => PL.ent.arms.slots.filter(ammoUsable).some((w) => w.reserve < Math.ceil(ammoMaxOf(w) * 0.5)))) fail('la fin de vague ne ravitaille pas l’invité : ' + out.finVague.munitionsInvite);
    await H.evaluate(() => { SV.t = 1e9; });
    const res = () => C.evaluate(() => PL.ent.arms.slots.filter(ammoUsable).reduce((a, w) => a + w.reserve, 0));
    const drainC = () => C.evaluate(() => { for (const w of PL.ent.arms.slots.filter(ammoUsable)) { w.mag = 0; w.reserve = 0; } });
    // une caisse de munitions, demandée par l'invité
    const box = await H.evaluate(() => SURV.caches.findIndex((c) => c.kind === 'ammo'));
    await drainC(); await C.evaluate((i) => { const c = SURV.caches[i]; PL.ent.pos.set(c.x + 0.6, c.y, c.z); }, box); await tick(0.5);
    const left0 = await H.evaluate((i) => SURV.caches[i].left, box);
    await C.evaluate((i) => survReq('take', i), box); await tick(1.2);
    out.caisse = { avant: left0, hote: await H.evaluate((i) => SURV.caches[i].left, box), invite: await C.evaluate((i) => SURV.caches[i].left, box), reserveInvite: await res() };
    if (out.caisse.hote !== left0 - 1 || out.caisse.invite !== left0 - 1) fail('la caisse ne décompte pas la prise de l’invité chez les deux : ' + JSON.stringify(out.caisse));
    if (!(out.caisse.reserveInvite > 0)) fail('l’invité ne reçoit pas les munitions de la caisse');
    await tick(3.5); const af = await H.evaluate(() => entities.find((e) => e.isRemote).svAmmo), afC = await C.evaluate(() => ammoFracOf(PL.ent));
    out.reserveAnnoncee = { hote: af, invite: +afC.toFixed(2) };
    if (af === undefined || Math.abs(af - afC) > 0.08) fail('l’hôte ne connaît pas la réserve de l’invité : ' + JSON.stringify(out.reserveAnnoncee));
    // une cartouchière de l'hôte, ramassée par l'invité
    await drainC(); await C.evaluate(() => PL.ent.pos.set(-1, 0, 0)); await tick(0.3);
    await H.evaluate(() => { for (const l of SAMMO.loot.slice()) survLootRemove(l); survLootAdd(-3.5, 0, 1.5, 'ammo'); });
    await tick(0.6); const seen = await C.evaluate(() => SAMMO.loot.length);
    await C.evaluate(() => PL.ent.pos.set(-3.5, 0, 1.5)); await tick(1.5);
    out.cartouchiere = { vueInvite: seen, hote: await H.evaluate(() => SAMMO.loot.length), invite: await C.evaluate(() => SAMMO.loot.length), reserveInvite: await res() };
    if (seen !== 1) fail('la cartouchière de l’hôte n’apparaît pas chez l’invité');
    if (out.cartouchiere.hote || out.cartouchiere.invite || !(out.cartouchiere.reserveInvite > 0)) fail('l’invité ne ramasse pas la cartouchière : ' + JSON.stringify(out.cartouchiere));
    // une tôle demandée par l'invité, cabossée par l'hôte
    await H.evaluate(() => { SURV_RES.metal = 2; survPub('r'); }); await tick(0.5);
    await C.evaluate((id) => survReq('plate', id), op); await tick(1.2);
    const pl1 = await H.evaluate((id) => SURV.open[id].plate.hp, op), pc1 = await C.evaluate((id) => SURV.open[id].plate.hp, op);
    await H.evaluate((id) => survOpenHit(SURV.open[id], 200, ZOMBIES[0]), op); await tick(1.2);
    out.tole = { hote: [pl1, await H.evaluate((id) => SURV.open[id].plate.hp, op)], invite: [pc1, await C.evaluate((id) => SURV.open[id].plate.hp, op)], visibleInvite: await C.evaluate((id) => !!(SURV.open[id].plate.mesh && SURV.open[id].plate.mesh.visible), op) };
    if (!(pl1 > 0) || pc1 !== pl1) fail('la tôle demandée par l’invité n’est pas posée chez les deux : ' + JSON.stringify(out.tole));
    if (out.tole.invite[1] !== out.tole.hote[1] || !(out.tole.hote[1] < pl1) || !out.tole.visibleInvite) fail('la tôle cabossée chez l’hôte ne suit pas chez l’invité : ' + JSON.stringify(out.tole));
    // un meuble porté par l'invité, posé contre la porte de la cuisine (de l'intérieur) : chez l'hôte aussi, il y ferme la porte
    // (le regard du joueur, PL.yaw, mène son corps à chaque image : on tourne les deux)
    {
      const kd = await H.evaluate(() => SURV.open.findIndex((o) => o.room === 'maison' && o.kind === 'porte' && o.out < 0));
      const bi = await H.evaluate(() => SURV.props.findIndex((q) => q.kind === 'bookcase'));
      await C.evaluate((bi) => { const q = SURV.props[bi]; PL.ent.pos.set(q.x + 0.8, q.y, q.z); PL.ent.yaw = PL.yaw = Math.PI / 2; }, bi); await tick(0.4);
      await C.evaluate((bi) => survPropTake(PL.ent, SURV.props[bi]), bi); await tick(1.2);
      const carriedH = await H.evaluate((bi) => { const q = SURV.props[bi]; return !!q.carried && q.carried.isRemote && q.c.x0 > 1e5; }, bi), carriedC = await C.evaluate((bi) => SACT.carry === SURV.props[bi], bi);
      await C.evaluate((kd) => { const a = survOpenAnchor(SURV.open[kd], 'in', new V3()); PL.ent.pos.set(a.x, 0, a.z + 1.4); PL.ent.yaw = PL.yaw = 0; }, kd); await tick(0.6);
      await C.evaluate(() => survPropDrop(PL.ent)); await tick(1.5);
      const st = async (P) => P.evaluate(([bi, kd]) => { const q = SURV.props[bi]; return { x: +q.x.toFixed(2), z: +q.z.toFixed(2), porte: SURV.open[kd].prop === q, porte2: survOpenShut(SURV.open[kd]), porteur: !!q.carried, collision: q.c.x0 < 1e5 }; }, [bi, kd]);
      out.meublePorte = { porteHote: carriedH, porteInvite: carriedC, hote: await st(H), invite: await st(C) };
      const h = out.meublePorte.hote, c = out.meublePorte.invite;
      if (!carriedH || !carriedC) fail('le meuble pris par l’invité n’est pas porté chez les deux : ' + JSON.stringify(out.meublePorte));
      if (!h.porte || h.porteur || !h.collision || Math.hypot(h.x - c.x, h.z - c.z) > 0.05 || !c.porte || c.porteur) fail('le meuble posé par l’invité ne ferme pas la porte chez les deux : ' + JSON.stringify(out.meublePorte));
    }
    // un meuble éclaté chez l'hôte
    await H.evaluate(() => { const p = SURV.props.find((q) => q.kind === 'couch'); survPropHit(p, 9999, ZOMBIES[0], null); });
    await tick(1.2);
    out.meuble = await C.evaluate(() => { const p = SURV.props.find((q) => q.kind === 'couch'); return { pv: p.hp, visible: !!(p.mesh && p.mesh.visible), collision: p.c.x0 < 1e5 }; });
    if (out.meuble.pv > 0 || out.meuble.visible || out.meuble.collision) fail('le meuble éclaté chez l’hôte reste chez l’invité : ' + JSON.stringify(out.meuble));
    // le largage
    await H.evaluate(() => { SV.drop = null; survAirdrop(); }); await tick(1);
    const dropC = await C.evaluate(() => ({ vu: !!SV.drop, maillage: !!(SV.dropMesh && SV.dropMesh.visible), id: SURV.caches.findIndex((c) => c.kind === 'drop'), x: SV.drop && SV.drop[0], z: SV.drop && SV.drop[1] }));
    await drainC(); await C.evaluate((d) => { PL.ent.pos.set(d.x + 0.8, groundHeight(d.x, d.z, 2, 0.3), d.z); }, dropC); await tick(0.3);
    await C.evaluate((i) => survReq('take', i), dropC.id); await tick(1.2);
    const full = await C.evaluate(() => PL.ent.arms.slots.filter(ammoUsable).every((w) => w.reserve === ammoMaxOf(w)));
    await drainC(); await C.evaluate((i) => survReq('take', i), dropC.id); await tick(1.2); const twice = (await res()) > 0;
    await H.evaluate((i) => survApply('take', i, PL.ent), dropC.id); await tick(1.2);
    out.largage = { vuInvite: dropC.vu, maillage: dropC.maillage, pleinInvite: full, deuxFois: twice, apres: { hote: await H.evaluate(() => !!SV.drop), invite: await C.evaluate(() => !!SV.drop) } };
    if (!dropC.vu || !dropC.maillage) fail('le largage n’apparaît pas chez l’invité');
    if (!full) fail('le largage ne donne pas le plein à l’invité'); if (twice) fail('l’invité prend le largage deux fois');
    if (out.largage.apres.hote || out.largage.apres.invite) fail('le largage pris par les deux reste en place : ' + JSON.stringify(out.largage.apres));
    // ---------- ANNONCES (6.4) : l'hôte en français, l'invité en anglais ----------
    {
      const an = (out.annonces = {});
      // le largage, plus haut : une fois chez l'hôte, en anglais chez l'invité (la direction traduite chez lui)
      const mh0 = await msgs(H), mc0 = await msgs(C), dirs = ['le nord', 'le sud', "l'est", "l'ouest"];
      const lgT = (D) => D.map((d) => _t('Ravitaillement largué vers {0}, des munitions pour tous', _t(d)));
      const lgH = await H.evaluate(lgT, dirs), lgC = await C.evaluate(lgT, dirs);
      an.largage = { hote: mh0.filter((m) => lgH.includes(m)), invite: mc0.filter((m) => lgC.includes(m) || lgH.includes(m)) };
      if (an.largage.hote.length !== 1) fail('largage : l’annonce ne s’affiche pas une fois chez l’hôte : ' + JSON.stringify(mh0));
      if (an.largage.invite.length !== 1 || !lgC.includes(an.largage.invite[0]) || lgH.includes(an.largage.invite[0])) fail('largage : l’invité n’a pas l’annonce en anglais : ' + JSON.stringify(mc0));
      // la vague 3 (sans ses morts : elle se tient aussitôt)
      await H.evaluate(() => { SV.wave = 2; survWaveStart(); SV.toSpawn = 0; SV.brutes = 0; SV.horde = null; SV.evT = 1e9; }); await tick(1.2);
      await H.evaluate(() => { SV.phase = 'prep'; SV.t = 1e9; });
      let mh = await msgs(H), mc = await msgs(C);
      an.vague3 = { hote: mh.filter((m) => /^(Vague|Wave)/.test(m)), invite: mc.filter((m) => /^(Vague|Wave)/.test(m)) };
      if (mh.filter((m) => m === 'Vague 3').length !== 1) fail('vague 3 : l’annonce ne s’affiche pas une fois chez l’hôte : ' + JSON.stringify(mh));
      if (mc.filter((m) => m === 'Wave 3').length !== 1 || mc.some((m) => m.startsWith('Vague'))) fail('vague 3 : l’invité ne l’a pas en anglais, une fois : ' + JSON.stringify(mc));
      // une horde par le maïs (les tirages de survEventTick : le délai suivant, la sorte d'évènement, le côté ; sans pic récent : deux pics gardent
      // 40 s d'écart, 09ib-survie-cartes.js)
      const hi = 2;
      await H.evaluate((hi) => { SVC.spikeAt = -1e9; SV.wave = 3; SV.evT = 0; const R = Math.random; let n = 0; Math.random = () => (n++ < 2 ? 0.3 : (hi + 0.5) / CURMAP.def.surv.hordes.length); try { survEventTick(0.01); } finally { Math.random = R; } SV.toSpawn = 0; SV.horde = null; SV.evT = 1e9; }, hi);
      await tick(1.2);
      const hT = (hi) => _t('Une horde arrive par {0}', CURMAP.def.surv.hordes[hi].n);
      const hdH = await H.evaluate(hT, hi), hdC = await C.evaluate(hT, hi);
      mh = await msgs(H); mc = await msgs(C);
      an.horde = { hote: mh, invite: mc, attendu: hdC };
      if (hdC !== 'A horde is coming from the cornfield' || hdH !== 'Une horde arrive par le maïs') fail('horde : textes attendus inattendus : ' + JSON.stringify([hdH, hdC]));
      if (mh.filter((m) => m === hdH).length !== 1) fail('horde : l’annonce ne s’affiche pas une fois chez l’hôte : ' + JSON.stringify(mh));
      if (mc.filter((m) => m === hdC).length !== 1) fail('horde : l’invité n’a pas le nom du côté dans sa langue : ' + JSON.stringify(mc));
      // des annonces forgées par l'hôte (ou un relais) : rien ne s'affiche chez l'invité ; une annonce de l'invité : rien chez l'hôte
      // (chez l'invité, ce qu'affichent ses annonces seules, survSayShow et survSayNote : ses autres messages, les munitions de secours par
      // exemple, n'en sont pas)
      await C.evaluate(() => {
        if (!window.__says) {
          window.__says = []; const sh = survSayShow, sn = survSayNote;
          window.survSayShow = function (t, ...a) { window.__says.push(String(t)); return sh.call(this, t, ...a); };
          window.survSayNote = function (...a) { const n0 = window.__msgs.length, r = sn.apply(this, a); window.__says.push(...window.__msgs.slice(n0)); return r; };
        }
        window.__says.length = 0;
      });
      const gid = await C.evaluate(() => NET.me);
      await H.evaluate((gid) => {
        for (const ev of [{ k: 'an', s: 'Texte forgé', a: [], kd: 'warn' }, { k: 'an', s: 'Une horde arrive par {0}', a: [{ h: 99 }], kd: 'warn' }, { k: 'an', s: 'Vague {0}', a: ['<b>forgé</b>'], kd: 'wave' },
          { k: 'an', s: 'Vague {0}', a: [5], kd: 'boum' }, { k: 'an', s: '{0}', a: [{ d: 'toString' }], kd: 'warn' }, { k: 'an', s: '{0}', a: [7], kd: 'warn' }, { k: 'an', s: 'Vague {0}', a: { h: 0 }, kd: 'wave' },
          { k: 'an', s: 'Une horde arrive par {0}', a: [{ t: 'Texte forgé' }], kd: 'warn' }, { k: 'sm', to: gid, m: '+{0} planches', a: ['x'] }, { k: 'sm', to: gid, m: '+{0} planches', a: [] }]) netEvent(ev, PL.ent);
      }, gid);
      await C.evaluate(() => netEvent({ k: 'an', s: 'Vague {0}', a: [77], kd: 'wave' }));
      await tick(1.2);
      mh = await msgs(H); mc = await msgs(C);
      const says = await C.evaluate(() => window.__says.splice(0));
      an.forgees = { hote: mh, invite: mc, annoncesInvite: says };
      if (says.length || mc.some((m) => /forgé|Wave|Vague|horde|planks|planches|toString|function|\{0\}|^\s*\d+\s*$/i.test(m))) fail('annonces forgées : l’invité affiche ' + JSON.stringify({ says, mc }));
      if (mh.some((m) => m.includes('77'))) fail('annonce de l’invité : l’hôte l’affiche ' + JSON.stringify(mh));
      // un message d'un seul joueur (hudMsgTo) : traduit chez lui
      await H.evaluate(() => hudMsgTo(entities.find((e) => e.isRemote), '+{0} planches', [2])); await tick(1.2);
      mh = await msgs(H); mc = await msgs(C);
      an.message = { hote: mh, invite: mc };
      if (!mc.includes('+2 planks') || mh.some((m) => /planches|planks/.test(m))) fail('hudMsgTo : ' + JSON.stringify(an.message));
      // un texte qui n'est pas une clé (un appel d'avant 6.4) : il arrive tel quel chez lui, comme avant
      await H.evaluate(() => hudMsgTo(entities.find((e) => e.isRemote), 'Texte d’avant 6.4')); await tick(1.2);
      mh = await msgs(H); mc = await msgs(C);
      an.messageAncien = { hote: mh, invite: mc };
      if (mc.filter((m) => m === 'Texte d’avant 6.4').length !== 1 || mh.some((m) => m.includes('avant 6.4'))) fail('hudMsgTo d’avant 6.4 : ' + JSON.stringify(an.messageAncien));
      // un invité qui arrive en cours de partie (NET.seen vidé, comme netStartOnlineNow) : rien d'ancien ne revient, la suivante s'affiche
      await settle(1200); await tick(1); await settle(300);
      await C.evaluate(() => { NET.seen.clear(); window.__msgs.length = 0; }); await tick(1.2);
      const old = await msgs(C);
      await H.evaluate(() => survSay('Le courant revient', [], 'clear')); await tick(1.2);
      mc = await msgs(C);
      an.arrivee = { anciennes: old, suivante: mc };
      if (old.some((m) => /Wave|horde|planks|Supplies|drop/i.test(m))) fail('arrivée en cours de partie : d’anciennes annonces reviennent ' + JSON.stringify(old));
      if (!mc.includes('The power is back')) fail('arrivée en cours de partie : l’annonce suivante ne s’affiche pas ' + JSON.stringify(mc));
    }
    // ---------- SPÉCIALITÉS : l'hôte en Nettoyeur (médecin), l'invité en Brèche (ingénieur) ----------
    {
      await H.evaluate(() => { Settings.loadout = 1; giveLoadout(); }); await C.evaluate(() => { Settings.loadout = 3; giveLoadout(); });
      await tick(4);
      const sp = (P) => P.evaluate(() => { const o = entities.find((e) => e.isRemote); return { moi: survRoleOf(PL.ent), autre: survRoleOf(o), equipe: survTeamHtml().replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() }; });
      const sh = await sp(H), sc = await sp(C);
      out.specialites = { hote: sh, invite: sc };
      if (sh.moi !== 'medic' || sh.autre !== 'engineer') fail('spécialités chez l’hôte : ' + JSON.stringify(sh));
      if (sc.moi !== 'engineer' || sc.autre !== 'medic') fail('spécialités chez l’invité : ' + JSON.stringify(sc));
      if (!sh.equipe.includes('Médecin') || !sh.equipe.includes('Ingénieur')) fail('liste de l’équipe de l’hôte sans les spécialités : ' + sh.equipe);
      if (!sc.equipe.includes('Medic') || !sc.equipe.includes('Engineer')) fail('liste de l’équipe de l’invité sans les spécialités : ' + sc.equipe);
      // l'invité à terre ; l'hôte, médecin, le relève en 1,8 s
      await C.evaluate(() => { SURV_DOWN.self = 0; PL.ent.health = 5; applyDamage(PL.ent, 50, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), PL.ent.pos.clone()); });
      await tick(1);
      await H.evaluate(() => { const g = entities.find((e) => e.isRemote); PL.ent.pos.set(g.pos.x + 0.6, g.pos.y, g.pos.z); const a = survReviveAction(PL.ent); window.__rv2 = a ? a.dur : 0; if (a) a.run(); });
      await tick(1);
      out.specialites.releve = { duree: await H.evaluate(() => window.__rv2), invite: await C.evaluate(() => !PL.ent.downed && PL.ent.alive) };
      if (out.specialites.releve.duree !== 1.8) fail('le médecin ne relève pas en 1,8 s : ' + JSON.stringify(out.specialites.releve));
      if (!out.specialites.releve.invite) fail('l’invité n’est pas relevé par le médecin');
    }
    // ---------- FLASH (6.4) : la grenade aveuglante de l'invité éblouit les morts, que l'hôte seul mène ----------
    {
      // (chez l'hôte : trois marcheurs à 5-6 m du point d'éclat, face à lui ; chaque éblouissement compté)
      const F = await H.evaluate(() => {
        for (const z of ZOMBIES) zombieStow(z); SV.phase = 'prep'; SV.t = 1e9; SV.toSpawn = 0; SV.horde = null; SV.evT = 1e9;
        PL.ent.pos.set(-3, 0, 0); PL.ent.vel.set(0, 0, 0);
        window.__zf = []; const zf = zombieFlash; window.zombieFlash = function (e, k) { window.__zf.push(Math.round(k * 100) / 100); return zf.call(this, e, k); };
        window.__fz = [-1.2, 0, 1.2].map((s, i) => zombieSpawn('shambler', s, 23 + i * 0.5, 0)).filter(Boolean);
        return { x: 0, y: groundHeight(0, 18, 2, 0.3), z: 18 };
      });
      await tick(0.5);
      // (chez l'invité, son chemin de jeu : la grenade chez lui, l'évènement 'nade' à l'hôte, qui la fait éclater chez lui aussi)
      await C.evaluate((f) => { PL.ent.pos.set(0, groundHeight(0, 6, 2, 0.3), 6); PL.ent.vel.set(0, 0, 0); const p = new V3(f.x, f.y + 0.3, f.z); spawnNade(PL.ent, p, new V3(), 0.5, 'flash'); netEvent({ k: 'nade', px: p.x, py: p.y, pz: p.z, vx: 0, vy: 0, vz: 0, fu: 0.5, ty: 'flash' }); }, F);
      for (let i = 0; i < 30 && !(await H.evaluate(() => window.__zf.length >= window.__fz.length)); i++) await tick(0.1);
      out.flash = await H.evaluate(() => ({ morts: window.__fz.length, forces: window.__zf, eblouis: window.__fz.map((q) => Math.round(q.zBlind * 100) / 100) }));
      if (out.flash.morts !== 3 || out.flash.forces.length < 3 || out.flash.eblouis.some((b) => !(b > 0))) fail('flash de l’invité : les morts de l’hôte ne sont pas éblouis : ' + JSON.stringify(out.flash));
      await H.evaluate(() => { for (const z of ZOMBIES) zombieStow(z); });
    }
    // ---------- RETOUR AU COMBAT (6.4.0, src/09ib-survie-retour.js) ----------
    // - DERNIER CARRÉ DE L'INVITÉ : l'hôte à terre pendant une vague, l'invité, dernier debout, tient le dernier carré (s.ls) : l'hôte le voit,
    //   chez l'invité le bandeau en anglais, la couleur (uDesat 0,35), ses points doublés, ses actions en 0,6 fois le temps (relever l'hôte :
    //   1,8 s pour 3), le coup d'un mort de l'hôte arrive réduit ('zb' x0,7) ; l'hôte relevé par lui : fini chez les deux ;
    // - RETOUR : l'invité meurt pendant la vague (son écran dit qu'il revient à la fin de la vague) ; la vague tenue, il est debout dès la
    //   préparation, chez lui et chez l'hôte ;
    // - VOTE : l'invité vote à la cloche (son action entière, 'sq'), l'hôte le compte sans rien changer, l'invité voit son vote et le compte ;
    //   l'hôte vote : la vague arrive dans 5 s chez les deux, chacun reçoit les mêmes points, aucun leurre ;
    // - FUITE : la vague 10 tenue mène tout droit à la fuite ; l'invité mort pendant la vague revient, et se ravitaille comme l'hôte.
    {
      const R8 = (out.retour = {});
      const bannerOf = () => { const b = document.querySelector('#survHud .sv-ret'); return b && b.classList.contains('on') ? b.firstChild.textContent + ' | ' + b.lastChild.textContent : ''; };
      const K0 = await C.evaluate(() => survToolK(PL.ent));
      await H.evaluate(() => { for (const z of ZOMBIES) zombieStow(z); PL.ent.pos.set(-3, 0, 0); PL.ent.vel.set(0, 0, 0); PL.ent.health = 100; SV.phase = 'wave'; SV.wave = 4; SV.comp = survWaveComp(4); SV.toSpawn = 1; SV.spawnT = 1e9; SV.evT = 1e9; SV.horde = null; survPub(); });
      await C.evaluate(() => { PL.ent.pos.set(2.5, 0, 1); PL.ent.vel.set(0, 0, 0); PL.ent.health = 100; });
      await tick(2.5); await msgs(H); await msgs(C);
      // l'hôte à terre (un souffle du décor)
      await H.evaluate(() => { SURV_DOWN.self = 0; PL.ent.health = 5; applyDamage(PL.ent, 60, DMG_WORLD, NET_WSPECIAL.boom, false, new V3(0, 0.25, 1), PL.ent.pos.clone()); });
      await tick(1.5);
      R8.hote = await H.evaluate(() => ({ aTerre: SURV_DOWN.me, carre: SVCARRE.who ? SVCARRE.who.name : null, invite: entities.find((e) => e.isRemote).name }));
      R8.invite = await C.evaluate((bannerOf) => {
        // (une image de la partie, puis la couleur : celle que la partie pose, avant la boucle d'images du navigateur)
        matchTick(1 / 30, true);
        const u = FinalShader.uniforms.uDesat.value, b = new Function('return (' + bannerOf + ')()')(), p0 = SVSTAT.points;
        survPoints(100, 'banc');
        return { moi: SVCARRE.who === PL.ent, t: Math.round(SVCARRE.t), couleur: Math.round(u * 100) / 100, bandeau: b, points: SVSTAT.points - p0, outils: survToolK(PL.ent) };
      }, bannerOf.toString());
      R8.invite.outils = Math.round((R8.invite.outils / K0) * 100) / 100;
      R8.messages = { hote: await msgs(H), invite: await msgs(C) };
      if (!R8.hote.aTerre || R8.hote.carre !== R8.hote.invite) fail('l’hôte à terre : l’invité ne tient pas le dernier carré chez l’hôte : ' + JSON.stringify(R8.hote));
      if (!R8.invite.moi || !(R8.invite.t > 38 && R8.invite.t <= 45)) fail('l’invité ne sait pas qu’il tient le dernier carré : ' + JSON.stringify(R8.invite));
      if (!/^Last stand \d+ s \| Less damage, faster actions, points x2$/.test(R8.invite.bandeau)) fail('bandeau du dernier carré chez l’invité : ' + JSON.stringify(R8.invite.bandeau));
      if (Math.abs(R8.invite.couleur - 0.35) > 0.005) fail('la couleur ne s’en va pas chez l’invité en dernier carré : ' + R8.invite.couleur);
      if (R8.invite.points !== 200) fail('points de l’invité en dernier carré : ' + R8.invite.points + ' au lieu de 200');
      if (Math.abs(R8.invite.outils - 0.6) > 0.001) fail('actions de l’invité en dernier carré : x' + R8.invite.outils + ' au lieu de x0,6');
      if (!R8.messages.invite.includes('Last stand') || !R8.messages.hote.includes(R8.hote.invite + ' tient le dernier carré')) fail('messages du dernier carré : ' + JSON.stringify(R8.messages));
      // le coup d'un mort de l'hôte sur l'invité : réduit chez l'hôte, appliqué tel quel chez l'invité
      await C.evaluate(() => { PL.ent.health = 100; }); await tick(0.3);
      const zb = await H.evaluate(() => {
        const g = entities.find((e) => e.isRemote), z = zombieSpawn('shambler', g.pos.x + 1, g.pos.z + 1, 0); if (!z) return null;
        z.zAtkK = 'rake'; const r = { attendu: Math.round(z.zDmg * 0.7), plein: Math.round(z.zDmg) }; zombieHit(z, g); zombieStow(z); return r;
      });
      await tick(0.6);
      R8.morsure = Object.assign({}, zb, { pris: await C.evaluate(() => Math.round(100 - PL.ent.health)) });
      if (!zb || R8.morsure.pris !== zb.attendu || !(zb.attendu < zb.plein)) fail('le coup d’un mort sur l’invité en dernier carré : ' + JSON.stringify(R8.morsure));
      // l'invité relève l'hôte : 1,8 s (3 s, ingénieur, x0,6), 200 points ; deux debout, le dernier carré finit chez les deux
      R8.releve = await C.evaluate(() => { const h = entities.find((e) => e.isRemote); PL.ent.pos.set(h.pos.x + 0.6, h.pos.y, h.pos.z); const a = survReviveAction(PL.ent), p0 = SVSTAT.points; if (a) a.run(); return { duree: a ? Math.round(a.dur * 100) / 100 : 0, points: SVSTAT.points - p0 }; });
      await tick(1.5);
      R8.releve.apres = { hote: await H.evaluate(() => ({ debout: PL.ent.alive && !SURV_DOWN.me, carre: !!SVCARRE.who })), invite: await C.evaluate(() => !!SVCARRE.who), messages: await msgs(C) };
      if (R8.releve.duree !== 1.8 || R8.releve.points !== 200) fail('l’invité en dernier carré relève l’hôte : ' + JSON.stringify(R8.releve) + ' au lieu de 1,8 s et 200 points');
      if (!R8.releve.apres.hote.debout || R8.releve.apres.hote.carre || R8.releve.apres.invite || !R8.releve.apres.messages.includes('Last stand over')) fail('l’hôte relevé : le dernier carré ne finit pas chez les deux : ' + JSON.stringify(R8.releve.apres));
      // l'invité meurt pendant la vague ; la vague tenue, il revient dès la préparation
      await C.evaluate(() => { SURV_DOWN.self = 0; PL.ent.health = 5; applyDamage(PL.ent, 50, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), PL.ent.pos.clone()); });
      await tick(0.5);
      await C.evaluate(() => { SURV_DOWN.t = 0.05; });
      await tick(3.5);
      R8.mort = { invite: await C.evaluate(() => ({ vivant: PL.ent.alive, phase: SV.phase, ecran: $('deathBy').textContent })), vuParHote: await H.evaluate(() => entities.find((e) => e.isRemote).alive) };
      if (R8.mort.invite.vivant || R8.mort.vuParHote || R8.mort.invite.phase !== 'wave') fail('l’invité ne meurt pas pendant la vague : ' + JSON.stringify(R8.mort));
      if (!R8.mort.invite.ecran.includes('You return when the wave is held')) fail('l’écran de l’invité mort ne dit pas qu’il revient à la fin de la vague : ' + R8.mort.invite.ecran);
      await msgs(C);
      await H.evaluate(() => { SV.toSpawn = 0; });
      await tick(1.5);
      R8.retour = { invite: await C.evaluate(() => ({ vivant: PL.ent.alive, phase: SV.phase, vague: SV.wave })), vuParHote: await H.evaluate(() => ({ vivant: entities.find((e) => e.isRemote).alive, phase: SV.phase, vague: SV.wave })), messages: await msgs(C) };
      if (!R8.retour.invite.vivant || R8.retour.invite.phase !== 'prep' || R8.retour.invite.vague !== 4 || !R8.retour.messages.includes('Back among the living')) fail('l’invité mort à la vague 4 n’est pas debout à la préparation : ' + JSON.stringify(R8.retour));
      if (!R8.retour.vuParHote.vivant || R8.retour.vuParHote.phase !== 'prep') fail('l’hôte ne voit pas l’invité revenu : ' + JSON.stringify(R8.retour.vuParHote));
      // le vote : l'invité à la cloche, son action entière
      const S = await H.evaluate(() => { const s = LURE.sites[0]; return { k: s.k, x: s.x, y: s.y, z: s.z }; });
      await C.evaluate((s) => { PL.ent.pos.set(s.x - 0.6, s.y, s.z - 0.5); PL.ent.vel.set(0, 0, 0); PL.ent.yaw = PL.yaw = Math.atan2(-(s.x - PL.ent.pos.x), -(s.z - PL.ent.pos.z)); }, S);
      await tick(0.3);
      R8.vote = { action: await C.evaluate(() => { const a = survActionAt(PL.ent); return a ? a.k + ' / ' + a.label : null; }) };
      R8.vote.lance = await C.evaluate(() => survUse() && !!SACT.cur && SACT.cur.k === 'vote');
      await tick(1.5);
      R8.vote.hote = await H.evaluate(() => ({ votants: SVVOTE.set.size, invite: SVVOTE.set.has(entities.find((e) => e.isRemote)), t: Math.round(SV.t * 10) / 10 }));
      R8.vote.invite = await C.evaluate((bannerOf) => { const a = survActionAt(PL.ent); return { sien: SVVOTE.mine, compte: SVVOTE.n + '/' + SVVOTE.need, action: a ? a.k + ' / ' + a.label : null, bandeau: new Function('return (' + bannerOf + ')()')() }; }, bannerOf.toString());
      if (!R8.vote.action || !R8.vote.action.startsWith('vote / Vote to start the wave (0 of 2)') || !R8.vote.lance) fail('l’invité à la cloche n’a pas l’action de vote : ' + JSON.stringify(R8.vote));
      if (R8.vote.hote.votants !== 1 || !R8.vote.hote.invite || !(R8.vote.hote.t > 5)) fail('le vote de l’invité n’est pas compté chez l’hôte, ou change la préparation : ' + JSON.stringify(R8.vote.hote));
      if (!R8.vote.invite.sien || R8.vote.invite.compte !== '1/2' || R8.vote.invite.action !== 'voteWait / You voted, 1 of 2' || !R8.vote.invite.bandeau.startsWith('Votes to start the wave, 1 of 2')) fail('l’invité ne voit pas son vote : ' + JSON.stringify(R8.vote.invite));
      // l'hôte vote : la vague dans 5 s, les mêmes points chez les deux
      const cp0 = await C.evaluate(() => SVSTAT.points); await msgs(C);
      R8.vote.fin = await H.evaluate((s) => { PL.ent.pos.set(s.x + 0.5, s.y, s.z + 0.3); PL.ent.vel.set(0, 0, 0); const p0 = SVSTAT.points, t0 = SV.t, ok = survVoteUse(PL.ent, 0); return { ok, avant: t0, t: SV.t, points: SVSTAT.points - p0, leurres: LURE.list.length }; }, S);
      await tick(1.2);
      R8.vote.fin.invite = await C.evaluate((cp0) => ({ t: SV.t, points: SVSTAT.points - cp0, leurres: LURE.list.length }), cp0);
      R8.vote.fin.messages = await msgs(C);
      const vf = R8.vote.fin;
      if (!vf.ok || vf.t !== 5 || !(vf.points > 0) || vf.points !== 10 * (Math.ceil(vf.avant) - 5)) fail('le vote de l’hôte n’appelle pas la vague : ' + JSON.stringify(vf));
      if (vf.invite.points !== vf.points || !(vf.invite.t <= 5)) fail('l’invité ne reçoit pas ses points ou la vague appelée : ' + JSON.stringify(vf.invite) + ' (hôte : ' + vf.points + ')');
      if (vf.leurres || vf.invite.leurres) fail('le vote lance un leurre');
      if (!vf.messages.includes('Wave called, it starts in 5 s')) fail('l’invité n’a pas l’annonce de la vague appelée : ' + JSON.stringify(vf.messages));
      // la dernière vague tenue mène tout droit à la fuite (courant et pick-up réparés) : l'invité mort pendant la vague 10 revient, et se
      // ravitaille comme l'hôte (le chien robot de la vague 10)
      await H.evaluate(() => { for (const z of ZOMBIES) zombieStow(z); Object.assign(SV, { phase: 'wave', wave: 10, limit: 10, power: true, truck: true, toSpawn: 1, spawnT: 1e9, evT: 1e9, horde: null }); SV.comp = survWaveComp(10); PL.ks.dog = false; survPub(); });
      await tick(1);
      await C.evaluate(() => { PL.ks.dog = false; SURV_DOWN.self = 0; PL.ent.health = 5; applyDamage(PL.ent, 50, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), PL.ent.pos.clone()); });
      await tick(0.5);
      await C.evaluate(() => { SURV_DOWN.t = 0.05; });
      await tick(1);
      R8.fuite = { avant: await C.evaluate(() => ({ vivant: PL.ent.alive, phase: SV.phase })) };
      await msgs(C);
      await H.evaluate(() => { SV.toSpawn = 0; });
      await tick(1.5);
      R8.fuite.apres = await C.evaluate(() => ({ vivant: PL.ent.alive, phase: SV.phase, chien: !!PL.ks.dog }));
      R8.fuite.hote = await H.evaluate(() => ({ phase: SV.phase, chien: !!PL.ks.dog, invite: entities.find((e) => e.isRemote).alive }));
      R8.fuite.messages = await msgs(C);
      if (R8.fuite.avant.vivant || R8.fuite.avant.phase !== 'wave') fail('l’invité ne meurt pas pendant la vague 10 : ' + JSON.stringify(R8.fuite.avant));
      else if (R8.fuite.hote.phase !== 'extract' || !R8.fuite.hote.chien || R8.fuite.apres.phase !== 'extract') fail('la vague 10 tenue ne mène pas à la fuite : ' + JSON.stringify(R8.fuite));
      else if (!R8.fuite.apres.vivant || !R8.fuite.hote.invite || !R8.fuite.messages.includes('Back among the living')) fail('l’invité mort à la vague 10 ne revient pas à la fuite : ' + JSON.stringify(R8.fuite));
      else if (!R8.fuite.apres.chien) fail('l’invité ne se ravitaille pas quand la fuite commence (pas de chien robot de la vague 10) : ' + JSON.stringify(R8.fuite));
      await H.evaluate(() => { for (const z of ZOMBIES) zombieStow(z); SV.phase = 'prep'; SV.t = 1e9; SV.toSpawn = 0; survPub(); });
      await tick(0.5);
    }
  } catch (e) { fail('exception : ' + String(e && e.stack || e).slice(0, 400)); }
  console.log(JSON.stringify(out, null, 1));
  for (const [n, L] of [['hôte', A.logs], ['invité', B.logs]]) { const errs = L.filter((l) => l.includes('pageerror') || l.includes('mock')); if (errs.length) { console.log(n + ' :\n' + errs.slice(0, 8).join('\n')); fails.push('erreurs dans la page de l’' + n); } }
  await A.browser.close(); await B.browser.close();
  if (fails.length) { console.log('ÉCHECS :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('survie en ligne : rien à signaler');
})();
