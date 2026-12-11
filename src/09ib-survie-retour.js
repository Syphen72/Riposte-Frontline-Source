/* ==========================================================================
   SURVIE : DE RETOUR AU COMBAT (Breachline 6.4.0). Trois règles qui gardent toute l'équipe dans la partie.
   - Retour à la fin de la vague : un survivant mort revient dès que la vague est tenue (survRespawnAll, appelé par survWaveClear chez l'hôte
     et en solo ; un invité revient quand le paquet d'état lui dit que la vague est finie, survNetSnapIn), pour aider à rebarricader pendant
     la préparation. Mort pendant la préparation (un saignement qui finit, un souffle), il revient au début de la vague, comme avant. Les
     compagnons du solo aussi.
   - Appel de la vague : pendant la préparation, chaque survivant debout peut voter pour lancer la vague suivante, à la cloche de la ferme ou
     au pupitre de la sono de la galerie (les endroits des leurres, LURE.sites, 09ib-survie-leurres.js : lureActions y propose le vote à la
     place du leurre, qui n'attirerait personne avant la vague). Le vote donne un coup de cloche ou le carillon du pupitre, sans volée ni
     appel : aucun leurre, l'attente des leurres n'y perd rien. Quand tous les survivants debout ont voté, la préparation tombe à 5 s au plus
     et chaque votant gagne 10 points par seconde sautée (les secondes affichées), chez lui (survGive) ; seul, un vote suffit. Un survivant
     qui n'avait pas voté tombe ou s'en va : les votants debout suffisent. Le vote s'ouvre à plus de 5 s du départ et pour une préparation
     d'une minute au plus : une préparation plus longue est une préparation arrêtée (les bancs la gèlent avec SV.t = 1e9), l'endroit y garde
     son leurre.
   - Dernier carré : en équipe, quand un seul survivant reste debout, les autres à terre ou morts ; seul, la première fois de la vague que sa
     vie passe sous 25 ; pendant une vague ou la fuite, après ses 1,5 premières secondes (un invité mort pendant la préparation revient chez
     lui au début de la vague, l'hôte le voit mort un instant). Il dure 45 s au plus et finit quand un autre survivant est de nouveau debout
     (relevé), quand la vague est tenue (toute nouvelle phase), ou quand ce survivant tombe à son tour. Pendant ce temps, il prend 0,7 fois
     les dégâts des coups des morts, cloue, répare, remplit les objectifs et relève en 0,6 fois le temps, gagne ses points en double, et son
     écran se décolore (uDesat 0,35, sous le noir et blanc des réglages). Chacun n'en a qu'un par débâcle : le sien revient quand deux
     survivants sont de nouveau debout, ou à la vague suivante (seul : une fois par vague).
   Réseau (l'hôte décide) : un invité vote par 'sq' (a 'vote', o : le numéro de l'endroit dans LURE.sites) ; l'hôte vérifie la phase, la
   portée, qu'il est debout, qu'il n'a pas déjà voté (refus sans message : l'action n'est proposée qu'à portée). Le paquet d'état porte les
   votes et le dernier carré (survRetourNetOut, survRetourNetIn) :
     s.rd  un bit par survivant qui a voté. L'ordre des bits : les survivants de survHumans (le joueur et les joueurs distants, hors jeu
           exclus) triés par identifiant réseau (netIdOf, chaînes comparées par < et >, '' en tête) ; le bit i est celui du i-ème, chez
           l'hôte comme chez chaque invité, qui trie la même liste (30 survivants au plus) ; en préparation, -2 : la vague déjà appelée
           (l'invité la garde dans SVVOTE.w : devenu l'hôte, il ne rouvre pas le vote) ; -1 : le vote clos pour une autre raison (une carte
           tirée pas encore annoncée, plus une seconde à gagner : survVoteClos) ;
     s.ls  [identifiant réseau du survivant du dernier carré, dixièmes de seconde restants], ou 0.
   Les coups des morts se calculent chez l'hôte (zombieHit, 07g-zombies.js) : le 0,7 s'y applique, celui d'un invité part réduit dans 'zb'.
   Les points doublés (survPoints), les actions plus rapides (survToolK, survReviveAction) et la couleur se décident sur la machine du
   survivant, d'après l'état publié. Les annonces passent par survSay (09ib-survie-equipe.js), chacun les lit dans sa langue.
   ========================================================================== */
const SVRET_K = { voteT: 5, votePts: 10, voteMax: 60, voteDur: 0.5, voteWait: 1.5, lsT: 45, lsHp: 25, lsBite: 0.7, lsTool: 0.6, lsPts: 2, lsDesat: 0.35, lsFade: 0.4, lsGrace: 1.5 };
// set : les votants (chez l'hôte) ; rd : les bits reçus (chez un invité) ; n, need : votants debout, survivants debout ; mine, sentT : le vote
// d'un invité, publié par l'hôte ou demandé à l'instant ; w : la vague dont la préparation a été appelée (chez l'hôte, et chez un invité par
// s.rd -2) ; shut : le vote fermé par l'hôte (s.rd -1 ou -2, chez un invité)
const SVVOTE = { set: new Set(), rd: 0, n: 0, need: 0, mine: false, sentT: -99, w: -1, shut: false };
// who : le survivant du dernier carré ; t : le temps qu'il lui reste ; used : ceux qui ont eu le leur depuis que deux survivants étaient
// debout (ou depuis le début de la vague) ; ph, phT : la phase vue et son début ; k : la couleur qui s'en va (0 à 1) ; beatT : le battement
const SVCARRE = { who: null, t: 0, used: new Set(), ph: '', phT: 0, k: 0, beatT: 0 };
// el : le bandeau ; t : sa prochaine mise à jour ; key : ce qu'il montre ; ph : la phase vue (une nouvelle phase le refait tout de suite)
const SVRET_HUD = { el: null, t: 0, key: '', ph: '' };
const _srA = new V3();
survSayKeys(_tk('Votes pour lancer la vague, {0} sur {1}'), _tk('Vague appelée, elle arrive dans {0} s'), _tk('Vague appelée'));

/* ---------- Début de partie (survStart) ---------- */
function survRetourReset() {
  SVVOTE.set.clear(); SVVOTE.rd = 0; SVVOTE.n = 0; SVVOTE.need = 0; SVVOTE.mine = false; SVVOTE.sentT = -99; SVVOTE.w = -1; SVVOTE.shut = false;
  SVCARRE.who = null; SVCARRE.t = 0; SVCARRE.used.clear(); SVCARRE.ph = ''; SVCARRE.phT = 0; SVCARRE.k = 0; SVCARRE.beatT = 0;
  // l'arme du coup qui a mis le joueur à terre (survDownCheck), pour sa mort s'il saigne jusqu'au bout
  SURV_DOWN.lastW = '';
  // personne à terre au départ : une partie perdue à terre (seul, la défaite vient dès qu'on tombe sans adrénaline) gardait le drapeau du
  // joueur, et son image chez les autres ; rien ne le relevait (survStart ne remet que SURV_DOWN) : il rampait toute la partie suivante, ne
  // votait pas, comptait à terre partout (dernier carré, appel de la vague) et la vague 1 était perdue d'emblée
  for (const e of entities) if (e.isPlayer || e.isRemote) { e.downed = false; e.dnRev = false; }
  SVRET_HUD.el = null; SVRET_HUD.key = ''; SVRET_HUD.t = 0; SVRET_HUD.ph = '';
}
/* Chaque image (survTick, après la couleur de la partie), sur chaque machine : l'hôte décide (dernier carré, et votes toutes les 0,12 s),
   chacun en voit les effets */
function survRetourTick(dt) {
  if (survLocal()) survCarreHote(dt); else if (SVCARRE.who) SVCARRE.t = Math.max(0, SVCARRE.t - dt);
  survCarreLocal(dt);
  if (SVRET_HUD.ph !== SV.phase) { SVRET_HUD.ph = SV.phase; SVRET_HUD.t = 0; }
  if ((SVRET_HUD.t -= dt) <= 0) {
    SVRET_HUD.t = 0.12;
    if (survVoteOuvert()) survVoteCompte();
    if (survLocal()) survVoteHote();
    survRetourHud();
  }
}

/* ---------- Retour ---------- */
/* Le joueur mort revient (survRespawnAll chez l'hôte et en solo, survNetSnapIn chez un invité) : à la maison, ses armes pleines */
function survRevenir() {
  respawnPlayer();
  hudMsg(_t('De retour parmi les vivants'), 'xp', 3); sfxRetour();
}

/* ---------- Appel de la vague ---------- */
// le vote est ouvert : en préparation, plus de 5 s affichées, une minute au plus ; chez l'hôte, survVoteClos ne le ferme pas ; chez un invité,
// l'hôte ne l'a pas fermé (s.rd -1, ou -2 : la vague déjà appelée)
const survVoteOuvert = () => SV.on && SV.phase === 'prep' && Math.ceil(SV.t) > SVRET_K.voteT && SV.t <= SVRET_K.voteMax && (survLocal() ? !survVoteClos() : !SVVOTE.shut);
// chez l'hôte, le départ au plus tôt d'une vague appelée : dans 5 s, ou à la fin du pic en cours si sa carte est une carte à pic
const survVoteSol = () => Math.max(SVRET_K.voteT, survCardHoldLeft());
/* Chez l'hôte, le vote fermé pour cette préparation : la vague déjà appelée ; une carte tirée mais pas encore annoncée (on n'appelle pas une
   vague sans savoir ce qu'elle amène) ; plus une seconde à gagner. (6.4.0 : la préparation d'une carte à pic, remise à la fin du pic après un
   appel, rouvrait le vote, et chaque appel payait chaque votant, jusqu'à sept fois.) */
function survVoteClos() { return SVVOTE.w === SV.wave || (!!SVC.id && !SVC.show) || Math.ceil(SV.t) <= Math.ceil(survVoteSol()); }
// déjà voté ; un invité : aussi sa demande partie depuis moins de 1,5 s, le temps que l'hôte la publie
const survVoteFait = () => (survLocal() ? SVVOTE.set.has(PL.ent) : SVVOTE.mine || MATCH.time - SVVOTE.sentT < SVRET_K.voteWait);
const survVoteRien = () => {};
/* Les survivants dans l'ordre des bits de s.rd : triés par identifiant réseau */
function survVoteOrdre() {
  const L = survHumans();
  L.sort((a, b) => { const p = netIdOf(a), q = netIdOf(b); return p < q ? -1 : p > q ? 1 : 0; });
  return L;
}
/* Chez l'hôte : les bits des votants */
function survVoteBits() {
  if (!SVVOTE.set.size) return 0;
  const L = survVoteOrdre(); let b = 0;
  for (let i = 0; i < L.length && i < 30; i++) if (SVVOTE.set.has(L[i])) b |= 1 << i;
  return b;
}
/* Le compte : survivants debout qui ont voté (n), survivants debout (need) ; chez un invité, les votants sont les bits reçus */
function survVoteCompte() {
  const host = survLocal(), L = host ? survHumans() : survVoteOrdre();
  let n = 0, need = 0;
  for (let i = 0; i < L.length; i++) {
    const e = L[i]; if (!e.alive || e.downed) continue;
    need++;
    if (host ? SVVOTE.set.has(e) : i < 30 && (SVVOTE.rd >> i) & 1) n++;
  }
  SVVOTE.n = n; SVVOTE.need = need;
}
/* L'action d'un endroit de leurre pendant le vote (lureActions, 09ib-survie-leurres.js) : voter, ou le compte après son vote ; null hors du
   vote (l'endroit garde alors son leurre). Faites une fois par endroit, leur texte refait quand le compte change */
function survVoteAct(e, s) {
  if (!survVoteOuvert() || !e.alive || e.downed) return null;
  const i = LURE.sites.indexOf(s); if (i < 0) return null;
  if (!SVVOTE.need) survVoteCompte();
  const done = survVoteFait(), key = !done && SVVOTE.need <= 1 ? 0 : SVVOTE.n * 64 + SVVOTE.need + 1;
  let v = done ? s.voteW : s.vote;
  if (!v) {
    v = { k: done ? 'voteWait' : 'vote', o: i, x: s.x, y: s.y, z: s.z, pen: done ? 0.4 : 0, label: '', dur: done ? 0 : SVRET_K.voteDur, run: done ? survVoteRien : () => survVoteReq(i), key: -1 };
    if (done) s.voteW = v; else s.vote = v;
  }
  if (v.key !== key) {
    v.key = key;
    v.label = done ? _t('Vous avez voté, {0} sur {1}', SVVOTE.n, SVVOTE.need) : key ? _t('Voter pour lancer la vague ({0} sur {1})', SVVOTE.n, SVVOTE.need) : _t('Lancer la vague maintenant');
  }
  return v;
}
/* La touche, au bout de son demi-seconde : l'hôte (ou seul) vote tout de suite ; un invité demande ('sq') et entend son coup de cloche */
function survVoteReq(i) {
  const s = LURE.sites[i]; if (!s) return;
  if (survLocal()) { survVoteUse(PL.ent, i); return; }
  survNetReq('vote', i); SVVOTE.sentT = MATCH.time; sfxVoteSite(s);
}
/* Chez l'hôte : by vote à l'endroit i. Refus : hors du vote, pas un survivant debout, trop loin (la portée des actions, avec la marge d'un
   invité qui a bougé entre sa demande et son arrivée, comme lureUse), déjà voté. Vrai si le vote est compté */
function survVoteUse(by, i) {
  if (!SV.on || !survLocal() || !survVoteOuvert()) return false;
  const s = LURE.sites[i | 0];
  if (!s || !by || !by.alive || by.downed || by.off || !(by === PL.ent || by.isRemote) || SVVOTE.set.has(by)) return false;
  if (Math.abs(s.y - by.pos.y) > 1.6 || hyp(s.x - by.pos.x, s.z - by.pos.z) > BARR.reach + 1.1) return false;
  SVVOTE.set.add(by); survPub(); sfxVoteSite(s);
  survVoteCompte();
  if (!survVoteFin()) survSay(_tk('Votes pour lancer la vague, {0} sur {1}'), [SVVOTE.n, SVVOTE.need], 'xp');
  return true;
}
/* Chez l'hôte : tous les survivants debout ont voté ? La préparation tombe à 5 s au plus (ou à la fin du pic d'une carte à pic, survVoteSol),
   chaque votant encore dans la partie gagne 10 points par seconde sautée, et le vote est clos jusqu'à la préparation suivante. Vrai si le vote
   est fini */
function survVoteFin() {
  if (!SVVOTE.set.size || !survVoteOuvert()) return false;
  const H = survHumans(); let up = 0;
  for (const e of H) if (e.alive && !e.downed) { up++; if (!SVVOTE.set.has(e)) return false; }
  if (!up) return false;
  const sol = survVoteSol(), skip = Math.max(0, Math.ceil(SV.t) - Math.ceil(sol)), V = [];
  for (const e of SVVOTE.set) if (H.includes(e)) V.push(e);
  SVVOTE.set.clear(); SVVOTE.n = 0; SVVOTE.w = SV.wave;
  SV.t = Math.min(SV.t, sol); survPub();
  survSay(_tk('Vague appelée, elle arrive dans {0} s'), [Math.ceil(SV.t)], 'warn');
  for (const e of V) survGive(e, SVRET_K.votePts * skip, _tk('Vague appelée'));
  return true;
}
/* Chez l'hôte, toutes les 0,12 s : les votes s'effacent hors du vote ; un survivant qui n'avait pas voté tombe ou s'en va, le vote peut finir */
function survVoteHote() {
  if (!SVVOTE.set.size) return;
  if (!survVoteOuvert()) { SVVOTE.set.clear(); SVVOTE.n = 0; survPub(); return; }
  survVoteFin();
}

/* ---------- Dernier carré ---------- */
const survCarreLutte = () => SV.phase === 'wave' || SV.phase === 'extract';
function survCarreIs(e) { return SV.on && !!e && SVCARRE.who === e; }
/* Les effets, lus là où ils s'appliquent : le coup d'un mort (zombieHit, chez l'hôte), le temps des actions (survToolK, survReviveAction), les
   points (survPoints, sur la machine du joueur) */
function survCarreMorsure(T) { return survCarreIs(T) ? SVRET_K.lsBite : 1; }
function survCarreOutil(e) { return survCarreIs(e) ? SVRET_K.lsTool : 1; }
function survCarrePts(n) { return n > 0 && survCarreIs(PL.ent) ? n * SVRET_K.lsPts : n; }
function survCarreTag(label) { return (label ? label + ' ' : '') + 'x' + SVRET_K.lsPts; }
/* Chez l'hôte, chaque image : le début, la fin. Les survivants comptés comme survHumans, sans liste neuve à chaque image */
function survCarreHote(dt) {
  const fight = survCarreLutte();
  // une nouvelle phase : la vague tenue (préparation, fuite) ou la partie finie arrêtent le dernier carré ; une vague le rend à chacun
  if (SVCARRE.ph !== SV.phase) {
    // (un invité devenu hôte, l'ancien parti : à sa première image d'hôte, il n'a vu aucune phase ; le dernier carré qu'il recevait (s.ls)
    // continue où il en est, compté comme eu, au lieu de finir puis de repartir de 45 s une seconde et demie plus tard)
    const mig = !SVCARRE.ph && !!SVCARRE.who;
    SVCARRE.ph = SV.phase; SVCARRE.phT = MATCH.time; SVCARRE.used.clear();
    if (mig) SVCARRE.used.add(SVCARRE.who); else if (SVCARRE.who) survCarreFin();
  }
  // n : les survivants de la partie ; up : ceux debout ; one : le dernier debout vu
  let n = 0, up = 0, one = null;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if ((!e.isPlayer && !e.isRemote) || e.off) continue;
    n++; if (e.alive && !e.downed) { up++; one = e; }
  }
  // deux survivants debout : chacun retrouve son dernier carré
  if (up >= 2) SVCARRE.used.clear();
  const C = SVCARRE.who;
  if (C) {
    SVCARRE.t -= dt;
    // (un autre relevé : deux debout ; ce survivant tombé, mort ou parti : plus personne, ou un autre)
    if (!fight || up !== 1 || one !== C || SVCARRE.t <= 0) survCarreFin();
    return;
  }
  if (!fight || up !== 1 || SVCARRE.used.has(one) || MATCH.time - SVCARRE.phT < SVRET_K.lsGrace) return;
  // seul : quand sa vie passe sous 25
  if (n === 1 && !(one.health < SVRET_K.lsHp)) return;
  SVCARRE.used.add(one);
  survCarreSet(one, SVRET_K.lsT); survPub();
}
function survCarreFin() { survCarreSet(null, 0); survPub(); }
/* Le survivant du dernier carré (ou personne) et son temps : chez l'hôte qui le décide, chez un invité d'après s.ls. Le message et le son
   d'un changement, ici, dans la langue de chacun */
function survCarreSet(who, t) {
  const was = SVCARRE.who;
  SVCARRE.t = t;
  if (who === was) return;
  SVCARRE.who = who; SVRET_HUD.t = 0;
  if (was === PL.ent) { sfxCarreFin(); if (survCarreLutte() && PL.ent.alive && !PL.ent.downed) hudMsg(_t('Fin du dernier carré'), 'xp', 2.5); }
  if (!who) return;
  if (who === PL.ent) { hudMsg(_t('Dernier carré'), 'enemy', 4); sfxCarre(true); SVCARRE.beatT = 1; }
  else { hudMsg(_t('{0} tient le dernier carré', who.name), 'xp', 3.5); sfxCarre(false); }
}
/* Sur chaque machine, chaque image : la couleur qui s'en va (sur l'écran du survivant du dernier carré, en 0,4 s), le battement qu'il entend */
function survCarreLocal(dt) {
  const me = survCarreIs(PL.ent) && PL.ent.alive;
  SVCARRE.k = clamp(SVCARRE.k + (me ? dt : -dt) / SVRET_K.lsFade, 0, 1);
  // (survTick vient de poser la couleur de la partie : le noir et blanc des réglages reste plus fort)
  if (SVCARRE.k > 0) { const U = FinalShader.uniforms.uDesat; U.value = Math.max(U.value, SVRET_K.lsDesat * SVCARRE.k); }
  if (!me) return;
  // un battement par seconde, deux dans les 10 dernières
  if ((SVCARRE.beatT -= dt) <= 0) { const late = SVCARRE.t <= 10; SVCARRE.beatT = late ? 0.5 : 1; sfxCarreTic(late); }
}

/* ---------- Réseau ---------- */
/* Paquet d'état de l'hôte (survNetSnap, avec le reste de l'état : à chaque changement, au moins chaque seconde) */
function survRetourNetOut(s) {
  // (-2 : la vague de cette préparation déjà appelée. Un invité devenu l'hôte le sait : il ne rouvre pas ce vote et ne le paie pas deux fois)
  s.rd = SV.phase === 'prep' && survVoteClos() ? (SVVOTE.w === SV.wave ? -2 : -1) : survVoteBits();
  s.ls = SVCARRE.who ? [netIdOf(SVCARRE.who), Math.max(0, Math.round(SVCARRE.t * 10))] : 0;
}
/* Chez un invité : les votes (le sien, les bits pour le compte), le dernier carré */
function survRetourNetIn(s) {
  if (survLocal()) return;
  if (s.rd !== undefined) {
    const b = Number.isInteger(s.rd) && s.rd > 0 ? s.rd & 0x3fffffff : 0, i = survVoteOrdre().indexOf(PL.ent);
    SVVOTE.rd = b; SVVOTE.mine = i >= 0 && i < 30 && ((b >> i) & 1) === 1; SVVOTE.shut = s.rd === -1 || s.rd === -2;
    if (s.rd === -2) SVVOTE.w = SV.wave; // (devenu l'hôte, survVoteClos le garde fermé jusqu'à la préparation suivante)
    if (SVVOTE.mine) SVVOTE.sentT = -99;
    if (survVoteOuvert()) survVoteCompte();
  }
  if (s.ls !== undefined) {
    const a = s.ls; let who = null, t = 0;
    if (Array.isArray(a) && typeof a[0] === 'string' && a[0]) { who = a[0] === NET.me ? PL.ent : NET.remotes.get(a[0]) || null; t = clamp((+a[1] || 0) / 10, 0, SVRET_K.lsT); }
    survCarreSet(who, who ? t : 0);
  }
  // (la partie finie, survTick ne tourne plus : le bandeau suit le paquet)
  survRetourHud();
}

/* ---------- Bandeau (#survHud, sous le titre de la vague) : le dernier carré et son temps, ou le vote de la préparation ---------- */
/* (une ligne de la pile sous le titre, #svStack, 09ia-survie.js : sous le largage et la caisse, au-dessus de l'élite) */
const SVRET_CSS = '#survHud .sv-ret{display:none;text-align:center;text-shadow:0 2px 5px #000;white-space:nowrap}'
  + '#survHud .sv-ret.on{display:block}#survHud .sv-ret b{display:block;font-size:17px;letter-spacing:.14em;text-transform:uppercase;color:#ff8a5c}'
  + '#survHud .sv-ret span{display:block;font-size:12px;opacity:.9}#survHud .sv-ret.vote b{font-size:14px;letter-spacing:.05em;text-transform:none;color:#d9cdb2}'
  + '#survHud .sv-ret.ls b{animation:svRetP 1s ease-in-out infinite}@keyframes svRetP{50%{opacity:.55}}';
function survRetourHud() {
  const root = document.getElementById('survHud'); if (!root) return;
  let el = SVRET_HUD.el;
  if (!el || !el.isConnected) {
    if (!document.getElementById('svRetCss')) { const st = document.createElement('style'); st.id = 'svRetCss'; st.textContent = SVRET_CSS; document.head.appendChild(st); }
    el = SVRET_HUD.el = document.createElement('div'); el.className = 'sv-ret'; el.innerHTML = '<b></b><span></span>'; (document.getElementById('svStack') || root).appendChild(el); SVRET_HUD.key = '';
  }
  let cls = '', b = '', sm = '';
  const W = SVCARRE.who;
  if (SV.on && W) {
    const n = Math.max(0, Math.ceil(SVCARRE.t));
    cls = 'on ls';
    if (W === PL.ent) { b = _t('Dernier carré {0} s', n); sm = _t('Moins de dégâts, actions plus rapides, points x2'); }
    else b = _t('Dernier carré de {0}, {1} s', W.name, n);
  } else if (survVoteOuvert() && LURE.sites.length && PL.ent.alive) {
    cls = 'on vote';
    const done = survVoteFait();
    if (done || SVVOTE.n > 0) b = _t('Votes pour lancer la vague, {0} sur {1}', SVVOTE.n, SVVOTE.need);
    if (!done) sm = LURE.sites[0].k === 'bell' ? _t('La cloche lance la vague plus tôt') : _t('La sono lance la vague plus tôt');
  }
  const key = cls + '|' + b + '|' + sm;
  if (key === SVRET_HUD.key) return;
  SVRET_HUD.key = key; el.className = 'sv-ret' + (cls ? ' ' + cls : ''); el.firstChild.textContent = b; el.lastChild.textContent = sm;
}

/* ---------- Sons ---------- */
/* Le vote : un seul coup de la cloche (sans volée), ou deux notes du carillon de la sono, à l'endroit */
function sfxVoteSite(s) {
  if (!AU.ready || !s) return;
  const bell = s.k === 'bell', p = bell && s.sx !== undefined ? _srA.set(s.sx, s.sy, s.sz) : _srA.set(s.x, s.y + 1.2, s.z);
  if (p.distanceTo(camera.position) > 120) return;
  const t = AU.ctx.currentTime + 0.03;
  if (bell) {
    const o = auOut(p, 0.45, 1.2, 0.6, 14), f = 608;
    tn(o, t, 2.2, f, f * 0.998, 'sine', 0.1, 0.002); tn(o, t, 1.5, f * 2.32, f * 2.31, 'sine', 0.05, 0.002);
    tn(o, t, 0.9, f * 3.56, f * 3.55, 'sine', 0.03, 0.002); tn(o, t, 2.6, f * 0.5, f * 0.5, 'sine', 0.04, 0.004);
    nz(o, t, 0.06, 'bandpass', 3200, 2600, 1.5, 0.08, 0.001);
  } else {
    const o = auOut(p, 0.35, 0.9, 1, 6);
    tn(o, t, 0.9, 659, 659, 'sine', 0.08, 0.004); tn(o, t + 0.28, 1.2, 880, 880, 'sine', 0.08, 0.004); tn(o, t + 0.28, 0.7, 1760, 1760, 'sine', 0.02, 0.004);
  }
}
/* Le début du dernier carré : chez son survivant, un coup sourd, une montée, deux battements ; chez les autres, deux notes de cor qui descendent */
function sfxCarre(me) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.02;
  if (me) {
    const o = uiOut(0.9);
    tn(o, t, 1.4, 70, 38, 'sine', 0.5, 0.01); tn(o, t + 0.05, 1.2, 220, 440, 'sawtooth', 0.035, 0.25); nz(o, t, 1.0, 'lowpass', 300, 1800, 1, 0.07, 0.5);
    tn(o, t + 0.95, 0.14, 60, 40, 'sine', 0.5); tn(o, t + 1.13, 0.14, 55, 38, 'sine', 0.4);
  } else {
    const o = uiOut(0.6);
    tn(o, t, 0.5, 392, 392, 'triangle', 0.08, 0.02); tn(o, t + 0.35, 0.7, 330, 326, 'triangle', 0.08, 0.02);
  }
}
/* Le battement du dernier carré : un coup sourd et double, plus pressé dans les 10 dernières secondes */
function sfxCarreTic(late) {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.01, o = uiOut(late ? 0.8 : 0.6);
  tn(o, t, 0.12, 62, 42, 'sine', 0.3, 0.004); tn(o, t + 0.16, 0.1, 56, 40, 'sine', 0.22, 0.004);
  if (late) nz(o, t, 0.03, 'highpass', 4000, 4000, 0.7, 0.025, 0.001);
}
/* La fin du dernier carré : un accord qui se pose */
function sfxCarreFin() {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.02, o = uiOut(0.7);
  tn(o, t, 0.9, 330, 330, 'sine', 0.06, 0.05); tn(o, t + 0.08, 0.9, 415, 415, 'sine', 0.05, 0.05); tn(o, t + 0.16, 1.1, 494, 494, 'sine', 0.05, 0.05);
}
/* Le retour d'un mort : un souffle qui monte, deux notes claires */
function sfxRetour() {
  if (!AU.ready) return;
  const t = AU.ctx.currentTime + 0.02, o = uiOut(0.8);
  nz(o, t, 0.6, 'bandpass', 400, 2400, 1.5, 0.08, 0.25); tn(o, t + 0.3, 0.6, 660, 660, 'sine', 0.07, 0.01); tn(o, t + 0.45, 0.8, 990, 990, 'sine', 0.06, 0.01);
}
