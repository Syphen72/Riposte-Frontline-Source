/* ==========================================================================
   LE PROFIL SANS COMPTE (Breachline 6.5.0)
   Sans serveur de comptes, l'écran Profil disait « La progression n'est pas enregistrée » avec un bouton Réessayer qui ne pouvait rien : c'était
   faux (le niveau, les armes, les défis et les records de survie sont gardés dans le navigateur) et sans issue. Il montre maintenant ce que
   l'appareil sait du joueur, avec les blocs du Profil d'un compte (acctStatsHtml, 09j-compte.js) :
   - son nom en ligne, à changer ici, son niveau, la prochaine classe personnalisée, un bouton pour jouer ;
   - ses chiffres et ses dernières parties (CARR), comptés à la fin de chaque partie ou quand on la quitte (carrAdd, appelé par matchPay,
     09la-parcours.js), avec les mêmes champs que le serveur (acctStatsHtml les lit tels quels) ;
   - ses meilleures armes et ce que leur niveau suivant débloque (06r-arsenal.js), les défis les plus avancés (06s-defis.js), ses records de
     survie (09ib-survie-score.js).
   La survie est comptée à part (z) : ses morts abattus ne sont pas des éliminations, et tomber à la vague 12 n'est pas une défaite. Seul le temps joué
   additionne les deux.
   ========================================================================== */
const CARR_KEY = 'bl_carriere_v1', CARR_LAST = 8;
const CARR = { d: null, t: null, p: null }; // t : le texte rangé d'où vient d ; p : ce que la partie en cours y a déjà écrit (matchKeep)
const CARR_ST = ['matches', 'wins', 'kills', 'deaths', 'assists', 'shots', 'hits', 'headshots', 'bestStreak', 'seconds'], CARR_Z = ['runs', 'kills', 'wave', 'seconds'];
/* Ce qui est gardé : st (parties entre soldats), z (survie), r (dernières parties, la plus récente d'abord), old (le joueur avait déjà de l'XP
   quand le compte a commencé : l'écran le dit, sans quoi « 0 partie » au niveau 12 aurait l'air d'une perte). Tout est relu avec méfiance, et dès que le
   texte rangé a changé : le jeu ouvert dans un autre onglet y ajoute aussi ses parties */
function carr() {
  let t = CARR.t; try { t = localStorage.getItem(CARR_KEY); } catch (e) { /* lecture refusée : ce qu'on a en mémoire */ }
  if (CARR.d && (!t || t === CARR.t)) return CARR.d;
  let o = null; try { o = JSON.parse(t || 'null'); } catch (e) { /* illisible : on repart de zéro */ }
  CARR.t = t;
  const num = (x) => clamp(Math.floor(+x) || 0, 0, 1e9), d = { st: {}, z: {}, r: [], old: o ? !!o.old : ARS.px > 0 };
  for (const k of CARR_ST) d.st[k] = num(o && o.st && o.st[k]);
  for (const k of CARR_Z) d.z[k] = num(o && o.z && o.z[k]);
  if (o && Array.isArray(o.r)) for (const m of o.r.slice(0, CARR_LAST)) {
    if (!m || typeof m !== 'object' || !hasKey(MAP_DEFS, m.map) || !hasKey(MODES, m.mode)) continue;
    d.r.push({ map: m.map, mode: m.mode, online: !!m.online, result: String(m.result || ''), wave: num(m.wave), kills: num(m.kills), deaths: num(m.deaths), xp: num(m.xp), played_at: Math.max(0, Math.floor(+m.played_at) || 0) });
  }
  return (CARR.d = d);
}
/* Une partie finie, ou quittée en route (result : win, loss, draw, quit, ou cut quand la partie en ligne s'est coupée) ; xp : ce qu'elle a rapporté. Rien sous 30 s, comme l'XP ; une partie
   quittée compte pour ses éliminations et son temps, pas comme une partie perdue. Avec un compte, c'est le serveur qui tient ces chiffres.
   keep : la page se cache ou se ferme en pleine partie (matchKeep). Ce qu'elle écrit alors est noté (CARR.p) et la vraie fin le remplace ; le reste est ce que
   la copie rangée contient à ce moment-là, parties d'un autre onglet comprises */
function carrAdd(result, xp, keep) {
  const me = PL.ent, dur = Math.floor(MATCH.time - ARS.t0); if (dur < 30 || ACCT.user) return;
  const d = JSON.parse(JSON.stringify(carr())), zombie = MATCH.mode === 'zombie', T = zombie ? d.z : d.st, p = CARR.p && CARR.p.id === ARS.mid ? CARR.p : null, at = Date.now();
  const a = zombie ? { runs: 1, kills: me.zKills | 0, seconds: dur } : { matches: result === 'quit' || result === 'cut' ? 0 : 1, wins: result === 'win' ? 1 : 0, kills: me.kills, deaths: me.deaths, assists: me.assists,
    shots: PL.shots | 0, hits: Math.min(PL.hits | 0, PL.shots | 0), headshots: Math.min(PL.hsKills | 0, me.kills), seconds: dur };
  for (const k in a) T[k] = Math.max(0, T[k] + a[k] - (p ? p.a[k] : 0));
  if (zombie) T.wave = Math.max(T.wave, SVSTAT.bestWave | 0); else T.bestStreak = Math.max(T.bestStreak, PL.bestStreak | 0);
  if (p) d.r = d.r.filter((m) => m.played_at !== p.at);
  d.r.unshift({ map: CURMAP.id, mode: MATCH.mode, online: !!MATCH.online, result, wave: zombie ? SVSTAT.bestWave | 0 : 0, kills: zombie ? me.zKills | 0 : me.kills, deaths: zombie ? SVSTAT.downs | 0 : me.deaths, xp: Math.max(0, xp | 0), played_at: at });
  d.r.length = Math.min(d.r.length, CARR_LAST);
  try { const t = JSON.stringify(d); localStorage.setItem(CARR_KEY, t); CARR.t = t; } catch (e) { if (keep) return; } // (stockage refusé : la vraie fin comptera pour la session)
  CARR.d = d; CARR.p = keep ? { id: ARS.mid, at, a } : null;
}

/* ---------- Puce du menu principal ---------- */
/* Le nom choisi par le joueur (pas celui tiré au hasard, « Soldat-123 »), sinon '' */
function carrName() { const n = NET.nick || ''; return n.replace(/-\d{3}$/, '') === _t('Soldat') || /^(Soldat|Soldier)-\d{3}$/.test(n) ? '' : n; }
function carrXp() { const l = playerLevel(), a = pxpForLevel(l), b = pxpForLevel(l + 1); return { level: l, into: Math.max(0, Math.floor(ARS.px - a)), need: l >= 100 ? 0 : b - a }; }
function carrChip(chip) {
  const L = carrXp(), n = carrName();
  chip.classList.remove('out');
  $('acctAv').innerHTML = `<span>${AC_SILHOUETTE}</span><i>${L.level}</i>`;
  $('acctName').textContent = n || _t('Profil');
  $('acctSub').textContent = L.need ? _t('Niveau {0}, {1} / {2} XP', L.level, fmtNum(L.into), fmtNum(L.need)) : _t('Niveau {0}', L.level);
  chip.setAttribute('aria-label', n ? _t('Profil de {0}, niveau {1}', n, L.level) : _t('Profil, niveau {0}', L.level));
}

/* ---------- Écran Profil ---------- */
const carrBar = (f) => `<div class="ac-bar"><i style="transform:scaleX(${clamp(f, 0, 1).toFixed(3)})"></i></div>`;
/* Une carte de la colonne de droite : son titre, un bouton qui mène à l'écran concerné, son contenu */
const carrCard = (title, go, label, html) => `<div class="card cr-card"><div class="cr-h"><h3 class="lbl">${title}</h3><button class="link" type="button" data-cr="${go}">${label}</button></div>${html}</div>`;
/* Une ligne : image (facultative), nom, valeur à droite, barre, précision dessous */
const carrRow = (img, name, val, f, sub) => `<div class="cr-row${img ? ' im' : ''}">${img}<div class="cr-tx"><div class="cr-l"><b>${name}</b><span>${val}</span></div>${f === null ? '' : carrBar(f)}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
/* Ses armes : les plus montées, et ce que le prochain niveau utile débloque */
function carrGuns() {
  const L = Object.keys(WEAPONS).filter((id) => (ARS.wxp[id] || 0) > 0).sort((a, b) => ARS.wxp[b] - ARS.wxp[a]).slice(0, 4);
  if (!L.length) return `<p class="hint">${_t('Chaque élimination fait monter l\u0027arme que vous avez en main. Ses niveaux débloquent accessoires, camouflages et d\u0027autres armes.')}</p>`;
  return L.map((id) => {
    const I = wLevelInfo(id), nx = arsNextUnlock(id);
    return carrRow(thumbImg(WEAPONS[id]), WEAPONS[id].name, _t('Niveau {0}', I.level), I.need ? I.into / I.need : 1, nx ? _t('{0} au niveau {1}', esc(nx.name), nx.level) : _t('Tout est débloqué'));
  }).join('');
}
/* Les défis les plus avancés, chacun avec la tenue qu'il fait gagner */
function carrDefis() {
  const L = DEFIS.map((d) => ({ d, n: defiCount(d.id) })), done = L.filter((x) => x.n >= x.d.goal).length;
  const best = L.filter((x) => x.n < x.d.goal).sort((a, b) => b.n / b.d.goal - a.n / a.d.goal || a.d.goal - b.d.goal).slice(0, 3); // (à égalité, au début, les plus courts)
  return best.map(({ d, n }) => carrRow('', esc(d.label), `${n} / ${d.goal}`, n / d.goal, _t('Tenue {0}', esc(SKINS[d.skin].name)))).join('')
    + `<p class="hint">${done === DEFIS.length ? _t('Tous les défis sont accomplis.') : _tn(done, '{0} défi accompli sur {1}', '{0} défis accomplis sur {1}', DEFIS.length)}</p>`;
}
/* Les records de survie, un par carte et par réglage (carte, difficulté, avec ou sans équipier, limite), les meilleurs d'abord */
function carrSurv() {
  const all = survRecAll(), z = carr().z, L = [];
  for (const k of Object.keys(all)) {
    const [map, diff, team, limit] = k.split('|'), R = survRecGet(all, k); if (!R || !(R.wave || R.score) || !hasKey(MAP_DEFS, map)) continue;
    L.push({ map, diff: DIFF[diff] ? DIFF[diff].name : '', team: team === 'team', limit: +limit || 0, R });
  }
  if (!L.length) return `<p class="hint">${_t('Tenez une vague de survie et votre record s\u0027inscrira ici.')}</p>`;
  L.sort((a, b) => b.R.wave - a.R.wave || b.R.score - a.R.score);
  return L.slice(0, 4).map((x) => carrRow('', esc(mapById(x.map).name), _t('Vague {0}', x.R.wave), null, [x.diff, x.team ? _t('avec des équipiers') : _t('sans équipier'), x.limit ? _t('{0} vagues à tenir', x.limit) : _t('sans fin'), _t('{0} points', fmtNum(x.R.score))].filter(Boolean).join(', '))).join('')
    + (z.kills ? `<p class="hint">${_tn(z.kills, '{1} mort abattu en tout, en {2} de survie', '{1} morts abattus en tout, en {2} de survie', fmtNum(z.kills), AC_HM(Math.max(60, z.seconds)))}</p>` : ''); // (qui ne joue qu'à la survie n'a pas le bloc des chiffres, donc pas d'autre temps joué)
}
/* Dernières parties : comme acctGamesHtml (09j-compte.js), la survie avec sa vague au lieu d'une victoire ou d'une défaite ; seules les parties en ligne le
   disent (« solo » contredisait « avec des équipiers » dans les records) */
function carrGames(list) {
  const RES = { win: [_t('Victoire'), 'w'], loss: [_t('Défaite'), 'l'], draw: [_t('Égalité'), ''], quit: [_t('Abandon'), ''], cut: [_t('Interrompue'), ''] };
  const rows = list.map((m) => {
    const z = m.mode === 'zombie', [rl, rc] = z ? [m.result === 'win' ? _t('Extraction') : _t('Vague {0}', m.wave), m.result === 'win' ? 'w' : ''] : hasKey(RES, m.result) ? RES[m.result] : ['', ''];
    return `<tr><td>${esc(mapById(m.map).name)}</td><td>${esc(MODES[m.mode].btn)}${m.online ? ` <small>${_t('en ligne')}</small>` : ''}</td><td class="${rc}">${esc(rl)}</td><td>${fmtNum(m.kills)} / ${m.deaths}</td><td>${m.xp ? `+${fmtNum(m.xp)} XP` : ''}</td><td>${esc(fmtDate(new Date(m.played_at), { day: 'numeric', month: 'short' }))}</td></tr>`;
  }).join('');
  return `<table class="ac-recent"><thead><tr><th>${_t('Carte')}</th><th>${_t('Mode')}</th><th>${_t('Résultat')}</th><th>${_t('É / M')}</th><th>XP</th><th>${_t('Date')}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function carrRender(body, sub) {
  const D = carr(), L = carrXp(), S = D.st, slot = CUSTOM_UNLOCK.find((v) => v > L.level), me = skinMine(), played = S.matches > 0 || S.kills > 0 || S.deaths > 0;
  sub.textContent = _t('Gardé sur cet appareil');
  const next = slot ? _t('prochaine classe personnalisée au niveau {0}', slot) : _t('toutes les classes personnalisées sont ouvertes');
  body.innerHTML = `<div class="ac-cols cr">
    <div class="ac-main">
      <div class="card ac-top cr-top">
        <button class="cr-pic" type="button" data-cr="skins" title="${esc(_t('Changer de tenue'))}" aria-label="${esc(_t('Changer de tenue'))}">${AC_SILHOUETTE}${skinThumbImg(me)}<i>${L.level}</i></button>
        <div class="ac-id">
          <label class="cr-name"><span>${_t('Votre nom en ligne')}</span><input id="crName" maxlength="16" value="${esc(carrName())}" placeholder="${esc(NET.nick || _t('Soldat'))}" autocomplete="nickname" spellcheck="false"></label>
          <p>${_t('Niveau {0}', L.level)}${L.need ? `<span>${_t('{0} / {1} XP avant le niveau {2}', fmtNum(L.into), fmtNum(L.need), L.level + 1)}</span>` : `<span>${_t('Niveau maximal')}</span>`}</p>
          <div class="ac-bar" role="progressbar" aria-label="${esc(_t('Avancement vers le niveau suivant'))}" aria-valuemin="0" aria-valuemax="${L.need || 1}" aria-valuenow="${L.need ? L.into : 1}"><i style="transform:scaleX(${L.need ? (L.into / L.need).toFixed(3) : 1})"></i></div>
          <div class="ac-xp">${_t('{0} XP en tout, {1}', fmtNum(Math.floor(ARS.px)), next)}</div>
        </div>
        <button class="btn primary cr-go" type="button" data-cr="play" data-focus>${_t('Jouer')}</button>
      </div>
      ${played ? acctStatsHtml({ ...S, seconds: S.seconds + D.z.seconds }, true) : ''}
      <div class="card ac-games"><h3 class="lbl">${_t('Dernières parties')}</h3>${D.r.length ? carrGames(D.r) : `<p class="hint">${_t('Jouez une partie. Votre ratio, vos victoires et vos meilleures séries s\u0027afficheront ici.')}</p>`}
        ${D.old ? `<p class="hint">${_t('Vos parties sont comptées ici depuis la version 6.5.0. Votre niveau et vos armes gardent tout ce que vous aviez.')}</p>` : ''}</div>
    </div>
    <div class="ac-main">
      ${carrCard(_t('Vos armes'), 'classes', _t('Classes'), carrGuns())}
      ${carrCard(_t('Défis en cours'), 'skins', _t('Tenues'), carrDefis())}
      ${carrCard(_t('Records de survie'), 'surv', _t('Survie'), carrSurv())}
      <p class="hint cr-keep">${_t('Tout est gardé dans ce navigateur, sur cet appareil. Effacer les données du site efface aussi votre progression.')}${ACCT.none ? '' : ` <button class="link" type="button" id="acRetry">${_t('Réessayer de joindre les comptes')}</button>`}</p>
    </div></div>`;
  thumbsWantAll(body);
  for (const b of body.querySelectorAll('[data-cr]')) b.addEventListener('click', () => { sfxUi('click'); if (b.dataset.cr === 'surv') uiGo('survie'); else uiGo(b.dataset.cr); });
  $('crName').addEventListener('change', () => {
    // le champ du salon garde la règle des noms (longueur, filtre), l'annonce aux autres et la sauvegarde (netInit, 09c-net.js)
    const el = $('netName'); el.value = $('crName').value; el.dispatchEvent(new Event('change'));
    $('crName').value = carrName(); $('crName').placeholder = NET.nick; acctChip(); // (champ vidé ou nom refusé : le nom tiré au hasard, celui que les autres lisent)
  });
  $('crName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('crName').blur(); } });
  if ($('acRetry')) $('acRetry').addEventListener('click', async () => { sfxUi('click'); await acctLoad(); acctRender(); });
}
/* Les vignettes qui manquent encore sur cet écran, avant les autres de la file (09o-vitrine.js) */
function thumbsWantAll(root) {
  if (!VTHUMB.ready) return;
  for (const im of [...root.querySelectorAll('img[data-pend]')].reverse()) thumbsWant(im.dataset.thumb);
}
