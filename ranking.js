/* ======================================================================
   RANKING.JS — Logique de classement (aucune dépendance à Firebase ni
   au DOM : testable avec Node, voir tests/ranking.test.js).

   Un « résultat » = un tireur dans une épreuve d'un concours :
     { lastName, firstName, club, category, epreuve, origin:'present'|'hors',
       status:'OK'|'HM'|'DNF'|'DSQ'|'DNS', series:[…], score }
   Les classements sont toujours calculés PAR ÉPREUVE (les fonctions
   reçoivent des listes déjà filtrées sur une épreuve, voir filterEpreuve).

   Une liste de concours : [{ key:"C1", config:{…}, shooters:[…] }, …] triée.
   ====================================================================== */

// ─── Utilitaires ─────────────────────────────────────────────────────────
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function stripAccents(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function normStr(s) { return stripAccents(s).replace(/\s+/g, ' ').trim().toUpperCase(); }
function round1(n) { return Math.round(n * 10) / 10; }
function sum(arr) { return arr.reduce((a, b) => a + b, 0); }
function displayName(s) { return `${s.lastName || ''} ${s.firstName || ''}`.trim(); }

// Identité d'un tireur d'un concours à l'autre : NOM + Prénom (sans accents ni casse).
function shooterKey(s) { return normStr(s.lastName) + '|' + normStr(s.firstName); }
// Un tireur peut participer à plusieurs épreuves dans un même concours.
function entryKey(s) { return shooterKey(s) + '|' + (s.epreuve || ''); }
function clubKey(club) { return normStr(club).replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim(); }

// ─── Formats ─────────────────────────────────────────────────────────────
// Carabine : un dixième (« 104,3 », « 98,0 ») ; pistolet : point entier.
function fmtNum(n, decimal) {
  if (n === null || n === undefined || isNaN(n)) return '-';
  return decimal ? (Math.round(n * 10) / 10).toFixed(1).replace('.', ',') : String(Math.round(n));
}
function fmtFor(epreuve) { const d = isDecimal(epreuve); return n => fmtNum(n, d); }

function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '');
}
// Une journée : « le 12/10/2026 » ; plusieurs jours : « du 12/10/2026 au 14/10/2026 ».
function fmtDateRange(cfg) {
  cfg = cfg || {};
  const d1 = cfg.dateStart || cfg.date || '', d2 = cfg.dateEnd || '';
  if (!d1) return '';
  if (d2 && d2 !== d1) return `du ${fmtDate(d1)} au ${fmtDate(d2)}`;
  return `le ${fmtDate(d1)}`;
}

// ─── Épreuves ────────────────────────────────────────────────────────────
function epreuveInfo(code) { return EPREUVES.find(e => e.code === code) || null; }
function epreuveLabel(code) { const e = epreuveInfo(code); return e ? e.label : (code ? `Épreuve ${code}` : 'Épreuve non précisée'); }
function epreuveOrder(code) { const i = EPREUVES.findIndex(e => e.code === code); return i < 0 ? 999 : i; }
function isDecimal(code) { const e = epreuveInfo(code); return !!(e && e.decimal); }

// ─── Catégories ──────────────────────────────────────────────────────────
function normCat(code) { return normStr(code); }
function categoryInfo(code) { return CATEGORIES.find(c => c.code === normCat(code)) || null; }
function isKnownCategory(code) { return !!categoryInfo(code); }
function categoryLabel(code) {
  const c = categoryInfo(code);
  return c ? c.label : (code ? `Autre (${normCat(code)})` : 'Sans catégorie');
}
function categoryOrder(code) { const i = CATEGORIES.findIndex(c => c.code === normCat(code)); return i < 0 ? 999 : i; }

// ─── Séries ──────────────────────────────────────────────────────────────
// Nombre de séries et de coups par série d'après l'épreuve et la catégorie.
function seriesSpec(epreuve, cat) {
  const c = normCat(cat);
  const rule = SERIES_RULES.find(r =>
    (!r.epreuves || r.epreuves.includes(epreuve)) && (!r.categories || r.categories.includes(c)));
  const spec = rule || SERIES_DEFAULT;
  const perShot = isDecimal(epreuve) ? 10.9 : 10;
  return { nbSeries: spec.nbSeries, shots: spec.shots, maxSeries: round1(spec.shots * perShot) };
}
function seriesOf(s) { return Array.isArray(s.series) ? s.series.map(v => Number(v) || 0) : []; }
// Le total est toujours la somme des séries (ou le score enregistré si pas de séries).
function scoreOf(s) {
  const ser = seriesOf(s);
  return ser.some(v => v > 0) ? round1(sum(ser)) : (Number(s.score) || 0);
}

// ─── Statuts ─────────────────────────────────────────────────────────────
// Classe 0 : résultat valide (OK et score > 0) · 1 : HM / DNF · 2 : OK sans score · 3 : DNS / DSQ
function resultClass(s) {
  const st = s.status || 'OK';
  if (st === 'OK') return scoreOf(s) > 0 ? 0 : 2;
  if (st === 'HM' || st === 'DNF') return 1;
  return 3;
}
function isValidResult(s) { return resultClass(s) === 0; }
function isHors(s) { return s.origin === 'hors'; }
// Compte dans les classements (rang, général, équipes) ?
function isCounted(s) { return isValidResult(s) && (HORS_DEPT.compte || !isHors(s)); }

function filterEpreuve(shooters, ep) { return (shooters || []).filter(s => (s.epreuve || '') === ep); }
function withEpreuve(concoursList, ep) { return concoursList.map(c => ({ ...c, shooters: filterEpreuve(c.shooters, ep) })); }
// Épreuves ayant des résultats, dans l'ordre de config.js. onlyValid : seulement les scores valides.
function epreuvesIn(concoursList, onlyValid) {
  const set = new Set();
  concoursList.forEach(c => (c.shooters || []).forEach(s => { if (!onlyValid || isCounted(s)) set.add(s.epreuve || ''); }));
  return [...set].sort((a, b) => epreuveOrder(a) - epreuveOrder(b) || a.localeCompare(b));
}

// ─── Classement d'un concours ────────────────────────────────────────────
// Départage : score, puis dernière série, puis avant-dernière… jusqu'à la première ;
// si tout est égal : même position.
function compareShooters(a, b) {
  const ca = resultClass(a), cb = resultClass(b);
  if (ca !== cb) return ca - cb;
  const sa = scoreOf(a), sb = scoreOf(b);
  if (sb !== sa) return sb - sa;
  const serA = seriesOf(a), serB = seriesOf(b);
  for (let k = Math.max(serA.length, serB.length) - 1; k >= 0; k--) {
    const va = serA[k] || 0, vb = serB[k] || 0;
    if (vb !== va) return vb - va;
  }
  return 0;
}

// Rangs avec ex æquo (même rang). isRanked(r) = false → rang '-'.
function rankWithTies(sortedRows, isRanked, cmpCore) {
  let pos = 0, prev = null, prevRank = 0;
  return sortedRows.map(r => {
    if (!isRanked(r)) return { ...r, rank: '-' };
    pos++;
    const rank = (prev && cmpCore(prev, r) === 0) ? prevRank : pos;
    prev = r; prevRank = rank;
    return { ...r, rank };
  });
}

// Résultats d'UNE épreuve, par catégorie : [{ cat, label, nbSeries, rows }]
// rows[i].rank = nombre | 'HD' (hors département) | statut (HM, DNF, DSQ, DNS) | '-' (pas encore de score)
function rankConcoursIndividual(shooters, ep) {
  const byCat = {};
  (shooters || []).forEach(s => { (byCat[normCat(s.category)] = byCat[normCat(s.category)] || []).push(s); });
  return Object.keys(byCat)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b) || a.localeCompare(b))
    .map(cat => {
      const sorted = [...byCat[cat]].sort((a, b) =>
        compareShooters(a, b) || displayName(a).localeCompare(displayName(b), 'fr'));
      const rows = rankWithTies(sorted, isCounted, compareShooters).map(r => ({
        ...r, total: scoreOf(r), seriesList: seriesOf(r),
        rank: r.rank !== '-' ? r.rank
          : (isValidResult(r) && isHors(r)) ? 'HD'
          : (r.status && r.status !== 'OK') ? r.status : '-'
      }));
      const nb = Math.max(seriesSpec(ep, cat).nbSeries, ...rows.map(r => r.seriesList.length));
      return { cat, label: categoryLabel(cat), nbSeries: nb, rows };
    });
}

// ─── Nombre de scores retenus au classement général ──────────────────────
// n = nombre de concours de la saison. Épreuves 25/50 m : règle « longue » ;
// sinon règle de la catégorie (jeune / adulte).
function bestCountFor(cat, ep, n) {
  const e = epreuveInfo(ep);
  let x;
  if (e && e.longue) x = BEST_SCORES_RULES.longue(n);
  else { const c = categoryInfo(cat); x = BEST_SCORES_RULES[c ? c.group : 'adulte'](n); }
  return Math.max(1, Math.min(n, Math.floor(x)));
}

// ─── Classement individuel GÉNÉRAL d'une épreuve ─────────────────────────
// concoursList : concours (filtrés sur l'épreuve) pris en compte ;
// nTotal : nombre de concours de la saison (sert au calcul des scores retenus).
// Retourne [{ cat, label, bestCount, rows:[{ key, lastName, firstName, club, scores, counted, nb, total, rank }] }]
function buildIndividualGeneral(concoursList, ep, nTotal) {
  const n = concoursList.length;
  const people = new Map();
  concoursList.forEach((c, i) => {
    (c.shooters || []).forEach(s => {
      if (!isCounted(s)) return;
      const k = shooterKey(s);
      if (k === '|') return;
      let p = people.get(k);
      if (!p) { p = { key: k, scores: Array(n).fill(null) }; people.set(k, p); }
      const sc = scoreOf(s);
      if (p.scores[i] === null || sc > p.scores[i]) p.scores[i] = sc;
      p.lastName = s.lastName; p.firstName = s.firstName;      // infos les plus récentes
      if (s.club && s.club !== '-') p.club = s.club;
      p.category = normCat(s.category);
    });
  });

  const byCat = {};
  people.forEach(p => {
    const bc = bestCountFor(p.category, ep, nTotal || n);
    const ranked = p.scores.map((v, i) => ({ v, i })).filter(x => x.v !== null)
      .sort((a, b) => b.v - a.v || a.i - b.i);
    const counted = Array(n).fill(false);
    ranked.slice(0, bc).forEach(x => { counted[x.i] = true; });
    (byCat[p.category] = byCat[p.category] || []).push({
      key: p.key, lastName: p.lastName, firstName: p.firstName, club: p.club || '-',
      category: p.category, scores: p.scores, counted, nb: ranked.length,
      total: round1(sum(ranked.slice(0, bc).map(x => x.v)))
    });
  });

  const cmpCore = (a, b) => b.total - a.total;   // égalité : même rang
  return Object.keys(byCat)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b) || a.localeCompare(b))
    .map(cat => {
      const sorted = byCat[cat].sort((a, b) => cmpCore(a, b) || displayName(a).localeCompare(displayName(b), 'fr'));
      return { cat, label: categoryLabel(cat), bestCount: bestCountFor(cat, ep, nTotal || n),
               rows: rankWithTies(sorted, () => true, cmpCore) };
    });
}

// ─── Équipes de clubs (une épreuve à la fois) ────────────────────────────
// byClub : Map clubKey → { club, members:[{ name, score }] }
function makeTeamRows(byClub) {
  const size = TEAM_RULES.size;
  const rows = [...byClub.values()].map(e => {
    const members = [...e.members].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'fr'));
    const kept = members.slice(0, size);
    const complete = kept.length >= size;
    return {
      club: e.club, clubKey: e.clubKey, members: kept, count: members.length,
      complete, counts: complete || !TEAM_RULES.requireComplete,
      total: round1(sum(kept.map(m => m.score)))
    };
  });
  return sortTeamRows(rows);
}
function teamCore(a, b) {
  if (a.counts !== b.counts) return a.counts ? -1 : 1;
  return b.total - a.total;
}
function sortTeamRows(rows) {
  const sorted = [...rows].sort((a, b) => teamCore(a, b) || a.club.localeCompare(b.club, 'fr'));
  return rankWithTies(sorted, r => r.counts, teamCore);
}
function addToClub(map, club, member) {
  const ck = clubKey(club);
  if (!ck) return;
  let e = map.get(ck);
  if (!e) { e = { clubKey: ck, club, members: [] }; map.set(ck, e); }
  e.members.push(member);
}

// Équipes d'UN concours (pour une épreuve) : [{ group, rows:[{ club, members, count, complete, counts, total, rank }] }]
function buildTeamsForConcours(shooters) {
  return TEAM_GROUPS.map(g => {
    const byClub = new Map();
    (shooters || []).forEach(s => {
      if (!isCounted(s)) return;
      if (!g.categories.includes(normCat(s.category))) return;
      addToClub(byClub, s.club, { name: displayName(s), score: scoreOf(s) });
    });
    return { group: g, rows: makeTeamRows(byClub) };
  });
}

// Équipes, classement GÉNÉRAL (une épreuve). Deux modes (TEAM_RULES.generalMode) :
//  "cumul"       → rows:[{ club, cells:[{total,complete,counts,count}|null…], total, counts, rank }]
//  "individuels" → rows:[{ club, members:[{name,score}], total, … }]
function buildTeamGeneral(concoursList, indGeneral) {
  const n = concoursList.length;
  if (TEAM_RULES.generalMode === 'individuels') {
    return TEAM_GROUPS.map(g => {
      const byClub = new Map();
      (indGeneral || []).filter(c => g.categories.includes(c.cat)).forEach(c =>
        c.rows.forEach(r => addToClub(byClub, r.club, { name: displayName(r), score: r.total })));
      return { group: g, mode: 'individuels', rows: makeTeamRows(byClub) };
    });
  }
  const perConcours = concoursList.map(c => buildTeamsForConcours(c.shooters));
  return TEAM_GROUPS.map((g, gi) => {
    const clubs = new Map();
    perConcours.forEach((res, i) => {
      res[gi].rows.forEach(r => {
        let e = clubs.get(r.clubKey);
        if (!e) { e = { club: r.club, clubKey: r.clubKey, cells: Array(n).fill(null) }; clubs.set(r.clubKey, e); }
        e.club = r.club;
        e.cells[i] = { total: r.total, complete: r.complete, counts: r.counts, count: r.count };
      });
    });
    const rows = [...clubs.values()].map(e => {
      const kept = e.cells.filter(c => c && c.counts);
      return { ...e, nbCounted: kept.length, total: round1(sum(kept.map(c => c.total))), counts: kept.length > 0 };
    });
    return { group: g, mode: 'cumul', rows: sortTeamRows(rows) };
  });
}

// Nombre de concours « disputés » = rang du dernier concours ayant au moins un résultat valide.
function lastPlayedCount(concoursList) {
  let last = 0;
  concoursList.forEach((c, i) => { if ((c.shooters || []).some(isValidResult)) last = i + 1; });
  return last;
}

if (typeof module !== 'undefined') {
  module.exports = { esc, normStr, round1, fmtNum, fmtFor, fmtDate, fmtDateRange, displayName, shooterKey, entryKey,
    clubKey, epreuveLabel, isDecimal, normCat, isKnownCategory, categoryLabel, categoryOrder, seriesSpec, scoreOf,
    resultClass, isValidResult, isCounted, filterEpreuve, withEpreuve, epreuvesIn, compareShooters,
    rankConcoursIndividual, bestCountFor, buildIndividualGeneral, buildTeamsForConcours, buildTeamGeneral,
    lastPlayedCount };
}
