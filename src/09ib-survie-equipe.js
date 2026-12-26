/* ==========================================================================
   SURVIE EN ÉQUIPE (Breachline 6.4) : les annonces de la partie dans la langue de chaque joueur, les spécialités, la place d'un largage.
   Annonces. survSay(fr, args, kind, pos) annonce un évènement de la partie (vague, horde, mur qui cède, largage...). Chez l'hôte (et en
   solo), il l'affiche (survAnnounce, ou un simple message pour kind 'note') et, en ligne, l'envoie aux invités : l'évènement 'an' porte la
   clé française (s), ses paramètres (a), sa sorte (kd) et sa position (p). Chaque invité la traduit lui-même (_t). Un paramètre est un
   nombre, ou un renvoi que l'invité lit chez lui, donc dans sa langue :
     { h: i }          la horde i de surv.hordes (son nom) ;
     { g: i }          l'ouverture i de SURV.open (son nom : une entrée de la galerie) ;
     { w: i }          le mur i de surv.breaks() (son nom) ;
     { o: i, s: 0|1 }  l'objectif i de SURV.objs (son texte opened, ou sealed si s) ;
     { d: nom }        un texte de la carte, surv[nom] (flee, truckDone, need ; sinon celui par défaut, SURV_SAY_CARTE) ;
     { t: clé }        un mot du dictionnaire, s'il est dans SURV_SAY_MOTS (une direction).
   La clé '{0}' affiche son seul renvoi tel quel (un texte de la carte, un objectif). Un invité n'accepte une annonce que de l'hôte, et
   seulement si sa clé est dans SURV_SAY, sa sorte connue, ses paramètres aussi nombreux que la clé en attend et chacun lisible chez lui :
   sinon rien ne s'affiche. L'hôte ne traite pas ses propres évènements : rien n'y paraît deux fois. Un invité arrivé en cours de partie
   reçoit les annonces qui suivent (un évènement ne vit que le temps de trois envois, 0,7 s : rien d'ancien n'est rejoué). hudMsgTo(by, clé,
   args) prend le même chemin pour le message d'un seul joueur ('sm', de l'hôte seul) ; un texte qui n'est pas une clé déclarée (un appel
   d'avant 6.4) y arrive encore tel quel, dans la langue de l'hôte.
   ANNONCER AUTRE CHOSE (les ajouts suivants) :
     1. déclarer la clé au chargement de son propre fichier : survSayKeys(_tk('Texte {0}'), ...) ; un mot porté par un paramètre { t: clé } :
        survSayWords(_tk('mot'), ...). Les deux marchent depuis n'importe quel fichier, chargé avant ou après celui-ci (la liste se crée au
        premier appel) : pas besoin de toucher à la liste ci-dessous ;
     2. écrire sa traduction à la fin de i18n/en.txt ;
     3. appeler survSay(_tk('Texte {0}'), [paramètres], sorte, position) chez l'hôte, là où il décide (sorte : SURV_SAY_KINDS). Appelé chez
        un invité, survSay n'affiche que chez lui. Une annonce non déclarée s'affiche chez l'hôte, pas chez les invités (la console de
        l'hôte le dit, une fois par clé).
   Spécialités. La classe équipée (PL.classIdx) en donne une : Nettoyeur, médecin (il relève en 1,8 s au lieu de 3) ; Brèche, ingénieur
   (réparations et objectifs plus rapides : survToolK, 08m-barricades.js) ; Démolition, explosifs ; Assaut et Tireur d'élite, assaut. Une
   classe personnalisée, d'après ses armes : un lance-roquettes, explosifs ; sinon un pistolet-mitrailleur en principale, médecin ; un fusil
   à pompe en principale, ingénieur ; le reste, assaut. Jamais d'après le nom de la classe (il se traduit). Chaque invité dit la sienne à
   l'hôte ('sq', a 'role') jusqu'à la voir publiée ; l'hôte publie celle de chacun dans son paquet d'état (s.ro) ; la liste de l'équipe
   (#svTeam) les montre, la sienne en tête.
   Largage. Une caisse ne tombe qu'à une place dégagée : rien de solide au-dessus de sa base à moins de 0,9 m (mur, toit, véhicule, meuble,
   clôture, botte de foin), le sol à plat sous elle, dans sa zone (surv.drops), là où la carte l'accepte (surv.dropOk), et à l'écart des
   objectifs, des caisses et du comptoir de munitions (on ne veut pas réparer le 4x4 en voulant prendre le largage).
   ========================================================================== */

/* ---------- Annonces ---------- */
/* Les clés qu'un invité accepte de l'hôte (le texte français, que _t traduit chez chacun), et les mots qu'un paramètre { t: clé } peut porter :
   chaque partie du jeu ajoute les siennes au chargement de son fichier (la liste se crée au premier appel, quel que soit l'ordre des fichiers) */
function survSayKeys(...keys) { const S = survSayKeys.set || (survSayKeys.set = new Set()); for (const k of keys) if (typeof k === 'string' && k) S.add(k); return S; }
function survSayWords(...keys) { const S = survSayWords.set || (survSayWords.set = new Set()); for (const k of keys) if (typeof k === 'string' && k) S.add(k); return S; }
const SURV_SAY = survSayKeys(
  '{0}', _tk('Vague {0}'), _tk('Vague {0} tenue'), _tk('Un hurlement : d\u0027autres arrivent'), _tk('{0} s\u0027effondre'), _tk('Une horde arrive par {0}'),
  _tk('Le groupe électrogène cale'), _tk('La cage est ouverte, planches, tôles, clous et munitions'), _tk('Le courant revient'),
  _tk('Les rideaux du quai se lèvent'), _tk('{0} vole en éclats'), _tk('{0} a cédé'), _tk('Ravitaillement largué vers {0}, des munitions pour tous'),
  // messages d'un seul joueur (hudMsgTo)
  _tk('+{0} planches'), _tk('Caisse à outils trouvée, les réparations vont plus vite'), _tk('+1 tôle, de quoi renforcer une ouverture barricadée'),
  _tk('Clous trouvés, les planches tiennent mieux'), _tk('Quelque chose bloque le passage'), _tk('+3 planches, +1 tôle pour l\u0027équipe'));
const SURV_SAY_MOTS = survSayWords(_tk('le nord'), _tk('le sud'), _tk('l\u0027est'), _tk('l\u0027ouest'));
/* Les textes de la carte qu'un paramètre peut renvoyer ({ d: nom }) : surv[nom] de la carte chargée, sinon celui-ci */
const SURV_SAY_CARTE = {
  flee: () => _t('Fuyez : tous au pick-up'),
  truckDone: () => _t('Le pick-up démarre'),
  need: () => _t('Pour fuir, rétablissez le courant et réparez le pick-up'),
};
/* Sortes d'annonce : la vague (grave), l'alerte (rouge), le succès, l'information (carillon), la note (message seul, sans son) */
const SURV_SAY_KINDS = ['wave', 'warn', 'clear', 'xp', 'note'];
const survSayWarned = new Set();
/* Une clé que les invités ne connaissent pas : dite une fois dans la console de l'hôte (une annonce ne s'affichera que chez lui, un message
   hudMsgTo arrivera sans traduction) */
function survSayKnown(fr) {
  if (SURV_SAY.has(fr) || survSayWarned.has(fr)) return;
  survSayWarned.add(fr); console.warn('survSay : clé non déclarée (survSayKeys), les invités ne la verront pas traduite : ' + fr);
}
function survSay(fr, args, kind, pos) {
  const a = Array.isArray(args) ? args : [], kd = SURV_SAY_KINDS.includes(kind) ? kind : 'xp';
  survSayKnown(fr);
  const t = survSayText(fr, a);
  if (t) survSayShow(t, kd, pos);
  if (MATCH.online && NET.role === 'host') {
    const p = pos ? [Math.round(pos.x * 10) / 10, Math.round(pos.y * 10) / 10, Math.round(pos.z * 10) / 10] : 0;
    netEvent({ k: 'an', s: fr, a, kd, p }, PL.ent);
  }
}
function survSayShow(t, kind, pos) { if (kind === 'note') hudMsg(t, 'xp', 5); else survAnnounce(t, kind, pos || undefined); }
/* Le nombre de paramètres qu'une clé attend ({0}, {1}... : le plus grand, plus un) */
function survSayArity(fr) { let n = 0; fr.replace(/\{(\d+)\}/g, (m, i) => { n = Math.max(n, +i + 1); return m; }); return n; }
/* Le texte d'une annonce dans la langue de ce joueur ('' si ses paramètres ne sont pas ceux qu'elle attend, ou si l'un ne se lit pas ici) */
function survSayText(fr, args) {
  if (typeof fr !== 'string' || !Array.isArray(args) || args.length > 4 || args.length !== survSayArity(fr)) return '';
  const v = [];
  for (const a of args) { const x = survSayArg(a); if (x === null) return ''; v.push(x); }
  if (fr === '{0}') return typeof args[0] === 'object' ? String(v[0]) : '';
  return _t(fr, ...v);
}
/* Un paramètre : un nombre, ou un renvoi lu ici (null s'il ne se lit pas) */
function survSayArg(a) {
  if (typeof a === 'number') return Number.isFinite(a) && Math.abs(a) < 1e6 ? a : null;
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const D = survDef(), n = (v) => (Number.isInteger(v) && v >= 0 ? v : -1), txt = (s) => (typeof s === 'string' && s ? s : null);
  if ('h' in a) { const h = (D.hordes || [])[n(a.h)]; return h ? txt(h.n) : null; }
  if ('g' in a) { const op = SURV.open[n(a.g)]; return op ? txt(op.name) : null; }
  if ('w' in a) { const w = D.breaks ? D.breaks()[n(a.w)] : null; return w ? txt(w.n) : null; }
  if ('o' in a) { const o = SURV.objs[n(a.o)]; return o ? txt(a.s ? o.sealed : o.opened) : null; }
  if ('d' in a) return hasKey(SURV_SAY_CARTE, a.d) ? txt(D[a.d]) || SURV_SAY_CARTE[a.d]() : null;
  if ('t' in a) return typeof a.t === 'string' && SURV_SAY_MOTS.has(a.t) ? _t(a.t) : null;
  return null;
}
/* Chez un invité : une annonce de l'hôte ('an'), vérifiée, traduite, affichée (survNetEvent s'assure qu'elle vient de l'hôte) */
function survSayIn(ev) {
  if (typeof ev.s !== 'string' || !SURV_SAY.has(ev.s) || !SURV_SAY_KINDS.includes(ev.kd)) return;
  const t = survSayText(ev.s, ev.a === undefined ? [] : ev.a); if (!t) return;
  const p = ev.p, at = Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Math.abs(v) < 1e4);
  survSayShow(t, ev.kd, at ? new V3(p[0], p[1], p[2]) : null);
}
/* Le message d'un seul joueur (hudMsgTo), chez lui : une clé de SURV_SAY se traduit ici (rien si ses paramètres ne se lisent pas) ; un texte
   qui n'en est pas une (appel d'avant 6.4, clé non déclarée) s'affiche tel quel, dans la langue de l'hôte, comme avant */
function survSayNote(fr, args) {
  const t = SURV_SAY.has(fr) ? survSayText(fr, Array.isArray(args) ? args : []) : typeof fr === 'string' ? fr.slice(0, 80) : '';
  if (t) hudMsg(t, 'xp', 2.2);
}

/* ---------- Spécialités ---------- */
const SURV_ROLES = ['assault', 'medic', 'engineer', 'demo'];
/* Les classes préconçues, dans l'ordre : Assaut, Nettoyeur, Tireur d'élite, Brèche, Démolition */
const SURV_ROLE_PRESET = ['assault', 'medic', 'assault', 'engineer', 'demo'];
/* La spécialité de la classe i : par son numéro (préconçue), d'après ses armes (personnalisée) */
function survRoleOfClass(i) {
  const c = CLASSES[i]; if (!c) return 'assault';
  if (!c.custom) return SURV_ROLE_PRESET[i] || 'assault';
  const cat = (id) => (hasKey(WEAPONS, id) ? WEAPONS[id].cat : '');
  if (cat(c.primary) === 'launcher' || cat(c.secondary) === 'launcher') return 'demo';
  return cat(c.primary) === 'smg' ? 'medic' : cat(c.primary) === 'shotgun' ? 'engineer' : 'assault';
}
function survRoleName(r) {
  switch (r) {
    case 'medic': return _t('Médecin');
    case 'engineer': return _t('Ingénieur');
    case 'demo': return _t('Démolition');
    case 'assault': return _t('Assaut');
    default: return '';
  }
}
/* Chez l'hôte : la spécialité d'un invité, telle qu'il la dit ('sq', a 'role', o : son numéro dans SURV_ROLES) */
function survRoleSet(e, o) {
  if (!e || !e.isRemote) return;
  const r = Number.isInteger(o) && SURV_ROLES[o] ? SURV_ROLES[o] : '';
  if (r !== e.svRole) { e.svRole = r; SV.dirty = true; }
}
/* Chez l'hôte : celle de chacun pour le paquet d'état (s.ro : [identifiant, numéro], -1 encore inconnue ; l'hôte compris) */
function survRolesOut() {
  const L = [];
  for (const e of survHumans()) { const id = netIdOf(e); if (id) L.push([id, SURV_ROLES.indexOf(survRoleOf(e))]); }
  return L;
}
/* Chez un invité, à chaque paquet de l'hôte : les spécialités publiées ; la sienne, il la (re)dit tant que l'hôte ne la publie pas (toutes les 2 s au plus) */
function survRolesIn(s) {
  if (Array.isArray(s.ro)) {
    SV.roleSeen = '';
    for (const a of s.ro) {
      if (!Array.isArray(a) || typeof a[0] !== 'string') continue;
      const r = Number.isInteger(a[1]) && SURV_ROLES[a[1]] ? SURV_ROLES[a[1]] : '';
      if (a[0] === NET.me) SV.roleSeen = r; else { const e = NET.remotes.get(a[0]); if (e) e.svRole = r; }
    }
  }
  const mine = survRoleOf(PL.ent);
  if (SV.roleSeen !== mine && (SV.roleAt === undefined || Math.abs(MATCH.time - SV.roleAt) >= 2)) { SV.roleAt = MATCH.time; netEvent({ k: 'sq', a: 'role', o: SURV_ROLES.indexOf(mine) }); }
}
/* La liste de l'équipe (#svTeam) : soi d'abord, puis chacun ; sa vie, son nom, sa spécialité, à terre ou mort. (6.5.0) Les compagnons ensuite, avec
   ce que fait chacun (compagnonEtat, 09ib-survie-compagnons.js), au jaune de leur chevron quand c'est un ordre du joueur */
function survTeamHtml() {
  let h = '';
  for (const e of survHumans()) {
    const r = survRoleName(survRoleOf(e)), st = e.downed ? ' · ' + esc(_t('à terre')) : !e.alive ? ' · ' + esc(_t('mort')) : '';
    const row = `<div class="${e.downed ? 'down' : ''}"><i><b style="width:${e.alive ? Math.round(clamp(e.health, 0, 100)) : 0}%"></b></i>${esc(e.name)}${r ? ' · ' + esc(r) : ''}${st}</div>`;
    h = e === PL.ent ? row + h : h + row;
  }
  if (compagnonOn()) for (const e of entities) if (compagnonEst(e)) h += `<div class="${!e.alive ? 'dead' : e.ord ? 'ord' : ''}"><i><b style="width:${e.alive ? Math.round(clamp(e.health, 0, 100)) : 0}%"></b></i>${esc(e.name)}<span>${esc(compagnonEtat(e))}</span></div>`;
  return h;
}

/* ---------- Largage : la place de la caisse ---------- */
/* Dans sa zone (Z : surv.drops), acceptée par la carte (surv.dropOk), à l'écart (survDropAside), dégagée (survDropClear) */
function survDropOk(x, y, z, Z) {
  if (Z && !Z.some((r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3])) return false;
  const ok = survDef().dropOk;
  if (ok && !ok(x, z)) return false;
  return survDropAside(x, y, z) && survDropClear(x, y, z);
}
/* À plus de SURV_DROP_ASIDE m des objectifs (le 4x4, le groupe électrogène...), des caisses (planches, outils, munitions...) et du comptoir de
   munitions : prendre le largage ne se confond pas avec leur action, à côté */
const SURV_DROP_ASIDE = 3;
function survDropAside(x, y, z) {
  const near = (p) => hyp(p.x - x, p.z - z) < SURV_DROP_ASIDE && Math.abs((p.y || 0) - y) < 2.5;
  if (near(survBuyPoint()) || SURV.objs.some(near)) return false;
  for (const c of SURV.caches) if (c.kind !== 'drop' && near(c)) return false;
  return true;
}
/* La caisse (1 m sur 0,7, sa fusée à côté) : rien de solide qui dépasse sa base à moins de 0,9 m, le sol à plat sous ses coins et sa fusée */
function survDropClear(x, y, z) {
  const r = 0.9;
  for (const c of queryBoxes(x - r, z - r, x + r, z + r)) {
    if (c.ray || c.x1 < x - r || c.x0 > x + r || c.z1 < z - r || c.z0 > z + r) continue;
    if (c.y1 > y + 0.05) return false;
  }
  for (const d of SURV_DROP_PTS) if (Math.abs(groundHeight(x + d[0], z + d[1], y + 0.3, 0.05) - y) > 0.25) return false;
  return true;
}
const SURV_DROP_PTS = [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4], [0.75, 0.2]];
