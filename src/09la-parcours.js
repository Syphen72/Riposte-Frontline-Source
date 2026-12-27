/* ==========================================================================
   LE PARCOURS D'UNE PARTIE : LA PAUSE, LA SORTIE, LA SUITE (Breachline 6.5.0)
   Pause : en solo, la partie s'arrête vraiment (matchTick rend 0, 09-game.js : ni bots, ni morts, ni chrono) et se tait (pauseHold). De la
   version 2.4.0 à la 6.4.0 elle continuait derrière un menu qui disait « Partie en pause » : un joueur parti répondre au téléphone revenait
   mort, ou devant l'écran de défaite. En ligne elle continue, et le menu le dit. L'onglet caché ou la fenêtre quittée mettent le solo en pause.
   Sortie : quitter demande deux appuis (quitPress) et ne fait plus perdre la partie. Ce qu'elle vaut est payé une seule fois (matchPay), à
   l'écran de fin comme en quittant ; la survie quittée en solo passe par son écran de résultats, avec son record. Une page fermée, rechargée
   ou tuée par le téléphone en pleine partie garde aussi ce qu'elle valait (matchKeep, écrit par arsFlush, 06r-arsenal.js).
   Suite : aucun minuteur sur les résultats du solo, et « Carte suivante » enchaîne sans repasser par les menus.
   Garde : une erreur dans un morceau du jeu ne fige plus l'image (safe) ; elle est notée une fois, le reste continue.
   ========================================================================== */
const PARC = { paid: true, cut: false, ask: false, askT: 0, endMax: 0, endT: 0, drawT: 0, cw: 0, ch: 0, away: false }; // cut : l'hôte est parti ou la liaison est perdue (netLost, 09c-net.js), le joueur n'a pas abandonné ; away : la fenêtre ou la souris a été quittée pendant la relecture d'une mort ('esc' : Échap)

/* ---------- Pause ---------- */
/* La partie solo est arrêtée derrière le menu pause */
function soloPaused() { return MATCH.state === 'paused' && !MATCH.online; }
/* L'image derrière la pause du solo est figée, et presque noire sous le menu (shell.html, #pause) : elle n'est redessinée que dans la seconde qui suit
   l'ouverture, un clic, une touche ou un changement de taille, et tant que les options sont ouvertes (leurs réglages se voient derrière). Le reste du
   temps le processeur graphique se repose, et le menu répond aussi vite sur une machine modeste (dessinée à plein régime, elle l'y faisait ramer) */
function pauseStir() { PARC.drawT = performance.now() + 1000; }
function pauseDraws(now) {
  const c = renderer.domElement;
  if (c.width !== PARC.cw || c.height !== PARC.ch) { PARC.cw = c.width; PARC.ch = c.height; pauseStir(); }
  return (UI.pm === 'options' && soloPaused()) || now < PARC.drawT;
}
/* Les résultats du solo, et ceux d'une partie en ligne dont l'hôte est parti, restent tant qu'on veut, derrière un voile presque noir : au bout de 15 s, la
   carte n'y est plus redessinée (un téléphone posé là chauffait et se vidait pour une image que personne ne voit) */
function endStill(now) { return MATCH.state === 'ended' && (!MATCH.online || endAlone()) && now > PARC.endT; }
for (const ev of ['click', 'keydown', 'pageshow']) addEventListener(ev, () => { if (soloPaused()) pauseStir(); }, true);
/* Le son et le HUD de la partie s'éteignent avec la pause du solo et reviennent à la reprise (ses chiffres sont dans les tuiles de la pause ; derrière,
   ils se lisaient en double à travers le voile). Les sons du menu passent à côté (uiOut, 05-audio.js). Les annonces en attente ne sont pas perdues,
   contrairement au retour aux menus (sfxGate) */
function pauseHold(off) {
  $('hud').classList.toggle('held', off);
  if (!AU.ready) return;
  const t = AU.ctx.currentTime;
  // les annonces en attente (annTick, 05a-sfx.js) se taisent avec le reste : leur heure recule de la durée de la pause
  if (off) ANN.held = t; else if (ANN.held) { const d = t - ANN.held; ANN.held = 0; for (const a of ANN.q) { a.t += d; a.at += d; } }
  for (const p of [AU.world.gain, AU.wpnG.gain, AU.hud.gain]) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(off ? 0 : 1, t + (off ? 0.08 : 0.25)); }
}
/* Onglet caché : le solo se met en pause, et le contexte audio s'endort tant que la page n'est pas revenue. En ligne la partie continue (l'hôte la
   fait tourner pour tous) et le son avec elle */
function pageHidden() {
  if (MATCH.state === 'menu') return;
  if (MATCH.state === 'playing' && (TOUCH.on || !MATCH.online)) pauseGame();
  if (!MATCH.online && AU.ctx && AU.ctx.state === 'running') AU.ctx.suspend().catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pageHidden(); else { audioWake(); pauseStir(); } });
/* Fenêtre quittée sans que l'onglet soit caché (une autre fenêtre par-dessus, à la manette ou sans capture de la souris) : pause en solo. Un instant
   plus tard, pour ne pas confondre avec le passage en plein écran, qui rend le focus aussitôt */
addEventListener('blur', () => {
  if (MATCH.state === 'killcam' && !MATCH.online && !TOUCH.on) PARC.away = PARC.away || true; // (pendant la relecture : à son retour en jeu, endKillcam)
  if (MATCH.state !== 'playing' || MATCH.online || TOUCH.on) return;
  setTimeout(() => { if (MATCH.state === 'playing' && !MATCH.online && !document.hasFocus()) pauseGame(); }, 250);
});

/* ---------- Ce que vaut la partie ---------- */
/* Une partie est en cours, pas encore payée */
function matchLive() { return !PARC.paid && ['playing', 'paused', 'killcam', 'finish'].includes(MATCH.state); }
/* Paye la partie, une seule fois : le record de survie et, sans compte, l'XP gardée sur l'appareil. result : win, loss, draw, ou quit (quittée avant la
   fin : tout ce qui a été gagné, sans la prime de partie finie) */
function matchPay(result) {
  const cut = PARC.cut && result === 'quit'; PARC.cut = false;
  if (PARC.paid) return;
  PARC.paid = true;
  if (survOn()) survRecCheck();
  carr(); // (lu avant que l'XP de cette partie ne compte : un nouveau joueur passait pour un ancien, 09jc-carriere.js)
  arsLocalXp(result);
  carrAdd(cut ? 'cut' : result, ARS.gain ? ARS.gain.xp : 0); // les chiffres du Profil (09jc-carriere.js)
  ARS.mid = 0; // (payée : sa part ne se retire plus de ce qu'un autre onglet range, arsRelire)
  netLevelSync(); // sans compte aussi, un niveau gagné est annoncé au salon (avec un compte : acctChanged, 09j-compte.js)
}
/* La page se cache ou se ferme en pleine partie : le record de survie est écrit tout de suite, et l'XP de la partie jusqu'ici est rendue pour être
   écrite avec la sauvegarde (arsFlush). Rien n'est clos en mémoire : si la partie continue, sa vraie fin récrit le tout */
function matchKeep() {
  if (!matchLive()) return 0;
  if (survOn()) survRecSave();
  if (ACCT.user) return 0;
  const xp = arsLiveXp(); carrAdd('quit', xp, true);
  return xp;
}

/* ---------- Quitter ---------- */
/* Une survie en solo où l'on a tenu ou abattu quelque chose : la quitter montre ses résultats */
function survWorth() { return survOn() && !MATCH.online && SV.phase !== 'over' && (SVSTAT.bestWave > 0 || SVSTAT.kills > 0); }
/* Le bouton de sortie du menu pause : son nom, et ce qui arrive si l'on quitte ; au second appui demandé, il change de texte */
function quitDraw() {
  const b = $('quitBtn'), name = b.firstElementChild, sub = b.lastElementChild;
  b.classList.toggle('ask', PARC.ask);
  const host = MATCH.online && NET.role === 'host';
  // (l'hôte qui confirme arrête la partie des autres : la question le redit)
  if (PARC.ask) { name.textContent = _t('Confirmer ?'); sub.textContent = host ? _t('Elle s\u0027arrête pour tout le monde') : _t('Appuyez encore pour quitter'); return; }
  if (MATCH.online) {
    name.textContent = host ? _t('Terminer la partie') : _t('Retour au salon');
    sub.textContent = host ? _t('Elle s\u0027arrête pour tout le monde') : _t('La partie continue sans vous');
    return;
  }
  const w = survWorth(), xp = ACCT.user ? 0 : arsLiveXp();
  name.textContent = w ? _t('Terminer la survie') : _t('Quitter le match');
  sub.textContent = w ? _t('Vos résultats et votre record sont gardés') : xp > 0 ? _t('Vos {0} XP sont gardés', fmtNum(xp)) : '';
}
function quitReset() { clearTimeout(PARC.askT); if (!PARC.ask) return; PARC.ask = false; if (MATCH.state === 'paused') quitDraw(); }
/* Premier appui : la question, qui s'efface au bout de 4 s ; second appui : on quitte (survOver depuis la pause : matchFinish l'accepte, et ne redemande
   pas la souris comme le ferait une reprise) */
function quitPress() {
  if (!PARC.ask) { PARC.ask = true; clearTimeout(PARC.askT); PARC.askT = setTimeout(quitReset, 4000); quitDraw(); return; }
  clearTimeout(PARC.askT); PARC.ask = false;
  if (survWorth()) survOver('stop'); else toMenu();
}

/* ---------- Écran de résultats ---------- */
/* La carte suivante de la liste qui accueille le mode de la partie ('' : il n'y en a pas d'autre) */
function nextMapId() {
  const L = MAPS.filter((m) => m.ok && modeMapOk(MATCH.mode, m.id)), i = L.findIndex((m) => m.id === CURMAP.id);
  return L.length > 1 ? L[(i + 1) % L.length].id : '';
}
function endReplay(map) {
  if (map && map !== Settings.map) { Settings.map = map; soloKeep(); saveSettings(); }
  toMenu('solo'); menuLaunch({ online: false, map: Settings.map, deploy: () => startMatch() });
}
/* Résultats d'une partie en ligne dont le salon n'existe plus (netLost, 09c-net.js) */
function endAlone() { return !!MATCH.online && !NET.on && !SRV.on; }
/* Les boutons du bas : en solo, Menu principal, Carte suivante et Rejouer, sans minuteur (personne n'attend) ; en ligne, le retour au salon et son
   minuteur, qui laisse le temps de lire à qui touche l'écran (endStay) ; le salon fermé, la raison et Menu principal */
function endButtons() {
  const on = !!MATCH.online, seul = endAlone(), nx = on ? '' : nextMapId();
  $('againBtn').textContent = seul ? _t('Menu principal') : on ? _t('Retour au salon') : _t('Rejouer');
  if (seul) { $('endTimer').textContent = NET.status; clearAircraft(); clearRockets(); } // (comme les résultats du solo : endMatch)
  $('end').querySelector('.end-tbar').classList.toggle('hidden', seul);
  $('menuBtn').classList.toggle('hidden', on);
  $('nextBtn').classList.toggle('hidden', !nx);
  if (nx) { $('nextBtn').dataset.map = nx; $('nextBtn').title = mapById(nx).name; $('nextMap').textContent = mapById(nx).name; }
  $('end').querySelector('.end-time').classList.toggle('hidden', !on);
}
/* En ligne, le joueur lit ses résultats (toucher, molette, touche) : le retour au salon attend au moins 15 s de plus, 60 s en tout au plus */
function endStay() {
  if (MATCH.state !== 'ended' || !MATCH.online || PARC.endMax <= 0) return;
  const t = Math.min(END_SECONDS, PARC.endMax); if (t <= END.t + 1) return;
  PARC.endMax -= t - END.t; END.t = t; END.shown = -1;
  const bar = $('end').querySelector('.end-tbar i'); bar.style.animation = 'none'; void bar.offsetWidth; $('end').style.setProperty('--es', t + 's'); bar.style.animation = '';
}
for (const ev of ['pointerdown', 'wheel', 'keydown']) addEventListener(ev, endStay, { passive: true });

/* ---------- Garde ---------- */
/* Une erreur dans un morceau de l'image (un bot, une série, le HUD) faisait sauter tout le reste, dessin compris : l'horloge tournait devant une
   image figée jusqu'au rechargement de la page. Chaque morceau de matchTick et de frame passe par ici. La première erreur de chaque nom part
   au journal (gpuLog) et à la console ; si un morceau échoue 60 images de suite, le joueur en est prévenu, une fois. Les bancs posent
   window.GAME_STRICT (tools/dev/visual/common.js) : l'erreur y passe telle quelle, sans quoi la garde cacherait une régression */
const SAFE = { n: new Map(), seen: new Set(), told: false };
function safe(k, fn, a, b) {
  try { const r = fn(a, b); if (SAFE.n.size) SAFE.n.delete(k); return r; } catch (e) { return safeFail(k, e); }
}
function safeFail(k, e) {
  if (window.GAME_STRICT) throw e;
  const n = (SAFE.n.get(k) || 0) + 1; SAFE.n.set(k, n);
  if (!SAFE.seen.has(k)) { SAFE.seen.add(k); gpuLog(`erreur (${k}) ${e && e.message}`); console.error(`[${k}]`, e); }
  if (n === 60 && !SAFE.told) { SAFE.told = true; try { hudMsg(_t('Un problème est survenu, la partie continue'), 'enemy', 4); } catch (x) { /* le HUD lui-même */ } }
  return undefined;
}
/* Un soldat ou un mort dont la mise à jour échoue (botsTick) : les autres continuent. Au bout de 30 images de suite, il est retiré du jeu : un mort est
   rangé, sans quoi la vague ne finirait jamais ; un bot réapparaît ailleurs */
function botFail(e, err) {
  safeFail(e.isZombie ? 'mort' : 'bot', err);
  e.failN = (e.failN | 0) + 1; if (e.failN < 30) return;
  e.failN = 0;
  try { if (e.isZombie) zombieStow(e); else if (!e.isRemote) { e.alive = false; e.respawnT = 3; e.path = null; e.target = null; e.model.rag = null; e.model.root.visible = false; } } catch (x) { /* rien de plus à faire */ }
}
