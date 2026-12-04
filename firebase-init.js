/* ======================================================================
   FIREBASE-INIT.JS — Initialise Firebase à partir de config.js.
   Ne rien modifier ici.
   ====================================================================== */

const FIREBASE_READY = !!(CONFIG.firebase && CONFIG.firebase.apiKey &&
  !/A_REMPLACER/i.test(CONFIG.firebase.apiKey) && !/A_REMPLACER/i.test(CONFIG.firebase.databaseURL));

if (!FIREBASE_READY) {
  document.body.insertAdjacentHTML('afterbegin',
    '<div style="position:relative;z-index:5000;background:#c0392b;color:#fff;padding:14px 20px;font-family:sans-serif;">' +
    '⚠️ <b>Firebase n\'est pas configuré.</b> Ouvrez <code>config.js</code> et remplacez les valeurs ' +
    '<code>A_REMPLACER</code> par celles de votre projet Firebase (voir README, étape 1 et 2).</div>');
  throw new Error('Firebase non configuré (config.js)');
}

firebase.initializeApp(CONFIG.firebase);
const db = firebase.database();
