# Concours des Clubs de l'Indre — CDT 36

Application web de gestion du **concours des clubs du département de l'Indre** : 6 concours dans l'année, **classement individuel** par catégorie et **classements par équipes de clubs**. Les tireurs ne sont pas inscrits à l'avance : on les ajoute au fur et à mesure du concours (ou on importe le CSV ISISWEB). Après chaque concours, le classement général se télécharge en **PDF** pour être envoyé aux clubs, et il est consultable en ligne.

Adapté du projet [challenge-edt-centre](https://github.com/lrtcvl/challenge-edt-centre) (mêmes briques : Firebase Realtime Database + Authentication, hébergement statique GitHub Pages, HTML/JS sans framework).

## Règlement implémenté

### Classement individuel (général de la saison)

| Catégories | Scores retenus sur les 6 concours |
|---|---|
| **Adultes** : Juniors, Séniors, Dames | les **4 meilleurs** |
| **Jeunes** : Poussins, Benjamins, Minimes, Cadets | les **3 meilleurs** |

Le total d'un tireur est la **somme** de ses meilleurs scores. Le tireur qui a moins de scores que le maximum est quand même classé (somme de ce qu'il a). Une catégorie = un classement (filles et garçons ensemble). En cas d'égalité : le meilleur score individuel, puis le suivant, etc. ; sinon ex æquo.

Dans le PDF et à l'écran, les scores **retenus sont en gras**, les autres sont grisés.

### Classements par équipes de clubs

Une équipe = les **3 meilleurs scores d'un même club** dans l'un de ces groupes :

| Groupe | Catégories |
|---|---|
| Adultes | Juniors + Séniors + Dames (confondus) |
| Jeunes | Minimes + Cadets |
| Benjamins | Benjamins |
| Poussins | Poussins |

Un club doit avoir au moins 3 tireurs dans le groupe pour que son équipe soit classée (sinon elle apparaît « incomplète »). Le classement général par équipes est le **cumul** des totaux d'équipe de chaque concours (modifiable, voir « Points à valider »).

### Identité d'un tireur

Le même tireur est reconnu d'un concours à l'autre par **NOM + Prénom** (sans tenir compte des accents ni des majuscules), pas par le numéro de licence : comme les tireurs peuvent être ajoutés à la main, la licence peut manquer. Les clubs sont comparés de la même façon (« A.S. Tir » = « AS TIR »).

## Structure du projet

| Fichier | Rôle |
|---|---|
| `config.js` | **Fichier à configurer** : nom du concours, clés Firebase, catégories, nombre de scores retenus, règles d'équipes. |
| `firebase-init.js` | Initialise Firebase (affiche un bandeau d'avertissement tant que `config.js` n'est pas rempli). |
| `ranking.js` | Logique de classement (individuel, équipes, général). Sans dépendance, testée avec Node. |
| `report.js` | Construit les documents de classement, les affiche et les exporte en **PDF** (jsPDF). |
| `index_admin.html` | Tableau de bord admin : saisons, 6 concours (date, lieu, club organisateur), QR codes et affiches A4. |
| `saisie.html` | Saisie le jour du concours : ajout au fil de l'eau, import CSV ISISWEB, corrections. |
| `affichage_concours.html` | Page publique des résultats en direct d'un concours (individuel + équipes), défilement automatique pour projection. |
| `palmares.html` | Page publique : classement général, résultats par concours, **téléchargement PDF**. |
| `database.rules.json` | Règles de sécurité Firebase (lecture publique, écriture réservée aux admins). |
| `tests/ranking.test.js` | Tests automatiques des règles de classement. |
| `logo.png` | Logo du CDT 36. |

### Modèle de données (Firebase)

```
seasons/
  └─ 2026-2027/
       ├─ config/                 → { label, active }
       └─ concours/
            └─ C1 … C6/
                 ├─ config/       → { name, order, date, location, club, scrollSpeed, lastUpdated }
                 └─ shooters/     → { id: { lastName, firstName, licence, club,
                                            category: "P"|"B"|"M"|"C"|"J"|"S"|"D",
                                            status: "OK"|"HM"|"DNF"|"DSQ"|"DNS",
                                            score, series?, mouches? } }
```

## Installation

### 1. Créer le projet Firebase

1. Sur [console.firebase.google.com](https://console.firebase.google.com), créer un projet (ex. `cdt36-concours-club`).
2. **Build > Realtime Database** : créer la base (région `europe-west1`), en mode verrouillé.
3. Onglet **Règles** : coller le contenu de `database.rules.json`, puis **Publier**.
4. **Build > Authentication** : activer **Email/Mot de passe**, puis créer un compte administrateur dans l'onglet *Users*.
5. **Paramètres du projet (⚙️) > Général > Vos applications** : ajouter une application **Web `</>`** et copier l'objet `firebaseConfig`.

### 2. Configurer

Dans `config.js` :
- coller les valeurs Firebase dans le bloc `firebase: { … }` (remplacer tous les `A_REMPLACER`) ;
- renseigner `githubBase` (ex. `https://moncompte.github.io/cdt36-concours-club`) ;
- remplacer `logo.png` par le logo du CDT 36.

### 3. Publier sur GitHub Pages

1. Créer le dépôt `cdt36-concours-club` et y déposer tous les fichiers à la racine.
2. **Settings > Pages** : publier depuis la branche `main`, dossier `/`.
3. Dans Firebase, **Authentication > Settings > Domaines autorisés** : ajouter `moncompte.github.io` (sinon la connexion admin est refusée).

### 4. Créer la saison

Ouvrir `index_admin.html`, se connecter, **+ Nouvelle saison** (ex. `2026-2027`). Les 6 concours sont créés automatiquement : renseigner pour chacun la date, le lieu et le club organisateur (ces informations apparaissent dans les PDF).

## Utilisation

### Le jour d'un concours

1. `index_admin.html` → **✏️ Saisie / Import CSV** sur le concours du jour.
2. **Ajouter les tireurs au fur et à mesure** : nom, prénom, club, catégorie, score. Un tireur déjà vu dans la saison se retrouve en tapant son nom dans la zone de recherche (licence, club et catégorie se remplissent seuls). Club et catégorie restent remplis pour enchaîner les tireurs d'un même club. Le score peut aussi être complété plus tard dans la liste.
3. **Ou importer le CSV ISISWEB** (voir format ci-dessous). L'import peut être relancé autant de fois que nécessaire : les tireurs existants sont mis à jour, les nouveaux ajoutés.
4. Facultatif : **📱 QR** pour imprimer une affiche A4 renvoyant vers les résultats en direct ou le classement général, ou projeter `affichage_concours.html`.

### Après le concours : envoyer le palmarès

Sur `palmares.html` (ou le bouton **📄 Palmarès / PDF** de l'admin) :
- vue **Classement général** → **⬇️ Télécharger le PDF** : un fichier unique contenant le classement individuel de chaque catégorie puis les classements par équipes, avec la situation « après le concours n° X » (« Situation après » permet de choisir un autre concours) ;
- vue **Résultats d'un concours** → PDF des résultats du jour (individuel + équipes du jour).

Le même classement est consultable en ligne par les clubs sans connexion.

### Format du CSV ISISWEB (séparateur `;`)

```
NOM;PRENOM;LICENCE;ASSOCIATION NOM;CATÉGORIE E;EPREUVE;PLACE;SÉRIE 1;SÉRIE 2;…;NOMBRE MOUCHES
```

- Le nombre de séries est libre (`SÉRIE 1` à `SÉRIE n`). Le score est la somme des séries, ou la colonne `TOTAL` / `SCORE` si elle existe.
- `PLACE` peut contenir `DNS`, `DSQ`, `DNF` ou `HM`.
- Si le fichier contient plusieurs épreuves, indiquer dans le champ « Épreuve » le début de l'intitulé à importer (ex. `150`).
- Encodage UTF-8 ou Windows-1252 détecté automatiquement.
- Catégories ISISWEB reconnues par leur première lettre ou leur libellé : `PF/PG` → Poussins, `BF/BG` → Benjamins, `MF/MG` → Minimes, `CF/CG` → Cadets, `JF/JG` → Juniors, `S1/S2/S3` → Séniors, `D1/D2/D3` → Dames, `V1/V2/V3` → Séniors (modifiable dans `CATEGORY_ALIASES`). Un code non reconnu s'affiche en rouge dans la liste de saisie : il suffit de choisir la bonne catégorie.

### Nouvelle saison

Créer une nouvelle saison depuis l'admin : les saisons précédentes restent consultables dans le sélecteur de `palmares.html`.

## Points à valider (règlement)

Ces choix sont réglables dans `config.js` :

1. **Total individuel = somme** des 4 (ou 3) meilleurs scores. *(Le projet d'origine utilisait une moyenne.)*
2. **Classement général par équipes** (`TEAM_RULES.generalMode`) :
   - `"cumul"` *(défaut)* : à chaque concours, total des 3 meilleurs scores du club dans le groupe ; le général est la somme de ces totaux ;
   - `"individuels"` : total des 3 meilleurs tireurs du club d'après le classement général individuel.
3. **Équipe incomplète** (`TEAM_RULES.requireComplete`) : `true` par défaut (3 tireurs minimum).
4. **Catégories** : les Dames ont leur propre classement ; les Juniors (filles et garçons) sont classés ensemble ; les vétérans sont rattachés aux Séniors.
5. **Pas de nombre minimum de concours** pour être classé au général individuel.

## Tests

```bash
node tests/ranking.test.js
```

## Technologies

HTML / CSS / JavaScript (sans framework) · [Firebase Realtime Database](https://firebase.google.com/docs/database) et Authentication · [jsPDF](https://github.com/parallax/jsPDF) + jsPDF-AutoTable (PDF) · [QRCode.js](https://github.com/davidshimjs/qrcodejs) · GitHub Pages.
