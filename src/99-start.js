/* ==========================================================================
   DÉMARRAGE : après tous les modules (la fenêtre d'installation, 09r-pwa.js, doit exister). À la première visite sur un écran tactile, il
   attend qu'on touche « Jouer maintenant » ou qu'on installe le jeu (voir README, « Version mobile ») ; ailleurs, il démarre aussitôt.
   ========================================================================== */
if (!window.WebGLRenderingContext) $('loadMsg').textContent = _t('WebGL est indisponible sur ce navigateur.');
else if (!pwaGate(boot)) boot();
