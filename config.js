/* ======================================================================
   CONFIG.JS — Fichier UNIQUE à modifier pour configurer le projet.
   Contient : nom du concours, clés Firebase, catégories et règles de
   classement (nombre de scores retenus, équipes).
   Ce fichier ne contient aucun code Firebase : il est aussi utilisé
   par les tests (tests/ranking.test.js).
   ====================================================================== */

const CONFIG = {
  // Nom du concours, affiché en en-tête des pages et des PDF.
  challengeName: "Concours des Clubs de l'Indre",

  // Organisateur, affiché à côté du logo.
  orgName: "COMITÉ DÉPARTEMENTAL DE TIR DE L'INDRE (36)",
  shortName: "CDT 36",

  // Adresse du site une fois publié sur GitHub Pages (sert aux QR codes).
  // Ex : "https://moncompte.github.io/cdt36-concours-club"
  githubBase: "https://lrtcvl.github.io/cdt36-concours-club",

  // Logo (image placée à la racine du projet). Remplacez logo.png par
  // celui du CDT 36 (carré, PNG de préférence, < 200 Ko).
  logo: "logo.png",

  // Nombre de concours créés automatiquement à chaque nouvelle saison.
  nbConcours: 6,

  // Projet Firebase À CRÉER (voir README, étape 1) :
  // Paramètres du projet > Général > Vos applications > SDK.
  firebase: {
    apiKey: "AIzaSyDSvemKeikYPPPjugA-1ioEFYDqhWJMkrQ",
    authDomain: "cdt36-concours-club.firebaseapp.com",
    databaseURL: "https://cdt36-concours-club-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "cdt36-concours-club",
    storageBucket: "cdt36-concours-club.firebasestorage.app",
    messagingSenderId: "461334393605",
    appId: "1:461334393605:web:789f0afba9f813c660fd6c"
  }
};

const ROOT = 'seasons';

// ─── Catégories de CLASSEMENT (mixtes : filles et garçons ensemble) ──────
// "group" détermine le nombre de scores retenus au classement individuel.
// L'ordre de ce tableau = l'ordre d'affichage.
const CATEGORIES = [
  { code: "P", label: "Poussins",  group: "jeune" },
  { code: "B", label: "Benjamins", group: "jeune" },
  { code: "M", label: "Minimes",   group: "jeune" },
  { code: "C", label: "Cadets",    group: "jeune" },
  { code: "J", label: "Juniors",   group: "adulte" },
  { code: "S", label: "Séniors",   group: "adulte" },
  { code: "D", label: "Dames",     group: "adulte" }
];

// Codes ISISWEB (ou saisis à la main) à rattacher à une catégorie de
// classement quand la première lettre ne suffit pas. Ex : les vétérans
// (V1, V2, V3) sont classés avec les Séniors. À adapter au règlement.
const CATEGORY_ALIASES = { V: "S" };

// ─── Règles du classement individuel ─────────────────────────────────────
// Nombre de meilleurs scores retenus sur les 6 concours (total = somme).
const INDIVIDUAL_RULES = { adulte: 4, jeune: 3 };

// ─── Classements par équipes de clubs ────────────────────────────────────
// Une équipe = les 3 meilleurs scores d'un même club dans le groupe.
const TEAM_GROUPS = [
  { key: "ADULTES",   label: "Adultes (Juniors, Séniors, Dames)", categories: ["J", "S", "D"] },
  { key: "JEUNES",    label: "Jeunes (Minimes, Cadets)",          categories: ["M", "C"] },
  { key: "BENJAMINS", label: "Benjamins",                         categories: ["B"] },
  { key: "POUSSINS",  label: "Poussins",                          categories: ["P"] }
];

const TEAM_RULES = {
  // Nombre de tireurs comptés par équipe.
  size: 3,
  // true  : un club doit avoir au moins 3 tireurs dans le groupe pour que son
  //         équipe compte (sinon l'équipe est affichée « incomplète »).
  // false : on additionne les scores disponibles même s'il y a moins de 3 tireurs.
  requireComplete: true,
  // Calcul du classement général par équipes :
  //  "cumul"       : à chaque concours, total des 3 meilleurs scores du club ;
  //                  le général = somme de ces totaux sur la saison.
  //  "individuels" : total des 3 meilleurs tireurs du club d'après le
  //                  classement général individuel (4 ou 3 meilleurs scores).
  generalMode: "cumul"
};
