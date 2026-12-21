import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import IFTL_LOGO from '../assets/iftlLogo.js';
import IFTL_LETTERHEAD_B64 from '../assets/iftlLetterhead.js';
import { formatCurrency } from '../utils/currency';

const INSTITUTE_NAME     = import.meta.env.VITE_DEFAULT_INSTITUTE_NAME || 'IFTL';
const INSTITUTE_SHORT    = INSTITUTE_NAME.split(/\s+/).slice(0, 2).join(' ');
const INSTITUTE_FULL_FR  = 'Institut de Formation Transport & Logistique';
const INSTITUTE_ARABIC   = 'معهد التكوين في مهن النقل والخدمات اللوجستية';
const IS_DEMO = import.meta.env.MODE === 'demo';

// ─── Brand helpers ────────────────────────────────────────────────────────────

function hexToRgbArr(hex) {
  const h = (hex || '#005989').replace('#', '');
  const full = h.length === 3
    ? h.split('').map(c => c + c).join('')
    : h;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function darkenRgb([r, g, b], amt = 30) {
  return [Math.max(0, r - amt), Math.max(0, g - amt), Math.max(0, b - amt)];
}

function lightenToTint([r, g, b], mix = 0.92) {
  return [
    Math.round(r + (255 - r) * mix),
    Math.round(g + (255 - g) * mix),
    Math.round(b + (255 - b) * mix),
  ];
}

// Constantes Direction B par défaut (fallback si aucun branding fourni)
const BRAND_DEFAULT_PRIMARY = '#005989';
const BRAND_DEFAULT_ACCENT  = '#DCB924';

function buildBrand(branding) {
  const primary = hexToRgbArr(branding?.primaryColor || BRAND_DEFAULT_PRIMARY);
  const accent  = hexToRgbArr(branding?.accentColor  || BRAND_DEFAULT_ACCENT);
  return {
    blue:      primary,
    darkBlue:  darkenRgb(primary, 25),
    yellow:    accent,           // accent = barre colorée (ancien "yellow")
    green:     darkenRgb(accent, 20),
    lightBlue: lightenToTint(primary, 0.92),
    white:     [255, 255, 255],
    black:     [26, 26, 46],
    grey:      [107, 114, 128],
    lightGrey: [244, 245, 247],
    coral:     accent,           // alias
    teal:      [0, 201, 167],
  };
}

// BRAND global (Direction B) — utilisé par les helpers partagés via closure
// Chaque fonction exportée appelle _setBrand(branding) en entrée pour le surcharger
let BRAND = buildBrand(null);

function _setBrand(branding) {
  if (branding) BRAND = buildBrand(branding);
  else BRAND = buildBrand(null);
}

const STATUT_LABELS = {
  present: 'P',
  absent_justifie: 'AJ',
  absent_non_justifie: 'ANJ',
  retard: 'R',
};

const MODE_LABELS = {
  virement: 'Virement bancaire',
  especes: 'Espèces',
  cheque: 'Chèque',
  cmi: 'CMI / TPE',
};

// ─── Official IFTL letterhead (entête VF 2025-2026) ───────────────────────────
// Places the full-page letterhead as background, then returns the Y coordinate
// where document content should start (below the IFTL logo band).
// Content area: y ∈ [LETTERHEAD_CONTENT_Y, 272], left margin = 18mm, right = 192mm.
const LETTERHEAD_CONTENT_Y = 76; // mm — just below IFTL logo band
const LETTERHEAD_FOOTER_Y  = 272; // mm — above the red footer line

function applyLetterhead(doc) {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    if (!IS_DEMO) {
      doc.addImage(IFTL_LETTERHEAD_B64, 'JPEG', 0, 0, 210, 297);
    } else {
      // Demo fallback: simple header band
      doc.setFillColor(...BRAND.blue);
      doc.rect(0, 0, 210, 30, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text('IFTL — Document officiel', 105, 18, { align: 'center' });
    }
  }
}

// Apply letterhead to current page only (called right after addPage or at doc start)
function applyLetterheadCurrentPage(doc) {
  if (!IS_DEMO) {
    doc.addImage(IFTL_LETTERHEAD_B64, 'JPEG', 0, 0, 210, 297);
  } else {
    doc.setFillColor(...BRAND.blue);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text('IFTL — Document officiel', 105, 18, { align: 'center' });
  }
}

// ─── Shared helpers ────────────────────────────────────────────────────────────

function drawPageBorder(doc) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.8);
  doc.rect(8, 8, w - 16, h - 16);
}

function drawIftlHeader(doc, title, subtitle) {
  const w = doc.internal.pageSize.getWidth();

  // ── Logo box (left) ───────────────────────────────────────────────────────
  doc.setFillColor(...BRAND.blue);
  doc.roundedRect(10, 5, 22, 18, 1.5, 1.5, 'F');
  if (!IS_DEMO) {
    doc.addImage(IFTL_LOGO, 'PNG', 11, 6, 20, 16);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    INSTITUTE_SHORT.split(/\s+/).slice(0, 2).forEach((p, i) =>
      doc.text(p, 21, 11 + i * 5.5, { align: 'center' })
    );
  }

  // ── Institute name (next to logo) ─────────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.blue);
  doc.text(INSTITUTE_NAME, 35, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...BRAND.grey);
  doc.text('Document officiel — Scolarité', 35, 17);

  // ── Document title (right-aligned) ────────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...BRAND.black);
  doc.text(title, w - 10, 13, { align: 'right' });

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...BRAND.grey);
    doc.text(subtitle, w - 10, 20, { align: 'right' });
  }

  // ── Blue bottom border ────────────────────────────────────────────────────
  doc.setFillColor(...BRAND.blue);
  doc.rect(0, 28, w, 2.5, 'F');

  doc.setTextColor(...BRAND.black);
  return 38;
}

// Official IFTL letterhead header for relevés and attestations.
// Places the full-page letterhead background, then draws a document title box below the logo band.
function drawDocHeader(doc, title, subtitle) {
  const w = doc.internal.pageSize.getWidth();

  // Logo top-left — no colored background
  if (!IS_DEMO) {
    doc.addImage(IFTL_LOGO, 'PNG', 10, 4, 40, 26);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...BRAND.blue);
    doc.text(INSTITUTE_SHORT, 30, 18, { align: 'center' });
  }

  // Institute names right side
  const rx = w - 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...BRAND.blue);
  doc.text(INSTITUTE_FULL_FR, rx, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text(INSTITUTE_ARABIC, rx, 22, { align: 'right' });

  // Blue separator line
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.8);
  doc.line(10, 33, w - 10, 33);

  // Document title — bordered box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.8);
  doc.roundedRect(14, 37, w - 28, 12, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.blue);
  doc.text(title, w / 2, 45, { align: 'center' });

  let yEnd = 53;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...BRAND.grey);
    doc.text(subtitle, w / 2, 53, { align: 'center' });
    yEnd = 59;
  }

  doc.setTextColor(...BRAND.black);
  return yEnd;
}

function drawFooter(doc) {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const pageCount = doc.getNumberOfPages();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    // Light separator line
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.3);
    doc.line(10, h - 10, w - 10, h - 10);

    doc.setFontSize(7);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(156, 163, 175);
    doc.text(
      `Document généré automatiquement — ${INSTITUTE_NAME}`,
      14,
      h - 4
    );

    doc.setFont('helvetica', 'normal');
    doc.text(`Page ${i} / ${pageCount}`, w - 14, h - 4, { align: 'right' });
  }
}

// Footer for documents using the official IFTL letterhead.
// The letterhead already has the SGEFL address footer — do NOT redraw it.
// Just adds "Direction Générale  •  Direction Pédagogique" above the letterhead footer.
function drawReleveSignatureFooter(doc) {
  const w = doc.internal.pageSize.getWidth();
  const y = LETTERHEAD_FOOTER_Y - 4; // 268mm — above red footer line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...BRAND.grey);
  doc.text('Direction Générale', 28, y, { align: 'center' });
  doc.text('Direction Pédagogique', w - 28, y, { align: 'center' });
}

function infoBox(doc, fields, startY, leftMargin = 14, rightMargin = 14) {
  const w = doc.internal.pageSize.getWidth();
  const colW = (w - leftMargin - rightMargin) / 2;
  const lineH = 7;
  const pad = 4;
  const labelW = 28;
  const valueMaxW = colW - labelW - pad - 2;

  const leftFields  = fields.filter((_, i) => i % 2 === 0);
  const rightFields = fields.filter((_, i) => i % 2 === 1);
  const rowCount = Math.max(leftFields.length, rightFields.length);
  const boxH = rowCount * lineH + pad * 2;

  // Very light background + simple border
  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.3);
  doc.roundedRect(leftMargin, startY, w - leftMargin - rightMargin, boxH, 1, 1, 'FD');

  // Faint vertical divider
  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.2);
  doc.line(leftMargin + colW, startY + pad, leftMargin + colW, startY + boxH - pad);

  const renderCol = (list, x) => {
    list.forEach((f, i) => {
      const y = startY + pad + lineH * i + lineH * 0.72;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      doc.text(`${f.label} :`, x, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...BRAND.black);
      const str = String(f.value ?? '—');
      const parts = doc.splitTextToSize(str, valueMaxW);
      const display = parts.length > 1 ? parts[0].trimEnd() + '…' : parts[0];
      doc.text(display, x + labelW, y);
    });
  };

  renderCol(leftFields,  leftMargin + pad);
  renderCol(rightFields, leftMargin + colW + pad);

  return startY + boxH + 6;
}

function sectionTitle(doc, text, y) {
  const w = doc.internal.pageSize.getWidth();
  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.3);
  doc.line(14, y, w - 14, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.blue);
  doc.text(text.toUpperCase(), 14, y + 5.5);
  return y + 11;
}

// ─── generateRecu ─────────────────────────────────────────────────────────────

/**
 * Generates a payment receipt PDF for a facture.
 *
 * @param {object} facture - Firestore facture document
 * @param {object} etudiant - { nom, prenom, cin, groupeId }
 */
export function generateRecu(facture, etudiant, devise = 'MAD', branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const today = format(new Date(), 'dd MMMM yyyy', { locale: fr });
  const recuNum = facture.reference || `REC-${Date.now()}`;
  const paiements = facture.paiements || [];
  const totalPaye = paiements.reduce((s, p) => s + (Number(p.montant) || 0), 0);
  const resteDu = (facture.montantTotal || 0) - totalPaye;

  // ── Header ──
  let y = drawIftlHeader(doc, 'REÇU DE PAIEMENT', `N° ${recuNum}`);

  // Reference & date row
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...BRAND.grey);
  doc.text(`Date d'émission : ${today}`, 14, y + 2);
  doc.text(`Référence reçu : ${recuNum}`, doc.internal.pageSize.getWidth() - 14, y + 2, { align: 'right' });
  y += 9;

  // ── Student info ──
  y = sectionTitle(doc, 'Informations de l\'apprenant', y);
  y = infoBox(doc, [
    { label: 'Nom', value: etudiant.nom || facture.studentNom || '—' },
    { label: 'Prénom', value: etudiant.prenom || facture.studentPrenom || '—' },
    { label: 'CIN', value: etudiant.cin || '—' },
    { label: 'Filière / Groupe', value: etudiant.groupeId || facture.filiere || '—' },
    { label: 'Année académique', value: facture.anneeAcademique || '—' },
    { label: 'Description', value: facture.description || '—' },
  ], y);

  // ── Payment history table ──
  y = sectionTitle(doc, 'Détail des paiements', y);

  const payRows = paiements.map((p, i) => [
    i + 1,
    p.date ? format(new Date(p.date), 'dd/MM/yyyy') : '—',
    formatCurrency(Number(p.montant) || 0, devise),
    MODE_LABELS[p.mode] || p.mode || '—',
    p.reference || '—',
  ]);

  if (payRows.length === 0) {
    payRows.push(['—', '—', '—', '—', '—']);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['#', 'Date', 'Montant', 'Mode', 'Référence']],
    body: payRows,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: {
      fillColor: BRAND.blue,
      textColor: BRAND.white,
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: { fillColor: BRAND.lightBlue },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 30 },
      2: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 40 },
    },
  });

  y = doc.lastAutoTable.finalY + 8;

  const w = doc.internal.pageSize.getWidth();
  const fmt = (n) => formatCurrency(n, devise);

  // ── Statut badge (left) ──
  const statutLabel = resteDu <= 0 ? 'SOLDÉE' : totalPaye > 0 ? 'PARTIELLEMENT PAYÉE' : 'IMPAYÉE';
  const statutColor = resteDu <= 0 ? [0, 140, 70] : totalPaye > 0 ? [180, 120, 0] : [180, 0, 0];
  const badgeW = 68;
  doc.setFillColor(...statutColor);
  doc.roundedRect(14, y, badgeW, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(statutLabel, 14 + badgeW / 2, y + 6.8, { align: 'center' });

  // ── Summary table (right) ──
  const sumX = w / 2 + 4;
  const sumW = w / 2 - 18;
  const lineH = 8;
  const sumH = 3 * lineH + 8;
  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(sumX, y, sumW, sumH, 2, 2, 'FD');

  const sumRows = [
    { label: 'Montant total', value: fmt(facture.montantTotal || 0), color: BRAND.darkBlue },
    { label: 'Total versé', value: fmt(totalPaye), color: [0, 130, 65] },
    { label: 'Reste dû', value: fmt(Math.max(0, resteDu)), color: resteDu > 0 ? [180, 0, 0] : [0, 130, 65] },
  ];
  sumRows.forEach((r, i) => {
    const ry = y + 4 + lineH * i + lineH * 0.75;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...BRAND.darkBlue);
    doc.text(r.label, sumX + 5, ry);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...r.color);
    doc.text(r.value, sumX + sumW - 5, ry, { align: 'right' });
  });

  // ── Signature zone ──
  y += sumH + 10;
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(14, y + 14, 80, y + 14);
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.grey);
  doc.text('Cachet et signature', 14, y + 19);

  drawFooter(doc);

  const nom = (etudiant.nom || facture.studentNom || 'inconnu').toLowerCase().replace(/\s+/g, '_');
  const dateStr = format(new Date(), 'yyyyMMdd');
  doc.save(`recu-${nom}-${dateStr}.pdf`);
}

// ─── generateRecuOfficielIFTL ─────────────────────────────────────────────────

/**
 * Generates the official IFTL payment receipt PDF (Reçu de Paiement).
 * Only for Licence CNAM (LC prefix) and Mastère MLAI (MLAI prefix).
 *
 * @param {object} data
 *   refNumero       - formatted reference e.g. 'LC001/2026'
 *   nom             - student last name (uppercase)
 *   prenom          - student first name
 *   cin             - N° C.N.I.E.
 *   codeApprenant   - N° d'inscription (may be empty)
 *   cycle           - 'Licence CNAM' | 'Mastère MLAI'
 *   promotion       - academic year e.g. '2026-2027'
 *   montant         - amount (number)
 *   montantLettres  - amount in French words
 *   typeFrais       - e.g. "frais d'inscription"
 *   modePaiement    - e.g. 'Virement bancaire'
 *   refOperation    - N° Chèque / référence
 *   banque          - bank / agency
 *   versePar        - payer name
 *   dateEmission    - formatted date string
 */
export function generateRecuOfficielIFTL(data, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  const {
    refNumero = '',
    nom = '',
    prenom = '',
    cin = '',
    codeApprenant = '',
    cycle = '',
    promotion = '',
    montant = 0,
    montantLettres = '',
    typeFrais = "frais d'inscription",
    modePaiement = '',
    refOperation = '',
    banque = '',
    versePar = '',
    dateEmission = format(new Date(), 'dd MMMM yyyy', { locale: fr }),
  } = data;

  // ── Header (logo + title + reference) ───────────────────────────────────────
  let y = drawIftlHeader(doc, 'REÇU DE PAIEMENT', `N° : ${refNumero}`);
  y += 6;

  // ── Intro text ───────────────────────────────────────────────────────────────
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.black);
  const introLines = doc.splitTextToSize(
    "L'Institut de Formation aux Métiers du Transport et de la Logistique (IFTL) certifie avoir reçu de :",
    w - 28
  );
  doc.text(introLines, 14, y);
  y += introLines.length * 5 + 5;

  // ── Student fields (bullet list style) ──────────────────────────────────────
  const LABEL_W = 52;
  const fields = [
    { label: 'Nom', value: (nom || '').toUpperCase() },
    { label: 'Prénom', value: prenom },
    { label: 'N° C.N.I.E.', value: cin },
    { label: "N° d'inscription", value: codeApprenant || '—' },
    { label: 'Cycle', value: cycle },
    { label: 'Promotion', value: promotion },
  ];

  fields.forEach(f => {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BRAND.grey);
    doc.text('•', 16, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...BRAND.darkBlue);
    doc.text(`${f.label} :`, 20, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BRAND.black);
    doc.text(String(f.value || '—'), 20 + LABEL_W, y);
    y += 7;
  });
  y += 4;

  // ── "La Somme de" section ────────────────────────────────────────────────────
  y = sectionTitle(doc, 'La Somme De', y);

  // Amount box
  const amtStr = `${montantLettres} (${montant.toLocaleString('fr-MA')} DH)`;
  const amtLines = doc.splitTextToSize(amtStr, w - 38);
  const amtBoxH = amtLines.length * 6.5 + 10;
  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, y, w - 28, amtBoxH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text(amtLines, 20, y + 7);
  y += amtBoxH + 5;

  // Corresponding to ...
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.grey);
  const correspondText = `Correspondant au règlement des ${typeFrais} au titre de l'année académique ${promotion}.`;
  const correspondLines = doc.splitTextToSize(correspondText, w - 28);
  doc.text(correspondLines, 14, y);
  y += correspondLines.length * 5 + 8;

  // ── Payment details section ──────────────────────────────────────────────────
  y = sectionTitle(doc, 'Détails du Paiement', y);
  y += 2;

  const payDetails = [
    { label: 'Mode de paiement', value: modePaiement },
    { label: 'Référence de l\'opération / N° Chèque', value: refOperation || '—' },
    { label: 'Banque / Agence', value: banque || '—' },
    { label: 'Versé par', value: versePar },
  ];

  const PLABEL_W = 70;
  payDetails.forEach(f => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...BRAND.darkBlue);
    doc.text(`${f.label} :`, 16, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BRAND.black);
    doc.text(String(f.value || '—'), 16 + PLABEL_W, y);
    y += 7;
  });
  y += 6;

  // ── Legal statement ──────────────────────────────────────────────────────────
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.2);
  doc.line(14, y, w - 14, y);
  y += 6;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(...BRAND.black);
  const stmtLines = doc.splitTextToSize(
    "Le présent reçu est délivré à l'intéressé(e) pour servir et valoir ce que de droit.",
    w - 28
  );
  doc.text(stmtLines, 14, y);
  y += stmtLines.length * 5 + 5;

  // ── Mention légale ───────────────────────────────────────────────────────────
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.grey);
  const mentionText = "Mention légale : Les frais d'inscription acquittés sont non remboursables sauf cas de force majeure dûment justifié et accepté par la direction de l'IFTL.";
  const mentionLines = doc.splitTextToSize(mentionText, w - 28);
  doc.text(mentionLines, 14, y);
  y += mentionLines.length * 4.5 + 10;

  // ── Date & Signature zone ────────────────────────────────────────────────────
  const pageH = doc.internal.pageSize.getHeight();
  const sigY = Math.max(y, pageH - 55);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.black);
  doc.text(`Fait à Nouaceur, le ${dateEmission}`, 14, sigY);

  // Signature box (right)
  const sigBoxX = w - 14 - 70;
  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(sigBoxX, sigY - 4, 70, 28, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text('La Direction', sigBoxX + 35, sigY + 4, { align: 'center' });
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(...BRAND.grey);
  doc.text('Cachet & Signature', sigBoxX + 35, sigY + 10, { align: 'center' });

  // Coral accent footer bar (no drawFooter — single page, no page number)
  doc.setFillColor(...BRAND.coral);
  doc.rect(0, pageH - 10, w, 10, 'F');
  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...BRAND.white);
  doc.text(`Document officiel — ${INSTITUTE_NAME}`, w / 2, pageH - 3.5, { align: 'center' });
  doc.text(refNumero, w - 14, pageH - 3.5, { align: 'right' });

  const safeNom = (nom || 'apprenant').replace(/[^a-z0-9]/gi, '_').toLowerCase();
  const safeRef = refNumero.replace(/[^a-z0-9]/gi, '_');
  doc.save(`Recu_IFTL_${safeNom}_${safeRef}.pdf`);
}

// ─── generateBulletin ─────────────────────────────────────────────────────────

/**
 * Generates a grade bulletin PDF.
 *
 * @param {object} student - { prenom, nom, code, cin, groupeId }
 * @param {string} groupeNom
 * @param {Array}  bulletin - [{ moduleName, coeff, notes:[{evalTitre, evalType, evalCoeff, note, absent, bareme}], moyenne }]
 * @param {string} anneeAcad - e.g. '2025-2026'
 */
export function generateBulletin(student, groupeNom, bulletin, anneeAcad = '2025-2026', branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const today = format(new Date(), 'dd MMMM yyyy', { locale: fr });

  // ── Header ──
  let y = drawIftlHeader(doc, 'BULLETIN DE NOTES', `Année académique : ${anneeAcad}`);
  y += 3;

  // ── Student info box ──
  y = sectionTitle(doc, 'Informations de l\'apprenant', y);
  y = infoBox(doc, [
    { label: 'Nom', value: student.nom || '—' },
    { label: 'Prénom', value: student.prenom || '—' },
    { label: 'Code', value: student.code || '—' },
    { label: 'CIN', value: student.cin || '—' },
    { label: 'Groupe', value: groupeNom || student.groupeId || '—' },
    { label: 'Année acad.', value: anneeAcad },
  ], y);

  // ── Compute general average ──
  const validMods = bulletin.filter(b => b.moyenne !== null && b.moyenne !== undefined);
  const totalCoeff = validMods.reduce((sum, b) => sum + (b.coeff || 1), 0);
  const moyenneGen = totalCoeff > 0
    ? validMods.reduce((sum, b) => sum + b.moyenne * (b.coeff || 1), 0) / totalCoeff
    : null;

  const appreciation = (moy) => {
    if (moy === null || moy === undefined) return '—';
    if (moy >= 16) return 'Très bien';
    if (moy >= 14) return 'Bien';
    if (moy >= 12) return 'Assez bien';
    if (moy >= 10) return 'Passable';
    return 'Insuffisant';
  };

  // ── Per-module tables ──
  for (const mod of bulletin) {
    y = sectionTitle(doc, `Module : ${mod.moduleName}  (coeff. ${mod.coeff ?? 1})`, y);

    const rows = mod.notes.map(n => {
      const noteOn20 = (!n.absent && n.note !== null && n.note !== undefined)
        ? ((n.note / (n.bareme || 20)) * 20).toFixed(2)
        : null;
      return [
        n.evalTitre || '—',
        n.evalType || '—',
        String(n.evalCoeff ?? 1),
        n.absent ? 'Absent(e)' : (n.note !== null && n.note !== undefined ? `${n.note}/${n.bareme ?? 20}` : '—'),
        noteOn20 !== null ? noteOn20 : '—',
      ];
    });

    // Add moyenne row
    if (mod.moyenne !== null && mod.moyenne !== undefined) {
      rows.push([
        { content: 'Moyenne du module', colSpan: 3, styles: { fontStyle: 'bold', fillColor: BRAND.lightBlue } },
        { content: '', styles: { fillColor: BRAND.lightBlue } },
        { content: mod.moyenne.toFixed(2) + '/20', styles: { fontStyle: 'bold', fillColor: BRAND.lightBlue, textColor: mod.moyenne >= 10 ? [0, 110, 55] : [160, 0, 0] } },
      ]);
    }

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      head: [['Évaluation', 'Type', 'Coeff.', 'Note / Barème', '/20']],
      body: rows,
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: {
        fillColor: BRAND.blue,
        textColor: BRAND.white,
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: { fillColor: [248, 250, 253] },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 32 },
        2: { cellWidth: 18, halign: 'center' },
        3: { cellWidth: 30, halign: 'center' },
        4: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell(data) {
        if (data.section === 'body' && data.column.index === 4) {
          const val = parseFloat(data.cell.text[0]);
          if (!isNaN(val)) {
            data.cell.styles.textColor = val >= 10 ? [0, 110, 55] : [160, 0, 0];
          }
        }
        if (data.section === 'body' && data.column.index === 3) {
          if (data.cell.text[0] === 'Absent(e)') {
            data.cell.styles.textColor = [180, 0, 0];
            data.cell.styles.fontStyle = 'italic';
          }
        }
      },
    });

    y = doc.lastAutoTable.finalY + 6;

    // Page overflow guard
    if (y > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      y = 20;
    }
  }

  // ── Moyenne générale & appreciation ──
  y = sectionTitle(doc, 'Résultat général', y);

  const w = doc.internal.pageSize.getWidth();
  const appText = appreciation(moyenneGen);
  const appColor = moyenneGen === null ? BRAND.grey
    : moyenneGen >= 10 ? [0, 120, 60]
    : [180, 0, 0];

  // Summary row via autoTable
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Désignation', 'Valeur', 'Appréciation']],
    body: [
      [
        { content: 'Moyenne Générale', styles: { fontStyle: 'bold' } },
        { content: moyenneGen !== null ? `${moyenneGen.toFixed(2)} / 20` : 'Non calculée', styles: { fontStyle: 'bold', textColor: appColor, halign: 'center' } },
        { content: appText, styles: { fontStyle: 'bold', textColor: appColor, halign: 'center' } },
      ],
    ],
    styles: { fontSize: 10, cellPadding: 4 },
    headStyles: { fillColor: BRAND.blue, textColor: BRAND.white, fontStyle: 'bold', fontSize: 8.5 },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 50, halign: 'center' },
      2: { cellWidth: 50, halign: 'center' },
    },
  });

  y = doc.lastAutoTable.finalY + 10;

  // ── Date & signature zone ──
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...BRAND.grey);
  doc.text(`Édité le ${today}`, 14, y);

  // Signature box right
  const sigX = w - 14 - 70;
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.rect(sigX, y - 4, 70, 22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text('Signature & Cachet', sigX + 35, y + 2, { align: 'center' });
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(...BRAND.grey);
  doc.text('Direction pédagogique', sigX + 35, y + 8, { align: 'center' });

  drawFooter(doc);

  const nom = (student.nom || 'apprenant').toLowerCase().replace(/\s+/g, '_');
  const annee = anneeAcad.replace(/[^0-9]/g, '-');
  doc.save(`bulletin-${nom}-${annee}.pdf`);
}

// ─── generatePlanningPDF ──────────────────────────────────────────────────────

const SESSION_COLORS = {
  CM: { fill: [0, 89, 137],    text: [255, 255, 255], bar: [0, 58, 90] },
  TD: { fill: [0, 150, 136],   text: [255, 255, 255], bar: [0, 100, 90] },
  TP: { fill: [124, 58, 237],  text: [255, 255, 255], bar: [91, 33, 182] },
  DS: { fill: [220, 38, 38],   text: [255, 255, 255], bar: [185, 20, 20] },
  _default: { fill: [71, 85, 105], text: [255, 255, 255], bar: [51, 65, 85] },
};

// Palettes distinctes pour multi-groupes (8 couleurs)
export const GROUP_PALETTES = [
  { fill: [0,  89, 137], text: [255,255,255], bar: [0,  58,  90] },  // IFTL Blue
  { fill: [13,148, 136], text: [255,255,255], bar: [0, 100,  90] },  // Teal
  { fill: [124, 58, 237],text: [255,255,255], bar: [91,  33, 182] }, // Violet
  { fill: [220, 38,  38],text: [255,255,255], bar: [185, 20,  20] }, // Red
  { fill: [180, 83,   9],text: [255,255,255], bar: [146, 64,  14] }, // Amber
  { fill: [ 22,163,  74],text: [255,255,255], bar: [ 15,118,  55] }, // Green
  { fill: [190, 24,  93],text: [255,255,255], bar: [157,  9,  72] }, // Pink
  { fill: [ 71, 85, 105],text: [255,255,255], bar: [ 51, 65,  85] }, // Slate
];

function toMinutes(hhmm) {
  if (!hhmm) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
}

/**
 * Generates a visual weekly timetable grid PDF.
 * Supports single-group (legacy) and multi-group export with color coding per group.
 *
 * @param {Array}  sessionsByGroupOrSessions
 *   New format: [{ groupe: {id, nom}, sessions: [...] }]
 *   Old format: session objects array (single group — backward compatible)
 * @param {Array}  groupes      - { id, nom }
 * @param {Array}  intervenants - { id, prenom, nom }
 * @param {Array}  modules      - { id, nom }
 * @param {string} weekLabel    - e.g. "Semaine du 19 au 25 mai 2025"
 * @param {Date[]} weekDays     - Array of 6 Date objects (Mon–Sat)
 * @param {string} groupeNom   - (legacy) Active group name for title
 */
export function generatePlanningPDF(sessionsByGroupOrSessions, groupes, intervenants, modules, weekLabel, weekDays, groupeNom, branding = null) {
  _setBrand(branding);
  // Normalize: new format = [{groupe, sessions}], old format = sessions array
  const isNewFormat = Array.isArray(sessionsByGroupOrSessions)
    && sessionsByGroupOrSessions.length > 0
    && sessionsByGroupOrSessions[0]?.groupe !== undefined;
  const sessionsByGroup = isNewFormat
    ? sessionsByGroupOrSessions
    : [{ groupe: { id: '', nom: groupeNom || '' }, sessions: sessionsByGroupOrSessions || [] }];
  const isMulti    = sessionsByGroup.length > 1;
  const groupCount = sessionsByGroup.length;
  const sessions   = sessionsByGroup.flatMap(sg => sg.sessions || []);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const PW = 297; const PH = 210;

  const intMap = Object.fromEntries((intervenants || []).map(i => [i.id, `${i.prenom?.[0] || ''}. ${i.nom || ''}`]));
  const modMap = Object.fromEntries((modules || []).map(m => [m.id, m.nom]));

  // ── Header ──────────────────────────────────────────────────────────────────
  doc.setFillColor(...BRAND.blue);
  doc.rect(0, 0, PW, 22, 'F');
  // Diagonal accent strip right
  doc.setFillColor(44, 32, 133);
  doc.triangle(PW - 50, 0, PW, 0, PW, 22, 'F');
  // Coral accent bar
  doc.setFillColor(...BRAND.coral);
  doc.rect(0, 22, PW, 2.5, 'F');

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(6, 1, 32, 20, 1, 1, 'F');
  if (!IS_DEMO) {
    doc.addImage(IFTL_LOGO, 'PNG', 7, 2, 30, 18);
  } else {
    doc.setTextColor(...BRAND.blue);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    INSTITUTE_NAME.split(/\s+/).forEach((word, i) => doc.text(word, 22, 7 + i * 5, { align: 'center' }));
    doc.setTextColor(255, 255, 255);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('EMPLOI DU TEMPS', PW - 10, 10, { align: 'right' });

  const titleNom = isMulti
    ? sessionsByGroup.map(sg => sg.groupe.nom).join(' · ').slice(0, 80)
    : (groupeNom || sessionsByGroup[0]?.groupe?.nom || '');
  if (titleNom) {
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.text(titleNom, PW - 10, 16, { align: 'right' });
  }
  if (weekLabel) {
    doc.setFontSize(7);
    doc.setTextColor(BRAND.coral[0], BRAND.coral[1], BRAND.coral[2]);
    doc.text(weekLabel, PW - 10, 21, { align: 'right' });
  }

  // ── Grid geometry ────────────────────────────────────────────────────────────
  const ML = 8; const MR = 8; const MT = 27;
  const MB = isMulti ? 20 : 12;
  const GRID_W = PW - ML - MR;
  const GRID_H = PH - MT - MB;

  const TIME_COL_W = 14;
  const DAY_COUNT  = 6;
  const DAY_W = (GRID_W - TIME_COL_W) / DAY_COUNT;
  const PAD   = 0.8;

  const START = 8 * 60;   // 08:00
  const END   = 17 * 60 + 30; // 17:30
  const RANGE = END - START;
  const SCALE = GRID_H / RANGE; // mm per minute

  // Day names
  const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  // ── Day header row (within grid) ─────────────────────────────────────────────
  const HDR_H = 8;

  // Time axis header cell
  doc.setFillColor(...BRAND.darkBlue);
  doc.rect(ML, MT, TIME_COL_W, HDR_H, 'F');

  // Day header cells
  for (let di = 0; di < DAY_COUNT; di++) {
    const x = ML + TIME_COL_W + di * DAY_W;
    doc.setFillColor(...BRAND.blue);
    doc.rect(x, MT, DAY_W, HDR_H, 'F');
    if (di > 0) {
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.2);
      doc.line(x, MT, x, MT + HDR_H);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text(DAY_LABELS[di], x + DAY_W / 2, MT + 4, { align: 'center' });

    if (weekDays?.[di]) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(BRAND.yellow[0], BRAND.yellow[1], BRAND.yellow[2]);
      doc.text(format(weekDays[di], 'dd/MM'), x + DAY_W / 2, MT + 7, { align: 'center' });
    }

    // Multi-group: colored sub-column indicator at bottom of day header
    if (isMulti) {
      const subW = (DAY_W - PAD * 2) / groupCount;
      sessionsByGroup.forEach((sg, gi) => {
        const pal = GROUP_PALETTES[gi % GROUP_PALETTES.length];
        doc.setFillColor(...pal.fill);
        doc.rect(x + PAD + gi * subW, MT + HDR_H - 1.8, subW - 0.3, 1.8, 'F');
      });
    }
  }

  // ── Grid body ─────────────────────────────────────────────────────────────────
  const bodyTop = MT + HDR_H;
  const bodyH   = GRID_H - HDR_H;

  // Background
  doc.setFillColor(248, 250, 252);
  doc.rect(ML, bodyTop, GRID_W, bodyH, 'F');

  // Hour grid lines + time labels
  for (let m = START; m <= END; m += 30) {
    const y = bodyTop + (m - START) * SCALE;
    const isHour = m % 60 === 0;
    doc.setDrawColor(isHour ? 190 : 220, isHour ? 200 : 228, isHour ? 215 : 240);
    doc.setLineWidth(isHour ? 0.25 : 0.1);
    doc.line(ML + TIME_COL_W, y, ML + GRID_W, y);

    if (isHour) {
      const hh = Math.floor(m / 60);
      doc.setFont('helvetica', isHour ? 'bold' : 'normal');
      doc.setFontSize(6);
      doc.setTextColor(80, 100, 120);
      doc.text(`${hh}h`, ML + TIME_COL_W - 2, y + 0.5, { align: 'right' });
    }
  }

  // Day separators
  for (let di = 1; di < DAY_COUNT; di++) {
    const x = ML + TIME_COL_W + di * DAY_W;
    doc.setDrawColor(200, 215, 230);
    doc.setLineWidth(0.2);
    doc.line(x, bodyTop, x, bodyTop + bodyH);
  }

  // Multi-group: sub-column dividers within each day column
  if (isMulti) {
    const subW = (DAY_W - PAD * 2) / groupCount;
    doc.setLineWidth(0.12);
    for (let di = 0; di < DAY_COUNT; di++) {
      const dayX = ML + TIME_COL_W + di * DAY_W;
      for (let gi = 1; gi < groupCount; gi++) {
        const sx = dayX + PAD + gi * subW;
        doc.setDrawColor(180, 195, 215);
        doc.line(sx, bodyTop, sx, bodyTop + bodyH);
      }
    }
  }

  // ── Session blocks ───────────────────────────────────────────────────────────

  // Build date→dayIndex map from weekDays
  const dayIndexMap = {};
  if (weekDays) {
    weekDays.forEach((d, i) => {
      dayIndexMap[format(d, 'yyyy-MM-dd')] = i;
    });
  }

  // Map session id → group index for color assignment (multi-group mode)
  const sessionGroupIndex = {};
  sessionsByGroup.forEach((sg, gi) => {
    (sg.sessions || []).forEach(s => { if (s.id) sessionGroupIndex[s.id] = gi; });
  });

  (sessions || []).forEach(s => {
    // Normalize s.date → 'yyyy-MM-dd' string
    let dateStr;
    const sd = s.date;
    if (typeof sd === 'string') dateStr = sd;
    else if (sd?.toDate) dateStr = format(sd.toDate(), 'yyyy-MM-dd');
    else if (sd instanceof Date) dateStr = format(sd, 'yyyy-MM-dd');
    else return;

    const di = dayIndexMap[dateStr];
    if (di === undefined || di < 0 || di >= DAY_COUNT) return;

    const startMin = toMinutes(s.heureDebut);
    const endMin   = toMinutes(s.heureFin);
    if (!startMin || !endMin || endMin <= startMin) return;
    if (startMin < START || endMin > END + 60) return;

    const top    = bodyTop + (Math.max(startMin, START) - START) * SCALE;
    const height = (Math.min(endMin, END) - Math.max(startMin, START)) * SCALE;
    if (height < 1) return;

    // Position + color: one fixed sub-column per group in multi mode, full column in single
    const type = (s.type || '').toUpperCase();
    let col, left, width;
    if (isMulti) {
      const gi  = (s.id ? sessionGroupIndex[s.id] : undefined) ?? 0;
      col       = GROUP_PALETTES[gi % GROUP_PALETTES.length];
      const subW = (DAY_W - PAD * 2) / groupCount;
      left  = ML + TIME_COL_W + di * DAY_W + PAD + gi * subW;
      width = subW - 0.8;
    } else {
      col   = SESSION_COLORS[type] || SESSION_COLORS._default;
      left  = ML + TIME_COL_W + di * DAY_W + PAD;
      width = DAY_W - PAD * 2;
    }

    // Block background
    doc.setFillColor(...col.fill);
    doc.roundedRect(left, top, width, height, 0.8, 0.8, 'F');

    // Left accent bar
    doc.setFillColor(...col.bar);
    doc.rect(left, top, 1.5, height, 'F');

    // Text content
    const txtX = left + 2.5;
    const maxW  = width - 3;
    let txtY   = top + 3;

    const moduleName = modMap[s.moduleId] || s.module || '';
    if (moduleName) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(height > 12 ? 6 : 5.5);
      doc.setTextColor(...col.text);
      const lines = doc.splitTextToSize(moduleName, maxW);
      const show  = height > 16 ? lines.slice(0, 2) : lines.slice(0, 1);
      doc.text(show, txtX, txtY);
      txtY += show.length * (height > 12 ? 4 : 3.5);
    }

    if (height > 10) {
      const intNom = intMap[s.intervenantId] || '';
      if (intNom) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(5);
        doc.setTextColor(col.text[0], col.text[1], col.text[2]);
        doc.text(doc.splitTextToSize(intNom, maxW)[0], txtX, txtY);
        txtY += 3;
      }
      if (s.salle && height > 14) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5);
        doc.text(`Salle ${s.salle}`, txtX, txtY);
      }
    }

    // Type badge (top-right corner)
    if (type && height > 8) {
      doc.setFontSize(4.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(col.text[0], col.text[1], col.text[2]);
      doc.text(type, left + width - 1.5, top + 3, { align: 'right' });
    }
  });

  // ── Legend ───────────────────────────────────────────────────────────────────
  const legendY = bodyTop + bodyH + 3;
  if (isMulti) {
    // One color swatch + group name per group
    let lx = ML + TIME_COL_W;
    sessionsByGroup.forEach((sg, gi) => {
      const pal = GROUP_PALETTES[gi % GROUP_PALETTES.length];
      doc.setFillColor(...pal.fill);
      doc.roundedRect(lx, legendY, 4, 4, 0.5, 0.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(60, 70, 90);
      doc.text(sg.groupe.nom, lx + 5.5, legendY + 3);
      lx += 5.5 + Math.min(doc.getTextWidth(sg.groupe.nom) + 8, 48);
      if (lx > PW - 50) lx = ML + TIME_COL_W;
    });
  } else {
    // Session type legend (single group — existing behaviour)
    const typesInUse = [...new Set((sessions || []).map(s => (s.type || '').toUpperCase()).filter(Boolean))];
    let lx = ML + TIME_COL_W;
    typesInUse.forEach(type => {
      const col = SESSION_COLORS[type] || SESSION_COLORS._default;
      doc.setFillColor(...col.fill);
      doc.rect(lx, legendY, 3, 3, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(60, 70, 90);
      doc.text(type === 'CM' ? 'Cours Magistral' : type === 'TD' ? 'Travaux Dirigés' : type === 'TP' ? 'Travaux Pratiques' : type === 'DS' ? 'Devoir Surveillé' : type, lx + 4, legendY + 2.2);
      lx += 40;
    });
  }

  // ── Footer ────────────────────────────────────────────────────────────────────
  doc.setFillColor(...BRAND.coral);
  doc.rect(0, PH - 8, PW, 8, 'F');
  doc.setFontSize(6);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(255, 255, 255);
  doc.text(`Document généré automatiquement — ${INSTITUTE_NAME}`, PW / 2, PH - 3, { align: 'center' });
  const dateStr = format(new Date(), 'yyyyMMdd');
  doc.text(`Imprimé le ${format(new Date(), 'dd/MM/yyyy')}`, PW - 10, PH - 3, { align: 'right' });

  const saveNom = isMulti
    ? `multi_${sessionsByGroup.length}groupes`
    : (groupeNom || sessionsByGroup[0]?.groupe?.nom || 'groupe');
  doc.save(`EDT_${saveNom.replace(/[^a-z0-9]/gi, '_')}_${dateStr}.pdf`);
}

// ─── Legacy exports (kept intact) ────────────────────────────────────────────

export function generateFeuillEmargement({ session, students, presences, intervenant, groupe }, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const dateStr = session.date
    ? format(new Date(session.date), 'EEEE dd MMMM yyyy', { locale: fr })
    : 'Date inconnue';

  let y = drawIftlHeader(doc, 'FEUILLE D\'ÉMARGEMENT', dateStr);
  y += 2;

  // Session info box
  y = infoBox(doc, [
    { label: 'Module',      value: session.module || '—' },
    { label: 'Groupe',      value: groupe?.nom || '—' },
    { label: 'Horaire',     value: `${session.heureDebut} – ${session.heureFin}` },
    { label: 'Intervenant', value: intervenant ? `${intervenant.prenom} ${intervenant.nom}` : '—' },
    { label: 'Salle',       value: session.salle || '—' },
    { label: 'Type',        value: session.type?.toUpperCase() || '—' },
  ], y);

  // Contenu de la séance
  if (session.contenuSeance || session.objectifs) {
    const w = doc.internal.pageSize.getWidth();
    const boxX = 14;
    const boxW = w - 28;

    if (session.contenuSeance) {
      y = sectionTitle(doc, 'Contenu de la séance', y);
      const lines = doc.splitTextToSize(session.contenuSeance, boxW - 8);
      const boxH = lines.length * 5 + 8;
      doc.setFillColor(248, 250, 253);
      doc.setDrawColor(...BRAND.blue);
      doc.setLineWidth(0.3);
      doc.roundedRect(boxX, y, boxW, boxH, 2, 2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...BRAND.black);
      doc.text(lines, boxX + 4, y + 6);
      y += boxH + 4;
    }

    if (session.objectifs) {
      y = sectionTitle(doc, 'Objectifs pédagogiques', y);
      const lines = doc.splitTextToSize(session.objectifs, boxW - 8);
      const boxH = lines.length * 5 + 8;
      doc.setFillColor(248, 250, 253);
      doc.setDrawColor(...BRAND.blue);
      doc.setLineWidth(0.3);
      doc.roundedRect(boxX, y, boxW, boxH, 2, 2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...BRAND.black);
      doc.text(lines, boxX + 4, y + 6);
      y += boxH + 4;
    }
  }

  // Attendance table
  y = sectionTitle(doc, 'Liste de présence', y);

  const presenceMap = {};
  for (const p of presences) presenceMap[p.studentId] = p;

  const rows = students.map((s, i) => {
    const p = presenceMap[s.id];
    const statut = p ? STATUT_LABELS[p.statut] || '—' : '—';
    return [
      i + 1,
      s.nom.toUpperCase(),
      s.prenom,
      s.cin || '—',
      statut,
      p?.statut === 'retard' ? p.heureArrivee || '' : '',
      '',
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['#', 'Nom', 'Prénom', 'CIN', 'Statut', 'Heure arr.', 'Signature']],
    body: rows,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: BRAND.blue, textColor: BRAND.white, fontStyle: 'bold', fontSize: 8.5 },
    alternateRowStyles: { fillColor: BRAND.lightBlue },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 22 },
      6: { cellWidth: 30 },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 4) {
        const v = data.cell.text[0];
        if (v === 'P')   data.cell.styles.textColor = [0, 120, 60];
        if (v === 'ANJ') data.cell.styles.textColor = [180, 0, 0];
        if (v === 'AJ')  data.cell.styles.textColor = [0, 80, 160];
        if (v === 'R')   data.cell.styles.textColor = [180, 120, 0];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  drawFooter(doc);

  const filename = `emargement_${(session.module || 'session').replace(/[^a-z0-9]/gi, '_')}_${session.date ? format(new Date(session.date), 'yyyyMMdd') : 'export'}.pdf`;
  doc.save(filename);
}

export function generateAbsenceReport({ students, absencesByStudent, academicYear }, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const subtitle = `Année académique : ${academicYear || '—'} · Généré le ${format(new Date(), 'dd/MM/yyyy à HH:mm')}`;
  drawIftlHeader(doc, 'RAPPORT DES ABSENCES', subtitle);
  drawPageBorder(doc);

  const rows = students.map((s, i) => {
    const data = absencesByStudent[s.id] || {};
    const totalScore = Object.values(data).reduce((acc, m) => acc + (m.score || 0), 0);
    const alertLevel = totalScore >= 5 ? 'DANGER' : totalScore >= 3 ? 'ALERTE' : 'OK';
    const modules = Object.entries(data)
      .map(([mod, m]) => `${mod}: ${m.score}`)
      .join(' | ');
    return [
      i + 1,
      `${s.nom} ${s.prenom}`,
      s.groupeNom || s.filiere || '—',
      totalScore.toFixed(1),
      alertLevel,
      modules || '—',
    ];
  });

  autoTable(doc, {
    startY: 52,
    head: [['#', 'Apprenant', 'Groupe', 'Score total', 'Alerte', 'Détail par module']],
    body: rows,
    styles: { fontSize: 9 },
    headStyles: { fillColor: BRAND.darkBlue, textColor: 255 },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 4) {
        const val = data.cell.text[0];
        if (val === 'DANGER') data.cell.styles.textColor = [180, 0, 0];
        else if (val === 'ALERTE') data.cell.styles.textColor = [180, 120, 0];
        else data.cell.styles.textColor = [0, 120, 0];
      }
    },
  });

  drawFooter(doc);
  doc.save(`rapport_absences_${academicYear || 'export'}.pdf`);
}

// ─── generatePV ───────────────────────────────────────────────────────────────
/**
 * Generates a Procès-Verbal (PV) PDF for a groupe showing all students' notes.
 * @param {object} groupe - { id, nom, filiereCode }
 * @param {Array}  students - [{ id, nom, prenom, codeApprenant|code, cin }]
 * @param {Array}  modules  - [{ id, nom, code, coeff }]
 * @param {object} notesByStudent - { studentId: { moduleId: { moyenne, notes:[{type,note,bareme,absent}] } } }
 * @param {string} anneeAcad
 */
export function generatePV(groupe, students, modules, notesByStudent, anneeAcad = '2025-2026', branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const autoTableMod = require('jspdf-autotable');
  const autoTable = autoTableMod.default || autoTableMod;

  const NAVY = [0, 61, 99];
  const RED  = [227, 30, 36];
  const LIGHT = [240, 246, 251];
  const W = doc.internal.pageSize.getWidth();

  // ── Header ────────────────────────────────────────────────────────────────
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 22, 'F');
  doc.setFillColor(...RED);
  doc.rect(0, 22, W, 2, 'F');

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(W - 62, 1, 50, 20, 2, 2, 'F');
  if (!IS_DEMO) {
    doc.addImage(IFTL_LOGO, 'PNG', W - 61, 2, 48, 18);
  } else {
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    INSTITUTE_NAME.split(/\s+/).forEach((word, i) => doc.text(word, W - 37, 7 + i * 5, { align: 'center' }));
    doc.setTextColor(255, 255, 255);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('PROCÈS-VERBAL DES NOTES', 14, 10);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Groupe : ${groupe.nom}   |   Filière : ${groupe.filiereCode || ''}   |   Année : ${anneeAcad}`, 14, 17);
  doc.text(`Généré le ${new Date().toLocaleDateString('fr-MA')}`, W - 70, 17, { align: 'right' });

  // ── Build table ───────────────────────────────────────────────────────────
  function mention(moy) {
    if (moy === null || moy === undefined) return '—';
    if (moy >= 16) return 'Très Bien';
    if (moy >= 14) return 'Bien';
    if (moy >= 12) return 'Assez Bien';
    if (moy >= 10) return 'Passable';
    return 'Non Admis';
  }
  function decision(moy) {
    if (moy === null || moy === undefined) return '—';
    return moy >= 10 ? 'Admis' : 'Non Admis';
  }

  const sortedModules = [...modules].sort((a, b) => (a.nom || '').localeCompare(b.nom || ''));

  const head = [
    ['N°', 'Nom', 'Prénom', 'Code',
      ...sortedModules.map(m => `${m.nom}\n(c.${m.coeff ?? 1})`),
      'Moy. Gén.', 'Mention', 'Décision'
    ]
  ];

  const body = students.map((s, idx) => {
    const sNotes = notesByStudent[s.id] || {};
    const modMoyennes = sortedModules.map(m => {
      const md = sNotes[m.id];
      if (!md || md.moyenne === null || md.moyenne === undefined) return null;
      return md.moyenne;
    });

    const validMods = sortedModules.map((m, i) => ({ coeff: m.coeff ?? 1, moy: modMoyennes[i] }))
      .filter(x => x.moy !== null);
    const totalCoeff = validMods.reduce((s, x) => s + x.coeff, 0);
    const moyGen = totalCoeff > 0
      ? validMods.reduce((s, x) => s + x.moy * x.coeff, 0) / totalCoeff
      : null;

    return [
      idx + 1,
      s.nom || '',
      s.prenom || '',
      s.codeApprenant || s.code || '',
      ...modMoyennes.map(m => m !== null ? m.toFixed(2) : '—'),
      moyGen !== null ? moyGen.toFixed(2) : '—',
      mention(moyGen),
      decision(moyGen),
    ];
  });

  // Sort by nom
  body.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  body.forEach((row, i) => { row[0] = i + 1; });

  const colCount = head[0].length;
  const fixedW = 8 + 30 + 22 + 16; // N° + Nom + Prénom + Code
  const tailW = 14 + 22 + 18; // MoyGen + Mention + Décision
  const modW = Math.max(12, Math.floor((W - 14 - fixedW - tailW) / Math.max(sortedModules.length, 1)));

  const columnStyles = {
    0: { cellWidth: 8, halign: 'center' },
    1: { cellWidth: 30 },
    2: { cellWidth: 22 },
    3: { cellWidth: 16, halign: 'center' },
    [colCount - 3]: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
    [colCount - 2]: { cellWidth: 22, halign: 'center' },
    [colCount - 1]: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
  };
  for (let i = 4; i < colCount - 3; i++) {
    columnStyles[i] = { cellWidth: modW, halign: 'center' };
  }

  autoTable(doc, {
    head,
    body,
    startY: 28,
    margin: { left: 7, right: 7 },
    styles: { fontSize: 7, cellPadding: 1.5, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold', fontSize: 7, halign: 'center' },
    alternateRowStyles: { fillColor: LIGHT },
    columnStyles,
    didParseCell(data) {
      if (data.section === 'body') {
        const val = String(data.cell.raw);
        const col = data.column.index;
        if (col === colCount - 1) {
          data.cell.styles.textColor = val === 'Admis' ? [0, 140, 0] : [200, 0, 0];
        } else if (col >= 4 && col < colCount - 2) {
          const n = parseFloat(val);
          if (!isNaN(n)) {
            data.cell.styles.textColor = n >= 10 ? [0, 120, 0] : [200, 0, 0];
          }
        }
      }
    },
  });

  // Summary stats
  let finalY = doc.lastAutoTable?.finalY ?? 28;
  if (finalY < doc.internal.pageSize.getHeight() - 20) {
    finalY += 6;
    const total = body.length;
    const admis = body.filter(r => r[r.length - 1] === 'Admis').length;
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total : ${total} apprenants   |   Admis : ${admis}   |   Non Admis : ${total - admis}   |   Taux : ${total > 0 ? ((admis/total)*100).toFixed(1) : 0}%`, 14, finalY);
  }

  drawFooter(doc);
  const fname = `PV_${(groupe.nom || 'groupe').replace(/[^a-z0-9]/gi,'_')}_${anneeAcad.replace(/\//g,'-')}.pdf`;
  doc.save(fname);
}

// ─── Filière full names ───────────────────────────────────────────────────────
const FILIERE_LABELS = {
  // TS — Technicien Spécialisé
  OTM:     'Transport Multimodal et Logistique Internationale',
  ECOM:    'E-Commerce, Marketing Digital et Distribution',
  AEL:     'Logistique Industrielle et Pilotage des Flux',
  OFLP:    'Gestionnaire des opérations logistiques et d\'entrepôt',
  ADEE:    'Diagnostic et Maintenance des Véhicules de Transport',
  // T — Technicien
  LE:      'Logistique d\'entreposage',
  // Q — Qualification
  CTRM:    'Conducteur(rice) en transport routier : Option Marchandises',
  CTRP:    'Conducteur(rice) en transport routier : Option Personnes',
  // Licence
  CNAM:    'Licence Professionnelle Logistique (CNAM)',
  MAINT:   'Technicien(ne) de Maintenance Industrielle',
  // Formation supérieure
  TRANS:   'Licence Professionnelle Transit et Logistique Internationale',
  MLAI:    'Mastère Management de la Logistique et des Activités Industrielles',
};

function mention(moy) {
  if (moy === null || moy === undefined) return '—';
  if (moy >= 16) return 'Très Bien';
  if (moy >= 14) return 'Bien';
  if (moy >= 12) return 'Assez Bien';
  if (moy >= 10) return 'Passable';
  return 'Insuffisant';
}

function moyGenFromModules(modules) {
  const valid = modules.filter(m => m.note !== null && m.note !== undefined);
  const sumCoeff = valid.reduce((s, m) => s + (m.coeff || 1), 0);
  if (!sumCoeff) return null;
  return valid.reduce((s, m) => s + m.note * (m.coeff || 1), 0) / sumCoeff;
}

// ─── Relevé de Notes 1A TS ────────────────────────────────────────────────────
/**
 * @param {object} student  { nom, prenom, codeApprenant, cin, dateNaissance, sexe }
 * @param {object} info     { anneeAcademique, filiere, groupe }
 * @param {Array}  modules  [{ ref?, nom, note, coeff }]
 * @param {object} summary  { moyenneGenerale?, mention?, decision? }  — overrides computed values if provided
 */
export function generateReleve1A(student, info, modules, summary = {}, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const annee = info.anneeAcademique || '2025-2026';

  let y = drawDocHeader(doc, 'RELEVÉ DE NOTES ANNUEL', `Année académique : ${annee}   |   Niveau : Technicien(ne) Spécialisé(e)`);
  y += 6;

  // ── Student identity ──
  const filiereFull = FILIERE_LABELS[info.filiere] || info.filiere || '—';
  const grpLetter = (info.groupe || '').replace(/^.*?([A-F])$/i, '$1') || info.groupe || '—';

  const fields = [
    { label: 'Nom & Prénom', value: `${student.nom || ''} ${student.prenom || ''}`.trim() },
    { label: 'Code Apprenant', value: student.codeApprenant || '—' },
    { label: 'Sexe', value: student.sexe === 'F' ? 'Féminin' : student.sexe === 'M' ? 'Masculin' : '—' },
    { label: 'C.N.I', value: student.cin || '—' },
    { label: 'Date de naissance', value: student.dateNaissance || '—' },
    { label: 'Groupe', value: `Gr. ${grpLetter}` },
  ];
  y = infoBox(doc, fields, y, 14, 14);

  // Filière banner
  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, w - 28, 8, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text(`Niveau : Technicien(ne) Spécialisé(e)   |   Filière : ${filiereFull}   |   Gr. : ${grpLetter}`, 18, y + 5.5);
  y += 14;

  // ── Notes table ──
  const moy = summary.moyenneGenerale ?? moyGenFromModules(modules);
  const men = summary.mention || mention(moy);
  const decision = summary.decision || (moy !== null && moy >= 10 ? 'ADMIS(E)' : 'NON ADMIS(E)');

  const rows = modules.map(m => [
    m.ref || '—',
    m.nom || '—',
    m.note !== null && m.note !== undefined ? m.note.toFixed(2) : '—',
    String(m.coeff || 1),
  ]);

  // Average row
  rows.push([
    { content: 'Moyenne Générale Annuelle', colSpan: 2, styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white } },
    { content: moy !== null ? moy.toFixed(2) : '—', styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white, halign: 'center' } },
    { content: '', styles: { fillColor: BRAND.blue } },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Réf.', 'Module', 'Note Générale (/20)', 'Coef.']],
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: BRAND.darkBlue, textColor: BRAND.white, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.row.index === rows.length - 1 && data.section === 'body') {
        data.cell.styles.fillColor = BRAND.blue;
        data.cell.styles.textColor = BRAND.white;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = doc.lastAutoTable.finalY + 8;

  // ── Mention & Décision ──
  const boxW = (w - 28 - 6) / 2;
  ['Mention', 'Décision'].forEach((label, i) => {
    const val = i === 0 ? men : decision;
    const color = i === 1 ? (val.startsWith('ADMIS') ? [0, 130, 60] : [180, 0, 0]) : BRAND.darkBlue;
    const x = 14 + i * (boxW + 6);
    doc.setFillColor(248, 250, 253);
    doc.setDrawColor(...BRAND.blue);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, boxW, 10, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...BRAND.grey);
    doc.text(label + ' :', x + 4, y + 4.5);
    doc.setFontSize(9);
    doc.setTextColor(...color);
    doc.text(val, x + boxW / 2, y + 7.5, { align: 'center' });
  });
  y += 16;

  // ── Signature ──
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.grey);
  doc.text('Signature de la direction :', w - 14 - 60, y);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.2);
  doc.line(w - 14 - 60, y + 18, w - 14, y + 18);

  drawFooter(doc);
  const fname = `Releve_${student.codeApprenant || student.nom}_${annee.replace(/\//g, '-')}.pdf`;
  doc.save(fname);
}

// ─── Relevé de Notes 2A TS (Fin de Formation) ─────────────────────────────────
/**
 * @param {object} student  { nom, prenom, codeApprenant, cin, dateNaissance, sexe }
 * @param {object} info     { anneeAcademique, filiere, groupe }
 * @param {Array}  modules  [{ ref?, nom, note, coeff }]
 * @param {object} summary2A {
 *   moy2A,           // Moyenne 2ème année
 *   moy1A,           // Moyenne 1ère année (from bulletins)
 *   moyStage,        // Stages & insertion professionnelle
 *   moyEFF,          // Examen de Fin de Formation (soutenance)
 * }
 */
export function generateReleve2A(student, info, modules, summary2A = {}, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const annee = info.anneeAcademique || '2025-2026';

  let y = drawDocHeader(doc, 'RELEVÉ DE NOTES DE FIN DE FORMATION', `Année académique : ${annee}   |   Niveau : Technicien(ne) Spécialisé(e)`);
  y += 6;

  // ── Student identity ──
  const filiereFull = FILIERE_LABELS[info.filiere] || info.filiere || '—';
  const grpLetter = (info.groupe || '').replace(/^.*?([A-F])$/i, '$1') || info.groupe || '—';

  const fields = [
    { label: 'Nom & Prénom', value: `${student.nom || ''} ${student.prenom || ''}`.trim() },
    { label: 'Code Apprenant', value: student.codeApprenant || '—' },
    { label: 'Sexe', value: student.sexe === 'F' ? 'Féminin' : student.sexe === 'M' ? 'Masculin' : '—' },
    { label: 'C.N.I', value: student.cin || '—' },
    { label: 'Date de naissance', value: student.dateNaissance || '—' },
    { label: 'Groupe', value: `Gr. ${grpLetter}` },
  ];
  y = infoBox(doc, fields, y, 14, 14);

  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, w - 28, 8, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text(`Niveau : Technicien(ne) Spécialisé(e)   |   Filière : ${filiereFull}   |   Gr. : ${grpLetter}`, 18, y + 5.5);
  y += 14;

  // ── 2A modules table ──
  const moy2A = summary2A.moy2A ?? moyGenFromModules(modules);

  const rows = modules.map(m => [
    m.ref || '—',
    m.nom || '—',
    m.note !== null && m.note !== undefined ? m.note.toFixed(2) : '—',
    String(m.coeff || 1),
  ]);
  rows.push([
    { content: 'Moyenne Générale de la 2ème année', colSpan: 2, styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white } },
    { content: moy2A !== null ? moy2A.toFixed(2) : '—', styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white, halign: 'center' } },
    { content: '', styles: { fillColor: BRAND.blue } },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Réf.', 'Module', 'Note Générale (/20)', 'Coef.']],
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: BRAND.darkBlue, textColor: BRAND.white, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
    },
  });

  y = doc.lastAutoTable.finalY + 8;

  // ── Weighted average table ──
  const moy1A     = summary2A.moy1A   ?? null;
  const moyStage  = summary2A.moyStage ?? null;
  const moyEFF    = summary2A.moyEFF   ?? null;

  const wRows = [
    ['Moyenne Générale de la 2ème année', '30 %', moy2A !== null ? moy2A.toFixed(2) : '—'],
    ['Moyenne Générale de la 1ère année', '20 %', moy1A !== null ? Number(moy1A).toFixed(2) : '—'],
    ['Stages & insertion professionnelle',  '30 %', moyStage !== null ? Number(moyStage).toFixed(2) : '—'],
    ['Examen de Fin de Formation', '20 %', moyEFF !== null ? Number(moyEFF).toFixed(2) : '—'],
  ];

  const moyPass = (moy2A !== null && moy1A !== null && moyStage !== null && moyEFF !== null)
    ? moy2A * 0.3 + Number(moy1A) * 0.2 + Number(moyStage) * 0.3 + Number(moyEFF) * 0.2
    : null;

  wRows.push([
    { content: 'NOTE GÉNÉRALE DE RÉUSSITE', styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white } },
    { content: '', styles: { fillColor: BRAND.blue } },
    { content: moyPass !== null ? moyPass.toFixed(2) : '—', styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white, halign: 'center' } },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Composante', 'Pondération', 'Moyenne (/20)']],
    body: wRows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [0, 58, 90], textColor: BRAND.white, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { cellWidth: 28, halign: 'center' },
      2: { cellWidth: 32, halign: 'center' },
    },
  });

  y = doc.lastAutoTable.finalY + 8;

  // ── Mention & Décision ──
  const men = mention(moyPass);
  const decision = moyPass !== null ? (moyPass >= 10 ? 'ADMIS(E)' : 'NON ADMIS(E)') : '—';
  const boxW = (w - 28 - 6) / 2;
  ['Mention', 'Décision'].forEach((label, i) => {
    const val = i === 0 ? men : decision;
    const color = i === 1 ? (val.startsWith('ADMIS') ? [0, 130, 60] : val === '—' ? BRAND.grey : [180, 0, 0]) : BRAND.darkBlue;
    const x = 14 + i * (boxW + 6);
    doc.setFillColor(248, 250, 253);
    doc.setDrawColor(...BRAND.blue);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, boxW, 10, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...BRAND.grey);
    doc.text(label + ' :', x + 4, y + 4.5);
    doc.setFontSize(9);
    doc.setTextColor(...color);
    doc.text(val, x + boxW / 2, y + 7.5, { align: 'center' });
  });
  y += 16;

  // ── Signature ──
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.grey);
  doc.text('Signature de la direction :', w - 14 - 60, y);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.2);
  doc.line(w - 14 - 60, y + 18, w - 14, y + 18);

  drawFooter(doc);
  const fname = `Releve2A_${student.codeApprenant || student.nom}_${annee.replace(/\//g, '-')}.pdf`;
  doc.save(fname);
}

// ─── Relevé Formation Supérieure (Licence CNAM, Licence Transitaire, Mastère) ─
/**
 * @param {object} student  { nom, prenom, codeApprenant, cin, dateNaissance, sexe }
 * @param {object} info     { anneeAcademique, filiere, groupe, niveau }
 *                          niveau: 'Licence' | 'LicenceTransitaire' | 'Mastère'
 * @param {Array}  modules  [{ ref?, nom, note, coeff }]
 * @param {object} summary  { moyenneGenerale?, mention?, decision? }
 */
export function generateReleveFormationSup(student, info, modules, summary = {}, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const annee = info.anneeAcademique || '2025-2026';

  const NIVEAU_LABELS = {
    Licence:            'Licence Professionnelle',
    LicenceTransitaire: 'Licence Professionnelle — Transit',
    Mastère:            'Mastère Professionnel',
  };
  const FILIERE_FALLBACK = {
    Licence:            'Licence Professionnelle Logistique (CNAM)',
    LicenceTransitaire: 'Transit et Logistique Internationale',
    Mastère:            'Management de la Logistique et des Activités Industrielles',
  };
  const niveau = info.niveau || 'Licence';
  const niveauLabel = NIVEAU_LABELS[niveau] || niveau;
  const filiereFull = FILIERE_LABELS[info.filiere] || FILIERE_FALLBACK[niveau] || info.filiere || '—';

  let y = drawDocHeader(doc, 'RELEVÉ DE NOTES ANNUEL', `Année académique : ${annee}   |   Niveau : ${niveauLabel}`);
  y += 6;

  // ── Filière banner ──
  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, w - 28, 8, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text(`Filière : ${filiereFull}`, 18, y + 5.5);
  y += 14;

  // ── Student identity ──
  const fields = [
    { label: 'Nom & Prénom',     value: `${student.nom || ''} ${student.prenom || ''}`.trim() },
    { label: 'Code Apprenant',   value: student.codeApprenant || '—' },
    { label: 'Sexe',             value: student.sexe === 'F' ? 'Féminin' : student.sexe === 'M' ? 'Masculin' : '—' },
    { label: 'C.N.I',            value: student.cin || '—' },
    { label: 'Date de naissance',value: student.dateNaissance || '—' },
  ];
  y = infoBox(doc, fields, y, 14, 14);
  y += 4;

  // ── Notes table ──
  const moy = summary.moyenneGenerale ?? moyGenFromModules(modules);
  const men = summary.mention || mention(moy);
  const decision = summary.decision || (moy !== null && moy >= 10 ? 'ADMIS(E)' : 'NON ADMIS(E)');

  const rows = modules.map(m => [
    m.ref || '—',
    m.nom || '—',
    m.note !== null && m.note !== undefined ? Number(m.note).toFixed(2) : '—',
    String(m.coeff || 1),
  ]);
  rows.push([
    { content: 'Moyenne Générale Annuelle', colSpan: 2, styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white } },
    { content: moy !== null ? moy.toFixed(2) : '—', styles: { fontStyle: 'bold', fillColor: BRAND.blue, textColor: BRAND.white, halign: 'center' } },
    { content: '', styles: { fillColor: BRAND.blue } },
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['Réf.', 'Module', 'Note Générale (/20)', 'Coef.']],
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5, overflow: 'linebreak' },
    headStyles: { fillColor: BRAND.darkBlue, textColor: BRAND.white, fontStyle: 'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.row.index === rows.length - 1 && data.section === 'body') {
        data.cell.styles.fillColor = BRAND.blue;
        data.cell.styles.textColor = BRAND.white;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = doc.lastAutoTable.finalY + 8;

  // ── Mention & Décision ──
  const boxW = (w - 28 - 6) / 2;
  ['Mention', 'Décision'].forEach((label, i) => {
    const val = i === 0 ? men : decision;
    const color = i === 1 ? (val.startsWith('ADMIS') ? [0, 130, 60] : [180, 0, 0]) : BRAND.darkBlue;
    const x = 14 + i * (boxW + 6);
    doc.setFillColor(248, 250, 253);
    doc.setDrawColor(...BRAND.blue);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, boxW, 10, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...BRAND.grey);
    doc.text(label + ' :', x + 4, y + 4.5);
    doc.setFontSize(9);
    doc.setTextColor(...color);
    doc.text(val, x + boxW / 2, y + 7.5, { align: 'center' });
  });
  y += 16;

  // ── Signatures: Direction Générale (left) + Direction Pédagogique (right) ──
  const sigW = 64;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.grey);
  doc.text('Direction Générale :', 14, y);
  doc.text('Direction Pédagogique :', w - 14, y, { align: 'right' });
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.2);
  doc.line(14, y + 18, 14 + sigW, y + 18);
  doc.line(w - 14 - sigW, y + 18, w - 14, y + 18);

  drawFooter(doc);
  const fname = `Releve_FS_${student.codeApprenant || student.nom}_${annee.replace(/\//g, '-')}.pdf`;
  doc.save(fname);
}

// ─── Attestation de passage de soutenance ────────────────────────────────────
/**
 * @param {object} student  - { nom, prenom, dateNaissance, cin, codeApprenant }
 * @param {object} opts     - { anneeFiliere, filiere, anneeFormation, datesSoutenance, dateFait }
 *   anneeFiliere : '1ère' | '2ème'
 *   datesSoutenance : human-readable string, e.g. 'les 12 et 13 juin 2027'
 *   dateFait : Date or string
 */
export function generateAttestationSoutenance(student, opts = {}, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawPageBorder(doc);
  const w = doc.internal.pageSize.getWidth();

  let y = drawIftlHeaderAttestation(doc, 'ATTESTATION DE PASSAGE DE SOUTENANCE');

  const dateFait = opts.dateFait
    ? format(new Date(opts.dateFait), "d MMMM yyyy", { locale: fr })
    : format(new Date(), "d MMMM yyyy", { locale: fr });

  const nomPrenom = `${(student.prenom || '').trim()} ${(student.nom || '').toUpperCase().trim()}`.trim();
  const dob = student.dateNaissance
    ? format(new Date(student.dateNaissance), "d MMMM yyyy", { locale: fr })
    : '—';

  // ── Objet ──
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.blue);
  doc.text('ATTESTATION DE PASSAGE DE SOUTENANCE', w / 2, y, { align: 'center' });

  // ── Intro ──
  y += 10;
  const introLines = doc.splitTextToSize(
    IS_DEMO
      ? `Je soussigné, le Directeur Général de ${INSTITUTE_NAME},`
      : 'Je soussigné, M. KARAOUANE Mohamed, Directeur Général de l\'Institut de Formation aux Métiers du Transport ' +
        'et de la Logistique « IFTL », institut public à gestion déléguée créé en vertu du Décret n° 2-25-250 ' +
        'du 1 Kaada 1446 (29 avril 2025), placé sous la tutelle du Ministère de l\'Inclusion économique, de la Petite ' +
        'entreprise, de l\'Emploi et des Compétences et situé au Pôle urbain de Nouaceur LOT P\'41-Nouaceur,',
    w - 28
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.black);
  doc.text(introLines, 14, y);
  y += introLines.length * 5.5 + 4;

  // ── Certifie ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.blue);
  doc.text('CERTIFIE', w / 2, y, { align: 'center' });
  y += 8;

  // ── Body ──
  const anneeFiliere = opts.anneeFiliere || '—';
  const filiere = opts.filiere || '—';
  const anneeFormation = opts.anneeFormation || '—';
  const datesSoutenance = opts.datesSoutenance || '—';

  const bodyText =
    `Que l'apprenant(e) : `;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.black);
  doc.text(bodyText, 14, y);
  y += 6;

  // Student info box
  const fields = [
    { label: 'Nom et Prénom', value: nomPrenom },
    { label: 'Date de naissance', value: dob },
    { label: 'CIN', value: student.cin || '—' },
    { label: 'Code Apprenant', value: student.codeApprenant || '—' },
  ];
  y = drawInfoBoxSimple(doc, fields, y);
  y += 6;

  const bodyLines = doc.splitTextToSize(
    `est inscrit(e) en ${anneeFiliere} année de la filière : ${filiere}, au titre de l'année de formation ${anneeFormation}, ` +
    `et a satisfait aux conditions d'assiduité et d'évaluation continue requises par ${INSTITUTE_NAME}.`,
    w - 28
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.black);
  doc.text(bodyLines, 14, y);
  y += bodyLines.length * 5.5 + 4;

  const passageLines = doc.splitTextToSize(
    `La présente attestation est délivrée pour lui permettre de se présenter aux épreuves de soutenance ${datesSoutenance}.`,
    w - 28
  );
  doc.text(passageLines, 14, y);
  y += passageLines.length * 5.5 + 6;

  // ── Validity note ──
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(...BRAND.grey);
  const noteLines = doc.splitTextToSize(
    'Cette attestation est délivrée à l\'intéressé(e) pour faire valoir ce que de droit et ne préjuge pas ' +
    'des résultats définitifs de la soutenance.',
    w - 28
  );
  doc.text(noteLines, 14, y);
  y += noteLines.length * 5 + 8;

  // ── Signature ──
  drawSignatureBlock(doc, y, dateFait);

  const safe = nomPrenom.replace(/\s+/g, '_');
  doc.save(`Attestation_Soutenance_${safe}.pdf`);
}

// ─── Attestation de fin de formation et de réussite ──────────────────────────
/**
 * @param {object} student  - { nom, prenom, dateNaissance, cin, codeApprenant }
 * @param {object} opts     - { niveau, filiere, anneeAcademique, dateDeliberation, dateFait, competencesMetier? }
 */
export function generateAttestationReussite(student, opts = {}, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawPageBorder(doc);
  const w = doc.internal.pageSize.getWidth();

  let y = drawIftlHeaderAttestation(doc, 'ATTESTATION DE FIN DE FORMATION ET DE RÉUSSITE');

  const dateFait = opts.dateFait
    ? format(new Date(opts.dateFait), "d MMMM yyyy", { locale: fr })
    : format(new Date(), "d MMMM yyyy", { locale: fr });

  const nomPrenom = `${(student.prenom || '').trim()} ${(student.nom || '').toUpperCase().trim()}`.trim();
  const dob = student.dateNaissance
    ? format(new Date(student.dateNaissance), "d MMMM yyyy", { locale: fr })
    : '—';

  const dateDelib = opts.dateDeliberation
    ? format(new Date(opts.dateDeliberation), "d MMMM yyyy", { locale: fr })
    : '—';

  // ── Titre ──
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.blue);
  doc.text('ATTESTATION DE FIN DE FORMATION ET DE RÉUSSITE', w / 2, y, { align: 'center' });

  // ── Intro ──
  y += 10;
  const introLines = doc.splitTextToSize(
    IS_DEMO
      ? `Je soussigné, le Directeur Général de ${INSTITUTE_NAME},`
      : 'Je soussigné, M. KARAOUANE Mohamed, Directeur Général de l\'Institut de Formation aux Métiers du Transport ' +
        'et de la Logistique « IFTL », institut public à gestion déléguée créé en vertu du Décret n° 2-25-250 ' +
        'du 1 Kaada 1446 (29 avril 2025), placé sous la tutelle du Ministère de l\'Inclusion économique, de la Petite ' +
        'entreprise, de l\'Emploi et des Compétences et situé au Pôle urbain de Nouaceur LOT P\'41-Nouaceur,',
    w - 28
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.black);
  doc.text(introLines, 14, y);
  y += introLines.length * 5.5 + 4;

  // ── Atteste ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BRAND.blue);
  doc.text('ATTESTE', w / 2, y, { align: 'center' });
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...BRAND.black);
  doc.text('Que l\'apprenant(e) :', 14, y);
  y += 6;

  // Student info box
  const fields = [
    { label: 'Nom et Prénom', value: nomPrenom },
    { label: 'Date de naissance', value: dob },
    { label: 'CIN', value: student.cin || '—' },
    { label: 'Code Apprenant', value: student.codeApprenant || '—' },
  ];
  y = drawInfoBoxSimple(doc, fields, y);
  y += 6;

  const niveau = opts.niveau || '—';
  const filiere = opts.filiere || '—';
  const anneeAcademique = opts.anneeAcademique || '—';
  const competences = opts.competencesMetier || '';

  const body1Lines = doc.splitTextToSize(
    `a validé avec succès l'ensemble des modules pédagogiques et professionnels relatifs à la Formation de niveau ` +
    `${niveau} dans la filière : ${filiere}, au titre de l'année académique ${anneeAcademique}, conformément aux normes ` +
    `en vigueur, et dans le plein respect des critères d'assiduité, de discipline et de performance exigés par ${INSTITUTE_NAME}.`,
    w - 28
  );
  doc.text(body1Lines, 14, y);
  y += body1Lines.length * 5.5 + 4;

  const body2Lines = doc.splitTextToSize(
    `Ce résultat a été arrêté en application des délibérations du Conseil de gestion et de coordination pédagogique ` +
    `de ${INSTITUTE_NAME}, tenu le ${dateDelib}, et dûment consignées dans le procès-verbal correspondant.`,
    w - 28
  );
  doc.text(body2Lines, 14, y);
  y += body2Lines.length * 5.5 + 4;

  if (competences) {
    const cLines = doc.splitTextToSize(`Compétences métier acquises : ${competences}`, w - 28);
    doc.text(cLines, 14, y);
    y += cLines.length * 5.5 + 4;
  }

  // ── Validity note ──
  y += 2;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(...BRAND.grey);
  const noteLines = doc.splitTextToSize(
    'La présente attestation est délivrée à l\'intéressé(e) pour faire valoir ce que de droit, dans l\'attente ' +
    'de la remise du diplôme officiel.',
    w - 28
  );
  doc.text(noteLines, 14, y);
  y += noteLines.length * 5 + 8;

  // ── Signature ──
  drawSignatureBlock(doc, y, dateFait);

  const safe = nomPrenom.replace(/\s+/g, '_');
  doc.save(`Attestation_Reussite_${safe}.pdf`);
}

// ─── Shared attestation helpers ───────────────────────────────────────────────

function drawIftlHeaderAttestation(doc, docTitle) {
  const w = doc.internal.pageSize.getWidth();

  // Apply official letterhead as page background
  applyLetterheadCurrentPage(doc);

  // Document title centered below IFTL logo band
  const titleY = LETTERHEAD_CONTENT_Y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...BRAND.blue);
  doc.text(docTitle, w / 2, titleY, { align: 'center' });

  // Blue underline
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.5);
  const tw = doc.getTextWidth(docTitle);
  doc.line(w / 2 - tw / 2, titleY + 1.5, w / 2 + tw / 2, titleY + 1.5);

  doc.setTextColor(...BRAND.black);
  return titleY + 10;
}

function drawInfoBoxSimple(doc, fields, startY) {
  const w = doc.internal.pageSize.getWidth();
  const lineH = 6.5;
  const pad = 4;
  const boxH = fields.length * lineH + pad * 2;

  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, startY, w - 28, boxH, 2, 2, 'FD');

  let y = startY + pad + 4;
  for (const f of fields) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...BRAND.grey);
    doc.text(f.label + ' :', 20, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...BRAND.black);
    doc.text(f.value, 70, y);
    y += lineH;
  }
  return startY + boxH;
}

function drawSignatureBlock(doc, y, dateFait) {
  const w = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.black);
  doc.text(`Fait à Nouaceur, le ${dateFait}`, w - 14, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  if (!IS_DEMO) doc.text('M. KARAOUANE Mohamed', w - 14, y, { align: 'right' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...BRAND.grey);
  doc.text(`Directeur Général de ${INSTITUTE_NAME}`, w - 14, y, { align: 'right' });
  y += 16;

  // Signature line
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.line(w - 14 - 60, y, w - 14, y);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...BRAND.grey);
  doc.text('Signature et cachet de la Direction', w - 14 - 30, y + 4, { align: 'center' });
}

// ─── Document administratif générique ────────────────────────────────────────

export function generateDocumentAdministratif(doc_, branding = null) {
  _setBrand(branding);
  const TYPE_LABELS = {
    attestation_scolarite: 'ATTESTATION DE SCOLARITÉ',
    attestation_stage: 'ATTESTATION DE STAGE',
    releve_notes: 'RELEVÉ DE NOTES',
    convention_stage: 'CONVENTION DE STAGE',
    diplome: 'DIPLÔME',
    certificat_formation: 'CERTIFICAT DE FORMATION',
  };

  const BODY_TEXTS = {
    attestation_scolarite: (d) => `est bien inscrit(e) à ${INSTITUTE_NAME} pour l'année académique 2026-2027${d.filiereCode ? `, dans la filière ${d.filiereCode}` : ''}.`,
    attestation_stage: () => `a effectué un stage dans le cadre de sa formation à ${INSTITUTE_NAME} au titre de l'année académique 2026-2027.`,
    convention_stage: () => `fait l'objet d'une convention de stage établie conformément à la réglementation en vigueur.`,
    diplome: (d) => `a obtenu le diplôme sanctionnant la filière ${d.filiereCode || 'de formation'} à l'issue de sa formation à ${INSTITUTE_NAME}.`,
    certificat_formation: (d) => `a suivi et validé la formation dispensée à ${INSTITUTE_NAME}${d.filiereCode ? ` dans la filière ${d.filiereCode}` : ''}.`,
    releve_notes: () => `a obtenu les notes consignées dans le présent relevé, établi conformément aux délibérations du Conseil de gestion de ${INSTITUTE_NAME}.`,
  };

  const pdfDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawPageBorder(pdfDoc);
  const w = pdfDoc.internal.pageSize.getWidth();
  const typeLabel = TYPE_LABELS[doc_.type] || 'DOCUMENT ADMINISTRATIF';

  let y = drawIftlHeaderAttestation(pdfDoc, typeLabel);

  // Reference + emission date
  y += 8;
  pdfDoc.setFont('helvetica', 'normal');
  pdfDoc.setFontSize(9);
  pdfDoc.setTextColor(...BRAND.grey);
  pdfDoc.text(`Référence : ${doc_.reference || '—'}`, 14, y);
  if (doc_.dateEmission) {
    const emissionStr = new Date(doc_.dateEmission).toLocaleDateString('fr-FR');
    pdfDoc.text(`Date d'émission : ${emissionStr}`, w - 14, y, { align: 'right' });
  }

  // Centered type title
  y += 12;
  pdfDoc.setFont('helvetica', 'bold');
  pdfDoc.setFontSize(13);
  pdfDoc.setTextColor(...BRAND.blue);
  pdfDoc.text(typeLabel, w / 2, y, { align: 'center' });

  // Intro
  y += 12;
  pdfDoc.setFont('helvetica', 'normal');
  pdfDoc.setFontSize(11);
  pdfDoc.setTextColor(30, 41, 59);
  const intro = IS_DEMO
    ? `Je soussigné, le Directeur Général de ${INSTITUTE_NAME}, atteste que :`
    : 'Je soussigné, M. KARAOUANE Mohamed, Directeur Général de l\'Institut de Formation aux Métiers du Transport et de la Logistique « IFTL », atteste que :';
  const introLines = pdfDoc.splitTextToSize(intro, w - 28);
  pdfDoc.text(introLines, 14, y);
  y += introLines.length * 6 + 8;

  // Student name
  const nomPrenom = `${(doc_.studentPrenom || '').trim()} ${(doc_.studentNom || '').toUpperCase().trim()}`.trim();
  pdfDoc.setFont('helvetica', 'bold');
  pdfDoc.setFontSize(13);
  pdfDoc.setTextColor(...BRAND.blue);
  pdfDoc.text(nomPrenom, w / 2, y, { align: 'center' });
  y += 10;

  // Body
  pdfDoc.setFont('helvetica', 'normal');
  pdfDoc.setFontSize(11);
  pdfDoc.setTextColor(30, 41, 59);
  const bodyFn = BODY_TEXTS[doc_.type] || (() => `est titulaire du présent document administratif émis par ${INSTITUTE_NAME}.`);
  const bodyLines = pdfDoc.splitTextToSize(bodyFn(doc_), w - 28);
  pdfDoc.text(bodyLines, 14, y);
  y += bodyLines.length * 6 + 6;

  if (doc_.observations) {
    pdfDoc.setFont('helvetica', 'italic');
    pdfDoc.setFontSize(9.5);
    pdfDoc.setTextColor(...BRAND.grey);
    const obsLines = pdfDoc.splitTextToSize(`Observations : ${doc_.observations}`, w - 28);
    pdfDoc.text(obsLines, 14, y);
    y += obsLines.length * 5 + 6;
  }

  y += 6;
  pdfDoc.setFont('helvetica', 'italic');
  pdfDoc.setFontSize(8.5);
  pdfDoc.setTextColor(...BRAND.grey);
  const noteLines = pdfDoc.splitTextToSize('La présente attestation est délivrée à l\'intéressé(e) pour faire valoir ce que de droit.', w - 28);
  pdfDoc.text(noteLines, 14, y);
  y += noteLines.length * 5 + 8;

  const dateFait = format(new Date(), "d MMMM yyyy", { locale: fr });
  drawSignatureBlock(pdfDoc, y, dateFait);
  drawFooter(pdfDoc);

  const safe = nomPrenom.replace(/\s+/g, '_') || 'document';
  pdfDoc.save(`${doc_.reference || typeLabel.replace(/\s+/g, '_')}_${safe}.pdf`);
}

// ─── generateFicheApprenant ───────────────────────────────────────────────────

/**
 * Generates an official "Fiche Apprenant" PDF for a student.
 *
 * @param {object} student   - Firestore `students` document fields
 * @param {object} userProfile - Firestore `users` document fields
 * @param {object} groupe    - { nom } — group name
 */
export async function generateFicheApprenant(student, userProfile, groupe, branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const today = format(new Date(), 'dd MMMM yyyy', { locale: fr });

  // Pre-fetch profile photo if URL available
  const photoURL = student?.photo || userProfile?.photo || student?.photoURL || null;
  let photoDataUrl = null;
  if (photoURL) {
    try {
      const resp = await fetch(photoURL);
      const blob = await resp.blob();
      photoDataUrl = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    } catch { photoDataUrl = null; }
  }

  // ── Header ──────────────────────────────────────────────────────────────────
  let y = drawIftlHeader(doc, 'FICHE APPRENANT', `Année académique ${student?.anneeAcademique || new Date().getFullYear() + '–' + (new Date().getFullYear() + 1)}`);

  // Yellow sub-band with document label
  doc.setFillColor(...BRAND.yellow);
  doc.rect(0, y, w, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text('DOCUMENT OFFICIEL — SCOLARITÉ', w / 2, y + 6, { align: 'center' });
  y += 15;

  const fullName = `${(student?.prenom || userProfile?.prenom || '').trim()} ${(student?.nom || userProfile?.nom || '').toUpperCase().trim()}`.trim();
  const codeApprenant = userProfile?.studentCode || userProfile?.codeApprenant || student?.id || '—';

  // ── Photo placeholder + Identity header ─────────────────────────────────────
  // Photo box (right side)
  const photoX = w - 14 - 35;
  const photoY = y;
  doc.setFillColor(230, 242, 250);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.4);
  doc.rect(photoX, photoY, 35, 42, 'FD');
  if (photoDataUrl) {
    doc.addImage(photoDataUrl, photoX + 0.5, photoY + 0.5, 34, 41);
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(...BRAND.grey);
    doc.text('Photo', photoX + 17.5, photoY + 20, { align: 'center' });
    doc.text("d'identité", photoX + 17.5, photoY + 26, { align: 'center' });
  }

  // Name block (left side)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...BRAND.blue);
  doc.text(fullName || '—', 14, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.grey);
  doc.text(`Code apprenant : ${codeApprenant}`, 14, y + 18);

  const groupeNom = groupe?.nom || student?.groupeId || '—';
  doc.text(`Groupe : ${groupeNom}`, 14, y + 25);

  const filiere = student?.filiere || userProfile?.filiere || '—';
  doc.text(`Filière : ${filiere}`, 14, y + 32);

  y += 50;

  // ── Section 1 : Informations personnelles ────────────────────────────────────
  y = sectionTitle(doc, 'Informations personnelles', y);
  y = infoBox(doc, [
    { label: 'Nom',            value: (student?.nom || userProfile?.nom || '—').toUpperCase() },
    { label: 'Prénom',         value: student?.prenom || userProfile?.prenom || '—' },
    { label: 'CIN',            value: student?.cin || '—' },
    { label: 'Date naissance', value: student?.dateNaissance || '—' },
    { label: 'Sexe',           value: student?.sexe || '—' },
    { label: 'Nationalité',    value: student?.nationalite || 'Marocaine' },
    { label: 'Téléphone',      value: student?.telephone || userProfile?.telephone || '—' },
    { label: 'Email',          value: userProfile?.email || student?.email || '—' },
    { label: 'Adresse',        value: student?.adresse || '—' },
    { label: 'Ville',          value: student?.ville || '—' },
  ], y);

  // ── Section 2 : Informations de formation ────────────────────────────────────
  y = sectionTitle(doc, 'Formation', y);
  y = infoBox(doc, [
    { label: 'Code',           value: codeApprenant },
    { label: 'Filière',        value: filiere },
    { label: 'Groupe',         value: groupeNom },
    { label: 'Niveau',         value: student?.niveau || student?.anneeFormation || '—' },
    { label: 'Année acad.',    value: student?.anneeAcademique || '—' },
    { label: 'Statut',         value: student?.statut || '—' },
  ], y);

  // ── Section 3 : Contact d'urgence ────────────────────────────────────────────
  y = sectionTitle(doc, "Contact d'urgence", y);
  y = infoBox(doc, [
    { label: 'Nom contact',    value: student?.contactUrgenceNom || '—' },
    { label: 'Téléphone',      value: student?.contactUrgenceTel || '—' },
    { label: 'Lien',           value: student?.contactUrgenceLien || '—' },
    { label: '',               value: '' },
  ], y);

  // ── Signature block ──────────────────────────────────────────────────────────
  y += 4;
  const sigY = y;
  const sigW = 70;
  const sigX = w - 14 - sigW;

  doc.setFillColor(...BRAND.lightBlue);
  doc.setDrawColor(...BRAND.blue);
  doc.setLineWidth(0.3);
  doc.roundedRect(sigX, sigY, sigW, 32, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text('Le Directeur Général', sigX + sigW / 2, sigY + 7, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.grey);
  doc.text('M. KARAOUANE Mohamed', sigX + sigW / 2, sigY + 14, { align: 'center' });

  // Cachet placeholder
  doc.setDrawColor(200, 200, 200);
  doc.setLineDashPattern([1, 1], 0);
  doc.circle(14 + 18, sigY + 16, 14);
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(180, 180, 180);
  doc.text('Cachet', 14 + 18, sigY + 15, { align: 'center' });
  doc.text(INSTITUTE_SHORT, 14 + 18, sigY + 20, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.grey);
  doc.text(`Fait à Casablanca, le ${today}`, 14, sigY + 28);

  // ── Notice footer ────────────────────────────────────────────────────────────
  const noticeY = sigY + 38;
  doc.setFillColor(245, 200, 69, 40);
  doc.setDrawColor(245, 200, 69);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, noticeY, w - 28, 10, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...BRAND.darkBlue);
  doc.text(`Document officiel ${INSTITUTE_NAME} — Ne pas modifier — Valable pour l'année académique en cours`, w / 2, noticeY + 6.5, { align: 'center' });

  drawPageBorder(doc);
  drawFooter(doc);

  const safeName = fullName.replace(/\s+/g, '_') || 'Apprenant';
  doc.save(`Fiche_Apprenant_${safeName}_${codeApprenant}.pdf`);
}

// ─── generateSuiviPaiementPDF ─────────────────────────────────────────────────

/**
 * Generates a payment tracking report PDF for a list of factures.
 *
 * @param {object[]} factures - Filtered factures array
 * @param {object}   opts     - { anneeAcademique, filterStatut, filterFiliere, title }
 */
export function generateSuiviPaiementPDF(factures, opts = {}, devise = 'MAD', branding = null) {
  _setBrand(branding);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const today = format(new Date(), 'dd MMMM yyyy', { locale: fr });

  const fmtDH = (n) => n != null ? formatCurrency(Number(n) || 0, devise) : '—';
  const fmtDate = (str) => (str ? format(new Date(str), 'dd/MM/yyyy') : '—');

  // ── KPIs ─────────────────────────────────────────────────────────────────────
  const totalFacture  = factures.reduce((s, f) => s + (f.montantTotal || 0), 0);
  const totalEncaisse = factures.reduce((s, f) => s + (f.montantPaye  || 0), 0);
  const soldeImpaye   = totalFacture - totalEncaisse;
  const taux = totalFacture > 0 ? Math.round((totalEncaisse / totalFacture) * 100) : 0;
  const nbPayees      = factures.filter(f => f.statut === 'payee').length;
  const nbPartielles  = factures.filter(f => f.statut === 'partiellement_payee').length;
  const nbImpayees    = factures.filter(f => f.statut === 'impayee').length;

  // ── Header ───────────────────────────────────────────────────────────────────
  let y = drawIftlHeader(
    doc,
    opts.title || 'SUIVI DES PAIEMENTS',
    `Généré le ${today}${opts.anneeAcademique ? ' · ' + opts.anneeAcademique : ''}`,
  );

  // Subtitle filters line
  const filtreParts = [];
  if (opts.anneeAcademique) filtreParts.push(`Année : ${opts.anneeAcademique}`);
  if (opts.filterStatut)    filtreParts.push(`Statut : ${opts.filterStatut}`);
  if (opts.filterFiliere)   filtreParts.push(`Filière : ${opts.filterFiliere}`);
  filtreParts.push(`${factures.length} reçu${factures.length !== 1 ? 's' : ''}`);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.grey);
  doc.text(filtreParts.join('   ·   '), 14, y);
  y += 8;

  // ── KPI summary band ─────────────────────────────────────────────────────────
  const kpis = [
    { label: 'Total émis',       value: fmtDH(totalFacture),  color: BRAND.blue },
    { label: 'Total encaissé',   value: fmtDH(totalEncaisse), color: [22, 163, 74]  },
    { label: 'Solde impayé',     value: fmtDH(soldeImpaye),   color: [220, 38, 38]  },
    { label: 'Taux recouvrement',value: `${taux}%`,            color: [180, 83, 9]   },
    { label: 'Payées',           value: String(nbPayees),      color: [22, 163, 74]  },
    { label: 'Partielles',       value: String(nbPartielles),  color: [180, 83, 9]   },
    { label: 'Impayées',         value: String(nbImpayees),    color: [220, 38, 38]  },
  ];

  const kpiW = (w - 28) / kpis.length;
  const kpiH = 20;
  kpis.forEach((k, i) => {
    const kx = 14 + i * kpiW;
    doc.setFillColor(k.color[0], k.color[1], k.color[2]);
    doc.roundedRect(kx, y, kpiW - 2, kpiH, 2, 2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...BRAND.white);
    doc.text(k.label.toUpperCase(), kx + (kpiW - 2) / 2, y + 6, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(k.value, kx + (kpiW - 2) / 2, y + 14, { align: 'center' });
  });
  y += kpiH + 6;

  // ── Table ─────────────────────────────────────────────────────────────────────
  const STATUT_LABELS_FR = {
    payee: 'Payée',
    partiellement_payee: 'Partielle',
    impayee: 'Impayée',
  };

  const rows = factures.map((f, idx) => {
    const solde = (f.montantTotal || 0) - (f.montantPaye || 0);
    const pctPaye = f.montantTotal > 0
      ? Math.round(((f.montantPaye || 0) / f.montantTotal) * 100)
      : 0;
    const overdue = f.dateEcheance && f.statut !== 'payee' && new Date(f.dateEcheance) < new Date();
    const statutLabel = (STATUT_LABELS_FR[f.statut] || f.statut || '—') + (overdue ? ' ⚠' : '');
    const nbVersements = (f.paiements || []).length;
    return [
      idx + 1,
      f.reference || '—',
      `${f.studentNom || ''} ${f.studentPrenom || ''}`.trim() || '—',
      f.filiere || '—',
      f.anneeAcademique || '—',
      fmtDH(f.montantTotal),
      fmtDH(f.montantPaye || 0),
      fmtDH(solde),
      `${pctPaye}%`,
      statutLabel,
      fmtDate(f.dateEcheance),
      nbVersements > 0 ? String(nbVersements) : '—',
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    head: [['#', 'Référence', 'Apprenant', 'Filière', 'Année', 'Total', 'Payé', 'Solde', '%', 'Statut', 'Échéance', 'Vers.']],
    body: rows,
    styles: {
      fontSize: 7.5,
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
      lineColor: [220, 230, 240],
      lineWidth: 0.2,
      overflow: 'ellipsize',
    },
    headStyles: {
      fillColor: BRAND.blue,
      textColor: BRAND.white,
      fontStyle: 'bold',
      fontSize: 7,
      halign: 'center',
    },
    columnStyles: {
      0:  { halign: 'center', cellWidth: 8 },
      1:  { halign: 'left',   cellWidth: 26, font: 'courier', fontSize: 7 },
      2:  { halign: 'left',   cellWidth: 42 },
      3:  { halign: 'left',   cellWidth: 22 },
      4:  { halign: 'center', cellWidth: 20 },
      5:  { halign: 'right',  cellWidth: 24 },
      6:  { halign: 'right',  cellWidth: 24, textColor: [22, 163, 74] },
      7:  { halign: 'right',  cellWidth: 24 },
      8:  { halign: 'center', cellWidth: 12 },
      9:  { halign: 'center', cellWidth: 22 },
      10: { halign: 'center', cellWidth: 20 },
      11: { halign: 'center', cellWidth: 12 },
    },
    alternateRowStyles: { fillColor: [245, 250, 255] },
    didParseCell(data) {
      if (data.section !== 'body') return;
      const f = factures[data.row.index];
      if (!f) return;
      const overdue = f.dateEcheance && f.statut !== 'payee' && new Date(f.dateEcheance) < new Date();
      if (f.statut === 'payee') {
        if (data.column.index === 6 || data.column.index === 9) {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fontStyle = 'bold';
        }
      } else if (f.statut === 'partiellement_payee') {
        if (data.column.index === 9) {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.index === 7) data.cell.styles.textColor = [180, 83, 9];
      } else if (f.statut === 'impayee') {
        if (data.column.index === 9 || data.column.index === 7) {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fontStyle = 'bold';
        }
      }
      if (overdue && data.column.index === 9) {
        data.cell.styles.fillColor = [255, 237, 237];
      }
    },
    didDrawPage(data) {
      drawIftlHeader(doc, opts.title || 'SUIVI DES PAIEMENTS', `Généré le ${today}`);
    },
  });

  // ── Summary footer row ────────────────────────────────────────────────────────
  const finalY = doc.lastAutoTable.finalY + 5;
  if (finalY < doc.internal.pageSize.getHeight() - 20) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...BRAND.darkBlue);
    doc.text(
      `TOTAL : ${fmtDH(totalFacture)} émis · ${fmtDH(totalEncaisse)} encaissé · ${fmtDH(soldeImpaye)} restant · Taux : ${taux}%`,
      w / 2,
      finalY,
      { align: 'center' },
    );
  }

  drawFooter(doc);

  const dateStr = format(new Date(), 'yyyyMMdd');
  doc.save(`Suivi_Paiements_${dateStr}.pdf`);
}
