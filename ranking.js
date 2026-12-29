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
// Discipline d'une épreuve (les 3 épreuves du pistolet 25 m forment une seule discipline).
function disciplineOf(code) { const e = epreuveInfo(code); return e ? e.discipline : (code || ''); }
function codesOfDiscipline(d) { const l = EPREUVES.filter(e => e.discipline === d).map(e => e.code); return l.length ? l : [d]; }
// Catégories autorisées dans l'épreuve (règlement). Épreuve inconnue : toutes.
function allowedCategories(code) { const e = epreuveInfo(code); return e ? e.categories : CATEGORIES.map(c => c.code); }
// Groupes d'équipes possibles dans l'épreuve.
function teamGroupsFor(code) {
  const e = epreuveInfo(code);
  const keys = e ? e.teams : ['ADULTES', 'JEUNES', 'BENJAMINS', 'POUSSINS'];
  return TEAM_GROUPS.filter(g => keys.includes(g.key));
}
function concoursType(c) { return CONCOURS_TYPES[(c.config && c.config.type) || 'societes'] || CONCOURS_TYPES.societes; }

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
// Nombre de séries réellement renseignées (les zéros de fin ne comptent pas) :
// évite d'afficher des cases « série 5 / série 6 » vides pour une catégorie à 4 séries.
function usedSeriesLength(ser) { let n = ser.length; while (n > 0 && !(Number(ser[n - 1]) > 0)) n--; return n; }
// Nombre de colonnes / cases série à afficher : celui de la configuration, ou plus si des
// séries au-delà ont une valeur (on ne cache jamais une donnée saisie).
function seriesCount(ep, cat, ser) { return Math.max(seriesSpec(ep, cat).nbSeries, usedSeriesLength(ser || [])); }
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
// Compte dans les classements par équipes de clubs (les hors département n'en font pas partie).
function isTeamEligible(s) { return isValidResult(s) && !isHors(s); }

function filterEpreuve(shooters, ep) { return (shooters || []).filter(s => (s.epreuve || '') === ep); }
function withEpreuve(concoursList, ep) { return concoursList.map(c => ({ ...c, shooters: filterEpreuve(c.shooters, ep) })); }
// Épreuves ayant des résultats, dans l'ordre de config.js. onlyValid : seulement les scores valides.
function epreuvesIn(concoursList, onlyValid) {
  const set = new Set();
  concoursList.forEach(c => (c.shooters || []).forEach(s => { if (!onlyValid || isValidResult(s)) set.add(s.epreuve || ''); }));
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
// Les tireurs hors département forment un classement à part (cat '__HD') placé en dernier.
// rows[i].rank = nombre | statut (HM, DNF, DSQ, DNS) | '-' (pas encore de score)
function rankConcoursIndividual(shooters, ep) {
  const byCat = {}, hd = [];
  (shooters || []).forEach(s => {
    if (isHors(s)) { hd.push(s); return; }
    (byCat[normCat(s.category)] = byCat[normCat(s.category)] || []).push(s);
  });
  const rank = list => {
    const sorted = [...list].sort((a, b) => compareShooters(a, b) || displayName(a).localeCompare(displayName(b), 'fr'));
    return rankWithTies(sorted, isValidResult, compareShooters).map(r => ({
      ...r, total: scoreOf(r), seriesList: seriesOf(r),
      rank: r.rank !== '-' ? r.rank : (r.status && r.status !== 'OK') ? r.status : '-'
    }));
  };
  const groups = Object.keys(byCat)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b) || a.localeCompare(b))
    .map(cat => {
      const rows = rank(byCat[cat]);
      return { cat, label: categoryLabel(cat), nbSeries: Math.max(seriesSpec(ep, cat).nbSeries, ...rows.map(r => usedSeriesLength(r.seriesList))), rows };
    });
  if (hd.length) {
    const rows = rank(hd);
    groups.push({ cat: '__HD', label: HORS_DEPT.label, nbSeries: Math.max(...rows.map(r => seriesCount(ep, r.category, r.seriesList))), rows });
  }
  return groups;
}

// ─── Disciplines et nombre de concours de la saison ──────────────────────
// Un concours « propose » une discipline si l'administrateur a coché l'une de ses épreuves
// (config.epreuves) ou si des résultats y ont été saisis.
function concoursHolds(c, disc) {
  const codes = codesOfDiscipline(disc);
  const cfg = c.config && Array.isArray(c.config.epreuves) ? c.config.epreuves : [];
  return codes.some(x => cfg.includes(x)) || (c.shooters || []).some(s => codes.includes(s.epreuve || ''));
}
function concoursPlayed(c, disc) {
  const codes = codesOfDiscipline(disc);
  return (c.shooters || []).some(s => codes.includes(s.epreuve || '') && isValidResult(s));
}
// n : nombre de concours de la saison (Coupe incluse) où la discipline de l'épreuve est proposée.
function disciplineCount(fullList, ep) {
  const d = disciplineOf(ep);
  return fullList.filter(c => concoursHolds(c, d)).length;
}
// Concours de la discipline pas encore disputés, vus depuis la situation « après upto concours ».
function disciplineRemaining(fullList, ep, upto) {
  const d = disciplineOf(ep);
  const u = upto == null ? fullList.length : upto;
  return fullList.filter((c, i) => concoursHolds(c, d) && (i >= u || !concoursPlayed(c, d))).length;
}

// ─── Nombre de scores retenus = nombre de participations requises ────────
// n = nombre de concours de la discipline dans la saison (voir BEST_SCORES_RULES).
function bestCountFor(cat, ep, n) {
  const e = epreuveInfo(ep);
  const c = categoryInfo(cat);
  const rule = (c && c.group === 'jeune') ? BEST_SCORES_RULES.jeune
    : (e && e.longue ? BEST_SCORES_RULES.adulteLongue : BEST_SCORES_RULES.adulte);
  return Math.max(1, Math.min(Math.max(n, 1), Math.floor(rule(n))));
}

// ─── Classement individuel GÉNÉRAL d'une épreuve ─────────────────────────
// concoursList : concours (filtrés sur l'épreuve) pris en compte.
// opts : { n, remaining } — n = concours de la discipline dans la saison ;
//        remaining = concours de la discipline pas encore disputés. (Un nombre = n seul.)
// Retourne [{ cat, label, bestCount, rows:[{ key, lastName, firstName, club, category, scores,
//   counted, nb, required, status:'ok'|'prov'|'nc', total, rank }] }]
//   ok   : a le nombre de concours requis ;
//   prov : ne l'a pas encore mais peut encore l'atteindre (classé à titre provisoire) ;
//   nc   : ne peut plus l'atteindre → « NC », non classé.
// Les tireurs hors département forment un classement à part (cat '__HD'), placé en dernier.
function buildIndividualGeneral(concoursList, ep, opts) {
  const o = typeof opts === 'number' ? { n: opts, remaining: 0 } : (opts || {});
  const n = concoursList.length;
  const nTotal = o.n || n, remaining = o.remaining || 0;
  const people = new Map();
  concoursList.forEach((c, i) => {
    (c.shooters || []).forEach(s => {
      if (!isValidResult(s)) return;
      const k = shooterKey(s);
      if (k === '|') return;
      let p = people.get(k);
      if (!p) { p = { key: k, scores: Array(n).fill(null) }; people.set(k, p); }
      const sc = scoreOf(s);
      if (p.scores[i] === null || sc > p.scores[i]) p.scores[i] = sc;
      p.lastName = s.lastName; p.firstName = s.firstName;      // infos les plus récentes (mutation : nouveau club)
      if (s.club && s.club !== '-') p.club = s.club;
      p.category = normCat(s.category);
      p.hors = isHors(s);
    });
  });

  const byCat = {};
  people.forEach(p => {
    const bc = bestCountFor(p.category, ep, nTotal);
    const ranked = p.scores.map((v, i) => ({ v, i })).filter(x => x.v !== null)
      .sort((a, b) => b.v - a.v || a.i - b.i);
    const counted = Array(n).fill(false);
    ranked.slice(0, bc).forEach(x => { counted[x.i] = true; });
    const nb = ranked.length;
    const status = nb >= bc ? 'ok' : (nb + remaining >= bc ? 'prov' : 'nc');
    const group = p.hors ? '__HD' : p.category;
    (byCat[group] = byCat[group] || []).push({
      key: p.key, lastName: p.lastName, firstName: p.firstName, club: p.club || '-',
      category: p.category, scores: p.scores, counted, nb, required: bc, status,
      total: round1(sum(ranked.slice(0, bc).map(x => x.v)))
    });
  });

  const cmpCore = (a, b) => b.total - a.total;   // égalité : même rang
  const build = rows => {
    const sorted = rows.sort((a, b) => (a.status === 'nc') - (b.status === 'nc') || cmpCore(a, b) ||
      displayName(a).localeCompare(displayName(b), 'fr'));
    return rankWithTies(sorted, r => r.status !== 'nc', cmpCore).map(r => ({ ...r, rank: r.status === 'nc' ? 'NC' : r.rank }));
  };
  const out = Object.keys(byCat).filter(c => c !== '__HD')
    .sort((a, b) => categoryOrder(a) - categoryOrder(b) || a.localeCompare(b))
    .map(cat => ({ cat, label: categoryLabel(cat), bestCount: bestCountFor(cat, ep, nTotal), rows: build(byCat[cat]) }));
  if (byCat.__HD) out.push({ cat: '__HD', label: HORS_DEPT.label, bestCount: null, rows: build(byCat.__HD) });
  return out;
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

// Équipes d'UN concours (pour l'épreuve ep ; les groupes possibles dépendent de l'épreuve) : [{ group, rows:[{ club, members, count, complete, counts, total, rank }] }]
function buildTeamsForConcours(shooters, ep) {
  return teamGroupsFor(ep).map(g => {
    const byClub = new Map();
    (shooters || []).forEach(s => {
      if (!isTeamEligible(s)) return;
      if (!g.categories.includes(normCat(s.category))) return;
      addToClub(byClub, s.club, { name: displayName(s), score: scoreOf(s) });
    });
    return { group: g, rows: makeTeamRows(byClub) };
  });
}

// Équipes, classement GÉNÉRAL (une épreuve). Deux modes (TEAM_RULES.generalMode) :
//  "cumul"       → rows:[{ club, cells:[{total,complete,counts,count}|null…], total, counts, rank }]
//  "individuels" → rows:[{ club, members:[{name,score}], total, … }]
function buildTeamGeneral(concoursList, indGeneral, ep) {
  const n = concoursList.length;
  const groups = teamGroupsFor(ep);
  if (TEAM_RULES.generalMode === 'individuels') {
    return groups.map(g => {
      const byClub = new Map();
      (indGeneral || []).filter(c => g.categories.includes(c.cat)).forEach(c =>
        c.rows.forEach(r => addToClub(byClub, r.club, { name: displayName(r), score: r.total })));
      return { group: g, mode: 'individuels', rows: makeTeamRows(byClub) };
    });
  }
  const perConcours = concoursList.map(c => buildTeamsForConcours(c.shooters, ep));
  return groups.map((g, gi) => {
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
    clubKey, epreuveLabel, isDecimal, disciplineOf, allowedCategories, teamGroupsFor, concoursType, normCat,
    isKnownCategory, categoryLabel, categoryOrder, seriesSpec, seriesCount, usedSeriesLength, scoreOf, resultClass,
    isValidResult, isTeamEligible, filterEpreuve, withEpreuve, epreuvesIn, compareShooters, rankConcoursIndividual,
    concoursHolds, disciplineCount, disciplineRemaining, bestCountFor, buildIndividualGeneral,
    buildTeamsForConcours, buildTeamGeneral, lastPlayedCount };
}
