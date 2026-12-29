/* ======================================================================
   CONFIG.JS — Fichier UNIQUE à modifier pour configurer le projet.
   Contient : nom du concours, clés Firebase, thème, épreuves, catégories,
   nombre de séries, règles du classement général et des équipes.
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

  // Couleurs des pages et des PDF (voir theme.js). À accorder avec cdt36.com.
  theme: {
    primary: "#5b3b36",   // marron du texte du logo (boutons, titres de tableaux)
    dark:    "#3b2522",   // marron foncé (titres, bandeaux d'épreuve)
    bg:      "#faf7f5"    // fond des pages, blanc cassé chaud
  },

  // Nombre de concours créés automatiquement à chaque nouvelle saison
  // (on peut en ajouter d'autres ensuite depuis l'admin).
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

// ─── Épreuves ────────────────────────────────────────────────────────────
// decimal    : true = score au dixième (carabine) ; false = au point entier (pistolet)
// longue     : true = épreuve à 25 m ou 50 m (adultes : n − 2 au lieu de n − 3)
// discipline : sert à compter les concours de la saison (règlement, art. 3). Les trois
//              épreuves du pistolet 25 m forment UNE discipline « P25 ».
// categories : catégories autorisées dans l'épreuve (règlement) — filtre la saisie.
// teams      : classements par équipes possibles (clés de TEAM_GROUPS).
const CAT_TOUTES = ["P", "B", "M", "C", "J", "S1", "S2", "S3", "D1", "D2", "D3"];
const EPREUVES = [
  { code: "C10", label: "Carabine 10 m", decimal: true, longue: false, discipline: "C10",
    categories: CAT_TOUTES, teams: ["ADULTES", "JEUNES", "BENJAMINS", "POUSSINS"] },
  { code: "C50", label: "Carabine 50 m", decimal: true, longue: true, discipline: "C50",
    categories: ["M", "C", "J", "S1", "S2", "S3", "D1", "D2", "D3"], teams: ["ADULTES", "JEUNES"] },
  { code: "P10", label: "Pistolet 10 m", decimal: false, longue: false, discipline: "P10",
    categories: CAT_TOUTES, teams: ["ADULTES", "JEUNES", "BENJAMINS", "POUSSINS"] },
  { code: "P50", label: "Pistolet 50 m", decimal: false, longue: true, discipline: "P50",
    categories: ["J", "S1", "S2", "S3", "D1"], teams: [] },
  { code: "PPC", label: "Pistolet Percussion Centrale (25 m)", decimal: false, longue: true, discipline: "P25",
    categories: ["C", "J", "S1", "S2", "S3", "D1", "D2"], teams: ["ADULTES_CADETS"] },
  { code: "P22", label: "Pistolet 22 LR (25 m)", decimal: false, longue: true, discipline: "P25",
    categories: ["C", "J", "S1", "S2", "S3", "D1", "D2"], teams: ["ADULTES_CADETS"] },
  { code: "PST", label: "Pistolet Standard (25 m)", decimal: false, longue: true, discipline: "P25",
    categories: ["C", "J", "S1", "S2", "S3", "D1", "D2"], teams: ["ADULTES_CADETS"] }
];

// ─── Types de concours ───────────────────────────────────────────────────
// La Coupe de l'Indre compte comme un concours de la saison (règlement des concours,
// art. 3) mais est réservée aux tireurs du département (pas de « Hors Dépt. »).
const CONCOURS_TYPES = {
  societes: { label: "Concours des sociétés", horsDept: true },
  coupe:    { label: "Coupe de l'Indre",      horsDept: false }
};

// ─── Catégories de CLASSEMENT ────────────────────────────────────────────
// Mixtes (filles et garçons ensemble) : Poussins, Benjamins, Minimes, Cadets, Juniors.
// Non mixtes chez les adultes : Séniors 1/2/3 et Dames 1/2/3.
// "group" sert à choisir la règle du classement général (jeune / adulte).
const CATEGORIES = [
  { code: "P",  label: "Poussins",  group: "jeune" },
  { code: "B",  label: "Benjamins", group: "jeune" },
  { code: "M",  label: "Minimes",   group: "jeune" },
  { code: "C",  label: "Cadets",    group: "jeune" },
  { code: "J",  label: "Juniors",   group: "adulte" },
  { code: "S1", label: "Séniors 1", group: "adulte" },
  { code: "S2", label: "Séniors 2", group: "adulte" },
  { code: "S3", label: "Séniors 3", group: "adulte" },
  { code: "D1", label: "Dames 1",   group: "adulte" },
  { code: "D2", label: "Dames 2",   group: "adulte" },
  { code: "D3", label: "Dames 3",   group: "adulte" }
];

// ─── Nombre de séries (saisie et affichage du détail) ───────────────────
// La saisie propose automatiquement ce nombre de cases « série » selon l'épreuve
// et la catégorie. La première règle qui correspond s'applique ; sinon SERIES_DEFAULT.
//   epreuves / categories : listes de codes (absent = toutes)
//   nbSeries : nombre de séries ; shots : nombre de coups par série (sert à
//   contrôler le score maximum d'une série : 10 par coup, 10,9 pour la carabine).
//
// ⚠️ VALEURS PAR DÉFAUT À CONFIRMER : 6 séries de 10 coups pour tout le monde.
// Exemples à décommenter / adapter :
const SERIES_DEFAULT = { nbSeries: 6, shots: 10 };
const SERIES_RULES = [
  { epreuves: ["C10"], categories: ["P", "B", "M"], nbSeries: 4, shots: 10 },
  // { epreuves: ["PPC", "P22", "PST"],           nbSeries: 6, shots: 5  },
];

// ─── Classement général individuel ───────────────────────────────────────
// Règlement des concours, art. 3 : pour être classé en fin de saison, il faut avoir
// participé à x concours ; ce même x est le nombre de meilleurs scores additionnés.
// n = nombre de concours de la saison où la DISCIPLINE est proposée (Coupe de l'Indre incluse).
//   Jeunes (Poussins à Cadets)         : la moitié des concours      (9 → 4)
//   Adultes (Juniors, Séniors, Dames)  : tous les concours − 3  (10 m)
//                                        tous les concours − 2  (25 m et 50 m)
const BEST_SCORES_RULES = {
  jeune:        n => Math.floor(n / 2),
  adulte:       n => n - 3,
  adulteLongue: n => n - 2
};

// ─── Tireurs « Hors Dépt. » ──────────────────────────────────────────────
// Règlement : classés dans une catégorie spécifique « Hors département » (un
// classement par épreuve). Ils doivent avoir disputé le nombre de concours requis
// (selon leur catégorie réelle). Ils ne comptent pas dans les classements par équipes.
const HORS_DEPT = { label: "Hors département" };

// ─── Classements par équipes de clubs ────────────────────────────────────
// Une équipe = les 3 meilleurs scores d'un même club, dans une même ÉPREUVE
// et un même groupe de catégories ci-dessous (les groupes possibles par épreuve
// sont listés dans EPREUVES[].teams).
const TEAM_GROUPS = [
  { key: "ADULTES",   label: "Adultes (Juniors, Séniors, Dames)", categories: ["J", "S1", "S2", "S3", "D1", "D2", "D3"] },
  { key: "JEUNES",    label: "Jeunes (Minimes, Cadets)",          categories: ["M", "C"] },
  { key: "BENJAMINS", label: "Benjamins",                         categories: ["B"] },
  { key: "POUSSINS",  label: "Poussins",                          categories: ["P"] },
  // Pistolet 25 m : « 3 meilleurs adultes, juniors et cadets »
  { key: "ADULTES_CADETS", label: "Adultes, Juniors et Cadets", categories: ["C", "J", "S1", "S2", "S3", "D1", "D2", "D3"] }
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
  //                  classement général individuel.
  generalMode: "cumul"
};
