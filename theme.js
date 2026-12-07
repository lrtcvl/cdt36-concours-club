/* ======================================================================
   THEME.JS — Applique les couleurs de CONFIG.theme (config.js) à toutes
   les pages. Pour changer l'apparence : modifier CONFIG.theme.
   ====================================================================== */
(function () {
  const t = (typeof CONFIG !== 'undefined' && CONFIG.theme) || {};
  const r = document.documentElement.style;
  if (t.primary) r.setProperty('--primary', t.primary);
  if (t.dark) r.setProperty('--primary-dark', t.dark);
  if (t.bg) r.setProperty('--bg', t.bg);
})();
