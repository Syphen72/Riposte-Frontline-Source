/* ==========================================================================
   LES CONSEILS, LÀ OÙ L'ON ATTEND (Breachline 6.5.0)
   Rien n'apprenait les commandes : ni l'écran de chargement, ni les cinq secondes du décompte, et la touche d'action de la survie n'était nommée
   nulle part. Trois endroits, sans rien ajouter en pleine partie :
   - l'écran de chargement (#mlTip, sous la description de la carte) : une phrase, une autre toutes les 6 s. Settings.tipN retient où l'on en est :
     on ne relit pas la même au chargement suivant ;
   - le décompte des trois premières parties (#cdKeys, sous le chiffre) : les commandes à connaître, une touche et un mot chacune ;
   - le décompte des parties suivantes : une phrase, au même endroit.
   Au doigt, les commandes sont à l'écran et la première partie montre déjà l'aide tactile (09q-tactile.js) : des phrases seulement.
   Les touches passent par actGlyph (09x-invites.js) : elles suivent le clavier, une touche réassignée, la manette et sa disposition.
   Un conseil : [action ('' : aucune), phrase avec {0} pour sa touche, phrase au doigt (absente : la même), condition]. Chaque phrase dit une règle du
   jeu telle qu'elle est dans le code : qui change la règle change la phrase (le fichier de la règle est cité).
   ========================================================================== */
const TIPS = {
  // toutes les parties entre soldats
  match: [
    ['ping', _t('Désignez ce que vous regardez avec {0}. Maintenez la touche pour donner un ordre à votre escouade.'), _t('Le bouton Désigner montre à l\u0027équipe ce que vous regardez. Gardez le doigt dessus pour donner un ordre.'), (o) => o.mode !== 'ffa'], // 09mb-pings.js
    ['ks1', _t('Enchaînez les éliminations sans mourir pour gagner vos séries. {0} lance la première.'), _t('Enchaînez les éliminations sans mourir pour gagner vos séries. Touchez leur icône pour les lancer.')],
    ['crouch', _t('Appuyez sur {0} en plein sprint pour glisser.'), _t('Touchez S\u0027accroupir en plein sprint pour glisser.')],
    ['nade', _t('Maintenez {0} pour garder la grenade en main, relâchez pour la lancer.'), _t('Gardez le doigt sur Grenade pour la tenir en main, relâchez pour la lancer.')],
    ['', _t('Visez la tête. Les dégâts y sont bien plus forts et l\u0027élimination rapporte plus d\u0027XP.')], // head, 06i-armes.js ; arsLocalXp
    ['swap', _t('Chargeur vide en plein combat ? Changez d\u0027arme avec {0}, c\u0027est plus rapide que recharger.'), _t('Chargeur vide en plein combat ? Changez d\u0027arme, c\u0027est plus rapide que recharger.')],
    ['grapple', _t('Visez le haut d\u0027un mur et lancez le grappin avec {0}. Il vous hisse dessus.'), _t('Visez le haut d\u0027un mur et touchez Grappin. Il vous hisse dessus.')], // 08k-grappin.js
    ['', _t('Changez de classe dans la pause. La nouvelle s\u0027équipe à votre prochaine réapparition.')], // pmClassRefresh, 09e-menus.js
    ['knife', _t('Au corps à corps, un seul coup de couteau suffit. {0} le porte sans changer d\u0027arme.'), _t('Au corps à corps, un seul coup de couteau suffit.')],
    ['', _t('Chaque élimination fait monter votre arme. Montez ses accessoires dans Classes, depuis le menu principal.')], // 06r-arsenal.js
    ['sprint', _t('En lunette, maintenez {0} pour retenir votre souffle et stabiliser le tir.'), _t('En lunette, gardez le doigt sur le bouton du souffle pour stabiliser le tir.'), () => inputMode() !== 'touch' || tcShown('breath')], // PL.holding, 08-player.js
  ],
  // Domination : les siens d'abord (DOM, 09i-modes.js ; ORDRE, 07db-ordres.js)
  dom: [
    ['', _t('Chaque point tenu rapporte toutes les 4 secondes. En tenir deux sur trois suffit pour prendre l\u0027avantage.')],
    ['ping', _t('Regardez un point et maintenez {0} pour y envoyer votre escouade.'), _t('Regardez un point et gardez le doigt sur Désigner pour y envoyer votre escouade.')],
    ['', _t('À plusieurs dans la zone, la capture va plus vite.')],
  ],
  // Survie (09ia-survie.js et suivants)
  zombie: [
    ['use', _t('{0} cloue une planche, répare, relève un équipier et achète des munitions.'), _t('Un bouton s\u0027affiche près d\u0027une fenêtre, d\u0027une caisse ou d\u0027un équipier à terre. Il sert à clouer, à acheter et à relever.')],
    ['', _t('Les morts entendent un tir à 55 mètres. Avec un silencieux, à 15 mètres seulement.')], // 07g-zombies.js
    ['ping', _t('Regardez une fenêtre et maintenez {0} pour demander à un compagnon de la clouer.'), _t('Regardez une fenêtre et gardez le doigt sur Désigner pour demander à un compagnon de la clouer.'), (o) => !o.online && Settings.survMates > 0],
    ['', _t('À terre, vous rampez et tirez encore. Un équipier vous relève en trois secondes.')],
    ['', _t('Une vague sur trois, une carte change les règles de la nuit. Elle s\u0027annonce pendant la préparation.')], // 09ib-survie-cartes.js
    ['', _t('La classe Nettoyeur relève plus vite, la classe Brèche répare plus vite.')], // 09ib-survie-equipe.js
    ['', _t('Une vague sur cinq amène un mort à part. La clé qu\u0027il laisse ouvre une cache bien remplie.')], // 09ib-survie-elite.js
    ['', _t('La cloche de Holloway et la sono d\u0027Halcyon attirent les morts loin de vous.')], // 09ib-survie-leurres.js
    ['', _t('Prêt avant la fin de la préparation ? Votez à la cloche ou à la sono, chaque seconde sautée rapporte des points.')], // 09ib-survie-retour.js
    ['', _t('Seul, l\u0027adrénaline vous relève une fois. Il faut ensuite en retrouver ou en racheter.'), '', (o) => !o.online && !Settings.survMates], // SURV_DOWN.self (avec des compagnons, ils relèvent)
  ],
};
/* Les commandes du décompte : [action, mot], dans l'ordre où l'on en a besoin */
const TIP_KEYS = {
  match: [['sprint', _t('Sprinter')], ['crouch', _t('Accroupi, glissade')], ['reload', _t('Recharger')], ['swap', _t('Changer d\u0027arme')], ['nade', _t('Grenade')], ['knife', _t('Couteau')], ['grapple', _t('Grappin')], ['ping', _t('Désigner')]],
  zombie: [['use', _t('Clouer, relever, acheter')], ['sprint', _t('Sprinter')], ['crouch', _t('Accroupi, glissade')], ['reload', _t('Recharger')], ['swap', _t('Changer d\u0027arme')], ['nade', _t('Grenade')], ['knife', _t('Couteau')], ['ping', _t('Désigner')]],
};
const TIP = { t: 0, every: 6000, first: 3, key: 'bl_aide_depart' };

/* Au doigt : ce bouton est-il dans la disposition du joueur ? (le souffle en est retiré à l'origine) */
const tcShown = (id) => { const L = (TC.lay && TC.lay[id]) || TC_DEFAULT_LAY[id]; return !(L && L[3]); };
/* La touche d'une action pour un conseil : au clavier, S'accroupir est la bascule (C), plus facile à trouver que Ctrl */
function tipGlyph(a) { return actGlyph(a === 'crouch' && inputMode() === 'kb' ? 'crouchT' : a); }
/* Les conseils d'une partie ({ mode, online }), ceux qu'on peut suivre avec ce que l'on a en main : une action sans touche ni bouton n'en donne pas */
function tipList(o) {
  const touch = inputMode() === 'touch', L = o.mode === 'zombie' ? TIPS.zombie : o.mode === 'dom' ? TIPS.dom.concat(TIPS.match) : TIPS.match;
  return L.filter((c) => (!c[3] || c[3](o)) && (touch || !c[0] || tipGlyph(c[0])) && !(c[0] === 'ping' && pingNoBtn()));
}
/* Le conseil suivant, en HTML */
function tipNext(o) {
  const L = tipList(o); if (!L.length) return '';
  const c = L[(Settings.tipN | 0) % L.length]; Settings.tipN = ((Settings.tipN | 0) + 1) % 5040; saveSettings();
  const s = inputMode() === 'touch' && c[2] ? c[2] : c[1];
  return c[0] ? s.replace('{0}', tipGlyph(c[0])) : s;
}
const tipOf = (F) => (F && F.online ? { mode: NET.cfg.mode, online: true } : { mode: Settings.mode, online: false });

/* Écran de chargement (menuLoading, 09e-menus.js) : le minuteur s'arrête de lui-même quand l'écran se ferme */
function tipLoading(F) {
  const el = $('mlTip'), o = tipOf(F), put = () => { el.innerHTML = tipNext(o); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; };
  clearInterval(TIP.t); put();
  TIP.t = setInterval(() => { if ($('matchload').classList.contains('hidden')) { clearInterval(TIP.t); TIP.t = 0; } else put(); }, TIP.every);
}

/* Décompte du départ (09y-decompte.js) : les commandes les trois premières fois (pas à qui jouait déjà avant la 6.5.0 : carr, 09jc-carriere.js), une phrase ensuite. L'aide tactile ouverte garde la place pour elle */
function tipCountdown() {
  const el = $('cdKeys'), o = { mode: MATCH.mode, online: !!MATCH.online }, touch = inputMode() === 'touch';
  let n = 9; try { n = +localStorage.getItem(TIP.key) || 0; } catch (e) { /* stockage refusé : les phrases */ }
  if (!touch && n < TIP.first && !carr().old) {
    try { localStorage.setItem(TIP.key, String(n + 1)); } catch (e) { /* ignoré */ }
    const L = (o.mode === 'zombie' ? TIP_KEYS.zombie : TIP_KEYS.match).filter(([a]) => tipGlyph(a) && !(a === 'ping' && o.mode === 'ffa'));
    el.className = 'cd-keys';
    el.innerHTML = L.map(([a, t]) => `<span>${tipGlyph(a)}<em>${t}</em></span>`).join('');
    return;
  }
  el.className = 'cd-keys one'; el.innerHTML = touchHelpOn() ? '' : `<p>${tipNext(o)}</p>`;
}
/* L'aide tactile de la première partie est à l'écran : le décompte du solo l'attend (elle dit « Touchez pour commencer ») */
function touchHelpOn() { const h = TC.el && TC.el.help; return !!h && TOUCH.on && !PAD.drive && !h.classList.contains('hidden'); }
