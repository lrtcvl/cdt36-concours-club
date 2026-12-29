// Génère une base de TEST à importer dans Firebase.
//   node tests/make-test-db.js
// Entrée  : tests/data/source-export.json  (votre export : saison, concours, tireurs du concours 1)
// Sortie  : tests/data/test-db-seasons.json (contenu du nœud « seasons » : à importer sur ce nœud)
// Modifiez ce script (clubs, effectifs, concours joués, cas particuliers) ou le JSON source pour
// fabriquer d'autres jeux d'essai. Le générateur est déterministe : mêmes entrées = même fichier.
const fs = require('fs'), path = require('path'), vm = require('vm');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'ranking.js'), 'utf8'), ctx);
const { seriesSpec, scoreOf, round1, isDecimal } = vm.runInContext('({ seriesSpec, scoreOf, round1, isDecimal })', ctx);

const SEASON = '2026-2027';
const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'source-export.json'), 'utf8'));
const src = source.seasons[SEASON];

// ─── Concours : épreuves proposées + type (la Coupe de l'Indre est C7) ──────────────
const EPS = {
  C1: ['C10', 'P10'],
  C2: ['C10', 'P10', 'C50', 'P50', 'PPC', 'P22', 'PST'],
  C3: ['C10', 'P10', 'C50'],
  C4: ['C10', 'P10', 'C50', 'PPC', 'P22', 'PST'],
  C5: ['C10', 'P10', 'PPC', 'P22', 'PST'],
  C6: ['C10', 'P10', 'C50'],
  C7: ['C10', 'P10', 'C50', 'PPC', 'P22', 'PST']
};
const PLAYED = [1, 2, 3, 4, 5];            // C6 et C7 (Coupe) restent à jouer
const out = { [SEASON]: { config: src.config, concours: {} } };
for (const k of Object.keys(src.concours)) {
  out[SEASON].concours[k] = { config: { ...src.concours[k].config, type: k === 'C7' ? 'coupe' : 'societes', epreuves: EPS[k] } };
}

// ─── Générateur pseudo-aléatoire déterministe ───────────────────────────────────────
let seed = 20261;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 2;

const CLUBS = ['DEOLS', 'T.O. ISSOLDUNOIS', 'BUZANCAIS', 'BRION', 'A.S.T. CHATEAUROUX', 'S.T. CHABRIS', 'PECHEREAU TIR', 'TIR BRENNOU'];
const HORS = ['TIR CLUB BOURGES', 'A.S. TOURS TIR', 'VIERZON TIR'];
const NOMS = 'MARTIN BERNARD DUBOIS THOMAS ROBERT RICHARD PETIT DURAND LEROY MOREAU SIMON LAURENT LEFEBVRE MICHEL GARCIA DAVID BERTRAND ROUX VINCENT FOURNIER MOREL GIRARD ANDRE LEFEVRE MERCIER DUPONT LAMBERT BONNET FRANCOIS MARTINEZ LEGRAND GARNIER FAURE ROUSSEAU BLANC GUERIN MULLER HENRY ROUSSEL NICOLAS PERRIN MORIN MATHIEU CLEMENT GAUTHIER DUMONT LOPEZ FONTAINE CHEVALIER ROBIN MASSON SANCHEZ GERARD NOEL MEYER LUCAS BRUNET'.split(' ');
const PRENOMS_H = 'Jean Pierre Michel Alain Philippe Daniel Bernard Thierry Gilles Denis Patrick Yves Eric Olivier Franck Hugo Lucas Nathan Théo Enzo Louis Arthur Tom'.split(' ');
const PRENOMS_F = 'Marie Sylvie Nathalie Isabelle Christine Brigitte Catherine Sandrine Valérie Corinne Emma Léa Chloé Manon Inès Jade Louise Alice Camille Zoé'.split(' ');
let nameIdx = 0;
const newName = female => ({ lastName: NOMS[nameIdx++ % NOMS.length], firstName: (female ? PRENOMS_F : PRENOMS_H)[(nameIdx * 7) % (female ? PRENOMS_F : PRENOMS_H).length] });

// ─── Effectif ───────────────────────────────────────────────────────────────────────
const people = [];
const add = (p) => { people.push({ keen: 0.5 + rnd() * 0.45, skill: gauss() * 4, origin: 'present', ...p }); return people[people.length - 1]; };

// Tireurs du concours 1 de votre export : conservés tels quels, puis ils continuent la saison.
const fixedC1 = Object.values(src.concours.C1.shooters || {});
fixedC1.forEach(s => add({ lastName: s.lastName, firstName: s.firstName, club: s.club, cat: s.category, eps: [s.epreuve], keen: 0.8, fromSource: true }));

// Effectif généré : adultes (10 m), jeunes, 50 m, 25 m.
const ADULT_CATS = ['S1', 'S2', 'S3', 'D1', 'D2', 'J', 'S1', 'D3', 'S2'];
CLUBS.forEach((club, ci) => {
  for (let k = 0; k < 4; k++) { const cat = ADULT_CATS[(ci + k) % ADULT_CATS.length]; add({ ...newName(cat[0] === 'D'), club, cat, eps: rnd() < 0.5 ? ['C10', 'C50'] : ['C10'] }); }
  for (let k = 0; k < 3; k++) { const cat = ADULT_CATS[(ci + k + 3) % ADULT_CATS.length]; add({ ...newName(cat[0] === 'D'), club, cat, eps: (rnd() < 0.3 && ['J', 'S1', 'S2', 'S3', 'D1'].includes(cat)) ? ['P10', 'P50'] : ['P10'] }); }
  const youth = [['P', ci % 3], ['B', (ci + 1) % 4], ['M', (ci + 2) % 4], ['C', (ci + 3) % 4]];
  youth.forEach(([cat, nb]) => { for (let k = 0; k < nb; k++) add({ ...newName(rnd() < 0.4), club, cat, eps: [rnd() < 0.55 ? 'C10' : 'P10'] }); });
});
// Pistolet 25 m : trois clubs, avec cadets et dames
[['DEOLS', 0], ['T.O. ISSOLDUNOIS', 1], ['A.S.T. CHATEAUROUX', 4]].forEach(([club, ci]) => {
  ['S1', 'S2', 'D1', 'C', 'S3'].forEach((cat, k) => add({ ...newName(cat[0] === 'D'), club, cat, eps: [['PPC', 'P22', 'PST'][(ci + k) % 3], ...(k === 0 ? ['PST'] : [])] }));
});
// Carabine 50 m pour quelques minimes / cadets
[['BRION', 'M'], ['BRION', 'C'], ['BRION', 'M'], ['DEOLS', 'C'], ['DEOLS', 'M']].forEach(([club, cat]) => add({ ...newName(rnd() < .4), club, cat, eps: ['C50'] }));

// ─── Cas particuliers (voir tests/db.test.js) ───────────────────────────────────────
const sp = (o) => add({ keen: 1, ...o });
sp({ lastName: 'EGALITE', firstName: 'Alain', club: 'BRION', cat: 'S2', eps: ['P10'], at: [2], fixed: { 2: { P10: [90, 88, 91, 93, 87, 92] } } });          // 541, dernière série 92
sp({ lastName: 'EGALITE', firstName: 'Bruno', club: 'BRION', cat: 'S2', eps: ['P10'], at: [2], fixed: { 2: { P10: [92, 90, 89, 91, 88, 91] } } });          // 541, dernière série 91 → derrière Alain
sp({ lastName: 'MEME', firstName: 'Claude', club: 'DEOLS', cat: 'S3', eps: ['P10'], at: [2], fixed: { 2: { P10: [85, 86, 87, 88, 89, 90] } } });            // série identique
sp({ lastName: 'MEME', firstName: 'Denis', club: 'DEOLS', cat: 'S3', eps: ['P10'], at: [2], fixed: { 2: { P10: [85, 86, 87, 88, 89, 90] } } });             // → même position
sp({ lastName: 'ENCOURS', firstName: 'Hugo', club: 'TIR BRENNOU', cat: 'S1', eps: ['P10'], at: [5], fixed: { 5: { P10: [88, 90, 91, 0, 0, 0] } } });       // série(s) manquante(s)
sp({ lastName: 'DISQUALIFIE', firstName: 'Marc', club: 'S.T. CHABRIS', cat: 'S1', eps: ['P10'], at: [3], status: { 3: 'DSQ' } });
sp({ lastName: 'HORSMATCH', firstName: 'Paul', club: 'S.T. CHABRIS', cat: 'S2', eps: ['C10'], at: [3], status: { 3: 'HM' } });
sp({ lastName: 'ABANDON', firstName: 'Yves', club: 'PECHEREAU TIR', cat: 'S1', eps: ['C10'], at: [4], status: { 4: 'DNF' }, fixed: { 4: { C10: [90.1, 88.2, 0, 0, 0, 0] } } });
sp({ lastName: 'MUTE', firstName: 'Sophie', club: 'BRION', cat: 'D1', eps: ['C10'], at: [1, 2, 3, 4, 5], clubBy: { 3: 'DEOLS', 4: 'DEOLS', 5: 'DEOLS' } });   // mutation en cours de saison
sp({ lastName: 'UNSEUL', firstName: 'Pierre', club: 'BUZANCAIS', cat: 'S1', eps: ['C10'], at: [2] });                                                       // adulte, 1 seule participation → NC
sp({ lastName: 'DEUXFOIS', firstName: 'Jacques', club: 'BUZANCAIS', cat: 'S2', eps: ['C10'], at: [1, 4] });                                                 // 2 participations → provisoire
sp({ lastName: 'VISITEUR', firstName: 'Jean', club: HORS[0], cat: 'S1', eps: ['C10'], at: [1, 2, 3, 4, 5], origin: 'hors' });
sp({ lastName: 'VISITEUR', firstName: 'Marie', club: HORS[1], cat: 'D2', eps: ['C10'], at: [1, 2], origin: 'hors' });
sp({ lastName: 'EXTERIEUR', firstName: 'Léo', club: HORS[2], cat: 'M', eps: ['P10'], at: [1, 2, 3, 4], origin: 'hors' });
sp({ lastName: 'PASSAGE', firstName: 'Tom', club: HORS[0], cat: 'S2', eps: ['P10'], at: [2], origin: 'hors' });
sp({ lastName: 'DEUXEQUIPES', firstName: 'Zoé', club: 'TIR BRENNOU', cat: 'P', eps: ['C10'], at: [1, 2, 3, 4, 5] });                                      // une poussine seule : équipe poussins incomplète

// ─── Fabrication des résultats ──────────────────────────────────────────────────────
const BASE = { P: 80, B: 84, M: 87, C: 90, J: 93, S1: 93, S2: 91, S3: 89, D1: 91, D2: 89, D3: 87 };
function makeSeries(ep, cat, skill) {
  const spec = seriesSpec(ep, cat), dec = isDecimal(ep);
  const mean = (BASE[cat] || 90) * (dec ? 1 : 0.95) * (/50|P50/.test(ep) ? 0.96 : 1);
  return Array.from({ length: spec.nbSeries }, () => {
    let v = Math.min(spec.maxSeries - (dec ? 0.1 : 0), mean + skill + gauss() * 4);
    return dec ? Math.round(v * 10) / 10 : Math.round(v);
  });
}
let counter = 0;
const key = () => '-TEST' + String(++counter).padStart(6, '0');

// Concours 1 : les tireurs de votre export, avec le nombre de séries de la configuration
Object.keys(src.concours.C1.shooters).forEach(id => {
  const s = { ...src.concours.C1.shooters[id] };
  const n = seriesSpec(s.epreuve, s.category).nbSeries;
  s.series = [...s.series];                       // on retire les zéros de fin au-delà du nombre de séries configuré
  while (s.series.length > n && !(s.series[s.series.length - 1] > 0)) s.series.pop();
  s.score = scoreOf(s);
  (out[SEASON].concours.C1.shooters = out[SEASON].concours.C1.shooters || {})[key()] = s;
});

PLAYED.forEach(c => {
  const ck = 'C' + c, held = EPS[ck];
  const bag = (out[SEASON].concours[ck].shooters = out[SEASON].concours[ck].shooters || {});
  people.forEach(p => {
    if (c === 1 && p.fromSource) return;                    // déjà reproduit tel quel
    p.eps.forEach(ep => {
      if (!held.includes(ep)) return;
      if (p.at ? !p.at.includes(c) : rnd() > p.keen) return;
      const series = (p.fixed && p.fixed[c] && p.fixed[c][ep]) || makeSeries(ep, p.cat, p.skill);
      const rec = { lastName: p.lastName.toUpperCase(), firstName: p.firstName, club: (p.clubBy && p.clubBy[c]) || p.club,
        category: p.cat, epreuve: ep, origin: p.origin, status: (p.status && p.status[c]) || 'OK', series };
      rec.score = scoreOf(rec);
      bag[key()] = rec;
    });
  });
});

const dest = path.join(__dirname, 'data', 'test-db-seasons.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 2));
const total = Object.values(out[SEASON].concours).reduce((a, c) => a + Object.keys(c.shooters || {}).length, 0);
console.log(`OK : ${dest}\n  ${total} résultats, ${Object.keys(out[SEASON].concours).length} concours, ${people.length} tireurs`);
