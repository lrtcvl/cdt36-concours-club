# Concours des Clubs de l'Indre — CDT 36

Application web de gestion du **concours des clubs du département de l'Indre** : plusieurs concours dans l'année (6 par défaut, on peut en ajouter), classements **par épreuve**, **individuels** et **par équipes de clubs**. Pas d'inscription préalable : les tireurs sont ajoutés au fur et à mesure, avec saisie des résultats **série par série**. Après chaque concours, le classement général se télécharge en **PDF** pour être envoyé aux clubs, et il est consultable en ligne.

## Règlement implémenté

### Épreuves

Carabine 10 m · Carabine 50 m · Pistolet 10 m · Pistolet 50 m · Pistolet Percussion Centrale (25 m) · Pistolet 22 LR (25 m) · Pistolet Standard (25 m).
La carabine est évaluée **au dixième**, le pistolet au **point entier**. Chaque résultat est rattaché à une épreuve ; un tireur peut tirer plusieurs épreuves dans un même concours. **Tous les classements sont calculés séparément pour chaque épreuve.**

### Catégories

Mixtes : Poussins, Benjamins, Minimes, Cadets, Juniors. Non mixtes chez les adultes : Séniors 1, 2, 3 et Dames 1, 2, 3. Chaque catégorie a son propre classement individuel.

### Saisie et détail des séries

Le nombre de cases « série » est proposé automatiquement selon l'épreuve et la catégorie, et le **total est calculé seul** (case non modifiable). Un contrôle empêche de dépasser le maximum d'une série. Le détail des séries apparaît dans les résultats de chaque concours (écran et PDF).

### Départage dans un concours

À égalité de total : on compare la **dernière série**, puis l'avant-dernière, jusqu'à la première. Si l'égalité persiste, **même position** (ex æquo).

### Classement général individuel

Total = somme des *x* meilleurs scores, avec *n* = nombre de concours de la saison (tous les concours créés, joués ou non) :

| Cas | x |
|---|---|
| Épreuves **25 m et 50 m** (toutes catégories) | n − 2 |
| Autres épreuves (10 m) : **Jeunes** (Poussins, Benjamins, Minimes, Cadets) | n ÷ 2 arrondi à l'inférieur (7 → 3) |
| Autres épreuves (10 m) : **Adultes** (Juniors, Séniors, Dames) | n − 3 |

Dans le PDF et à l'écran, les scores retenus sont en **gras**, les autres grisés. Ajouter un concours à la saison recalcule automatiquement *x*. Égalité au général : même rang.

### Classements par équipes de clubs

Pour chaque épreuve, une équipe = les **3 meilleurs scores d'un même club** dans un groupe, additionnés :

| Groupe | Catégories |
|---|---|
| Adultes | Juniors, Séniors 1-3, Dames 1-3 |
| Jeunes | Minimes, Cadets |
| Benjamins | Benjamins |
| Poussins | Poussins |

Un club doit avoir au moins 3 tireurs dans le groupe, sinon son équipe est « incomplète » et non classée. Classement général par équipes : **cumul** des totaux d'équipe de chaque concours.

### Tireurs « Présent » / « Hors Dépt. »

Un tireur hors département apparaît dans les résultats du concours (rang « HD ») mais n'est **pas classé** : il est exclu du général et des équipes. (Réglable : `HORS_DEPT.compte` dans `config.js`.)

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
| `tests/ranking.test.js` | Tests automatiques des règles de classement. |
| `logo.png` | Logo du CDT 36. |

### Modèle de données (Firebase)

```
users/{uid}                  → { email, role:"admin"|"concours", access:{ "2026-2027":{ "C1":true } } }
seasons/{saison}/
  ├─ config/                 → { label, active }
  └─ concours/C1, C2, …/
       ├─ config/            → { name, order, dateStart, dateEnd?, location, club, scrollSpeed }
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

`index_admin.html` → **+ Nouvelle saison** (ex. `2026-2027`) : les concours C1 à C6 sont créés ; renseigner pour chacun la date (**un jour** : seulement « Du » ; **plusieurs jours** : « Du … au … »), le lieu et le club organisateur. **+ Ajouter un concours à la saison** pour en rajouter.

## Utilisation

**Le jour d'un concours** : `index_admin.html` → **✏️ Saisie**. Pour chaque tireur : nom, prénom, club, catégorie, épreuve, Présent / Hors Dépt., puis les séries (nombre de cases automatique, total automatique). Un tireur déjà vu dans la saison se retrouve en tapant son nom. Club, catégorie et épreuve restent remplis pour enchaîner. Les séries peuvent être saisies plus tard dans la liste (les lignes incomplètes sont signalées). Facultatif : **📺 Affichage** pour projeter les résultats, **📱 QR** pour une affiche A4.

**Après le concours** : `palmares.html` (ou **📄 Palmarès / PDF**) → vue *Classement général* → **⬇️ Télécharger le PDF**. Le menu « Épreuve » permet d'exporter une seule épreuve ou toutes. « Situation après » permet de choisir un autre concours. La vue *Résultats d'un concours* donne le PDF du jour avec le détail des séries.

## Réglages à valider dans `config.js`

1. **`SERIES_DEFAULT` / `SERIES_RULES` — à renseigner** : par défaut 6 séries de 10 coups pour toutes les épreuves et catégories. Adapter par épreuve et catégorie (exemples en commentaire).
2. **`BEST_SCORES_RULES`** : formules n/2, n−3, n−2. Les épreuves 25/50 m sont prioritaires sur la catégorie.
3. **`TEAM_RULES.generalMode`** : `"cumul"` (défaut) ou `"individuels"` (3 meilleurs du club d'après le général individuel).
4. **`TEAM_RULES.requireComplete`** : `true` (3 tireurs minimum).
5. **`HORS_DEPT.compte`** : `false` (hors département non classé).
6. **`CONFIG.theme`** : couleurs des pages et des PDF.

## Tests

```bash
node tests/ranking.test.js
```

## Technologies

HTML / CSS / JavaScript (sans framework) · Firebase Realtime Database et Authentication · [jsPDF](https://github.com/parallax/jsPDF) + jsPDF-AutoTable · [QRCode.js](https://github.com/davidshimjs/qrcodejs) · GitHub Pages.
