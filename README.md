# Concours des Clubs de l'Indre — CDT 36

Application web de gestion du **concours des clubs du département de l'Indre** : plusieurs concours dans l'année (6 par défaut, on peut en ajouter), classements **par épreuve**, **individuels** et **par équipes de clubs**. Pas d'inscription préalable : les tireurs sont ajoutés au fur et à mesure, avec saisie des résultats **série par série**. Après chaque concours, le classement général se télécharge en **PDF** pour être envoyé aux clubs, et il est consultable en ligne.

## Règlement implémenté

### Épreuves et catégories autorisées

Chaque résultat est rattaché à une épreuve ; **tous les classements sont faits séparément par épreuve**. Les catégories proposées à la saisie suivent le règlement :

| Épreuve | Catégories | Équipes possibles |
|---|---|---|
| Carabine 10 m (au dixième) | Poussins, Benjamins, Minimes, Cadets, Juniors, Séniors 1-3, Dames 1-3 | Adultes, Jeunes, Benjamins, Poussins |
| Pistolet 10 m (point entier) | idem | idem |
| Carabine 50 m (au dixième) | Minimes, Cadets, Juniors, Séniors 1-3, Dames 1-3 | Adultes, Jeunes |
| Pistolet 25 m : Percussion Centrale, 22 LR, Standard | Cadets, Juniors, Séniors 1-3, Dames 1-2 | Adultes + Juniors + Cadets |
| Pistolet 50 m | Juniors, Séniors 1-3, Dame 1 | aucune |

Catégories mixtes : Poussins, Benjamins, Minimes, Cadets, Juniors. Non mixtes : Séniors 1/2/3, Dames 1/2/3. Le surclassement est possible : la catégorie est choisie à la saisie.

### Saisie et détail des séries

Le nombre de cases « série » est proposé automatiquement selon l'épreuve et la catégorie, et le **total est calculé seul** (case non modifiable). Un contrôle empêche de dépasser le maximum d'une série. Le détail des séries apparaît dans les résultats de chaque concours (écran et PDF).

### Départage dans un concours

À égalité de total : on compare la **dernière série**, puis l'avant-dernière, jusqu'à la première. Si l'égalité persiste, **même position** (ex æquo).

### Classement général individuel (règlement des concours, art. 3)

Pour être classé en fin de saison, un tireur doit avoir participé à *x* concours de la **discipline** (Coupe de l'Indre incluse) ; ces *x* meilleurs scores sont additionnés. *n* = nombre de concours de la saison où la discipline est proposée :

| Catégories | x |
|---|---|
| Jeunes (Poussins, Benjamins, Minimes, Cadets) | la moitié de n, arrondie à l'inférieur (9 → 4) |
| Adultes (Juniors, Séniors, Dames), épreuves à 10 m | n − 3 |
| Adultes, épreuves à 25 m et 50 m | n − 2 |

*n* se déduit des **épreuves cochées sur chaque concours** (admin) et des résultats saisis. Les trois épreuves du pistolet 25 m forment une seule discipline.

Dans le classement, la colonne **Part.** donne les participations / requises :
- **classé** : nombre requis atteint ;
- **provisoire** : pas encore atteint mais encore possible (il reste assez de concours) : le tireur est classé à titre provisoire ;
- **NC** (non classé) : le nombre requis n'est plus atteignable.

Scores retenus en **gras**, les autres grisés. Égalité au général : même rang.

### Classements par équipes de clubs

Pour chaque épreuve, une équipe = les **3 meilleurs scores d'un même club** dans un groupe, additionnés (groupes possibles selon l'épreuve, voir tableau plus haut) :

| Groupe | Catégories |
|---|---|
| Adultes | Juniors, Séniors 1-3, Dames 1-3 |
| Jeunes | Minimes, Cadets |
| Benjamins | Benjamins |
| Poussins | Poussins |
| Adultes + Juniors + Cadets (pistolet 25 m seulement) | Cadets, Juniors, Séniors, Dames |

Un club doit avoir au moins 3 tireurs dans le groupe, sinon son équipe est « incomplète » et non classée. Classement général par équipes : **cumul** des totaux d'équipe de chaque concours.

### Tireurs « Présent » / « Hors Dépt. » et Coupe de l'Indre

Les tireurs hors département sont classés dans une **catégorie spécifique « Hors département »** (un classement par épreuve, toutes catégories confondues), avec le même nombre de concours requis que les autres selon leur catégorie réelle. Ils ne comptent pas dans les classements par équipes.

La **Coupe de l'Indre** est un concours de la saison (type « Coupe de l'Indre » à choisir dans l'admin) : elle compte dans *n* et son classement est celui d'un concours, mais elle est **réservée aux tireurs du département** (le choix « Hors Dépt. » n'y est pas proposé).

### Identité d'un tireur

Reconnu d'un concours à l'autre par **NOM + Prénom** (sans tenir compte des accents ni des majuscules). Les clubs sont comparés de la même façon (« A.S. Tir » = « AS TIR »).

## Accès : administrateurs et accès par concours

Deux types de comptes, gérés dans le bloc **👥 Accès** de `index_admin.html` :

| Type | Droits |
|---|---|
| **Administrateur** | Tout : saisons, concours (dates, lieu, ajout, suppression), saisie, gestion des comptes. |
| **Accès concours** | Saisie des résultats **uniquement** des concours cochés (par saison). Aucune autre modification. |

Ces droits sont **appliqués par Firebase** (`database.rules.json`), pas seulement masqués dans l'interface. La lecture des résultats reste publique.

## Structure du projet

| Fichier | Rôle |
|---|---|
| `config.js` | **Fichier à configurer** : nom, clés Firebase, couleurs, épreuves, catégories, nombre de séries, règles du général et des équipes. |
| `theme.js` | Applique les couleurs de `config.js` (pages et PDF). |
| `firebase-init.js` | Initialise Firebase (bandeau d'avertissement tant que `config.js` n'est pas rempli). |
| `ranking.js` | Logique de classement, sans dépendance, testée avec Node. |
| `report.js` | Construit les classements, les affiche et les exporte en **PDF** (jsPDF). |
| `index_admin.html` | Tableau de bord : saisons, concours, accès, QR codes et affiches A4. |
| `saisie.html` | Saisie le jour du concours (série par série) et corrections. |
| `affichage_concours.html` | Résultats en direct d'un concours (public), défilement automatique pour projection. |
| `palmares.html` | Public : classement général, résultats par concours, filtre par épreuve, **PDF**. |
| `database.rules.json` | Règles de sécurité Firebase. |
| `tests/` | Tests automatiques, générateur de base de test (`make-test-db.js`) et données. |
| `logo.png` | Logo du CDT 36. |

### Modèle de données (Firebase)

```
users/{uid}                  → { email, role:"admin"|"concours", access:{ "2026-2027":{ "C1":true } } }
seasons/{saison}/
  ├─ config/                 → { label, active }
  └─ concours/C1, C2, …/
       ├─ config/            → { name, order, type:"societes"|"coupe", dateStart, dateEnd?, location, club,
       │                          epreuves:["C10","P10",…], scrollSpeed }
       └─ shooters/{id}      → { lastName, firstName, club, category, epreuve,
                                 origin:"present"|"hors", status:"OK"|"HM"|"DNF"|"DSQ"|"DNS",
                                 series:[…], score }
```

## Installation

### 1. Créer le projet Firebase

1. Sur [console.firebase.google.com](https://console.firebase.google.com), créer un projet (ex. `cdt36-concours-club`).
2. **Build > Realtime Database** : créer la base (région `europe-west1`), mode verrouillé.
3. Onglet **Règles** : coller le contenu de `database.rules.json`, puis **Publier**.
4. **Build > Authentication** : activer **Email/Mot de passe**.
5. **Paramètres du projet (⚙️) > Général > Vos applications** : ajouter une application **Web `</>`** et copier `firebaseConfig`.

### 2. Créer le premier administrateur (une seule fois, à la main)

1. **Authentication > Users > Ajouter un utilisateur** : email + mot de passe. Copier son **UID**.
2. **Realtime Database > Données** : créer le nœud `users/<UID>` avec `role` = `admin` et `email` = l'email. Exemple :
   ```json
   { "users": { "UID_COPIÉ": { "email": "admin@exemple.fr", "role": "admin" } } }
   ```
Les autres comptes (administrateurs ou accès concours) se créent ensuite depuis l'application.

### 3. Configurer

Dans `config.js` : coller les valeurs Firebase (remplacer tous les `A_REMPLACER`), renseigner `githubBase`, remplacer `logo.png`, vérifier le **nombre de séries** (voir ci-dessous).

### 4. Publier sur GitHub Pages

1. Créer le dépôt `cdt36-concours-club`, y déposer tous les fichiers à la racine.
2. **Settings > Pages** : branche `main`, dossier `/`.
3. Firebase : **Authentication > Settings > Domaines autorisés** : ajouter `moncompte.github.io`.

### 5. Créer la saison

`index_admin.html` → **+ Nouvelle saison** (ex. `2026-2027`) : les concours C1 à C6 sont créés ; renseigner pour chacun la date (**un jour** : seulement « Du » ; **plusieurs jours** : « Du … au … »), le lieu et le club organisateur. **+ Ajouter un concours à la saison** pour en rajouter. Pour chaque concours, choisir son **type** (concours des sociétés ou Coupe de l'Indre) et cocher les **épreuves proposées** : elles servent à calculer le nombre de concours de chaque discipline (donc le nombre de participations requises) et limitent les choix à la saisie.

## Utilisation

**Le jour d'un concours** : `index_admin.html` → **✏️ Saisie**. Pour chaque tireur : nom, prénom, club, catégorie, épreuve, Présent / Hors Dépt., puis les séries (nombre de cases automatique, total automatique). Un tireur déjà vu dans la saison se retrouve en tapant son nom. Club, catégorie et épreuve restent remplis pour enchaîner. Les séries peuvent être saisies plus tard dans la liste (les lignes incomplètes sont signalées). Facultatif : **📺 Affichage** pour projeter les résultats, **📱 QR** pour une affiche A4.

**Après le concours** : `palmares.html` (ou **📄 Palmarès / PDF**) → vue *Classement général* → **⬇️ Télécharger le PDF**. Le menu « Épreuve » permet d'exporter une seule épreuve ou toutes. « Situation après » permet de choisir un autre concours. La vue *Résultats d'un concours* donne le PDF du jour avec le détail des séries.

## Réglages dans `config.js`

1. **`SERIES_DEFAULT` / `SERIES_RULES`** : nombre de séries par épreuve et catégorie. La saisie, les résultats et le PDF n'affichent **que** ce nombre de séries (ex. 4 pour les Poussins : pas de séries 5 et 6). Une règle peut viser des épreuves (`epreuves`) et des catégories (`categories`) ; omis = toutes. Attention : une règle limitée à `["C10"]` ne s'applique pas au pistolet 10 m (`["C10", "P10"]` pour les deux).
2. **`EPREUVES`** : catégories autorisées, discipline, groupes d'équipes de chaque épreuve.
3. **`BEST_SCORES_RULES`** : formules de x (moitié, n − 3, n − 2).
4. **`TEAM_RULES.generalMode`** : `"cumul"` (défaut) ou `"individuels"` ; `requireComplete` : 3 tireurs minimum.
5. **`CONFIG.theme`** : couleurs des pages et des PDF.

## Base de test

Pour essayer l'application sans saisir 500 résultats :

```bash
node tests/make-test-db.js     # génère tests/data/test-db-seasons.json
```

Le script part de `tests/data/source-export.json` (export de la base : saison, concours, tireurs du concours 1) et fabrique 7 concours (C6 et la Coupe C7 restent à jouer), ~500 résultats, des clubs de l'Indre et des visiteurs hors département, ainsi que des cas particuliers (égalités, statuts DSQ/HM/DNF, mutation, série en cours de saisie, tireur non classé, équipes incomplètes). Modifiez le script ou le JSON source pour fabriquer d'autres jeux d'essai.

**Import dans Firebase** (⚠️ sur le nœud `seasons` uniquement, pour ne pas écraser `users`) : Realtime Database > Données > survoler le nœud `seasons` > ⋮ > **Importer un fichier JSON** > `test-db-seasons.json`. Cela remplace les saisons existantes par le jeu d'essai ; exportez d'abord vos données si besoin (⋮ > Exporter JSON).

## Tests

```bash
node tests/ranking.test.js   # règles de classement
node tests/db.test.js        # vérifie la base de test avec la vraie logique de l'application
```

## Technologies

HTML / CSS / JavaScript (sans framework) · Firebase Realtime Database et Authentication · [jsPDF](https://github.com/parallax/jsPDF) + jsPDF-AutoTable · [QRCode.js](https://github.com/davidshimjs/qrcodejs) · GitHub Pages.
