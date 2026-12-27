/* ==========================================================================
   SURVIE : LES CHIFFRES DE LA PARTIE, EN PAUSE, AU TABLEAU ET À LA FIN (Breachline 6.5.0)
   La pause montrait en survie les tuiles des autres modes : « Temps restant 16666666:36 » (le chrono de la survie vaut un milliard de secondes),
   Alpha 0 contre Bravo 0, et zéro élimination après soixante morts abattus. Elle a ici ses propres tuiles (survPauseHtml, survPauseTick) : la
   vague et ce qu'il en reste, les points et le matériel, sa partie, sa classe, le record à battre avec ces réglages.
   Les tableaux (touche des scores : survBoardHtml ; résultats : survEndBoard) ont les colonnes de la survie à la place des morts, du ratio et des
   aides, qui n'y voulaient rien dire : morts abattus, fois à terre, équipiers relevés, planches clouées. Chaque joueur publie les siennes
   (survPresOut, 09ib-survie-score.js) ; celles des compagnons du solo sont tenues ici (survMateStat).
   ========================================================================== */
/* Un chiffre d'un survivant (downs, revives, boards) : les siens dans SVSTAT, ceux d'un autre joueur ou d'un compagnon dans son svSt. Un compagnon
   n'attend pas à terre qu'on le relève : ses chutes sont ses morts */
function survBoardStat(x, k) { return x === PL.ent ? SVSTAT[k] | 0 : k === 'downs' && !x.isRemote ? x.deaths | 0 : x.svSt ? x.svSt[k] | 0 : 0; }
/* Un compagnon (bot allié du solo) relève ou cloue : compté pour le tableau (survStat, 09ia-survie.js) */
function survMateStat(e, k) { if (e.isZombie || (k !== 'revives' && k !== 'boards')) return; const S = e.svSt || (e.svSt = { revives: 0, boards: 0 }); S[k]++; }

/* ---------- Tableaux ---------- */
const survHeads = () => `<th>${_t('Nom')}</th><th>${_t('Score')}</th><th>${_t('Abattus')}</th><th>${_t('Fois à terre')}</th><th>${_t('Relevés')}</th><th>${_t('Planches')}</th>`;
const survCells = (x) => `<td>${fmtNum(survBoardScore(x))}</td><td>${survBoardKills(x)}</td><td>${survBoardStat(x, 'downs')}</td><td>${survBoardStat(x, 'revives')}</td><td>${survBoardStat(x, 'boards')}</td>`;
/* Le total d'un tableau, avec son nom (jusqu'à la 6.5.1, le chiffre seul : « Survivants 0 » au-dessus de deux survivants debout) */
const survSum = (L) => `<b><small>${_t('Morts abattus')}</small> ${survBoardTeam(0, L)}</b>`;
/* Le tableau de la touche des scores : un seul camp, les survivants, et le total des morts abattus */
function survBoardHtml() {
  const L = boardList(PL.ent.team);
  return `<caption class="ally"><span>${_t('Survivants')}</span>${survSum(L)}</caption><thead><tr>${survHeads()}</tr></thead><tbody>${L.map((x) => `<tr class="${x.isPlayer ? 'me' : ''}${x.alive && !x.downed ? '' : ' dead'}"><td>${esc(boardName(x))}</td>${survCells(x)}</tr>`).join('')}</tbody>`;
}
/* Celui de l'écran de résultats (colonne de gauche, la seconde n'existe pas) */
function survEndBoard() {
  const me = PL.ent, L = boardList(me.team), mvp = L.length > 1 && survBoardScore(L[0]) > 0 ? L[0] : null; // (partie arrêtée avant le premier point : personne)
  $('endC0').className = 'eb-cap ally';
  $('endC0').innerHTML = `<span><span>${_t('Survivants')}</span></span>${survSum(L)}`;
  $('endT0').innerHTML = `<thead><tr><th>#</th>${survHeads()}</tr></thead><tbody>${L.map((x, k) => `<tr class="${x.isPlayer ? 'me' : ''}"><td>${k + 1}</td><td><span>${esc(boardName(x))}</span>${x === mvp ? ` <em class="mvp">MVP</em>` : ''}</td>${survCells(x)}</tr>`).join('')}</tbody>`;
  return { rank: L.indexOf(me) + 1, total: L.length };
}

/* ---------- Records ---------- */
/* Un record en clair : « vague 8, 4 720 points » */
function survRecText(o) { return _tn(o.wave, '{0} vague, {1} points', '{0} vagues, {1} points', fmtNum(o.score)); }
/* Sous les résultats, quand aucun record ne tombe : celui de ces réglages (carte, difficulté, seul ou en équipe, limite), qui reste à battre */
function survRecLine(R) {
  if (!R || !R.old || !(R.old.wave || R.old.score)) return '';
  survRecCss();
  return `<div class="st sv-old"><span>${esc(_t('Record à battre avec ces réglages'))}</span><b>${esc(survRecText(R.old))}</b></div>`;
}

/* ---------- Pause ---------- */
/* Les tuiles de la pause en survie, avec les classes de celles des autres modes (shell.html) ; art : l'illustration de la carte */
function survPauseHtml(m, art) {
  const lim = SV.limit ? _t('Survie, {0} vagues à tenir', SV.limit) : _t('Survie, sans fin');
  const rec = survRecGet(SVSC.base, survRecKey());
  return `<div class="ps-map sv">${art ? `<img class="mapart" alt="" decoding="async" src="${art}">` : ''}<div class="ps-mt"><b>${esc(m.name)}</b><span>${lim}</span><span>${esc(DIFF[SV.diff] ? DIFF[SV.diff].name : '')} · ${withWho()}</span></div></div>
    <div class="ps-card ps-score sv"><p class="lbl">${_t('Vague en cours')}</p><div class="ps-teams">
      <div class="ps-t a"><span data-ps="wl"></span><b data-ps="w"></b><i class="ps-bar"><i data-ps="wb"></i></i></div>
      <div class="ps-t b"><span data-ps="nl"></span><b data-ps="n"></b><i class="ps-bar"><i data-ps="nb"></i></i></div></div></div>
    <div class="ps-card ps-time"><p class="lbl">${_t('Points')}</p><b class="ps-big" data-ps="pts"></b><p class="ps-rank" data-ps="mat"></p></div>
    <div class="ps-card ps-me"><p class="lbl">${_t('Votre partie')}</p><div class="ps-kd n4"><div><b data-ps="k"></b><span>${_t('Abattus')}</span></div><div><b data-ps="h"></b><span>${_t('À la tête')}</span></div><div><b data-ps="d"></b><span>${_t('Fois à terre')}</span></div><div><b data-ps="sc"></b><span>${_t('Score')}</span></div></div>
      <p class="ps-rank">${rec && (rec.wave || rec.score) ? _t('Record à battre avec ces réglages : {0}', `<b>${esc(survRecText(rec))}</b>`) : esc(_t('Aucun record encore avec ces réglages'))}</p></div>
    <div class="ps-card ps-cls"><p class="lbl">${_t('Classe')}</p><b data-ps="cls"></b><span data-ps="next"></span></div>`;
}
/* Ses chiffres, quatre fois par seconde (en ligne la partie continue derrière) */
function survPauseTick(E) {
  if (!E.pts) return;
  const prep = SV.phase === 'prep', ext = SV.phase === 'extract', left = SV.toSpawn + zombiesUp().length, C = SV.comp ? SV.comp.n + SV.comp.brutes : SV.most; // (SV.comp : chez l'hôte seulement)
  hudText(E.wl, prep && SV.wave ? _t('Vague tenue') : ext ? _t('Extraction') : _t('Vague'));
  hudText(E.w, ext ? SV.limit || SV.wave : prep && !SV.wave ? 1 : SV.wave);
  hudStyle(E.wb, 'transform', `scaleX(${SV.limit ? clamp((prep ? SV.wave : SV.wave - 1) / SV.limit, 0, 1) : 1})`);
  hudText(E.nl, prep ? _t('Suivante dans') : _t('Morts restants'));
  // (l'extraction envoie des morts sans compter)
  hudText(E.n, prep ? _t('{0} s', Math.max(0, Math.ceil(SV.t))) : ext ? zombiesUp().length : left);
  hudStyle(E.nb, 'transform', `scaleX(${prep ? clamp(SV.t / 25, 0, 1) : ext ? 1 : C > 0 ? clamp(left / C, 0, 1) : 0})`);
  hudText(E.pts, fmtNum(SVSTAT.points));
  hudText(E.mat, _tn(SURV_RES.planks, '{0} planche', '{0} planches') + (SURV_RES.metal ? ', ' + _tn(SURV_RES.metal, '{0} tôle', '{0} tôles') : ''));
  hudText(E.k, SVSTAT.kills); hudText(E.h, SVSTAT.heads); hudText(E.d, SVSTAT.downs); hudText(E.sc, fmtNum(SVSTAT.score));
  hudText(E.cls, cls(PL.classIdx).name);
  hudText(E.next, Settings.loadout !== PL.classIdx ? _t('Puis {0} à la prochaine réapparition', cls(Settings.loadout).name) : survRoleName(survRoleOf(PL.ent)));
}
