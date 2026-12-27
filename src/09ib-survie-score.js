/* ==========================================================================
   SURVIE : LE SCORE, LES RECORDS, LES CHAÎNES (Breachline 6.4.0)
   Deux comptes. SVSTAT.points est la bourse : la caisse de munitions la vide (survSpend). SVSTAT.score est le résultat de la partie : il ne
   fait que monter (morts abattus, têtes, planches, réparations, relevés, chaînes, objectifs) ; l'écran de fin et les records le lisent.
   Tout gain passe par survPoints (09ia-survie.js), qui crédite les deux ; toute dépense par survSpend, qui ne touche que la bourse.
   Chaînes : des morts abattus à moins de 1,5 s l'un du précédent. Le deuxième rapporte 20 (Doublé), le troisième et le quatrième 40
   (Triplé), chacun à partir du cinquième 80 (Carnage). La machine qui simule les morts (l'hôte, ou le solo) les compte pour chaque tueur
   (survChainKill) ; un invité reçoit les siennes par le chemin des points ('ss', survStat), une seule fois : il n'en compte jamais lui-même.
   Records : par carte, difficulté, seul ou en équipe et limite de vagues, la meilleure vague tenue et le meilleur score, gardés dans le
   navigateur (localStorage, SVREC_KEY). Ils avancent à chaque vague tenue (survRecSave, 6.5.0) ; l'écran de fin (survEndFill) compare au record
   d'avant la partie et montre un bandeau quand l'un d'eux tombe.
   Les morts abattus comptent aussi ailleurs : au tableau des scores (e.zKills, que chaque joueur publie dans son état : survPresOut), dans
   l'XP des parties sans compte (arsLocalXp : 25 par mort, la moitié d'une élimination), dans l'XP des armes (arsKill, un mort sur deux,
   arme par arme) et dans le résumé envoyé au serveur des comptes (zKills, à part : kills reste le nombre de joueurs éliminés).
   ========================================================================== */
const SVREC_KEY = 'bl_surv_rec_v1';
const SVCHAIN = { win: 1.5 };
/* La partie en cours : morts abattus par arme (wk), un autre survivant vu (team), chez un invité les armes des morts que l'état de l'hôte
   lui crédite (kq : survNetKillsPre), le record comparé à la fin (rec), les records d'avant la partie (base) */
const SVSC = { wk: {}, team: false, kq: [], rec: null, base: {} };

/* Début d'une partie de survie (survStart) : compteurs et chaînes à zéro */
function survScoreStart() {
  SVSC.wk = {}; SVSC.team = false; SVSC.kq.length = 0; SVSC.rec = null; SVSC.base = survRecAll();
  for (const e of entities) if (!e.isZombie) { e.zKills = 0; e.svScore = 0; e.svChN = 0; e.svChT = -99; e.svSt = null; }
}
/* Une dépense de la bourse : faux s'il n'y a pas assez ; le score de la partie n'y perd rien */
function survSpend(n) {
  n = Math.max(0, Math.round(n) || 0);
  if (SVSTAT.points < n) return false;
  SVSTAT.points -= n;
  return true;
}
/* Des points pour un joueur, décidés chez l'hôte (ou seul) : by les reçoit sur sa machine (survPoints chez lui ; un invité par 'ss', s 'pts').
   fr : la clé française de l'étiquette, déclarée par survSayKeys (chaque joueur la lit dans sa langue) */
function survGive(by, n, fr) {
  n = Math.round(n) || 0; if (n <= 0 || !by) return;
  if (by === PL.ent) survPoints(n, typeof fr === 'string' ? _t(fr) : '');
  else if (by.isRemote && survLocal()) netEvent({ k: 'ss', to: netIdOf(by), s: 'pts', n, l: typeof fr === 'string' ? fr : '' });
}
/* Chez un invité : des points que l'hôte lui donne (survGive), de l'hôte seul, bornés */
function survGiveIn(e, ev) {
  if (survLocal() || netIdOf(e) !== NET.hostId) return;
  const n = clamp(Math.round(+ev.n) || 0, 0, 5000); if (!n) return;
  survPoints(n, typeof ev.l === 'string' && SURV_SAY.has(ev.l) ? _t(ev.l) : '');
}

/* ---------- Chaînes ---------- */
/* Un mort abattu par a, chez qui simule les morts (survZombieKilled) : la chaîne de a s'allonge (1,5 s au plus depuis son mort précédent) ou
   repart. Dès le deuxième mort, le cran est crédité à a, chez lui ou sur sa machine (survStat, l'évènement 'ss' de l'hôte) */
function survChainKill(a) {
  if (!a || (a !== PL.ent && !a.isRemote)) return;
  const t = MATCH.time, t0 = typeof a.svChT === 'number' ? a.svChT : -99;
  a.svChN = t >= t0 && t - t0 <= SVCHAIN.win ? (a.svChN | 0) + 1 : 1;
  a.svChT = t;
  if (a.svChN >= 2) survStat(a, 'chain' + Math.min(a.svChN, 99));
}
/* Le cran n d'une chaîne : 2 Doublé (+20), 3 et 4 Triplé (+40), 5 et plus Carnage (+80) */
function survChainAward(n) {
  if (!(n >= 2)) return;
  if (n === 2) survPoints(20, _t('Doublé'), 'chain');
  else if (n < 5) survPoints(40, _t('Triplé'), 'chain');
  else survPoints(80, _t('Carnage'), 'chain');
}
/* survStatMine : une clé de chaîne ('chain3', crédit de l'hôte ou du solo) ; vrai si c'en était une */
function survChainStat(k) {
  const m = typeof k === 'string' ? /^chain(\d{1,2})$/.exec(k) : null;
  if (!m) return false;
  survChainAward(+m[1]);
  return true;
}

/* ---------- XP des armes ---------- */
/* Un mort abattu par le joueur (survKillCredit) : un sur deux, arme par arme, à partir du premier, compte comme une élimination pour l'XP de l'arme
   (arsKill), les morts tombant bien plus vite que des joueurs ; l'autre entre seulement au compte de l'arme (arsCount). weapon : le nom de l'arme dans les annonces ; absent chez un invité, dont l'hôte confirme les
   morts sans l'arme : celle de sa dernière touche sur ce mort (survHitWeapon, survNetKillsPre) */
function survKillXp(weapon, head) {
  const n = weapon !== undefined ? weapon : SVSC.kq.length ? SVSC.kq.shift() : '', wid = hasKey(WEAPON_ID_BY_NAME, n) ? WEAPON_ID_BY_NAME[n] : null;
  if (!wid) return;
  SVSC.wk[wid] = (SVSC.wk[wid] | 0) + 1;
  if (SVSC.wk[wid] % 2) arsNotify(arsKill(wid, head)); else { arsCount(wid, head); arsSaveSoon(); }
}
/* Chez un invité, sa touche sur un mort que l'hôte simule (applyDamage, 09-game.js) : l'arme, retenue sur le mort pour sa vie en cours */
function survHitWeapon(z, weapon) { z.zHitW = typeof weapon === 'string' ? weapon : ''; z.zHitL = z.spawnAt; }
/* Chez un invité, l'état de l'hôte qui arrive (09c-net.js, juste avant survNetSnapIn) : l'arme de chacun des morts que l'hôte va lui
   créditer, dans l'ordre où survNetSnapIn les crédite (survKillCredit, qui ne la reçoit pas) ; un mort qu'il n'a pas touché dans cette vie
   (sa tourelle simulée ailleurs, par exemple) ne donne rien à une arme */
function survNetKillsPre(s) {
  SVSC.kq.length = 0;
  if (!SV.on || survLocal() || !s || !Array.isArray(s.z)) return;
  for (const a of s.z) {
    if (!Array.isArray(a) || a[6] || !a[8] || a[8] !== NET.me) continue;
    const z = ZOMBIES[a[0] | 0];
    if (z && z.alive && !z.off) SVSC.kq.push(z.zHitL === z.spawnAt ? z.zHitW || '' : '');
  }
}
/* Un mort abattu par un compagnon (un bot allié du solo) : au tableau des scores, le mort et ses points, comptés comme ceux du joueur (un
   joueur distant publie les siens : survPresIn ; une explosion sans tireur n'est personne) */
function survMateKill(a, kind, head) {
  if (!a || a.isPlayer || a.isRemote || a.isZombie || a.team !== PL.ent.team) return;
  const K = ZKIND[kind] || ZKIND.shambler;
  a.zKills = (a.zKills | 0) + 1; a.svScore = (a.svScore | 0) + K.score + (head ? 40 : 0);
}

/* ---------- Records ---------- */
/* Clé du record de la partie : carte, difficulté, seul ou en équipe (un autre survivant, joueur ou compagnon, à un moment de la partie),
   limite de vagues (0 : sans fin) */
function survRecKey() { return survRecKeyOf(CURMAP.id, SV.diff, SVSC.team || SV.mates > 0, SV.limit); }
function survRecKeyOf(map, diff, team, limit) { return [map, diff | 0, team ? 'team' : 'solo', limit | 0].join('|'); }
function survRecAll() {
  try { const o = JSON.parse(localStorage.getItem(SVREC_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
}
/* Le record d'une clé dans une table : { wave, score }, ou null */
function survRecGet(all, key) { const o = all && hasKey(all, key) ? all[key] : null; return o && typeof o === 'object' ? { wave: Math.max(0, o.wave | 0), score: Math.max(0, o.score | 0) } : null; }
/* Écrit le record de la partie telle qu'elle est à cet instant (à chaque vague tenue, à la fin, et quand la page se cache ou se ferme) : il ne baisse
   jamais. Rien à écrire tant qu'aucune vague n'est tenue et aucun point gagné */
function survRecSave() {
  const w = Math.max(0, SVSTAT.bestWave | 0), s = Math.max(0, SVSTAT.score | 0); if (!w && !s) return;
  const all = survRecAll(), key = survRecKey(), old = survRecGet(all, key) || { wave: 0, score: 0 };
  all[key] = { wave: Math.max(w, old.wave), score: Math.max(s, old.score) };
  try { localStorage.setItem(SVREC_KEY, JSON.stringify(all)); } catch (e) { /* stockage refusé : la partie ne compte pas */ }
}
/* Fin de la partie (survEndFill, matchPay), une fois : wave et score vrais pour ce qui vient de tomber, comparé aux records d'avant la partie
   (SVSC.base : ceux de la partie sont écrits au fil des vagues). La première partie d'une clé ne bat rien, elle pose le record ; old : celui d'avant */
function survRecCheck() {
  if (SVSC.rec) return SVSC.rec;
  const key = survRecKey(), old = survRecGet(SVSC.base, key), w = Math.max(0, SVSTAT.bestWave | 0), s = Math.max(0, SVSTAT.score | 0);
  SVSC.rec = { key, old, wave: !!old && w > old.wave, score: !!old && s > old.score };
  survRecSave();
  return SVSC.rec;
}
/* Le bandeau de l'écran de fin quand un record tombe : une tuile sur toute la largeur de la grille, aux couleurs de l'XP (la tuile du record
   battu en prend le filet) */
function survRecRibbon(R) {
  survRecCss();
  return R && (R.wave || R.score) ? `<div class="st sv-rec"><span>${esc(_t('Nouveau record'))}</span></div>` : '';
}
/* Les styles de ce bandeau et de la ligne « Record à battre » (survRecLine, 09ib-survie-bilan.js) */
function survRecCss() {
  if (!document.getElementById('survRecCss')) {
    const st = document.createElement('style'); st.id = 'survRecCss';
    st.textContent = '#endStats .sv-rec{grid-column:1/-1;flex-direction:row;align-items:center;justify-content:center;padding-top:6px;padding-bottom:6px;background:var(--acc);border-color:var(--acc)}'
      + '#endStats .sv-rec span{overflow:visible;white-space:normal;text-align:center;font-size:var(--fs-s);letter-spacing:.12em;color:var(--acc-ink)}'
      + '#endStats .st.rec{border-color:var(--acc-line);box-shadow:inset 0 3px 0 var(--acc)}#endStats .st.rec b{color:var(--acc)}'
      + '#endStats .sv-old{grid-column:1/-1;flex-direction:row;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:2px 12px;padding-top:6px;padding-bottom:6px}#endStats .sv-old b{margin:0;font-size:var(--fs-m)}';
    document.head.appendChild(st);
  }
}

/* ---------- Tableau des scores (09-game.js) et état publié (09c-net.js) ---------- */
/* En survie : le score de la partie (le sien ; celui d'un autre joueur, tel qu'il le publie) ; ailleurs, celui du mode */
function survBoardScore(x) { return MATCH.mode !== 'zombie' ? x.score : x === PL.ent ? SVSTAT.score : x.svScore | 0; }
/* Les éliminations et les morts abattus */
function survBoardKills(x) { return x.kills + (x.zKills | 0); }
/* Le chiffre d'un camp : en survie, les morts abattus de ses survivants (L : sa liste) ; ailleurs, son score */
function survBoardTeam(t, L) { return MATCH.mode === 'zombie' ? L.reduce((s, x) => s + survBoardKills(x), 0) : MATCH.score[t]; }
/* L'état publié par chaque joueur (netPresence), en survie : ses morts abattus et son score */
function survPresOut(e, p) {
  if (MATCH.mode !== 'zombie') return;
  p.zk = e.zKills | 0;
  // (ses fois à terre, ses relevés et ses planches : les colonnes du tableau, 09ib-survie-bilan.js)
  if (e === PL.ent) { p.zs = SVSTAT.score | 0; p.zx = [SVSTAT.downs, SVSTAT.revives, SVSTAT.boards]; }
  // la bourse d'un invité et la dernière réponse de l'hôte qu'il a appliquée (09ib-survie-boutiques.js)
  shopPresOut(e, p);
}
/* ... et reçu d'un autre joueur (netApply) : un autre survivant dans la partie la range parmi les records en équipe */
function survPresIn(e, P) {
  e.zKills = clamp(P.zk | 0, 0, 1e6); e.svScore = clamp(P.zs | 0, 0, 1e8);
  if (Array.isArray(P.zx)) { const S = e.svSt || (e.svSt = {}); S.downs = clamp(P.zx[0] | 0, 0, 9999); S.revives = clamp(P.zx[1] | 0, 0, 9999); S.boards = clamp(P.zx[2] | 0, 0, 9999); }
  shopPresIn(e, P);
  if (SV.on && MATCH.mode === 'zombie') SVSC.team = true;
}
