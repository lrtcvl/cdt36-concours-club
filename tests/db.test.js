// Vérifie la base de test (tests/data/test-db-seasons.json) avec la vraie logique de l'application.
//   node tests/make-test-db.js && node tests/db.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
['config.js', 'ranking.js', 'report.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));
const A = vm.runInContext(`({ buildGeneralDoc, buildConcoursDoc, allowedCategories, EPREUVES, isHors })`, ctx);
const db = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'test-db-seasons.json'), 'utf8'))['2026-2027'];
// Même mise en forme que palmares.html
const list = Object.keys(db.concours).map(k => ({ key: k, config: db.concours[k].config, order: db.concours[k].config.order,
  shooters: Object.values(db.concours[k].shooters || {}) })).sort((a, b) => a.order - b.order);
const C = k => list.find(c => c.key === k);

const eq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
let passed = 0; const test = (n, f) => { f(); passed++; console.log('  ok -', n); };
const general = ctx.__g = A.buildGeneralDoc('2026-2027', list);
const sec = (doc, ep, part, title) => doc.sections.find(s => s.epreuve === ep && s.part.startsWith(part) && s.title.startsWith(title));
const rowOf = (s, name) => s.rows.find(r => String(r[1].t || r[1]).startsWith(name));
const txt = c => (c && typeof c === 'object') ? c.t : c;

test('données cohérentes : catégorie autorisée dans l\'épreuve, épreuve proposée par le concours', () => {
  list.forEach(c => c.shooters.forEach(s => {
    assert.ok(A.allowedCategories(s.epreuve).includes(s.category), `${c.key} ${s.lastName} ${s.category}/${s.epreuve}`);
    assert.ok(c.config.epreuves.includes(s.epreuve), `${c.key} ${s.epreuve} non proposée`);
  }));
});

test('séries : 4 colonnes pour Poussins/Benjamins/Minimes en carabine 10 m, 6 pour les autres (concours 1)', () => {
  const d = A.buildConcoursDoc('2026-2027', C('C1'));
  const cols = title => sec(d, 'C10', 'Classement individuel', title).columns.filter(c => /^S\d$/.test(c.label)).length;
  assert.strictEqual(cols('Poussins'), 4);
  assert.strictEqual(cols('Séniors 2'), 6);
  assert.strictEqual(cols('Cadets'), 6);
  // Pistolet 10 m : la règle de config ne vise que la carabine 10 m → 6 séries
  const d2 = A.buildConcoursDoc('2026-2027', C('C2'));
  const m = d2.sections.find(s => s.epreuve === 'P10' && s.title === 'Minimes');
  if (m) assert.strictEqual(m.columns.filter(c => /^S\d$/.test(c.label)).length, 6);
});

test('général : n par discipline et x = participations requises', () => {
  const note = (ep, title) => sec(general, ep, 'Classement individuel', title).note;
  assert.ok(/7 concours de la discipline/.test(note('C10', 'Séniors 1')) && /4 participations/.test(note('C10', 'Séniors 1')));
  assert.ok(/3 participations/.test(note('C10', 'Poussins')));
  assert.ok(/5 concours de la discipline/.test(note('C50', 'Cadets')) && /2 participations/.test(note('C50', 'Cadets')));   // 5 / 2 = 2
  assert.ok(/1 concours de la discipline/.test(note('P50', 'Séniors 1')));
  assert.ok(/4 concours de la discipline/.test(note('PPC', 'Séniors 1')) && /2 participations/.test(note('PPC', 'Séniors 1')));   // 4 − 2
});

test('général : non classé (NC), provisoire, classé', () => {
  const s1 = sec(general, 'C10', 'Classement individuel', 'Séniors 1');
  assert.strictEqual(txt(rowOf(s1, 'UNSEUL')[0]), 'NC');
  assert.strictEqual(txt(rowOf(s1, 'UNSEUL')[rowOf(s1, 'UNSEUL').length - 2]), '1/4');
  const s2 = sec(general, 'C10', 'Classement individuel', 'Séniors 2');
  const deux = rowOf(s2, 'DEUXFOIS');
  assert.ok(typeof txt(deux[0]) === 'number', 'provisoire : classé');
  assert.strictEqual(txt(deux[deux.length - 2]), '2/4');
});

test('hors département : classement à part, un par épreuve', () => {
  const hd = sec(general, 'C10', 'Classement individuel', 'Hors département');
  assert.ok(hd, 'section Hors département (C10)');
  assert.ok(String(hd.rows[0][1]).includes('VISITEUR Jean') && txt(hd.rows[0][0]) === 1);   // 5 participations ≥ 4
  const marie = rowOf(hd, 'VISITEUR Marie');
  assert.ok(typeof txt(marie[0]) === 'number');                                             // 2 + 2 restants = 4 : provisoire
  const hd10 = sec(general, 'P10', 'Classement individuel', 'Hors département');
  assert.strictEqual(txt(rowOf(hd10, 'PASSAGE')[0]), 'NC');                                  // 1 participation : plus atteignable
  assert.ok(typeof txt(rowOf(hd10, 'EXTERIEUR')[0]) === 'number');                           // minime : 3 requises, 4 faites
  // pas dans les catégories normales ni dans les équipes
  assert.ok(!sec(general, 'C10', 'Classement individuel', 'Séniors 1').rows.some(r => String(r[1]).includes('VISITEUR')));
  general.sections.filter(s => s.part.startsWith('Classement par')).forEach(s =>
    assert.ok(!s.rows.some(r => /BOURGES|TOURS|VIERZON/.test(String(r[1]))), 'hors département dans une équipe'));
});

test('mutation : le tireur est classé sous les couleurs de son nouveau club', () => {
  const d1 = sec(general, 'C10', 'Classement individuel', 'Dames 1');
  assert.strictEqual(rowOf(d1, 'MUTE')[2], 'DEOLS');
});

test('concours 2 : départage à la dernière série, égalité complète = même position', () => {
  const d = A.buildConcoursDoc('2026-2027', C('C2'));
  const s2 = sec(d, 'P10', 'Classement individuel', 'Séniors 2');
  const a = rowOf(s2, 'EGALITE Alain'), b = rowOf(s2, 'EGALITE Bruno');
  assert.strictEqual(txt(a[a.length - 1]), txt(b[b.length - 1]));        // même total
  assert.ok(txt(a[0]) < txt(b[0]), 'Alain (dernière série 92) devant Bruno (91)');
  const s3 = sec(d, 'P10', 'Classement individuel', 'Séniors 3');
  assert.strictEqual(txt(rowOf(s3, 'MEME Claude')[0]), txt(rowOf(s3, 'MEME Denis')[0]));
});

test('concours 3 : statuts DSQ / HM, concours 4 : abandon', () => {
  const d3 = A.buildConcoursDoc('2026-2027', C('C3'));
  assert.strictEqual(txt(rowOf(sec(d3, 'P10', 'Classement individuel', 'Séniors 1'), 'DISQUALIFIE')[0]), 'DSQ');
  assert.strictEqual(txt(rowOf(sec(d3, 'C10', 'Classement individuel', 'Séniors 2'), 'HORSMATCH')[0]), 'HM');
  const d4 = A.buildConcoursDoc('2026-2027', C('C4'));
  assert.strictEqual(txt(rowOf(sec(d4, 'C10', 'Classement individuel', 'Séniors 1'), 'ABANDON')[0]), 'DNF');
});

test('équipes par épreuve : 50 m (adultes, jeunes), pistolet 25 m (adultes + cadets), pistolet 50 m (aucune)', () => {
  const teams = ep => general.sections.filter(s => s.epreuve === ep && s.part.startsWith('Classement par')).map(s => s.title);
  eq(teams('C50'), ['Adultes (Juniors, Séniors, Dames)', 'Jeunes (Minimes, Cadets)']);
  eq(teams('PPC'), ['Adultes, Juniors et Cadets']);
  eq(teams('P50'), []);
  assert.ok(teams('C10').includes('Poussins') && teams('C10').includes('Benjamins'));
});

test('concours à venir (C6, Coupe C7) : aucun résultat, mais comptés dans la saison', () => {
  assert.strictEqual(C('C6').shooters.length, 0); assert.strictEqual(C('C7').shooters.length, 0);
  assert.strictEqual(C('C7').config.type, 'coupe');
});

console.log(`\n${passed} tests OK sur la base de test (${list.reduce((a, c) => a + c.shooters.length, 0)} résultats)`);
