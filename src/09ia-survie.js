/* ==========================================================================
   SURVIE EN COOPÉRATION (Breachline, novembre 2026) : MODES.zombie. De 1 à 4 survivants (des compagnons bots en solo, au choix) tiennent une
   ferme la nuit contre des vagues de morts (07g-zombies.js), en la barricadant (08m-barricades.js).
   Déroulement : une préparation (35 s, puis 25 s entre deux vagues) pour fouiller la ferme, prendre des planches et clouer ; puis une vague,
   qui finit quand son dernier mort tombe. Chaque vague est plus nombreuse et plus mêlée (rampants dès la 2, coureurs dès la 3, hurleurs dès
   la 4, une brute toutes les deux vagues dès la 5) ; le nombre suit celui des survivants et la difficulté. Entre deux vagues : de quoi
   recharger (08n-ravitaillement.js : munitions, caisses, cartouchières, largages, secours), deux planches, et aux vagues 5, 15 et 25 une
   tourelle, aux vagues 10 et 20 le chien robot (les seuls équipements avancés : rares, ils ne règlent pas une horde à eux seuls).
   Objectifs : rétablir le courant (le groupe électrogène de la grange : la cour et la grange s'éclairent), réparer le pick-up (il faut la
   caisse à outils de l'appentis). Partie à objectif (limite de vagues) : une fois la dernière vague tenue, courant et pick-up réparés, on fuit
   en tenant 5 s près du pick-up. Sans fin (limite 0) : on tient tant qu'on peut.
   Évènements, toujours annoncés : une horde qui sort du bois d'un côté (avec son cri, du bon côté), le groupe électrogène qui cale (noir
   complet, on le relance), un ravitaillement largué au loin (en plus de celui, garanti, d'une vague sur deux à partir de la 4).
   Une carte de survie règle le reste (surv dans sa définition) : ses textes (préparation, fuite), son véhicule, ses entrées nommées où
   arrivent les hordes, ses murs qui cèdent, ses zones de largage, le poids de ses vagues, et le siège (siege : les morts qui ne sentent
   personne marchent sur les entrées du bâtiment des vivants, chacun la sienne, et les forcent). La galerie (6.3) y ajoute le poste de
   sécurité (rideaux coupe-feu d'une aile, avec le courant) et la cage de la réserve (avec les outils).
   À terre plutôt que mort : un survivant à bout de vie tombe, rampe, tire encore ; un équipier le relève (3 s) ; une fois par partie, il se
   relève seul (adrénaline) ; au bout de 30 s, il meurt, regarde les autres, et revient à la vague suivante. Plus personne debout : fin.
   Points : par mort abattu (selon sa sorte, plus en pleine tête), par planche clouée, réparation, équipier relevé, objectif ; ils paient les
   munitions à la caisse de la cuisine. Statistiques de fin : vagues tenues, morts, têtes, relevés, planches, réparations, objectifs.
   Réseau (le cadre existant : l'hôte décide) : l'hôte simule les morts, la vague, les réserves, les planches et les meubles, et publie le tout
   dans son paquet d'état (sv : 10 fois par seconde les morts, une fois par seconde le reste, tout de suite après un changement) ; un invité
   annonce ses touches sur les morts ('zh'), ses demandes (clouer, réparer, prendre, pousser : 'sq'), qu'il est à terre ('dn') ou qu'il relève
   quelqu'un ('rv'). L'hôte parti, celui qui le remplace reprend les morts où ils sont (rien n'est simulé deux fois). Arrivée en cours de
   partie : le paquet d'état contient tout.
   ========================================================================== */
MODES.zombie = {
  name: _t('Survie'), btn: _t('Survie'), sub: _t('Survie en coopération'), teams: _t('De 1 à 4 survivants contre les morts'), lim: _t('Vagues à tenir'), unit: _t('vagues'),
  limits: [10, 15, 25, 0], key: 'limitZombie', respawn: 1e9, botRespawn: 1e9, prot: 0, ban: ['grapple'], noKs: true,
  hint: _t('Barricadez les lieux et tenez les vagues. La touche d\u0027action cloue une planche, répare, pousse un meuble, ferme un rideau ou relève un équipier.'),
};
MODE_IDS.push('zombie');
/* Mode et carte compatibles : la survie sur une carte qui l'accueille, les autres modes ailleurs (une carte de survie n'a pas de bases) */
function modeMapOk(id, map) {
  const D = MAP_DEFS[map]; if (!D) return id === 'tdm';
  if (id === 'zombie') return !!D.zombie;
  if (D.only && !D.only.includes(id)) return false;
  return id !== 'dom' || !!D.dom;
}
const SVDIFF = [{ hp: 0.8, dmg: 0.65, spd: 0.92, n: 0.8 }, { hp: 1, dmg: 0.9, spd: 1, n: 1 }, { hp: 1.15, dmg: 1.15, spd: 1.06, n: 1.2 }];
const SV = { on: false, phase: 'prep', wave: 0, t: 0, toSpawn: 0, spawnT: 0, limit: 10, diff: 1, players: 1, evT: 60, power: false, truck: false, ext: 0, result: '', horde: null, blackT: 0, hudT: 0, pubT: 0, dirty: true, kills: 0, mates: 0, drop: null, dropId: 0, airDone: false, lamps: [], stuckN: 0, unstuck: 0, vaults: 0, shoves: 0 };
const SURV_DOWN = { me: false, t: 0, self: 1, revT: 0, lastBy: null };
const SVSTAT = { kills: 0, heads: 0, revives: 0, boards: 0, repairs: 0, plates: 0, objs: 0, points: 0, score: 0, downs: 0, bestWave: 0 };
const survOn = () => MATCH.mode === 'zombie' && SV.on;
/* Réglages de survie de la carte chargée (surv de sa définition ; la ferme n'en a presque pas : ses textes sont ceux par défaut) */
const survDef = () => (CURMAP.def && CURMAP.def.surv) || {};
const survLocal = () => !MATCH.online || NET.role === 'host';
/* Spécialités (09ib-survie-equipe.js) : la sienne d'après la classe équipée, celle d'un autre joueur telle qu'il l'a dite à l'hôte (publiée par lui) */
function survRoleOf(e) {
  if (e === PL.ent) return survRoleOfClass(PL.classIdx);
  return (e && e.svRole) || '';
}

/* ---------- Début et fin ---------- */
function survStart() {
  Object.assign(SV, { on: true, phase: 'prep', wave: 0, t: 35, toSpawn: 0, spawnT: 0, limit: MATCH.limit || 0, diff: clamp(Settings.difficulty | 0, 0, 2), evT: rand(70, 110), power: false, truck: false, ext: 0, result: '', horde: null, blackT: 0, hudT: 0, pubT: 0, dirty: true, kills: 0, drop: null, dropId: 0, airDone: false, stuckN: 0, unstuck: 0, vaults: 0, shoves: 0, comp: null, brutes: 0, endT: 0, most: 0 });
  if (MATCH.online) SV.diff = clamp((NET.cfg.diff === undefined ? Settings.difficulty : NET.cfg.diff) | 0, 0, 2);
  Object.assign(SURV_DOWN, { me: false, t: 0, self: 1, revT: 0, lastBy: null });
  for (const k in SVSTAT) SVSTAT[k] = 0;
  // le score, les chaînes et le record de la partie (09ib-survie-score.js)
  survScoreStart();
  // le retour des morts, l'appel de la vague, le dernier carré (09ib-survie-retour.js)
  survRetourReset();
  // les cartes de la nuit (09ib-survie-cartes.js)
  survCardReset();
  zombiePoolReady(); for (const z of ZOMBIES) zombieStow(z);
  survBarrReset(); survAmmoReset(); SVK.soft = survDef().softK || 1;
  // (6.4.0) l'élite toutes les cinq vagues, sa clé, sa cache (09ib-survie-elite.js)
  eliteReset();
  // les boutiques : caisses d'Halcyon pleines, offres de la radio de Holloway (09ib-survie-boutiques.js)
  shopReset();
  MATCH.timeLeft = 1e9;
  SV.lampBase = null; survLights(false); survHudMake();
  hudMsg(survDef().prep || _t('Préparez la ferme avant la nuit'), 'xp', 4);
}
function survEnd() { survCardReset(); SV.on = false; SACT.cur = null; SACT.carry = null; survHudRemove(); zombiePoolClear(); FinalShader.uniforms.uDesat.value = 0; if (SV.lampBase !== null && SV.lampBase !== undefined) WMU.uVolL.value.x = SV.lampBase; SV.lampBase = null; if (MAT.lamp) MAT.lamp.color.setRGB(3.2, 2.4, 1.4); if (MAT.lampCool) MAT.lampCool.color.setRGB(2.5, 2.8, 3.1); }
/* Soldats en jeu : aucun ennemi ; en solo, les compagnons choisis (alliés), en ligne aucun */
function survRoster() {
  const mates = MATCH.online ? 0 : clamp(Settings.survMates | 0, 0, 3); let n = 0;
  for (const e of entities) {
    if (e.isPlayer || e.isZombie || e.isRemote) continue;
    const on = e.team === PL.ent.team && n < mates; if (on) n++;
    e.off = !on; if (!on) { e.alive = false; e.respawnT = Infinity; e.target = null; e.model.rag = null; e.model.root.visible = false; }
  }
  SV.mates = n;
}
const survHumans = () => entities.filter((e) => (e.isPlayer || e.isRemote) && !e.off);
/* Vivants debout (à terre ne compte pas) */
const survStanding = () => survHumans().filter((e) => e.alive && !e.downed);

/* ---------- Boucle ---------- */
function survTick(dt) {
  if (!SV.on) return;
  // un seul camp : tous les survivants (les équipes du salon ne comptent pas en survie)
  if (PL.ent.team !== 0) { PL.ent.team = 0; soldierLookAll(); }
  for (const e of NET.remotes.values()) if (e.team !== 0) { e.team = 0; soldierLookAll(); }
  // la tourelle et le chien des paliers : toujours parmi les séries de la classe (sinon on ne pourrait pas les appeler)
  if (!PL.ksSel.includes('sentry') || !PL.ksSel.includes('dog')) { PL.ksSel = ksFill(['sentry', 'dog'].concat(PL.ksSel)); updateStreakHud(); }
  // (chacun sous garde, 09la-parcours.js : une erreur dans le maïs ou les boutiques n'arrête pas les vagues)
  safe('actions', survActTick, dt); safe('a terre', survDownTick, dt); safe('ambiance', zombieAmbience, dt); safe('lampes', survLightsTick, dt); safe('munitions', survAmmoTick, dt);
  // le maïs de Holloway : bruit de la course, froissement des morts (09ib-survie-mais.js)
  safe('mais', survMaisTick, dt);
  // la nuit s'entend : pas des morts, menace dans le dos, bourdon, grillons (09ib-survie-son.js)
  safe('son', survSonTick, dt);
  // les cartes de la nuit : la carte, son brouillard, ses dormeurs (09ib-survie-cartes.js)
  safe('cartes', survCardTick, dt);
  // (6.4.0) l'élite : elle sort avant que la vague ne soit tenue, son feu, sa barre, sa clé (09ib-survie-elite.js)
  safe('elite', eliteTick, dt);
  // les boutiques : livraisons, alarmes, effets achetés (09ib-survie-boutiques.js)
  safe('boutiques', shopTick, dt);
  if (survLocal()) {
    for (const z of ZOMBIES) if (z.zNet) z.zNet = null; // (hôte remplacé : on reprend les morts où ils sont)
    survCrowdTick(); safe('vagues', survDirector, dt);
  }
  if ((SV.hudT -= dt) <= 0) { SV.hudT = 0.12; safe('HUD de survie', survHud); }
  FinalShader.uniforms.uDesat.value = Settings.survNoir ? 0.92 : 0;
  // l'appel de la vague et le dernier carré : décidés chez l'hôte, leurs effets ici (09ib-survie-retour.js)
  safe('retour', survRetourTick, dt);
}
/* Combien de morts visent chaque obstacle (les chemins évitent l'ouverture où d'autres se pressent déjà) */
function survCrowdTick() {
  for (const op of SURV.open) op.crowd = 0;
  for (const p of SURV.props) p.crowd = 0;
  for (const z of ZOMBIES) if (z.alive && z.zOb) { if (z.zOb.op) z.zOb.op.crowd++; else if (z.zOb.p) z.zOb.p.crowd++; }
}
function survDirector(dt) {
  SV.players = Math.max(1, survHumans().length);
  if (SV.phase === 'over') return;
  if (SV.phase === 'prep') {
    SV.t -= dt;
    if (SV.t <= 0) survWaveStart();
  } else if (SV.phase === 'wave') {
    survSpawnTick(dt); survEventTick(dt); survStragglers(dt);
    if (SV.toSpawn <= 0 && !zombiesUp().length && !SV.horde) survWaveClear();
  } else if (SV.phase === 'extract') {
    survSpawnTick(dt);
    const T = SURV.objs.find((o) => o.kind === 'truck'), near = T ? survStanding().filter((e) => hyp(e.pos.x - T.x, e.pos.z - T.z) < 4.5) : [];
    SV.ext = near.length && near.length >= Math.min(2, survStanding().length) ? SV.ext + dt : Math.max(0, SV.ext - dt * 0.5);
    if (SV.ext >= 5) survOver('win');
  }
  // fin : plus personne debout, et personne à terre qui se relèvera seul (l'adrénaline en attente) ou qu'un compagnon debout peut relever
  const H = survHumans(), up = H.some((e) => e.alive && !e.downed), pend = H.some((e) => e.alive && e.downed && (e === PL.ent ? SURV_DOWN.revT > 0 || compagnonsDebout() > 0 : !!e.dnRev));
  if (SV.phase !== 'over' && SV.wave > 0 && H.length && !up && !pend) survOver('loss');
}
/* Les derniers morts d'une vague (tous sortis, il en reste au plus 15 %, depuis 15 s) : ils savent où sont les vivants et viennent les chercher.
   Sans quoi un mort qui forçait une issue de secours à l'autre bout de la galerie, loin de tout bruit, faisait durer la vague des minutes */
function survStragglers(dt) {
  // (6.4.0 : les dormeurs des cartes de la nuit ne comptent pas, ils se réveillent quand le dernier éveillé tombe : 09ib-survie-cartes.js)
  const up = ZOMBIES.filter((z) => z.alive && !z.zSleep), C = survComp(), few = C && SV.toSpawn <= 0 && up.length && up.length <= Math.max(2, Math.ceil((C.n + C.brutes) * 0.15));
  SV.fewT = few ? (SV.fewT || 0) + dt : 0;
  if (SV.fewT < 15) return;
  const H = survStanding(); if (!H.length) return;
  // (un mort ébloui, zBlind, n'en reçoit pas : il perdait aussitôt cette proie hors de l'odeur, et la recevait de nouveau à chaque image, un chemin cherché chaque fois)
  for (const z of up) if (!z.zTgt && !z.zNet && !(z.zBlind > 0)) { let h = H[0], bd = 1e9; for (const p of H) { const d = p.pos.distanceTo(z.pos); if (d < bd) { bd = d; h = p; } } z.zTgt = h; z.zLostT = MATCH.time + 30; z.zs = z.zs === 'wander' ? 'hunt' : z.zs; z.zRepT = 0; }
}
/* La composition de la vague en cours (6.4.0). Un invité devenu hôte en pleine vague ne l'a pas reçue (le paquet ne dit que le reste à sortir) :
   celle d'une vague de ce numéro, pour les vivants d'à présent (SV.players, que seul survDirector refait, après le largage garanti qui s'en
   sert : survAmmoTick), ou la meute de la Battue (des coureurs, autant que la limite des morts debout en laisse sortir d'un coup, sans brute,
   comme survCardPackStart). Sans elle, survSpawnTick levait une erreur à chaque sortie de morts : le reste de la vague ne sortait plus, et
   elle ne finissait plus pour personne ; et, la vague toute sortie quand l'hôte part, les derniers morts ne venaient plus chercher les
   vivants (survStragglers) */
function survComp() {
  if (SV.comp) return SV.comp;
  SV.players = Math.max(1, survHumans().length);
  const C = survWaveComp(SV.phase === 'extract' ? SV.wave + 2 : Math.max(1, SV.wave));
  if (SV.phase === 'wave' && SVC.on && SVC.id === 'battue') return (SV.comp = { n: Math.max(1, Math.min(C.n, ZOMBIE.max, 12 + SV.players * 3 + Math.floor(SV.wave / 2))), mix: { shambler: 0, crawler: 0, runner: 1, screamer: 0 }, brutes: 0 });
  return (SV.comp = C);
}
/* Composition d'une vague : nombre, parts de chaque sorte */
function survWaveComp(w) {
  const D = SVDIFF[SV.diff], n = Math.round((5 + w * 3.2 + w * w * 0.16) * (0.55 + 0.45 * SV.players) * D.n * (survDef().waveK || 1));
  const mix = { shambler: 1, crawler: w >= 2 ? 0.18 : 0, runner: w >= 3 ? Math.min(0.5, 0.1 + w * 0.03) : 0, screamer: w >= 4 ? 0.05 : 0 };
  const brutes = w >= 5 ? Math.floor((w - 3) / 2) : 0;
  return { n, mix, brutes };
}
function survWaveStart() {
  SV.wave++; SV.phase = 'wave'; const C = survWaveComp(SV.wave); SV.comp = C; SV.toSpawn = C.n + C.brutes; SV.brutes = C.brutes; SV.spawnT = 2; SV.dirty = true; SV.airDone = false;
  // les morts de plus attirés par les vols de la préparation (09ib-survie-boutiques.js)
  SV.toSpawn += shopWaveStart();
  SVSTAT.bestWave = Math.max(SVSTAT.bestWave, SV.wave - 1);
  survRespawnAll();
  survSay(_tk('Vague {0}'), [SV.wave], 'wave');
  // (6.4.0) une vague sur cinq, l'élite (09ib-survie-elite.js)
  eliteWaveStart();
}
function survWaveClear() {
  SV.phase = 'prep'; SV.t = 25; SV.dirty = true; SVSTAT.bestWave = Math.max(SVSTAT.bestWave, SV.wave);
  survRecSave(); // (le record avance vague par vague : une page fermée ou tuée ne l'efface plus, 09ib-survie-score.js)
  SURV_RES.planks += 2; survAmmoWaveClear(); survPub('r');
  // les boutiques : réassort, livraisons trop vieilles, nouvelles offres de la radio (09ib-survie-boutiques.js)
  shopWaveClear();
  survSay(_tk('Vague {0} tenue'), [SV.wave], 'clear');
  // les morts de la vague reviennent tout de suite, pour rebarricader pendant la préparation (09ib-survie-retour.js)
  survRespawnAll();
  survResupplyMe();
  if (SV.limit > 0 && SV.wave >= SV.limit) {
    const D = survDef();
    if (SV.power && SV.truck) { SV.phase = 'extract'; SV.toSpawn = 999; SV.comp = survWaveComp(SV.wave + 2); SV.ext = 0; survSay('{0}', [{ d: 'flee' }], 'wave'); if (D.onExtract) D.onExtract(); }
    else survSay('{0}', [{ d: 'need' }], 'note');
  }
}
/* Les morts sortent du bois : à un point d'apparition loin des vivants et hors de leur vue si possible, par groupes de 1 à 3 */
function survSpawnTick(dt) {
  if ((SV.spawnT -= dt) > 0 || SV.toSpawn <= 0) return;
  const cap = Math.min(ZOMBIE.max, 12 + SV.players * 3 + Math.floor(SV.wave / 2));
  const up = zombiesUp().length; if (up >= cap) { SV.spawnT = 0.5; return; }
  SV.spawnT = Math.max(0.35, 1.8 - SV.wave * 0.08) * (SV.phase === 'extract' ? 0.6 : 1);
  const n = Math.min(SV.toSpawn, cap - up, 1 + Math.floor(Math.random() * 3)), P = survSpawnPoint(SV.horde ? SV.horde.side : null);
  const C = survComp(); // (l'invité devenu hôte en pleine vague : survComp)
  for (let i = 0; i < n; i++) {
    let kind = 'shambler';
    if (SV.brutes > 0 && Math.random() < 0.35) { kind = 'brute'; SV.brutes--; }
    else { const m = C.mix, r = Math.random() * (m.shambler + m.crawler + m.runner + m.screamer); kind = r < m.shambler ? 'shambler' : r < m.shambler + m.crawler ? 'crawler' : r < m.shambler + m.crawler + m.runner ? 'runner' : 'screamer'; }
    // (6.4.0) la carte de la nuit : la Moisson fait ramper, puis sortir du maïs ; les Soldes, du fond des boutiques (09ib-survie-cartes.js)
    kind = survCardKind(kind);
    const D = SVDIFF[SV.diff], z = zombieSpawn(kind, P[0] + rand(-1.5, 1.5), P[1] + rand(-1.5, 1.5), Math.atan2(P[0], P[1]), { hp: D.hp * (1 + Math.max(0, SV.wave - 6) * 0.04), dmg: D.dmg, spd: D.spd });
    if (z) survCardSpawned(z);
    if (z) { SV.toSpawn--; if (SV.horde && SV.horde.n > 0) { SV.horde.n--; if (SV.horde.n <= 0) SV.horde = null; } }
  }
}
function survSpawnPoint(side) {
  const L = (CURMAP.def && CURMAP.def.zspawns) || [[0, 30]], H = survStanding().length ? survStanding() : survHumans();
  let best = null, bs = -1e9;
  for (const p of L) {
    if (side && side.pt && hyp(p[0] - side.pt[0], p[1] - side.pt[1]) > (survDef().hordeR || 34)) continue; // (une horde vers une entrée nommée : les points de son côté)
    if (side && !side.pt && Math.sign(p[side.ax === 'x' ? 0 : 1]) !== side.s) continue;
    let dmin = 1e9, seen = 0;
    for (const h of H) { const d = hyp(p[0] - h.pos.x, p[1] - h.pos.z); dmin = Math.min(dmin, d); if (d < 35 && lineClear(_svA.set(p[0], 1.5, p[1]), _svB.set(h.pos.x, h.pos.y + 1.5, h.pos.z))) seen++; }
    const s = (dmin > 16 ? 10 : -20) - seen * 6 + Math.random() * 8 - Math.abs(dmin - 28) * 0.15;
    if (s > bs) { bs = s; best = p; }
  }
  return best || L[0];
}
const _svA = new V3(), _svB = new V3();
/* Le hurleur appelle : quelques morts de plus sortent du bois, du côté du hurleur */
function survScreamCall(z) {
  if (!survLocal() || SV.phase === 'over') return;
  SV.toSpawn += 3 + Math.floor(SV.wave / 3); survSay(_tk('Un hurlement : d\u0027autres arrivent'), [], 'warn', z.pos);
}
/* ---------- Évènements ---------- */
function survEventTick(dt) {
  if (SV.wave < 3 || (SV.evT -= dt) > 0) return;
  SV.evT = rand(70, 120);
  // (une horde sur deux ; le noir si le courant est là, sinon une horde ; un largage une fois sur quatre : sans courant, il en tombait un sur deux)
  let r = Math.random(); if (r >= 0.5 && r < 0.75 && !SV.power) r = 0;
  // (6.4.0) un pic (horde, mur, noir) attend 40 s après le précédent, aucun pendant la Battue (09ib-survie-cartes.js)
  if (r < 0.75 && survSpikeHold()) return;
  // un mur qui cède (la galerie : un pan du couloir de service s'effondre, une entrée de plus pour toute la partie), à la place d'une horde
  const D = survDef(), walls = SV.wave >= 5 && D.breaks ? D.breaks().filter((w) => !BRCH.open[w.id]) : [];
  if (r < 0.2 && walls.length) {
    const w = walls[Math.floor(Math.random() * walls.length)], b = BRCH.list[w.id];
    breachSet(b, true, true); if (MATCH.online) netEvent({ k: 'wb', n: b.id }, PL.ent);
    SV.horde = { side: { pt: [w.x, w.z] }, n: 4 + Math.floor(SV.wave / 2) }; SV.toSpawn += SV.horde.n; SV.spawnT = 4;
    survSay(_tk('{0} s\u0027effondre'), [{ w: D.breaks().indexOf(w) }], 'warn', b.c.clone());
  } else if (r < 0.5) {
    let side, name, at;
    if (D.hordes) { const hi = Math.floor(Math.random() * D.hordes.length), h = D.hordes[hi]; side = { pt: [h.x, h.z] }; name = { h: hi }; at = new V3(h.x, 2, h.z); }
    else {
      side = Math.random() < 0.5 ? { ax: 'x', s: Math.random() < 0.5 ? -1 : 1 } : { ax: 'z', s: Math.random() < 0.5 ? -1 : 1 };
      name = { t: side.ax === 'z' ? (side.s > 0 ? _tk('le sud') : _tk('le nord')) : side.s > 0 ? _tk('l\u0027est') : _tk('l\u0027ouest') };
      at = new V3(side.ax === 'x' ? side.s * 30 : 0, 2, side.ax === 'z' ? side.s * 30 : 0);
    }
    SV.horde = { side, n: 6 + Math.floor(SV.wave / 2) }; SV.toSpawn += SV.horde.n; SV.spawnT = 6;
    survSay(_tk('Une horde arrive par {0}'), [name], 'warn', at);
  } else if (r < 0.75) { SV.blackT = 25; survLights(false); survSay(_tk('Le groupe électrogène cale'), [], 'warn'); const g = SURV.objs.find((o) => o.kind === 'power'); if (g) g.done = false; SV.power = false; SV.dirty = true; }
  else if (!SV.drop) survAirdrop();
}
/* Fin de la partie : victoire (extraction), défaite (plus personne debout), ou arrêt demandé par le joueur seul (stop : quitPress, 09la-parcours.js) */
function survOver(res) {
  if (SV.phase === 'over') return;
  SV.phase = 'over'; SV.result = res; SV.dirty = true; SVSTAT.bestWave = Math.max(SVSTAT.bestWave, res === 'win' ? SV.wave : SV.wave - 1);
  if (survLocal()) matchFinish();
}
function survOutcome() {
  const w = Math.max(0, SVSTAT.bestWave), held = _tn(w, '{0} vague tenue', '{0} vagues tenues');
  if (SV.result === 'win') return { result: 'win', winner: 0, sub: _t('Extraction réussie après {0} vagues', w) };
  // arrêtée par le joueur, ou par l'hôte qui rentre au salon (chez un invité, aucun résultat n'est alors venu) : ni victoire ni défaite
  if (SV.result !== 'loss') return { result: 'loss', look: 'draw', stop: true, word: _t('Partie arrêtée'), winner: -1, sub: held };
  const seul = compagnonsDebout() > 0 && _t('Personne ne vous a relevé à temps'); // (en solo, un compagnon tenait encore : ils ne sont pas tous tombés)
  // sans fin, tomber n'est pas perdre : le titre dit jusqu'où l'on a tenu
  if (!SV.limit) return { result: 'loss', look: 'draw', word: held, winner: -1, sub: seul || _t('Tous les survivants sont tombés au bout de {0}', fmtTime(SV.endT || MATCH.time)) };
  return { result: 'loss', winner: -1, sub: seul ? `${seul}, ${held}` : _tn(w, 'Tous les survivants sont tombés, {0} vague tenue', 'Tous les survivants sont tombés, {0} vagues tenues') };
}
/* Le résultat part avec l'annonce de fin de l'hôte ('end', sr) : l'invité figeait le sien à ce message (matchFinish), avant l'état qui portait
   SV.result, et lisait donc toujours une défaite, même après une extraction réussie */
function survEndOut() { return MATCH.mode === 'zombie' ? [SV.result, SVSTAT.bestWave, Math.ceil(MATCH.time)] : undefined; }
function survEndIn(r) {
  if (!SV.on || survLocal()) return;
  // (un hôte resté en 6.4.0 n'envoie pas de résultat : son invité le lit dans l'état de la partie)
  if (r === undefined && SV.phase !== 'over') { const w = SV.phase === 'extract' && SV.ext > 4.5; r = [w ? 'win' : 'loss', w ? SV.wave : SV.wave - 1]; }
  if (!Array.isArray(r)) return;
  SV.phase = 'over'; SV.result = r[0] === 'win' || r[0] === 'loss' ? r[0] : 'stop'; SVSTAT.bestWave = Math.max(SVSTAT.bestWave, clamp(r[1] | 0, 0, 999));
  SV.endT = clamp(+r[2] || 0, 0, 1e6); // (la durée de la partie, pas celle de l'invité arrivé en route)
}
function survKicker() { return SV.result === 'win' ? _t('Extraction') : _t('Fin de la survie'); }
/* Résultats : une tuile par chiffre */
function survEndFill() {
  const st = (v, l, c) => `<div class="st${c ? ' ' + c : ''}"><span>${l}</span><b>${v}</b></div>`;
  // le score de la partie, pas la bourse (les munitions achetées ne le font pas baisser) ; un record battu, son bandeau et le filet de sa
  // tuile (09ib-survie-score.js)
  const R = survRecCheck();
  // (aucun record battu : celui de ces réglages, à battre)
  $('endStats').innerHTML = (survRecRibbon(R) || survRecLine(R)) + st(SVSTAT.bestWave, _t('Vagues tenues'), R.wave ? 'hi rec' : 'hi') + st(fmtNum(SVSTAT.score), _t('Score'), R.score ? 'rec' : '') + st(SVSTAT.kills, _t('Morts abattus')) + st(SVSTAT.heads, _t('Tirs en pleine tête'))
    + st(SVSTAT.revives, _t('Équipiers relevés')) + st(SVSTAT.boards, _t('Planches clouées')) + st(SVSTAT.repairs, _t('Réparations')) + st(SVSTAT.objs, _t('Objectifs'));
  $('endStats').classList.add('n8');
}

/* ---------- Points et statistiques ---------- */
/* Un gain : la bourse (SVSTAT.points, que les achats dépensent : survSpend) et le score de la partie (SVSTAT.score, qui ne baisse jamais) */
// (le dernier carré double les gains du joueur : survCarrePts, 09ib-survie-retour.js)
function survPoints(n, label, cls) { const x = survCarrePts(n); SVSTAT.points += x; if (x > 0) SVSTAT.score += x; xpPopup('+' + x, x !== n ? survCarreTag(label) : label, cls || ''); }
// (un compagnon du solo : compté pour le tableau, 09ib-survie-bilan.js)
function survStat(by, k) { if (by === PL.ent) survStatMine(k); else if (by && !by.isRemote) survMateStat(by, k); else if (by && survLocal()) netEvent({ k: 'ss', to: netIdOf(by), s: k }); }
function survStatMine(k) {
  // un cran de chaîne de morts abattus, compté par l'hôte (09ib-survie-score.js)
  if (survChainStat(k)) return;
  if (!hasKey(SVSTAT, k)) return;
  SVSTAT[k]++;
  if (k === 'boards') survPoints(10, _t('Planche')); else if (k === 'repairs') survPoints(5, _t('Réparation')); else if (k === 'plates') survPoints(15, _t('Tôle')); else if (k === 'objs') survPoints(300, _t('Objectif'));
  if (k === 'repairs' && SVSTAT.repairs % 4 === 0) survAmmoApply('pouch'); // (toutes les quatre réparations, une cartouchière)
}
function survZombieKilled(z, a, weapon, head) {
  SV.kills++; SV.dirty = true;
  // (6.4.0) l'élite laisse sa clé (09ib-survie-elite.js)
  if (z.zElite) eliteKilled(z, a);
  z.zKiller = a ? netIdOf(a) : ''; z.zKillHead = !!head;
  // ses points et l'XP de son arme au joueur ; ceux d'un compagnon au tableau des scores ; la chaîne du tueur, comptée ici pour chacun, invités
  // compris (09ib-survie-score.js)
  if (a === PL.ent) survKillCredit(z.zk, head, weapon || '');
  else survMateKill(a, z.zk, head);
  survChainKill(a);
  survLootRoll(z);
}
/* Un mort abattu par le joueur : chez l'hôte ou en solo (survZombieKilled), chez un invité quand l'hôte le confirme (survNetSnapIn, sans l'arme) */
function survKillCredit(kind, head, weapon) {
  SVSTAT.kills++; if (head) SVSTAT.heads++;
  PL.ent.zKills = (PL.ent.zKills | 0) + 1;
  const K = ZKIND[kind] || ZKIND.shambler;
  survPoints(K.score + (head ? 40 : 0), head ? _t('En pleine tête') : _t('Mort abattu'), head ? 'head' : '');
  survKillXp(weapon, head);
}
/* Entre deux vagues : de quoi recharger (une part de la réserve pleine de chaque arme, le plein toutes les cinq vagues : 08n-ravitaillement.js),
   une grenade ; tourelle et chien aux paliers. (Jusqu'en 6.1.0, ceci et la caisse de la salle lisaient arms.weapons, qui n'existe pas : les
   armes sont dans arms.slots, rien n'était jamais rendu.) */
function survResupplyMe() {
  survAmmoApply(SV.wave > 0 && SV.wave % 5 === 0 ? 'full' : 'wave');
  PL.nades = Math.max(PL.nades || 0, 1);
  // (6.4.0) une tourelle encore en main (celle de la cache de l'élite) : celle du palier attend qu'elle soit posée (09ib-survie-elite.js)
  if (SV.wave % 10 === 5) eliteSentryGive();
  if (SV.wave % 10 === 0) { PL.ks.dog = true; hudMsg(_t('Le chien robot est prêt'), 'xp', 3); }
  updateStreakHud();
}
/* Retour des morts à la fin de la vague (survWaveClear), et au début de la vague pour qui est mort pendant la préparation : survivants tombés
   et compagnons (survRevenir : 09ib-survie-retour.js) */
function survRespawnAll() {
  if (!PL.ent.alive) survRevenir();
  for (const e of entities) if (!e.isPlayer && !e.isRemote && !e.isZombie && !e.off && !e.alive) spawnEntity(e);
}
/* Message à un seul joueur : clé de SURV_SAY et paramètres (09ib-survie-equipe.js), traduits chez lui */
function hudMsgTo(by, fr, args) { survSayKnown(fr); if (by === PL.ent) survSayNote(fr, args); else if (by && by.isRemote && survLocal()) netEvent({ k: 'sm', to: netIdOf(by), m: fr, a: args || [] }); }

/* ---------- Objectifs (groupe électrogène, pick-up) ---------- */
function survObjAction(e) {
  const D = survDef();
  let best = null, bd = 1e9; const near = (o, a) => { if (o.y !== undefined && Math.abs(o.y - e.pos.y) > 1.6) return; const d = hyp(e.pos.x - o.x, e.pos.z - o.z); if (d < bd) { bd = d; best = a; } };
  for (const o of SURV.objs) {
    const i = SURV.objs.indexOf(o), run = () => survReq('obj', i);
    if (o.kind === 'lock') { // le poste de sécurité : les rideaux coupe-feu d'une aile, dans un sens ou dans l'autre (avec le courant)
      near(o, SV.power ? { k: 'obj', x: o.x, z: o.z, label: o.done ? o.open : o.close, dur: 1.5, run } : { k: 'obj', x: o.x, z: o.z, label: _t('Le poste de sécurité est sans courant'), dur: 0, run: () => {} });
      continue;
    }
    if (o.done) continue;
    if (o.kind === 'power') near(o, { k: 'obj', x: o.x, z: o.z, label: _t('Démarrer le groupe électrogène'), dur: 6 * survToolK(e), run });
    else if (o.kind === 'truck' && (SURV_RES.tools || SV.truck)) near(o, { k: 'obj', x: o.x, z: o.z, label: D.truckLabel || _t('Réparer le pick-up'), dur: 9 * survToolK(e), run });
    else if (o.kind === 'cage') near(o, SURV_RES.tools ? { k: 'obj', x: o.x, z: o.z, label: _t('Forcer la cage de la réserve'), dur: 5 * survToolK(e), run } : { k: 'obj', x: o.x, z: o.z, label: _t('La cage est cadenassée, il faut des outils'), dur: 0, run: () => {} });
  }
  if (best) return best;
  const ammo = survBuyPoint(); if (hyp(e.pos.x - ammo.x, e.pos.z - ammo.z) < 2.2 && Math.abs((ammo.y || 0) - e.pos.y) < 1.6) return { k: 'ammo', x: ammo.x, z: ammo.z, label: _t('Munitions ({0} points)', ammo.cost), dur: 0.8, run: () => survBuyAmmo() };
  return null;
}
const SURV_AMMO = { x: -1.0, z: 3.6, cost: 250 }; // la caisse de munitions de la salle, près de la porte (fermeHouse)
const survBuyPoint = () => survDef().buy || SURV_AMMO; // (la galerie : le comptoir de l'armurerie du magasin de sport)
/* Le poste de sécurité : les rideaux coupe-feu et les portes coupe-feu d'une aile (wing), baissés ou levés */
function survLockSet(o) {
  for (const op of SURV.open) {
    if (!op.gate || op.wing !== o.w || op.gate.hp <= 0) continue;
    if (o.done && survGateBlocked(op)) continue; // (quelqu'un dans le passage : ce rideau-là reste levé)
    if (op.gate.down !== o.done) { survGateSet(op, o.done); sfxBarr(survOpenFace(op, _svA), op.gate.type === 'door' ? 'door' : 'roll'); }
  }
  survSay('{0}', [{ o: SURV.objs.indexOf(o), s: o.done ? 1 : 0 }], o.done ? 'clear' : 'warn'); survPub('b');
}
function survBuyAmmo() {
  const B = survBuyPoint();
  if (SVSTAT.points < B.cost) { hudMsg(_t('Pas assez de points'), 'enemy', 1.6); return; }
  if (ammoFracOf(PL.ent) > 0.97 && (PL.nades || 0) >= 2) { hudMsg(_t('Munitions pleines'), 'xp', 1.4); return; }
  // la bourse seule paie, le score de la partie n'y perd rien (09ib-survie-score.js)
  survSpend(B.cost);
  survAmmoApply('full'); sfxBarr(PL.ent.pos, 'take');
}
function survObjDone(i, by) {
  const o = SURV.objs[i]; if (!o) return;
  if (o.kind === 'lock') { if (!SV.power) return; o.done = !o.done; SV.dirty = true; survLockSet(o); if (!o.once) { o.once = true; survStat(by, 'objs'); } return; }
  if (o.done) return;
  if (o.kind === 'truck' && !SURV_RES.tools) return;
  if (o.kind === 'cage') { // la cage de la réserve : planches, tôles, clous, et les caisses de munitions remplies
    if (!SURV_RES.tools) return;
    o.done = true; SV.dirty = true; SURV_RES.planks += 6; SURV_RES.metal += 2; SURV_RES.nails = true;
    for (const c of SURV.caches) if (c.kind === 'ammo') { c.left = c.max; survAmmoBoxLook(c); }
    survSay(_tk('La cage est ouverte, planches, tôles, clous et munitions'), [], 'clear'); survPub('r'); survStat(by, 'objs');
    return;
  }
  o.done = true; SV.dirty = true;
  if (o.kind === 'power') { SV.power = true; SV.blackT = 0; survLights(true); survSay(_tk('Le courant revient'), [], 'clear'); }
  else { SV.truck = true; survSay('{0}', [{ d: 'truckDone' }], 'clear'); }
  // (6.4.0) le courant qui revient réveille les dormeurs (07gb-dormeurs.js)
  if (o.kind === 'power') zombieWakeAll('power');
  survAmmoGrantAll('full'); // (un objectif rempli : le plein pour toute l'équipe)
  survStat(by, 'objs');
}

/* ---------- À terre, relevé ---------- */
/* Un coup qui tuerait le joueur en survie : il tombe à terre (vrai : le coup est pris) ; à terre, un coup retire du temps. w : l'arme du coup
   (6.4.0 : le décor, DMG_WORLD, n'est pas un mort), gardée avec son auteur pour la mort au bout du saignement */
function survDownCheck(v, dmg, a, w) {
  if (v !== PL.ent || !survOn()) return false;
  if (SURV_DOWN.me) { SURV_DOWN.t -= dmg / 12; SURV_DOWN.lastBy = a; SURV_DOWN.lastW = w; return true; }
  if (dmg < v.health) return false;
  SURV_DOWN.me = true; SURV_DOWN.t = 30; SURV_DOWN.revT = SURV_DOWN.self > 0 ? 5 : -1; SURV_DOWN.lastBy = a; SURV_DOWN.lastW = w; SVSTAT.downs++;
  v.health = 1; v.downed = true; PL.reload = null;
  if (MATCH.online) netEvent({ k: 'dn', s: 1, r: SURV_DOWN.revT > 0 ? 1 : 0 });
  hudMsg(SURV_DOWN.self > 0 ? _t('À terre : l\u0027adrénaline vous relève dans un instant') : compagnonsDebout() || survStanding().some((o) => o !== v) ? _t('À terre : un équipier peut vous relever') : _t('À terre'), 'enemy', 3);
  sfxHurt(60);
  return true;
}
function survDownTick(dt) {
  const e = PL.ent;
  if (!SURV_DOWN.me) return;
  SURV_DOWN.t -= dt;
  if (SURV_DOWN.revT > 0 && (SURV_DOWN.revT -= dt) <= 0) { SURV_DOWN.self--; survRevive(0.4); return; }
  if (SURV_DOWN.t <= 0 || !e.alive) { SURV_DOWN.me = false; e.downed = false; e.health = 1; if (MATCH.online) netEvent({ k: 'dn', s: 0 }); if (e.alive) killEnt(e, SURV_DOWN.lastBy || e, (SURV_DOWN.lastBy && SURV_DOWN.lastW) || 'Zombie', false, new V3(0, 0, 1)); }
}
function survRevive(k) {
  const e = PL.ent; if (!SURV_DOWN.me) return;
  SURV_DOWN.me = false; e.downed = false; e.health = Math.round(100 * k);
  if (MATCH.online) netEvent({ k: 'dn', s: 0 });
  hudMsg(_t('Debout'), 'xp', 1.4);
}
function survReviveAction(e) {
  for (const o of entities) {
    if (o === e || !o.alive || !o.downed || !o.isRemote) continue;
    return { k: 'revive', x: o.pos.x, z: o.pos.z, label: _t('Relever {0}', o.name), dur: (survRoleOf(e) === 'medic' ? 1.8 : 3) * survCarreOutil(e), run: () => { netEvent({ k: 'rv', to: netIdOf(o) }); SVSTAT.revives++; survPoints(100, _t('Équipier relevé')); survAmmoApply('box'); } };
  }
  return null;
}
/* Mort pour de bon : on regarde un équipier debout en attendant la fin de la vague (mort pendant la préparation : son début), vue de derrière
   son épaule */
function survSpectate(dt) {
  if (!survOn() || PL.ent.alive || PL.deathT < 2.5) return false;
  const L = survStanding().filter((e) => e !== PL.ent); if (!L.length) return false;
  const t = L[Math.floor((PL.deathT / 6) % L.length)], yaw = t.isRemote ? t.yaw || 0 : t.yaw, b = _svA.set(Math.sin(yaw) * 3.2, 1.9, Math.cos(yaw) * 3.2);
  camera.position.lerp(_svB.set(t.pos.x + b.x, t.pos.y + b.y, t.pos.z + b.z), 1 - Math.exp(-dt * 5)); camera.lookAt(t.pos.x, t.pos.y + 1.4, t.pos.z);
  // (pendant la fuite et la partie finie, aucune vague ne finit : pas de retour promis)
  const back = SV.phase === 'prep' ? _t('Vous revenez au début de la vague') : SV.phase === 'wave' ? _t('Vous revenez à la fin de la vague') : '';
  $('deathBy').innerHTML = `${back ? `<small>${esc(back)}</small>` : ''}<b class="ally">${esc(t.name)}</b>`;
  return true;
}

/* ---------- Lumières : le courant, le noir ----------
   Les lampes du décor sont cuites dans le volume de lumière (02e-light.js) ; leur force commune (uVolL.x) suit le courant : sans lui, des
   lampes à pétrole (30 %), le groupe électrogène en marche, toutes (100 %), et des ampoules qui vacillent ; le groupe qui cale, le noir,
   avec quelques sursauts. */
function survLights(on) { SV.lightsOn = on; if (SV.lampBase === undefined || SV.lampBase === null) SV.lampBase = WMU.uVolL.value.x; }
function survLightsTick(dt) {
  if (SV.lampBase === undefined || SV.lampBase === null) return;
  let k = SV.lightsOn ? (Math.random() < 0.02 ? 0.45 : 1) : survDef().dim || 0.3; // (sans courant : lampes à pétrole, à la galerie l'éclairage de secours)
  if (SV.blackT > 0) { SV.blackT -= dt; k = Math.random() < 0.05 ? 0.4 : 0.02; }
  WMU.uVolL.value.x = damp(WMU.uVolL.value.x, SV.lampBase * k, SV.blackT > 0 ? 30 : 9, dt);
  // les dalles lumineuses et les ampoules (MAT.lamp, MAT.lampCool) baissent avec la lumière cuite : plus de plafonniers qui brillent sur des pièces noires
  if (SV.lampBase > 0) { const kv = clamp(WMU.uVolL.value.x / SV.lampBase, 0.02, 1); if (MAT.lamp) MAT.lamp.color.setRGB(3.2 * kv, 2.4 * kv, 1.4 * kv); if (MAT.lampCool) MAT.lampCool.color.setRGB(2.5 * kv, 2.8 * kv, 3.1 * kv); }
}

/* ---------- Annonces, HUD ---------- */
function survAnnounce(text, kind, pos) {
  hudMsg(text, kind === 'warn' ? 'enemy' : 'xp', 3.5);
  if (!AU.ready) return;
  const t = AU.ctx.currentTime, o = pos ? auOut(pos, 0.5, 1.6, 1, 30) : AU.bus;
  if (kind === 'wave') { tn(o, t, 1.6, 82, 74, 'sawtooth', 0.12, 0.3); tn(o, t, 1.6, 123, 110, 'sawtooth', 0.07, 0.3); nz(o, t, 1.6, 'lowpass', 400, 200, 1, 0.12, 0.3); }
  else if (kind === 'warn') { tn(o, t, 1.2, 420, 300, 'sawtooth', 0.08, 0.1); nz(o, t, 1.2, 'bandpass', 900, 600, 2, 0.12, 0.1); }
  else { tn(o, t, 0.25, 520, 520, 'sine', 0.08, 0.01); tn(o, t + 0.22, 0.4, 780, 780, 'sine', 0.08, 0.01); }
}
function survHudMake() {
  survHudRemove();
  const d = document.createElement('div'); d.id = 'survHud';
  // (6.4.0 : sous le titre de la vague, une pile centrée (#svStack) où chaque bandeau prend sa ligne : le largage, la caisse de la radio
  // (09ib-survie-boutiques.js), le dernier carré ou le vote (09ib-survie-retour.js), l'élite et les clés (09ib-survie-elite.js) ; posés chacun à
  // sa hauteur fixe, ils s'écrivaient les uns sur les autres dès que deux paraissaient ensemble)
  d.innerHTML = '<div class="sv-w"><b id="svWave"></b><span id="svInfo"></span><div class="sv-stack" id="svStack"><div class="sv-drop" id="svDrop"><i>\u2191</i><span></span></div></div></div><div class="sv-r"><span id="svPl"></span><span id="svPts"></span></div><div class="sv-act" id="svAct"><i></i><span></span></div>';
  const st = document.createElement('style'); st.id = 'survCss';
  st.textContent = '#survHud{position:fixed;inset:0;pointer-events:none;font-family:inherit;color:#e8e4da;z-index:5}'
    + '#survHud .sv-w{position:absolute;top:12px;left:50%;transform:translateX(-50%);text-align:center;text-shadow:0 2px 6px #000}'
    + '#survHud .sv-w>b{display:block;font-size:22px;letter-spacing:.12em;text-transform:uppercase;color:#d9cdb2}#survHud .sv-w>span{font-size:13px;opacity:.85}'
    + '#survHud .sv-stack{display:flex;flex-direction:column;align-items:center;gap:4px;margin-top:8px}#survHud #svStack>*{position:static;transform:none}'
    + '#survHud #svDrop{order:1}#survHud #svCrate{order:2}#survHud #svStack>.sv-ret{order:3}#survHud #svBoss{order:4}'
    // (au doigt, plus serré : la ligne des messages est à 36 u du haut, shell.html ; l'élite et le dernier carré passent au-dessus)
    + 'body.touch #survHud .sv-w>b{font-size:17px}body.touch #survHud .sv-w>span{font-size:11px}body.touch #survHud .sv-stack{gap:2px;margin-top:4px}'
    + 'body.touch #survHud #svCard{font-size:10px!important;margin-top:3px!important}'
    + '#survHud .sv-r{position:absolute;top:14px;right:18px;display:flex;gap:14px;font-size:14px;text-shadow:0 2px 4px #000}'
    // (au doigt, à gauche des boutons pause, scores et messages du coin, larges de 31 u : shell.html)
    + 'body.touch #survHud .sv-r{right:calc(var(--sr) + 32 * var(--u))}'
    // (6.5.0 : la liste de l'équipe dans la colonne de la mini-carte, sous le nom de la zone ; à une hauteur fixe, la carte la recouvrait. Le fil
    // d'éliminations passe dessous : --svn, son nombre de lignes, posé par survHud)
    + '#svTeam{display:flex;flex-direction:column;gap:3px;margin-top:calc(7*var(--hu));font:600 max(var(--fs-xs),calc(15*var(--hu)))/1.15 var(--hud);white-space:nowrap}'
    + '#svTeam div{display:flex;align-items:center;gap:calc(7*var(--hu));height:max(17px,calc(18*var(--hu)))}#svTeam span{font-weight:500;color:var(--dim)}#svTeam .ord span{color:var(--acc)}'
    + '#svTeam i{flex:none;position:relative;width:max(36px,calc(52*var(--hu)));height:max(4px,calc(5*var(--hu)));background:rgba(5,6,4,.62)}#svTeam i b{position:absolute;left:0;top:0;bottom:0;background:var(--ally)}'
    + '#svTeam .down,#svTeam .down span{color:var(--enemy)}#svTeam .dead{opacity:.6}'
    + '#killfeed{margin-top:calc(7*var(--hu) + var(--svn,0)*(max(17px,18*var(--hu)) + 3px))}'
    // (sous l'invite de rechargement, #reloadHint dans shell.html : dans une petite fenêtre ou avec une grande interface, les deux s'écrivaient l'une sur
    // l'autre ; au doigt, elles se touchaient presque)
    + '#survHud{--act:max(62%,calc(50% + 92*var(--hu)))}body.touch #survHud{--act:calc(62% + 4px)}'
    + '#survHud .sv-act{position:absolute;left:50%;top:var(--act);transform:translateX(-50%);display:none;align-items:center;gap:8px;font-size:15px;text-shadow:0 2px 4px #000}'
    + '#survHud .sv-drop{display:none;align-items:center;gap:6px;font-size:13px;color:#f0a090;text-shadow:0 2px 4px #000}#survHud .sv-drop.on{display:flex}#survHud .sv-drop i{font-style:normal;display:inline-block}'
    + '#survHud .sv-act.on{display:flex}#survHud .sv-act i{width:28px;height:28px;border-radius:50%;background:conic-gradient(#d9cdb2 var(--p,0%),rgba(255,255,255,.15) 0)}';
  document.head.appendChild(st); document.body.appendChild(d);
  const tm = document.createElement('div'); tm.id = 'svTeam'; document.querySelector('.mm').appendChild(tm);
}
function survHudRemove() { for (const id of ['survHud', 'survCss', 'svTeam']) { const el = document.getElementById(id); if (el) el.remove(); } }
function survHud() {
  const w = document.getElementById('svWave'); if (!w) return;
  const left = SV.toSpawn + zombiesUp().length;
  if (SV.phase === 'prep') { w.textContent = SV.wave ? _t('Vague {0} tenue', SV.wave) : _t('Préparation'); $('svInfo').textContent = _t('Prochaine vague dans {0} s', Math.max(0, Math.ceil(SV.t))); }
  else if (SV.phase === 'extract') { const D = survDef(); w.textContent = _t('Extraction'); $('svInfo').textContent = SV.ext > 0 ? (D.holdTxt || _t('Tenez près du pick-up : {0} s')).replace('{0}', Math.max(0, Math.ceil(5 - SV.ext))) : D.joinTxt || _t('Rejoignez le pick-up'); }
  else if (SV.phase === 'over') { w.textContent = SV.result === 'win' ? _t('Extraction') : _t('Fin de la survie'); $('svInfo').textContent = ''; }
  // (et sur combien : le « Premier à 10 » du score par équipes le disait ; ce score est caché en survie, 09i-modes.js)
  // (passé la limite, le numéro seul : sans le courant ou le pick-up, les vagues continuent, et « Vague 11 / 10 » se lisait comme une erreur)
  else { w.textContent = _t('Vague {0}', SV.wave) + (SV.limit && SV.wave <= SV.limit ? ' / ' + SV.limit : ''); $('svInfo').textContent = _t('{0} morts restants', left); }
  $('svPl').textContent = _t('{0} planches', SURV_RES.planks) + (SURV_RES.metal ? ' · ' + _t('{0} tôles', SURV_RES.metal) : '') + (SURV_RES.tools ? ' · ' + _t('outils') : '') + (SURV_RES.nails ? ' · ' + _t('clous') : '');
  // le largage : sa distance et sa direction, par rapport au regard
  const dr = $('svDrop');
  if (dr) {
    const on = !!SV.drop && SAMMO.dropTaken !== SV.dropId && PL.ent.alive;
    dr.classList.toggle('on', on);
    if (on) { const dx = SV.drop[0] - PL.ent.pos.x, dz = SV.drop[1] - PL.ent.pos.z, a = Math.atan2(-dx, -dz) - PL.ent.yaw; dr.lastChild.textContent = _t('Ravitaillement : {0} m', Math.round(hyp(dx, dz))); dr.firstChild.style.transform = 'rotate(' + (-a).toFixed(2) + 'rad)'; }
  }
  $('svPts').textContent = _t('{0} points', SVSTAT.points);
  // la carte de la nuit (09ib-survie-cartes.js)
  survCardHud();
  // l'équipe, soi compris, avec les spécialités (09ib-survie-equipe.js) ; le fil d'éliminations commence dessous
  const tm = $('svTeam'); hudHtml(tm, survTeamHtml()); hudVar($('killfeed'), '--svn', tm.children.length);
  const a = $('svAct'), cur = SACT.cur;
  a.classList.toggle('on', !!SACT.hint && PL.ent.alive);
  // la touche ou le bouton d'abord (glyphe du mode d'entrée ; au doigt, le bouton est à l'écran). À la manette, chargeur entamé, l'appui bref recharge
  // et l'appui maintenu agit : l'invite le dit, et l'anneau se remplit pendant l'appui (padReloadUse, 09qc-manette.js)
  if (SACT.hint) {
    const g = cur ? '' : actGlyph('use'), hold = !!g && inputMode() === 'pad' && padMagOpen(), k = cur ? SACT.t / SACT.dur : hold && PAD.useT > 0 && PAD.useT < PAD_HOLD ? PAD.useT / PAD_HOLD : 0;
    hudHtml(a.lastChild, g ? (hold ? _t('Maintenir {0} · {1}', g, esc(SACT.hint)) : g + ' ' + esc(SACT.hint)) : esc(SACT.hint));
    hudVar(a.firstChild, '--p', Math.round(k * 100) + '%');
  }
  if (SURV_DOWN.me) { w.textContent = _t('À terre'); $('svInfo').textContent = _t('{0} s', Math.max(0, Math.ceil(SURV_DOWN.t))); }
  if (SURV_DOWN.me) $('svInfo').textContent += compagnonVient(); // le compagnon qui arrive, ou qui le relève
}

/* ---------- Réseau (09c-net.js) ---------- */
/* Paquet d'état de l'hôte : morts (dix fois par seconde), le reste chaque seconde ou après un changement */
function survNetSnap(now) {
  if (!SV.on) return undefined;
  const s = { ph: SV.phase, w: SV.wave, t: Math.round(SV.t), n: SV.toSpawn, ex: Math.round(SV.ext * 10) / 10, res: SV.result };
  if (!SV.zT || now - SV.zT > 95) {
    SV.zT = now; s.z = [];
    ZOMBIES.forEach((z, i) => { if (z.off && !z.zSent) return; z.zSent = !z.off; s.z.push([i, Object.keys(ZKIND).indexOf(z.zk), Math.round(z.pos.x * 20), Math.round(z.pos.y * 20), Math.round(z.pos.z * 20), Math.round(z.yaw * 100), z.alive ? 1 : 0, zombieNetAtk(z), z.alive ? 0 : z.zKiller || '', z.alive ? 0 : z.zCause | 0, ZSKINS.indexOf(z.skin), zombieNetFlags(z), zombieNetWu(z)]); }); // (a[7], a[9], a[11], a[12] : 07ga-corps-a-corps.js)
  }
  if (SV.dirty || !SV.bT || now - SV.bT > 1000) {
    // ouvertures : points de vie des planches, puis le meuble posé derrière (-1 : aucun), puis la tôle, puis le vantail (points de vie, fermé).
    // Toutes chaque seconde (s.b) ; entre deux, celles qui ont changé seulement (s.bx : [numéro, ...]) : la galerie en a 75, envoyées dix fois par
    // seconde en pleine vague, c'était l'essentiel du paquet
    const full = !SV.bT || now - SV.bT > 1000 || SV.bAll;
    if (full) { SV.bT = now; s.b = SURV.open.map(survOpenOut); } else if (SV.bDirty && SV.bDirty.size) s.bx = [...SV.bDirty].filter((i) => SURV.open[i]).map((i) => [i].concat(survOpenOut(SURV.open[i])));
    SV.dirty = false; SV.bAll = false; if (SV.bDirty) SV.bDirty.clear();
    s.p = SURV.props.map((p) => [Math.round(p.x * 20), Math.round(p.z * 20), Math.round(p.ry * 100), Math.max(0, Math.round(p.hp)), p.carried ? netIdOf(p.carried) : '', Math.round(p.y * 20)]);
    s.r = [SURV_RES.planks, SURV_RES.tools ? 1 : 0, SURV_RES.nails ? 1 : 0, SV.power ? 1 : 0, SV.truck ? 1 : 0, SV.blackT > 0 ? 1 : 0, SURV_RES.metal];
    // (6.4.0) leurres actifs et attentes de la cloche et de la sono (09ib-survie-leurres.js)
    s.lu = lureNetOut();
    // (6.4.0) la carte de la nuit, une fois annoncée (09ib-survie-cartes.js)
    s.cd = survCardNetOut(); s.cs = survCardSiteOut(); s.sk = survSpikeNetOut();
    // (6.4.0) les boutiques : stocks, offres et commandes de la radio, livraisons, alarmes (09ib-survie-boutiques.js)
    s.sh = shopNetOut();
    s.c = SURV.caches.map((c) => c.left); s.o = SURV.objs.map((o) => (o.done ? 1 : 0)); s.d = SV.drop ? [SV.drop[0], SV.drop[1], SV.dropId] : 0;
    // (6.4.0) ce que seul l'hôte tenait de la vague : les brutes encore à sortir, le largage garanti tombé. L'invité devenu l'hôte en pleine
    // vague les reprend : sans elles, les brutes dues ne sortaient plus, et le largage tombait une seconde fois
    s.wb = [SV.brutes | 0, SV.airDone ? 1 : 0];
    s.l = SAMMO.loot.map((l) => [l.id, Math.round(l.x * 20), Math.round(l.y * 20), Math.round(l.z * 20), l.k === 'nade' ? 1 : 0]);
    // les spécialités de chacun (09ib-survie-equipe.js)
    s.ro = survRolesOut();
    // (6.4.0) les votes pour appeler la vague (s.rd) et le dernier carré (s.ls) : 09ib-survie-retour.js
    survRetourNetOut(s);
  }
  // (6.4.0) l'élite : sa barre, sa clé, sa cache (09ib-survie-elite.js)
  s.bo = eliteNetOut(now);
  return s;
}
function survNetSnapIn(s) {
  if (!SV.on || survLocal() || !s || typeof s !== 'object') return;
  const was = SV.phase;
  SV.phase = typeof s.ph === 'string' ? s.ph : SV.phase; SV.wave = s.w | 0; SV.t = +s.t || 0; SV.toSpawn = s.n | 0; SV.ext = +s.ex || 0; SV.result = typeof s.res === 'string' ? s.res : '';
  // (6.4.0) la vague tenue : le mort revient tout de suite, comme chez l'hôte, avant le ravitaillement (09ib-survie-retour.js)
  if (was === 'wave' && (SV.phase === 'prep' || SV.phase === 'extract') && !PL.ent.alive) survRevenir();
  // (la dernière vague tenue mène tout droit à la fuite : l'hôte s'est ravitaillé avant, survWaveClear ; l'invité aussi)
  if (was === 'wave' && (SV.phase === 'prep' || SV.phase === 'extract')) { survResupplyMe(); SVSTAT.bestWave = Math.max(SVSTAT.bestWave, SV.wave); survRecSave(); }
  if (was === 'prep' && SV.phase === 'wave' && !PL.ent.alive) survRevenir();
  if (SV.phase === 'over' && was !== 'over') { SVSTAT.bestWave = Math.max(SVSTAT.bestWave, SV.result === 'win' ? SV.wave : SV.wave - 1); }
  if (Array.isArray(s.z)) for (const a of s.z) {
    if (!Array.isArray(a)) continue;
    const z = ZOMBIES[a[0] | 0]; if (!z) continue;
    const kind = Object.keys(ZKIND)[a[1] | 0] || 'shambler', x = (+a[2] || 0) / 20, y = (+a[3] || 0) / 20, zz = (+a[4] || 0) / 20, yaw = (+a[5] || 0) / 100;
    if (a[6]) {
      // la case de l'hôte, même si son corps traîne encore ici (rangé d'abord)
      if (z.off || !z.alive) { if (!z.off) zombieStow(z); zombieSpawn(kind, x, zz, yaw, {}, z); z.zNet = { x, y, z: zz, yaw, atk: 0 }; const sk = ZSKINS[a[10] | 0]; if (sk) { z.skin = sk; soldierLook(z.model, sk, 1); } }
      z.zNet = z.zNet || {}; Object.assign(z.zNet, { x, y, z: zz, yaw }); zombieNetIn(z, a);
    } else if (z.alive && !z.off) {
      const dir = _svA.set(z.vel.x, 0, z.vel.z); if (dir.lengthSq() < 1e-4) dir.set(Math.sin(z.yaw), 0, Math.cos(z.yaw)); dir.normalize().negate();
      z.lastForce = { dir: dir.clone(), mag: 2.2, lift: 0.8, part: a[9] === 1 ? 'head' : 'body' }; z.alive = false; z.health = 0; z.respawnT = 5; z.model.rag = null;
      if (a[8] && a[8] === NET.me) survKillCredit(kind, a[9] === 1);
      zombieNetDeath(z, a);
    }
  }
  if (Array.isArray(s.b)) s.b.forEach((L, i) => survOpenIn(SURV.open[i], L));
  if (Array.isArray(s.bx)) for (const a of s.bx) if (Array.isArray(a)) survOpenIn(SURV.open[a[0] | 0], a.slice(1));
  if (Array.isArray(s.p)) {
    let moved = false;
    s.p.forEach((a, i) => {
      const p = SURV.props[i]; if (!p || !Array.isArray(a) || p.carried === PL.ent) return;
      const hp = clamp(+a[3] || 0, 0, p.max), x = (+a[0] || 0) / 20, z = (+a[1] || 0) / 20, y = (+a[5] || 0) / 20;
      if (hp < p.hp && hp > 0) p.shake = 1;
      if (p.hp > 0 && hp <= 0) { const c = _svA.set(p.x, p.y + p.h * 0.5, p.z); for (let k = 0; k < 18; k++) FX.smoke.spawn(c.x + rand(-0.5, 0.5), c.y + rand(-0.4, 0.4), c.z + rand(-0.5, 0.5), rand(-2, 2), rand(0.3, 2.5), rand(-2, 2), rand(0.3, 0.8), 0.03, 0.02, 0.42, 0.33, 0.25, 1, 1, 9, 0.5); sfxBarr(c, 'break'); }
      if (x !== p.x || z !== p.z || y !== p.y || hp !== p.hp) moved = true;
      // (le meuble que l'on vient de poser : un paquet parti avant que l'hôte l'ait reçu le dit encore porté, on ne le reprend pas en main)
      if (a[4] === NET.me && p.dropT && MATCH.time - p.dropT < 1.5) return;
      p.x = x; p.z = z; p.y = y; p.ry = (+a[2] || 0) / 100; p.hp = hp; p.carried = a[4] ? (a[4] === NET.me ? PL.ent : NET.remotes.get(a[4]) || null) : null;
      if (p.carried === PL.ent) SACT.carry = p;
      survPropPlace(p);
    });
    if (moved) SURV.navDirty = true; // (chaque meuble posé range sa boîte à sa nouvelle place : survPropPlace)
  }
  if (s.lu !== undefined) lureNetIn(s.lu);
  if (was !== 'wave') SV.most = 0; SV.most = Math.max(SV.most, SV.toSpawn + zombiesUp().length); // (combien la vague en comptait : la barre de la pause, survPauseTick)
  survCardNetIn(s.cd, s.cs); survSpikeNetIn(s.sk);
  // (6.4.0) l'élite : sa barre, sa clé, sa cache (09ib-survie-elite.js)
  if (s.bo !== undefined) eliteNetIn(s.bo);
  if (s.sh !== undefined) shopNetIn(s.sh);
  if (Array.isArray(s.r)) { SURV_RES.planks = s.r[0] | 0; SURV_RES.tools = !!s.r[1]; SURV_RES.nails = !!s.r[2]; const pw = !!s.r[3]; if (pw !== SV.power) survLights(pw); SV.power = pw; SV.truck = !!s.r[4]; SV.blackT = s.r[5] ? Math.max(SV.blackT, 1) : 0; SURV_RES.metal = s.r[6] | 0; }
  if (Array.isArray(s.c)) s.c.forEach((n, i) => { const c = SURV.caches[i]; if (c) { const was = c.left; c.left = n | 0; if (c.kind === 'ammo' && was !== c.left) survAmmoBoxLook(c); } });
  if (Array.isArray(s.o)) s.o.forEach((d, i) => { if (SURV.objs[i]) SURV.objs[i].done = !!d; });
  if (s.d !== undefined) survDropSync(s.d);
  if (Array.isArray(s.wb)) { SV.brutes = clamp(s.wb[0] | 0, 0, 99); SV.airDone = !!s.wb[1]; }
  if (s.l !== undefined) survLootSync(s.l);
  survRolesIn(s);
  survRetourNetIn(s);
}
/* Une ouverture dans le paquet de l'hôte : planches, meuble posé derrière, tôle, vantail ; chez l'invité, l'état reçu */
const survOpenOut = (op) => op.slots.map((x) => Math.round(x.hp)).concat([op.prop ? op.prop.id : -1, Math.round(op.plate.hp)], op.gate ? [Math.round(op.gate.hp), op.gate.down ? 1 : 0] : []);
function survOpenIn(op, L) {
  if (!op || !Array.isArray(L)) return;
  op.slots.forEach((x, j) => { const hp = +L[j] || 0; if (hp > 0 && x.hp <= 0) { survBoardAdd(op, x); x.hp = hp; survBoardLook(op, x); } else if (hp <= 0 && x.hp > 0) { survBoardFx(op, x, true); survBoardRemove(op, x); } else if (hp > 0 && hp !== x.hp) { if (hp < x.hp) survBoardFx(op, x, false); x.hp = hp; survBoardLook(op, x); } });
  const pid = L.length > op.slots.length ? +L[op.slots.length] : -1; op.prop = pid >= 0 ? SURV.props[pid | 0] || null : null;
  const ph = +L[op.slots.length + 1] || 0, P = op.plate;
  if (ph > 0 && P.hp <= 0) { survPlateAdd(op); P.hp = ph; survPlateLook(op); } else if (ph <= 0 && P.hp > 0) { survPlateFx(op, true); survPlateRemove(op); } else if (ph > 0 && ph !== P.hp) { if (ph < P.hp) survPlateFx(op, false); P.hp = ph; survPlateLook(op); }
  const G = op.gate;
  if (G && L.length > op.slots.length + 3) {
    const gh = Math.max(0, +L[op.slots.length + 2] || 0), gd = !!L[op.slots.length + 3];
    if (gh < G.hp) survGateFx(op, gh <= 0);
    G.hp = gh; if (gd !== G.down || (gh <= 0 && G.down)) survGateSet(op, gd); else survGateLook(op);
  }
}
/* L'hôte a changé quelque chose à publier tout de suite */
function survPub(kind, id) {
  SV.dirty = true; if (MATCH.online && NET.role === 'host') NET.flush = true;
  if (kind === 'b') { if (id === undefined) SV.bAll = true; else (SV.bDirty || (SV.bDirty = new Set())).add(id); } // (les ouvertures changées : survNetSnap n'envoie qu'elles)
}
/* Un invité demande (clouer, réparer, prendre, pousser, objectif) */
function survNetReq(k, id) { netEvent({ k: 'sq', a: k, o: id | 0 }); }
/* Touche d'un invité sur un mort : annoncée à l'hôte (qui décompte), la croix tout de suite chez le tireur */
function survNetZombieHit(z, dmg, a, head, dir) {
  if (a !== PL.ent) return;
  netEvent({ k: 'zh', z: ZOMBIES.indexOf(z), d: Math.round(dmg), h: head ? 1 : 0, m: zombieHitBits(z), x: +(dir ? dir.x : 0).toFixed(2), y: +(dir ? dir.y : 0).toFixed(2), zz: +(dir ? dir.z : 0).toFixed(2) });
  hitFeedback(head, false); z.zFlinch = Math.min(1, z.zFlinch + 0.5);
}
/* Événements reçus (netEventIn) : vrai s'ils sont de la survie */
function survNetEvent(e, ev) {
  if (!SV.on) return false;
  // (6.4.0) leurres et coups du décor : 'sq' cloche et sono, 'lu', 'wd' (09ib-survie-leurres.js)
  if (lureNet(e, ev)) return true;
  // (6.4.0) 'sq' clé et cache, 'eg' (09ib-survie-elite.js)
  if (eliteNet(e, ev)) return true;
  // (6.4.0) boutiques : 'sq' achat, vol, commande, ouverture ; 'sb' la réponse de l'hôte ; 'ea' l'alarme (09ib-survie-boutiques.js)
  if (shopNet(e, ev)) return true;
  if (ev.k === 'zh') { if (survLocal()) zombieHitIn(e, ev); return true; }
  if (ev.k === 'zv') { if (survLocal()) survShoveIn(e, ev); return true; } // (la bourrade d'un invité : 07ga-corps-a-corps.js)
  if (ev.k === 'sq') {
    if (!survLocal()) return true;
    if (ev.a === 'obj') survObjDone(ev.o | 0, e); else if (ev.a === 'drop') survPropDropNet(ev, e);
    else if (ev.a === 'gshot') { const op = SURV.open[ev.o | 0]; if (op && op.gate && op.gate.type === 'glass') survGateHit(op, clamp(+ev.d || 0, 0, 400)); }
    else if (['nail', 'fix', 'take', 'carry', 'plate', 'loot', 'gate'].includes(ev.a)) survApply(ev.a, ev.o | 0, e);
    if (ev.a === 'role') survRoleSet(e, ev.o);
    // (6.4.0) le vote d'un invité pour appeler la vague (09ib-survie-retour.js)
    if (ev.a === 'vote') survVoteUse(e, ev.o | 0);
    return true;
  }
  if (ev.k === 'ag') { if (ev.to === NET.me && typeof ev.a === 'string') { if (ev.a === 'dropmark') SAMMO.dropTaken = ev.d | 0; else if (ev.a === 'med') survMedApply(); else if (['wave', 'box', 'pouch', 'full', 'drop', 'emergency', 'nade'].includes(ev.a)) survAmmoApply(ev.a); } return true; }
  if (ev.k === 'af') { if (survLocal()) e.svAmmo = clamp(+ev.f || 0, 0, 1); return true; }
  if (ev.k === 'dn') { e.downed = !!ev.s; e.dnRev = !!ev.r; return true; }
  if (ev.k === 'rv') { if (ev.to === NET.me) survRevive(0.5); return true; }
  if (ev.k === 'zb') { if (ev.to === NET.me && PL.ent.alive) zombieBiteIn(ev); return true; }
  if (ev.k === 'ss') { if (ev.to === NET.me) { if (ev.s === 'pts') survGiveIn(e, ev); else survStatMine(ev.s); } return true; }
  // annonces et messages de l'hôte (09ib-survie-equipe.js) : de lui seul, traduits ici
  if (ev.k === 'an') { if (!survLocal() && netIdOf(e) === NET.hostId) survSayIn(ev); return true; }
  if (ev.k === 'sm') { if (ev.to === NET.me && !survLocal() && netIdOf(e) === NET.hostId) survSayNote(ev.m, ev.a); return true; }
  return false;
}
/* Coup d'un mort sur un joueur distant (chez l'hôte) : envoyé à sa machine, qui l'applique */
function survBiteRemote(z, T, dmg, dir, g, kb) {
  const ev = { k: 'zb', to: netIdOf(T), z: ZOMBIES.indexOf(z), d: Math.round(dmg), x: +dir.x.toFixed(2), zz: +dir.z.toFixed(2) };
  if (g) ev.g = +g.toFixed(2); if (kb) ev.kb = +kb.toFixed(1); // (la prise, le recul : 07ga-corps-a-corps.js)
  netEvent(ev);
}
/* Où errent les morts sans proie : vers les vivants (le directeur sait où ils sont, les morts « les sentent ») ; s'il est dans un bâtiment, une des
   ouvertures de ce bâtiment (chaque mort la sienne : ils font le tour), sinon quelques mètres autour de lui. (Une ouverture de n'importe quel
   bâtiment de la carte, jusqu'ici : un mort pouvait tourner autour de l'appentis toute la vague, la vague ne finissait pas.) */
function survHomeOf(e) {
  let h = null, bd = 1e9; for (const p of survHumans()) { if (!p.alive) continue; const d = hyp(p.pos.x - e.pos.x, p.pos.z - e.pos.z) - (p.downed ? 0 : 3); if (d < bd) { bd = d; h = p; } }
  if (!h) { const op = SURV.open[(e.zSeed * SURV.open.length) | 0]; return op ? survOpenAnchor(op, 'out', _svA) : _svA.set(0, 0, 0); }
  // le siège (la galerie) : il va vers les vivants, ou force une entrée quand rien d'ouvert n'y mène
  if (survDef().siege) {
    const hb = survBldAt(h.pos), zb = survBldAt(e.pos), a = e.zSeed * TAU, toH = _svB.set(h.pos.x + Math.cos(a) * 2.5, h.pos.y, h.pos.z + Math.sin(a) * 2.5);
    // (ce point tombait parfois dans une cloison, derrière elle, ou se rejoignait à l'étage du dessous : il faisait tout le tour de la boutique, puis
    // revenait, sans jamais forcer la porte)
    const n = NAV.nx ? navNode(toH.x, toH.y, toH.z) : -1;
    if (n < 0 || Math.abs(NAV.ny[n] - h.pos.y) > 0.6 || survRoomAt(_svA.set(NAV.nx[n], NAV.ny[n], NAV.nz[n])) !== survRoomAt(h.pos)) toH.copy(h.pos);
    // dehors, et aucun chemin ouvert vers les vivants : il marche sur l'une des entrées (plutôt l'une des plus proches, choisie une fois, gardée
    // jusqu'à ce qu'il arrive), par son côté du dedans : le chemin passe par elle et il la force. Un chemin ouvert vers eux (une entrée a cédé) : il
    // le prend. (Viser le dedans d'une entrée close quand une autre était ouverte l'envoyait faire le tour par celle-ci ; entre deux coups de feu
    // entendus, qui l'attiraient ailleurs, il allait et venait le long du mur sans jamais entrer)
    if (hb && zb !== hb && !survOpenReach(e.pos, toH)) {
      const L = SURV.open.filter((o) => o.ext && o.bld === hb && !survOpenWalled(o));
      if (L.length) {
        if (e.zHomeSeed !== e.zSeed || !L.includes(SURV.open[e.zHomeOp])) { L.sort((p, q) => survOpenDist(p, e.pos) - survOpenDist(q, e.pos)); e.zHomeOp = L[Math.min(L.length - 1, Math.floor(e.zSeed * e.zSeed * L.length))].id; e.zHomeSeed = e.zSeed; }
        const op = SURV.open[e.zHomeOp];
        if (!survOpenClear(op)) return survOpenAnchor(op, 'in', _svA);
      }
    }
    if (hb) return _svA.copy(toH);
  }
  const room = survRoomAt(h.pos), L = room ? SURV.open.filter((o) => o.room === room) : null;
  if (L && L.length) return survOpenAnchor(L[(e.zSeed * L.length) | 0], 'out', _svA);
  const a = e.zSeed * TAU; return _svA.set(h.pos.x + Math.cos(a) * 3, h.pos.y, h.pos.z + Math.sin(a) * 3);
}
/* Apparition d'un survivant : à l'une des places de la carte (la maison), la plus dégagée */
function survSpawnSpot(e) {
  const L = (CURMAP.def && CURMAP.def.spawns) || [[0, 0]], mate = compagnonOn() && compagnonEst(e) && PL.ent.alive;
  let best = L[0], bs = -1e9;
  for (const p of L) { let dmin = 1e9; for (const o of entities) if (o !== e && o.alive && !o.isZombie) dmin = Math.min(dmin, hyp(o.pos.x - p[0], o.pos.z - p[1])); const s = Math.min(dmin, 6) + Math.random() + (mate && survOpenReach(PL.ent.pos, _svA.set(p[0], gy0(p[0], p[1]), p[1])) ? 8 : 0); if (s > bs) { bs = s; best = p; } } // (un compagnon : là où il peut rejoindre le joueur)
  return spawnSpot(e, best[0], best[1], null);
}
