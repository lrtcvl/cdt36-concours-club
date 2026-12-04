/* ======================================================================
   REPORT.JS — Construit les « documents » (classements) à partir des
   résultats, les affiche en HTML et les exporte en PDF.
   Un document = { title, subtitle, legend:[…], fileName, sections:[…] }
   Une section = { part, title, columns:[{label, align, w}], rows:[[cell…]], note }
   Une cellule = texte, ou { t:texte, s:'dim'|'counted'|'total'|'rank' }.
   Le MÊME document sert à l'écran et au PDF : ce que l'on voit est ce
   que l'on envoie.
   Dépend de : config.js, ranking.js (+ jsPDF / autoTable pour le PDF).
   ====================================================================== */

const PART_INDIV = 'Classement individuel';
const PART_TEAM = 'Classement par équipes de clubs';

function concoursLabel(c) { return (c.config && c.config.name) || c.key; }

function concoursLegend(concoursList) {
  return concoursList.map(c => {
    const cfg = c.config || {};
    const bits = [fmtDate(cfg.date), cfg.location, cfg.club ? `(${cfg.club})` : ''].filter(Boolean);
    return `${c.key} : ${bits.length ? bits.join(' - ') : concoursLabel(c)}`;
  });
}

function teamMembersText(members) {
  return members.map(m => `${m.name} (${fmtScore(m.score)})`).join('\n');
}

// ─── Document « classement général » (après N concours) ──────────────────
function buildGeneralDoc(seasonLabel, concoursList) {
  const n = concoursList.length;
  const last = n ? concoursList[n - 1].key : '';
  const sections = [];
  const ind = buildIndividualGeneral(concoursList);
  const heads = concoursList.map(c => ({ label: c.key, align: 'right', w: 13 }));

  ind.forEach(c => {
    sections.push({
      part: PART_INDIV,
      title: `${c.label} - total des ${c.bestCount} meilleurs scores`,
      columns: [{ label: 'Rang', align: 'center', w: 12 }, { label: 'Nom Prénom' }, { label: 'Club' },
        ...heads, { label: `Total (${c.bestCount} meill.)`, align: 'right', w: 24 }],
      rows: c.rows.map(r => [
        { t: r.rank, s: 'rank' }, displayName(r), r.club,
        ...r.scores.map((v, i) => v === null ? { t: '-', s: 'dim' } : { t: fmtScore(v), s: r.counted[i] ? 'counted' : 'dim' }),
        { t: fmtScore(r.total), s: 'total' }
      ]),
      note: `Les scores en gras sont ceux retenus (${c.bestCount} meilleurs scores). Les autres sont grisés.`
    });
  });

  buildTeamGeneral(concoursList, ind).forEach(t => {
    if (!t.rows.length) return;
    const size = TEAM_RULES.size;
    const incompleteNote = TEAM_RULES.requireComplete
      ? ` Une équipe doit compter au moins ${size} tireurs ; une équipe incomplète n'est pas classée.` : '';
    if (t.mode === 'cumul') {
      sections.push({
        part: PART_TEAM,
        title: t.group.label,
        columns: [{ label: 'Rang', align: 'center', w: 12 }, { label: 'Club' }, ...heads,
          { label: 'Total', align: 'right', w: 22 }],
        rows: t.rows.map(r => [
          { t: r.rank, s: 'rank' }, r.club,
          ...r.cells.map(c => !c ? { t: '-', s: 'dim' }
            : (c.counts ? { t: fmtScore(c.total), s: 'counted' } : { t: fmtScore(c.total) + '*', s: 'dim' })),
          { t: r.counts ? fmtScore(r.total) : '-', s: 'total' }
        ]),
        note: `Par concours : total des ${size} meilleurs scores du club dans ce groupe ; le général est la somme de ces totaux.` +
          (TEAM_RULES.requireComplete ? ` * = équipe incomplète (moins de ${size} tireurs), non comptabilisée.` : '')
      });
    } else {
      sections.push({
        part: PART_TEAM,
        title: t.group.label,
        columns: [{ label: 'Rang', align: 'center', w: 12 }, { label: 'Club' }, { label: 'Tireurs retenus' },
          { label: 'Total', align: 'right', w: 22 }],
        rows: t.rows.map(r => [{ t: r.rank, s: 'rank' }, r.club, teamMembersText(r.members),
          { t: r.counts ? fmtScore(r.total) : '-', s: 'total' }]),
        note: `Total des ${size} meilleurs tireurs du club d'après le classement général individuel.` + incompleteNote
      });
    }
  });

  return {
    title: n ? `Classement général après le concours ${last.replace(/^C/, 'n°')}` : 'Classement général',
    subtitle: seasonLabel,
    legend: concoursLegend(concoursList),
    fileName: `${CONFIG.shortName}_Classement_general_apres_${last || 'C0'}_${seasonLabel}`,
    sections
  };
}

// ─── Document « résultats d'un concours » ────────────────────────────────
function buildConcoursDoc(seasonLabel, c) {
  const shooters = c.shooters || [];
  const hasSeries = shooters.some(s => (s.series || []).length);
  const hasMouches = shooters.some(s => Number(s.mouches) > 0);
  const sections = [];

  rankConcoursIndividual(shooters).forEach(g => {
    const maxSeries = Math.max(0, ...g.rows.map(r => (r.series || []).length));
    sections.push({
      part: PART_INDIV,
      title: g.label,
      columns: [{ label: 'Rang', align: 'center', w: 12 }, { label: 'Nom Prénom' }, { label: 'Club' },
        ...(hasSeries ? [{ label: 'Séries', align: 'center' }] : []),
        ...(hasMouches ? [{ label: 'Mouches', align: 'right', w: 18 }] : []),
        { label: 'Score', align: 'right', w: 20 }],
      rows: g.rows.map(r => {
        const ok = resultClass(r) === 0 || resultClass(r) === 1;
        return [
          { t: r.rank, s: 'rank' }, displayName(r), r.club || '-',
          ...(hasSeries ? [(maxSeries && ok) ? (r.series || []).map(v => fmtScore(v)).join(' - ') : ''] : []),
          ...(hasMouches ? [Number(r.mouches) > 0 && ok ? String(r.mouches) : ''] : []),
          { t: ok && Number(r.score) > 0 ? fmtScore(r.score) : '-', s: 'total' }
        ];
      })
    });
  });

  buildTeamsForConcours(shooters).forEach(t => {
    if (!t.rows.length) return;
    sections.push({
      part: PART_TEAM,
      title: t.group.label,
      columns: [{ label: 'Rang', align: 'center', w: 12 }, { label: 'Club' }, { label: 'Tireurs retenus' },
        { label: 'Total', align: 'right', w: 22 }],
      rows: t.rows.map(r => [{ t: r.rank, s: 'rank' },
        r.club + (r.counts ? '' : ' (incomplète)'), teamMembersText(r.members),
        { t: r.counts ? fmtScore(r.total) : fmtScore(r.total) + '*', s: r.counts ? 'total' : 'dim' }]),
      note: `Équipe = les ${TEAM_RULES.size} meilleurs scores du club dans ce groupe.` +
        (TEAM_RULES.requireComplete ? ` * = équipe incomplète (moins de ${TEAM_RULES.size} tireurs), non classée.` : '')
    });
  });

  const cfg = c.config || {};
  return {
    title: `${concoursLabel(c)} - Résultats`,
    subtitle: [seasonLabel, fmtDate(cfg.date), cfg.location, cfg.club ? `Club : ${cfg.club}` : ''].filter(Boolean).join(' - '),
    legend: [],
    fileName: `${CONFIG.shortName}_Resultats_${c.key}_${seasonLabel}`,
    sections
  };
}

// ─── Rendu HTML ──────────────────────────────────────────────────────────
function cellParts(c) {
  if (c !== null && typeof c === 'object') return { t: c.t == null ? '' : String(c.t), s: c.s || '' };
  return { t: c == null ? '' : String(c), s: '' };
}

function docToHtml(doc, opts) {
  opts = opts || {};
  const only = opts.part || null;
  let html = '';
  if (doc.legend && doc.legend.length) {
    html += `<div class="card legend no-print-break"><b>Concours :</b> ${doc.legend.map(esc).join(' &nbsp;·&nbsp; ')}</div>`;
  }
  const sections = doc.sections.filter(s => !only || s.part === only);
  if (!sections.length) return html + '<div class="no-data">Aucun résultat pour le moment.</div>';
  let lastPart = null;
  sections.forEach(s => {
    if (s.part !== lastPart) { html += `<h2 class="part-title">${esc(s.part)}</h2>`; lastPart = s.part; }
    html += `<div class="card section"><h3>${esc(s.title)}</h3><div class="table-scroll"><table class="rtable"><thead><tr>` +
      s.columns.map(c => `<th class="a-${c.align || 'left'}">${esc(c.label)}</th>`).join('') + '</tr></thead><tbody>' +
      s.rows.map(r => '<tr>' + r.map((cell, i) => {
        const { t, s: st } = cellParts(cell);
        return `<td class="a-${s.columns[i].align || 'left'} ${st ? 'c-' + st : ''}">${esc(t).replace(/\n/g, '<br>')}</td>`;
      }).join('') + '</tr>').join('') +
      '</tbody></table></div>' +
      (s.note ? `<p class="note">${esc(s.note)}</p>` : '') + '</div>';
  });
  return html;
}

// ─── Export PDF (jsPDF + jspdf-autotable) ────────────────────────────────
// jsPDF utilise les polices standard (Latin-1) : on remplace les caractères hors Latin-1.
function pdfText(s) {
  return String(s == null ? '' : s)
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
    .replace(/[\u00A0\u202F\u2009]/g, ' ');
}

function loadImageDataUrl(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        const max = 300, k = Math.min(1, max / Math.max(img.width, img.height));
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        resolve({ data: cv.toDataURL('image/png'), w: cv.width, h: cv.height });
      } catch (e) { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const PDF_BLUE = [66, 131, 211], PDF_DARK = [4, 34, 71];

function cellToPdf(cell, align) {
  const { t, s } = cellParts(cell);
  const styles = { halign: align || 'left' };
  if (s === 'counted') styles.fontStyle = 'bold';
  if (s === 'dim') styles.textColor = [150, 150, 150];
  if (s === 'total') { styles.fontStyle = 'bold'; styles.fillColor = [238, 242, 255]; }
  if (s === 'rank') { styles.fontStyle = 'bold'; styles.halign = 'center'; }
  return { content: pdfText(t), styles };
}

async function exportDocPdf(doc, logoSrc) {
  if (!window.jspdf) { alert("La bibliothèque PDF n'a pas pu être chargée (connexion ?)."); return; }
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 12;
  const logo = await loadImageDataUrl(logoSrc || CONFIG.logo);

  // En-tête
  pdf.setFillColor(...PDF_BLUE); pdf.rect(0, 0, W, 28, 'F');
  let tx = M;
  if (logo) { const h = 22, w = h * logo.w / logo.h; pdf.addImage(logo.data, 'PNG', M, 3, w, h); tx = M + w + 5; }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.text(pdfText(CONFIG.orgName), tx, 9);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.text(pdfText(CONFIG.challengeName), tx, 17);
  pdf.setFontSize(10); pdf.text(pdfText(doc.title), tx, 23.5);

  let y = 35;
  pdf.setTextColor(60, 60, 60); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
  pdf.text(pdfText(doc.subtitle || ''), M, y);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(120, 120, 120);
  pdf.text('Edité le ' + new Date().toLocaleDateString('fr-FR'), W - M, y, { align: 'right' });
  y += 5;
  (doc.legend || []).forEach(l => { pdf.text(pdfText(l), M, y); y += 3.8; });
  y += 3;

  let lastPart = null;
  doc.sections.forEach(s => {
    if (s.part !== lastPart) {
      if (lastPart !== null) { pdf.addPage(); y = 16; }
      else if (y > H - 50) { pdf.addPage(); y = 16; }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(...PDF_DARK);
      pdf.text(pdfText(s.part.toUpperCase()), M, y); y += 6;
      lastPart = s.part;
    } else if (y > H - 45) { pdf.addPage(); y = 16; }

    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(...PDF_BLUE);
    pdf.text(pdfText(s.title), M, y); y += 2;

    const columnStyles = {};
    s.columns.forEach((c, i) => { if (c.w) columnStyles[i] = { cellWidth: c.w }; });
    pdf.autoTable({
      startY: y, margin: { left: M, right: M, top: 16, bottom: 14 }, theme: 'grid',
      head: [s.columns.map(c => ({ content: pdfText(c.label), styles: { halign: c.align || 'left' } }))],
      body: s.rows.map(r => r.map((cell, i) => cellToPdf(cell, s.columns[i].align))),
      styles: { fontSize: 8, cellPadding: 1.4, lineColor: [210, 218, 228], lineWidth: 0.1, textColor: [20, 30, 50] },
      headStyles: { fillColor: PDF_BLUE, textColor: 255, fontSize: 7.5 },
      alternateRowStyles: { fillColor: [248, 250, 253] },
      columnStyles
    });
    y = pdf.lastAutoTable.finalY + 2;
    if (s.note) {
      pdf.setFont('helvetica', 'italic'); pdf.setFontSize(7); pdf.setTextColor(120, 120, 120);
      const lines = pdf.splitTextToSize(pdfText(s.note), W - 2 * M);
      pdf.text(lines, M, y + 2.5); y += 2.5 + lines.length * 3;
    }
    y += 6;
  });

  const pages = pdf.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(140, 140, 140);
    pdf.text(pdfText(`${CONFIG.orgName} - ${doc.title}`), M, H - 6);
    pdf.text(`Page ${i} / ${pages}`, W - M, H - 6, { align: 'right' });
  }
  pdf.save(pdfText(doc.fileName).replace(/[^A-Za-z0-9._-]+/g, '_') + '.pdf');
}

if (typeof module !== 'undefined') {
  module.exports = { buildGeneralDoc, buildConcoursDoc, docToHtml, exportDocPdf, pdfText };
}
