/* ==========================================================================
   TOUCHES DU CLAVIER
   Chaque action du joueur a une touche par défaut (BIND_DEFS) ; Options, Commandes permet d'en choisir une autre (Settings.binds :
   action => code de touche, seulement les écarts ; Désigner à part, bindPut). Le reste du jeu continue de lire les touches par défaut (KEYS.KeyW, 'KeyR'...) : onKey
   passe chaque touche par keyCanon, qui renvoie la touche par défaut de l'action à laquelle elle est liée (ou '' pour une touche par défaut
   libérée, qui ne commande plus rien). Les commandes tactiles et la manette, qui écrivent directement KEYS.Space, ne sont pas concernées.
   Touches réservées (non liables) : Échap, P (pause), T (discussion), Entrée (passer la killcam), touches de fonction.
   Hors plein écran, le navigateur garde certains raccourcis (Ctrl+W, Ctrl+N, Ctrl+T) : ils ne s'écartent que par le verrouillage du
   clavier (syncKeyboardLock, 09-game.js), qui porte sur Échap et sur toutes les touches liées ; le reste est refusé par bindGuard.
   ========================================================================== */
const BIND_DEFS = [
  ['fwd', 'KeyW', _t('Avancer')], ['back', 'KeyS', _t('Reculer')], ['left', 'KeyA', _t('Aller à gauche')], ['right', 'KeyD', _t('Aller à droite')],
  ['jump', 'Space', _t('Sauter')], ['sprint', 'ShiftLeft', _t('Sprinter, retenir son souffle en lunette')],
  ['crouch', 'ControlLeft', _t('S\u0027accroupir (maintenu), glisser en sprintant')], ['crouchT', 'KeyC', _t('S\u0027accroupir (bascule), glisser en sprintant')],
  ['reload', 'KeyR', _t('Recharger')], ['w1', 'Digit1', _t('Arme principale')], ['w2', 'Digit2', _t('Arme secondaire')], ['swap', 'KeyQ', _t('Changer d\u0027arme')],
  ['knife', 'KeyF', _t('Couteau (maintenir pour le garder en main)')], ['nade', 'KeyG', _t('Grenade (maintenir pour la garder en main)')], ['use', 'KeyE', _t('Action (ramasser, clouer, relever, acheter)')], ['inspect', 'KeyI', _t('Inspecter l\u0027arme')],
  ['grapple', 'KeyV', _t('Grappin')], ['ks1', 'Digit4', _t('Première série')], ['ks2', 'Digit5', _t('Deuxième série')], ['ks3', 'Digit6', _t('Troisième série')], ['board', 'Tab', _t('Tableau des scores')],
  ['ping', 'KeyX', _t('Désigner (maintenir pour donner un ordre)')], // (09mb-pings.js) en dernier : qui avait déjà mis une autre action sur X la garde (bindPing)
];
const BIND_RESERVED = new Set(['Escape', 'KeyP', 'KeyT', 'Enter', 'NumpadEnter', 'MetaLeft', 'MetaRight', 'ContextMenu', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const BIND = { rev: new Map(), dead: new Set(), layout: null, capture: null, ed: null, on: false }; // capture : l'action qui attend sa touche, dans la liste ed (bindEditor)
const bindDefault = (a) => (BIND_DEFS.find((d) => d[0] === a) || [])[1]; // (une action inconnue, écrite par une version plus récente : rien, et elle reste rangée)
const bindValid = (c) => typeof c === 'string' && /^[A-Za-z0-9]{1,20}$/.test(c) && !BIND_RESERVED.has(c) && !/^F\d{1,2}$/.test(c);
function bindOf(a) { const o = a === 'ping' ? Settings.pingKey : Settings.binds && Settings.binds[a]; return bindValid(o) ? o : bindDefault(a); }
/* Désigner (6.5.0) est rangée à part des autres : parmi elles, la 6.4.0 (site revenu en arrière) s'arrêtait sur cette action inconnue, et plus aucune touche
   ne pouvait y être changée */
function bindPut(a, code) { if (a === 'ping') Settings.pingKey = code === bindDefault(a) ? '' : code; else Settings.binds[a] = code; }
function bindRebuild() {
  BIND.rev = new Map(); BIND.dead = new Set();
  for (const [a, def] of BIND_DEFS) { const c = bindOf(a); if (!BIND.rev.has(c)) BIND.rev.set(c, def); } // deux actions sur la même touche : la première l'emporte
  for (const [a, def] of BIND_DEFS) if (!BIND.rev.has(def)) BIND.dead.add(def);                         // touche par défaut libérée : elle ne fait plus rien
}
function keyCanon(code) { if (BIND.rev.has(code)) return BIND.rev.get(code); return BIND.dead.has(code) ? '' : code; }
/* Touches à garder pour le jeu quand le clavier est verrouillé (plein écran) */
function bindCodes() { return ['Escape', ...BIND_DEFS.map((d) => bindOf(d[0])), 'ShiftLeft', 'ControlLeft']; }
/* Nom lisible : celui de la disposition du clavier quand le navigateur la donne (AZERTY, QWERTZ...), sinon le signe que la touche a donné quand on l'a
   pressée (keyLearn), sinon d'après le code : les signes d'un clavier américain, « BracketLeft » ne disant rien à personne (en français, « ² » et « < ») */
const KEY_US = { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: '\'', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\' }, KEY_FR = { Backquote: '²', IntlBackslash: '<' };
const keyCap = (s) => { const u = s.toUpperCase(); return u.length === 1 ? u : s; }; // (« ß » n'a pas de majuscule d'une lettre)
/* Firefox et Safari ne donnent pas la disposition du clavier : chaque touche dit son signe quand on la presse, retenu avec les réglages. Sous un autre alphabet
   (hébreu, russe, grec...), rien n'est retenu : les touches gardent le nom de leur place, écrit lui aussi sur ces claviers */
function keyLearn(e) {
  const k = e.key, V = Settings.keyVu; if (BIND.layout || !V || !k || k.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) return;
  const letter = /\p{L}/u.test(k); if (letter && !/\p{Script=Latin}/u.test(k)) BIND.alt = true;
  if (BIND.alt || (e.shiftKey && !letter) || !(hasKey(KEY_US, e.code) || (/^Key[A-Z]$/.test(e.code) && (letter || e.code === 'KeyM')))) return; // (AZERTY : la touche M d'un clavier américain donne une virgule)
  const c = keyCap(k); if (V[e.code] !== c) { V[e.code] = c; saveSettings(); }
}
addEventListener('keydown', keyLearn, true);
function keyLabel(code) {
  const d = /^Digit(\d)$/.exec(code); if (d) return d[1]; // le chiffre, écrit sur la touche partout (en AZERTY son signe sans Maj, « ' » pour le 4, ne se lisait pas)
  const L = BIND.layout ? BIND.layout.get(code) : Settings.keyVu && Settings.keyVu[code];
  if (L && L.length === 1) return keyCap(L);
  const m = /^Key(.)$/.exec(code); if (m) return m[1];
  if (hasKey(KEY_US, code)) return LANG === 'fr' && KEY_FR[code] || KEY_US[code];
  const names = { Space: _t('Espace'), ShiftLeft: _t('Maj gauche'), ShiftRight: _t('Maj droite'), ControlLeft: _t('Ctrl gauche'), ControlRight: _t('Ctrl droite'), AltLeft: _t('Alt gauche'), AltRight: _t('Alt droite'), Tab: _t('Tab'), CapsLock: _t('Verr. maj'), Backspace: _t('Retour arrière') };
  return names[code] || (/^Numpad/.test(code) ? _t('Pavé {0}', code.slice(6)) : code);
}
/* Lie une action à une touche : si une autre action l'avait, elle prend l'ancienne touche de celle-ci (échange) */
function bindSet(a, code) {
  if (!bindValid(code)) return false;
  Settings.binds = Settings.binds || {};
  const old = bindOf(a), other = BIND_DEFS.find((d) => d[0] !== a && bindOf(d[0]) === code);
  if (other) bindPut(other[0], old);
  bindPut(a, code);
  for (const k of Object.keys(Settings.binds)) if (Settings.binds[k] === bindDefault(k)) delete Settings.binds[k]; // seulement les écarts
  saveSettings(); bindRebuild(); for (const k in KEYS) KEYS[k] = false; syncKeyboardLock();
  return true;
}
function bindReset() { Settings.binds = {}; Settings.pingKey = ''; saveSettings(); bindRebuild(); for (const k in KEYS) KEYS[k] = false; syncKeyboardLock(); }
if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then((m) => { BIND.layout = m; }).catch(() => { /* disposition inconnue */ });
/* 6.5 : la touche Désigner n'existait pas. À qui a déjà pris X pour une autre action (ou, dans la 6.4.0 revenue un temps, la touche où elle était allée),
   elle va sur la première touche libre */
(function bindPing() {
  const prise = (k) => BIND_DEFS.some((d) => d[0] !== 'ping' && bindOf(d[0]) === k); if (!prise(bindOf('ping'))) return;
  const c = ['KeyX', 'KeyB', 'KeyN', 'KeyH', 'KeyY', 'KeyU', 'KeyJ'].find((k) => !prise(k));
  if (c) { bindPut('ping', c); saveSettings(); }
})();
bindRebuild();

/* Raccourcis du navigateur pendant la partie (Ctrl+Maj+lettre ouvre une fenêtre, une recherche d'onglets ou fait sortir la souris du jeu) :
   tant que la souris est captée, toute combinaison avec Ctrl ou Alt est retenue par le jeu. Les raccourcis réservés au navigateur (Ctrl+W, Ctrl+N,
   Ctrl+T) ne s'écartent que clavier verrouillé, en plein écran. */
function bindGuard(e) {
  if (!(e.ctrlKey || e.altKey) || MATCH.state === 'menu' || !pointerActive() || CHAT.open) return;
  if (e.code === 'F12' || e.code === 'F11') return; // outils de développement et plein écran restent à l'utilisateur
  e.preventDefault();
}
addEventListener('keydown', bindGuard, true);
addEventListener('keyup', bindGuard, true);

/* La touche voulue, pour la ligne qui attend. L'éditeur existe deux fois (menu et pause) et se refait à chaque visite de l'onglet : une seule écoute pour tous,
   qui répond à la liste où l'on a cliqué (avant la 6.5.0, chaque visite ajoutait la sienne, et la première, dont la liste n'était plus à l'écran, prenait la touche) */
function bindTake(e) {
  const a = BIND.capture, E = BIND.ed; if (!a) return;
  if (!E.h.getClientRects().length) { BIND.capture = null; return; } // (écran quitté sans choisir : la touche garde son rôle)
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.type === 'keyup') return;
  if (e.code === 'Escape') BIND.capture = null;
  else if (bindSet(a, e.code === 'Backspace' || e.code === 'Delete' ? bindDefault(a) : e.code)) BIND.capture = null;
  else { E.draw(true); E.note.textContent = _t('Cette touche est réservée (Échap, P, T, Entrée, flèches et touches de fonction).'); return; } // (dit aussi dans la ligne : le bas de la liste est rarement à l'écran)
  E.draw();
}
/* Éditeur des touches (Options, Commandes) : une ligne par action, un clic puis la touche voulue ; Échap annule, Retour arrière remet celle par défaut.
   Rend de quoi le redessiner quand les Options se rouvrent sur cet onglet (syncOptions, 09e-menus.js) */
function bindEditor(root) {
  const h = document.createElement('dl'), note = document.createElement('p'), E = { h, note, draw: null }; h.className = 'keys binds'; note.className = 'hint';
  if (!BIND.on) { BIND.on = true; addEventListener('keydown', bindTake, true); addEventListener('keyup', bindTake, true); }
  const draw = E.draw = (prise) => {
    h.innerHTML = ''; note.textContent = _t('Clic sur une touche puis la nouvelle touche (Retour arrière : remettre celle par défaut). Hors plein écran, Ctrl+Maj avec une lettre peut déclencher un raccourci du navigateur. Préférez d\u0027autres touches ou jouez en plein écran.');
    for (const [a, , label] of BIND_DEFS) {
      const kp = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'), b = document.createElement('button'); kp.className = 'kp'; // une paire action-touche (deux colonnes sur écran large)
      const wait = BIND.ed === E && BIND.capture === a;
      dt.textContent = label; b.type = 'button'; b.className = 'kb' + (bindOf(a) !== bindDefault(a) ? ' changed' : '');
      b.textContent = !wait ? keyLabel(bindOf(a)) : prise ? _t('Touche réservée') : _t('Appuyez sur une touche...');
      if (wait) b.classList.add('wait');
      b.addEventListener('click', () => { BIND.capture = a; BIND.ed = E; draw(); });
      dd.appendChild(b); kp.append(dt, dd); h.appendChild(kp);
    }
  };
  draw(); root.appendChild(h);
  const row = document.createElement('div'); row.className = 'orow';
  const r = document.createElement('button'); r.type = 'button'; r.className = 'btn'; r.textContent = _t('Rétablir les touches par défaut');
  r.addEventListener('click', () => { bindReset(); BIND.capture = null; draw(); sfxUi('click'); });
  row.append(document.createElement('span'), r); root.append(row, note);
  return draw;
}
