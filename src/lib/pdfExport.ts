import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Department,
  FinanceTransactionRecord,
  MemberRecord,
  ReportRecord,
} from '../types.ts';
import {
  IMAGE_MAP,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TYPE_LABELS,
  STATUS_LABELS,
} from '../types.ts';

const NAVY: [number, number, number] = [6, 43, 85];
const NAVY_2: [number, number, number] = [11, 60, 115];
const ORANGE: [number, number, number] = [255, 122, 0];
const CREAM: [number, number, number] = [255, 250, 242];
const INK: [number, number, number] = [36, 52, 74];
const MUTED: [number, number, number] = [108, 123, 143];
const BORDER: [number, number, number] = [215, 224, 234];
const WHITE: [number, number, number] = [255, 255, 255];

async function loadLogoDataUrl(): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const scale = Math.min((size - 28) / img.width, (size - 28) / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = IMAGE_MAP.logo;
  });
}

function formatFrenchDate(): string {
  return new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function drawHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  title: string,
  subtitle: string,
  refCode: string,
  yearLabel: string,
) {
  const pageW = doc.internal.pageSize.getWidth();

  // Main navy header banner
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 29, 'F');

  // Subtle geometric accent on the right
  doc.setFillColor(...NAVY_2);
  doc.triangle(pageW - 75, 0, pageW, 0, pageW, 29, 'F');

  // Official orange stripe directly underneath
  doc.setFillColor(...ORANGE);
  doc.rect(0, 29, pageW, 1.8, 'F');

  // White rounded emblem slot for logo
  doc.setFillColor(...WHITE);
  doc.roundedRect(14, 5.5, 18, 18, 3, 3, 'F');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 15.5, 7, 15, 15);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...NAVY);
    doc.text('P', 23, 17, { align: 'center' });
  }

  // Brand lockup + document title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...ORANGE);
  doc.text('PEKDEV  ·  DIGITAL SOLUTIONS & INNOVATION', 37, 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(...WHITE);
  doc.text(title, 37, 18.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(218, 229, 244);
  doc.text(subtitle, 37, 24.2);

  // Right document metadata block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 204, 153);
  doc.text(`EXERCICE ${yearLabel.toUpperCase()}`, pageW - 14, 11.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(218, 229, 244);
  doc.text(`Édité le ${formatFrenchDate()}`, pageW - 14, 17.2, { align: 'right' });
  doc.text(`Réf. ${refCode}`, pageW - 14, 22.8, { align: 'right' });
}

function drawFooters(doc: jsPDF) {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(14, pageH - 12, pageW - 14, pageH - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      'PEKDEV — Digital Solutions & Innovation  ·  « Votre vision, notre expertise. »  ·  Bujumbura, Burundi',
      14,
      pageH - 7,
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(`Page ${i} / ${totalPages}`, pageW - 14, pageH - 7, { align: 'right' });
  }
}

function wrapTextLines(doc: jsPDF, text: string, maxWidth: number, maxLines: number): string[] {
  const lines = doc.splitTextToSize(text, maxWidth) as string[];
  if (lines.length <= maxLines) return lines;
  const trimmed = lines.slice(0, maxLines);
  const last = trimmed[maxLines - 1];
  trimmed[maxLines - 1] = last.length > 3 ? `${last.slice(0, -3)}…` : `${last}…`;
  return trimmed;
}

export interface ExportMembersPdfOptions {
  members: MemberRecord[];
  yearLabel: string;
  subtitle?: string;
  includePrivateContact?: boolean;
  totalDepartments?: number;
}

export async function exportMembersListPdf({
  members,
  yearLabel,
  subtitle = 'Répertoire officiel certifié par la direction PEKDEV',
  includePrivateContact = false,
  totalDepartments,
}: ExportMembersPdfOptions): Promise<void> {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const yearCode = new Date().getFullYear();
  const refCode = `PKD-MEM-${yearCode}-${String(members.length).padStart(3, '0')}`;

  drawHeader(doc, logoDataUrl, 'LISTE OFFICIELLE DES MEMBRES', subtitle, refCode, yearLabel);

  // KPI Summary Strip
  const activeCount = members.filter(
    (m) => m.status !== 'former' && m.status !== 'alumni',
  ).length;
  const publicCount = members.filter((m) => m.isPublic).length;
  const deptSet = new Set<string>();
  for (const m of members) {
    for (const a of m.assignments) {
      if (a.departmentName) deptSet.add(a.departmentName);
    }
  }

  const kpis = [
    { label: 'TOTAL MEMBRES', value: String(members.length) },
    { label: 'MEMBRES ACTIFS', value: String(activeCount) },
    { label: 'DÉPARTEMENTS', value: String(totalDepartments ?? deptSet.size) },
    {
      label: includePrivateContact ? 'PROFILS PUBLICS' : 'DIFFUSION',
      value: includePrivateContact ? `${publicCount} / ${members.length}` : 'Officielle',
    },
  ];

  const cardY = 36;
  const gap = 4;
  const cardW = (pageW - 28 - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((k, idx) => {
    const x = 14 + idx * (cardW + gap);
    doc.setFillColor(...CREAM);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, cardY, cardW, 15.5, 2, 2, 'FD');

    doc.setFillColor(...ORANGE);
    doc.rect(x, cardY, 2.2, 15.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED);
    doc.text(k.label, x + 6, cardY + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...NAVY);
    doc.text(k.value, x + 6, cardY + 12);
  });

  // Table rows
  const rows = members.map((m, index) => {
    const activeAssignment =
      (yearLabel !== 'Tous'
        ? m.assignments.find((a) => a.yearLabel === yearLabel)
        : undefined) ?? m.assignments[0];
    const years = Array.from(
      new Set(m.assignments.map((a) => a.yearLabel).filter(Boolean)),
    ).join(', ');
    const contactParts: string[] = [];
    if (includePrivateContact || m.showEmailPublic) {
      if (m.professionalEmail) contactParts.push(m.professionalEmail);
    }
    if (includePrivateContact || m.showPhonePublic) {
      if (m.professionalPhone) contactParts.push(m.professionalPhone);
    }
    if (includePrivateContact) {
      return [
        m.memberCode,
        m.displayName,
        STATUS_LABELS[m.status] || m.status,
        activeAssignment?.positionTitle || '—',
        activeAssignment?.departmentName || 'Direction générale',
        m.isPublic ? 'Public' : 'Privé',
        contactParts.join(' · ') || '—',
      ];
    }
    return [
      String(index + 1),
      m.displayName,
      STATUS_LABELS[m.status] || m.status,
      activeAssignment?.positionTitle || '—',
      activeAssignment?.departmentName || 'Direction générale',
      years || '—',
      contactParts.join(' · ') || 'Non publié',
    ];
  });

  const headCols = includePrivateContact
    ? ['Matricule', 'Nom complet', 'Statut', 'Fonction', 'Département', 'Visibilité', 'Contact pro']
    : ['N°', 'Nom complet', 'Statut', 'Fonction', 'Département', 'Exercice(s)', 'Contact public'];

  autoTable(doc, {
    startY: 57,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [headCols],
    body:
      rows.length > 0
        ? rows
        : [['—', 'Aucun membre officiel enregistré pour ce filtre.', '—', '—', '—', '—', '—']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 3,
      textColor: INK,
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 3.3,
    },
    alternateRowStyles: {
      fillColor: CREAM,
    },
    columnStyles: {
      0: { cellWidth: includePrivateContact ? 23 : 12, halign: includePrivateContact ? 'left' : 'center', fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 44, fontStyle: 'bold' },
      2: { cellWidth: 27 },
      3: { cellWidth: 42 },
      4: { cellWidth: 50 },
      5: { cellWidth: 28, halign: 'center' },
      6: { cellWidth: 'auto', fontSize: 7.5 },
    },
    didDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) {
        drawHeader(doc, logoDataUrl, 'LISTE OFFICIELLE DES MEMBRES', subtitle, refCode, yearLabel);
      }
    },
  });

  // Authenticity signature line after table if room remains
  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  const pageH = doc.internal.pageSize.getHeight();
  if (lastY + 26 < pageH - 14) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      'Document officiel généré depuis le portail PEKDEV. Toute modification ou utilisation non autorisée est interdite.',
      14,
      lastY + 10,
    );

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(pageW - 78, lastY + 19, pageW - 14, lastY + 19);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text('La Direction Générale — PEKDEV', pageW - 46, lastY + 23.5, { align: 'center' });
  }

  drawFooters(doc);

  const safeYear = yearLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
  doc.save(`PEKDEV-Liste-Membres-${safeYear}.pdf`);
}

export interface ExportOrgChartPdfOptions {
  departments: Department[];
  members: MemberRecord[];
  yearLabel: string;
  yearId: number;
  yearTitle?: string;
}

export async function exportOrgChartPdf({
  departments,
  members,
  yearLabel,
  yearId,
  yearTitle,
}: ExportOrgChartPdfOptions): Promise<void> {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const yearCode = new Date().getFullYear();
  const refCode = `PKD-ORG-${yearCode}-${departments.length}D`;
  const subtitle =
    yearTitle || 'Structure hiérarchique officielle par département et organe directeur';

  const rootDept = departments.find((d) => d.parentDepartmentId === null) ?? departments[0];
  const childDepts = departments.filter((d) => d.id !== rootDept?.id);

  const getDeptMembers = (deptId: number) =>
    members.filter((m) =>
      m.assignments.some((a) => a.departmentId === deptId && (yearId === 0 || a.pekdevYearId === yearId)),
    );

  // Page 1: Visual Organigramme
  drawHeader(doc, logoDataUrl, 'ORGANIGRAMME OFFICIEL', subtitle, refCode, yearLabel);

  if (rootDept) {
    const rootMembers = getDeptMembers(rootDept.id);
    const rootW = 118;
    const rootH = rootMembers.length > 0 ? Math.min(34, 21 + rootMembers.length * 4.5) : 24;
    const rootX = (pageW - rootW) / 2;
    const rootY = 38;

    // Root shadow effect
    doc.setFillColor(232, 238, 245);
    doc.roundedRect(rootX + 1.2, rootY + 1.2, rootW, rootH, 3, 3, 'F');

    // Root navy card
    doc.setFillColor(...NAVY);
    doc.roundedRect(rootX, rootY, rootW, rootH, 3, 3, 'F');
    doc.setFillColor(...ORANGE);
    doc.rect(rootX + 10, rootY, rootW - 20, 1.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(255, 190, 125);
    doc.text('ORGANE DIRECTEUR', pageW / 2, rootY + 7, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...WHITE);
    doc.text(rootDept.name, pageW / 2, rootY + 13.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    if (rootMembers.length > 0) {
      doc.setTextColor(235, 242, 250);
      rootMembers.slice(0, 3).forEach((m, idx) => {
        const pos =
          m.assignments.find((a) => yearId === 0 || a.pekdevYearId === yearId)?.positionTitle ||
          'Direction';
        doc.text(`${m.displayName}  ·  ${pos}`, pageW / 2, rootY + 19.5 + idx * 4.5, {
          align: 'center',
        });
      });
    } else {
      doc.setTextColor(200, 214, 230);
      doc.text('Aucune nomination publique pour cet exercice', pageW / 2, rootY + 19.5, {
        align: 'center',
      });
    }

    // Connector line down to bus
    const busY = rootY + rootH + 8;
    doc.setDrawColor(...NAVY_2);
    doc.setLineWidth(0.55);
    doc.line(pageW / 2, rootY + rootH, pageW / 2, busY);

    // 4-column grid of child departments (fits 12 neatly on page 1)
    const cols = 4;
    const gapX = 5;
    const gapY = 6.5;
    const marginX = 14;
    const usableW = pageW - marginX * 2;
    const boxW = (usableW - gapX * (cols - 1)) / cols;
    const page1Depts = childDepts.slice(0, 12);
    const rowsCount = Math.ceil(page1Depts.length / cols);
    const availH = doc.internal.pageSize.getHeight() - (busY + 7) - 18;
    const boxH = Math.min(36, Math.max(28, (availH - gapY * (rowsCount - 1)) / Math.max(1, rowsCount)));

    if (page1Depts.length > 0) {
      const colCenters = Array.from({ length: Math.min(cols, page1Depts.length) }, (_, c) =>
        marginX + c * (boxW + gapX) + boxW / 2,
      );
      doc.line(colCenters[0], busY, colCenters[colCenters.length - 1], busY);
      colCenters.forEach((cx) => {
        doc.line(cx, busY, cx, busY + 6.5);
      });
    }

    const startGridY = busY + 6.5;
    page1Depts.forEach((dept, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = marginX + col * (boxW + gapX);
      const y = startGridY + row * (boxH + gapY);
      const deptMembers = getDeptMembers(dept.id);

      // Card background & border
      doc.setFillColor(...CREAM);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.35);
      doc.roundedRect(x, y, boxW, boxH, 2.2, 2.2, 'FD');

      // Orange accent header strip on card
      doc.setFillColor(...ORANGE);
      doc.rect(x, y, boxW, 1.5, 'F');

      // Department title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...NAVY);
      const nameLines = wrapTextLines(doc, dept.name, boxW - 14, 2);
      doc.text(nameLines, x + 3.5, y + 6.5);

      // Member count on top right
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...ORANGE);
      doc.text(String(deptMembers.length), x + boxW - 3.5, y + 6.5, { align: 'right' });

      const descStartY = y + 6.5 + nameLines.length * 3.8 + 1.2;
      if (dept.description) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(...MUTED);
        const descLines = wrapTextLines(doc, dept.description, boxW - 7, 2);
        doc.text(descLines, x + 3.5, descStartY);
      }

      // Bottom hairline & assigned members
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.line(x + 3.5, y + boxH - 10, x + boxW - 3.5, y + boxH - 10);

      doc.setFontSize(6.8);
      if (deptMembers.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...NAVY);
        const namesText = deptMembers.map((m) => m.displayName).join(', ');
        const lines = wrapTextLines(doc, namesText, boxW - 7, 2);
        doc.text(lines, x + 3.5, y + boxH - 6);
      } else {
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(...MUTED);
        doc.text('Postes ouverts · En attente', x + 3.5, y + boxH - 5.2);
      }
    });
  }

  // Page 2: Detailed Department & Staffing Summary Table
  doc.addPage();
  drawHeader(
    doc,
    logoDataUrl,
    'RÉPERTOIRE DES DÉPARTEMENTS',
    'Synthèse des missions et des effectifs nommés par structure',
    refCode,
    yearLabel,
  );

  const summaryRows = departments.map((d) => {
    const dm = getDeptMembers(d.id);
    return [
      d.parentDepartmentId === null ? 'Direction' : 'Département',
      d.name,
      String(dm.length),
      dm.length > 0
        ? dm
            .map((m) => {
              const pos =
                m.assignments.find((a) => yearId === 0 || a.pekdevYearId === yearId)?.positionTitle ||
                STATUS_LABELS[m.status] ||
                '';
              return pos ? `${m.displayName} (${pos})` : m.displayName;
            })
            .join('\n')
        : 'Aucune nomination publique enregistrée',
      d.description || '—',
    ];
  });

  autoTable(doc, {
    startY: 38,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [['Niveau', 'Département / Organe', 'Effectif', 'Membres nommés', 'Attributions principales']],
    body: summaryRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3,
      textColor: INK,
      lineColor: BORDER,
      lineWidth: 0.25,
      valign: 'top',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 3.3,
    },
    alternateRowStyles: {
      fillColor: CREAM,
    },
    columnStyles: {
      0: { cellWidth: 23, fontStyle: 'bold', textColor: ORANGE },
      1: { cellWidth: 52, fontStyle: 'bold', textColor: NAVY },
      2: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 68 },
      4: { cellWidth: 'auto', fontSize: 7.5 },
    },
    didDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) {
        drawHeader(
          doc,
          logoDataUrl,
          'RÉPERTOIRE DES DÉPARTEMENTS',
          'Synthèse des missions et des effectifs nommés par structure',
          refCode,
          yearLabel,
        );
      }
    },
  });

  drawFooters(doc);

  const safeYear = yearLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
  doc.save(`PEKDEV-Organigramme-${safeYear}.pdf`);
}

function formatAmountPdf(amount: number, currency: string): string {
  return `${new Intl.NumberFormat('fr-FR').format(amount).replace(/[\u202f\u00a0]/g, ' ')} ${currency}`;
}

export async function exportOfficialReportPdf(report: ReportRecord): Promise<void> {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  drawHeader(
    doc,
    logoDataUrl,
    REPORT_TYPE_LABELS[report.reportType] || 'RAPPORT OFFICIEL',
    report.periodLabel || report.yearLabel || 'Document interne PEKDEV',
    report.reference,
    report.yearLabel || String(new Date().getFullYear()),
  );

  let y = 40;
  doc.setFillColor(...CREAM);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, pageW - 28, 22, 2, 2, 'FD');
  doc.setFillColor(...ORANGE);
  doc.rect(14, y, 2.5, 22, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  const titleLines = wrapTextLines(doc, report.title, pageW - 40, 2);
  doc.text(titleLines, 21, y + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...MUTED);
  const metaParts = [
    `Auteur : ${report.authorName}`,
    report.departmentName ? `Département : ${report.departmentName}` : null,
    `Statut : ${REPORT_STATUS_LABELS[report.status] || report.status}`,
  ].filter(Boolean);
  doc.text(metaParts.join('  ·  '), 21, y + 17.5);

  y += 30;
  if (report.summary) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text('Synthèse exécutive', 14, y);
    y += 5;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    const sumLines = doc.splitTextToSize(report.summary, pageW - 28) as string[];
    doc.text(sumLines, 14, y);
    y += sumLines.length * 4.6 + 6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('Contenu du rapport', 14, y);
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  const contentLines = doc.splitTextToSize(report.content, pageW - 28) as string[];
  for (const line of contentLines) {
    if (y > pageH - 22) {
      doc.addPage();
      drawHeader(
        doc,
        logoDataUrl,
        REPORT_TYPE_LABELS[report.reportType] || 'RAPPORT OFFICIEL',
        report.periodLabel || 'Suite du rapport',
        report.reference,
        report.yearLabel || String(new Date().getFullYear()),
      );
      y = 38;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...INK);
    }
    doc.text(line, 14, y);
    y += 4.6;
  }

  if (report.adminFeedback) {
    y += 6;
    if (y > pageH - 35) {
      doc.addPage();
      drawHeader(
        doc,
        logoDataUrl,
        REPORT_TYPE_LABELS[report.reportType] || 'RAPPORT OFFICIEL',
        'Validation direction',
        report.reference,
        report.yearLabel || String(new Date().getFullYear()),
      );
      y = 38;
    }
    doc.setFillColor(...CREAM);
    doc.setDrawColor(...ORANGE);
    doc.setLineWidth(0.35);
    const fbLines = doc.splitTextToSize(report.adminFeedback, pageW - 40) as string[];
    const boxH = Math.max(16, fbLines.length * 4.5 + 10);
    doc.roundedRect(14, y, pageW - 28, boxH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...ORANGE);
    doc.text('AVIS DE LA DIRECTION GÉNÉRALE', 19, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...INK);
    doc.text(fbLines, 19, y + 11.5);
  }

  drawFooters(doc);
  doc.save(`PEKDEV-${report.reference}.pdf`);
}

export async function exportFinanceReportPdf({
  transactions,
  currency,
  yearLabel,
}: {
  transactions: FinanceTransactionRecord[];
  currency: string;
  yearLabel: string;
}): Promise<void> {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const refCode = `PKD-CPT-${new Date().getFullYear()}-${currency}`;

  drawHeader(
    doc,
    logoDataUrl,
    'JOURNAL FINANCIER & COMPTABILITÉ',
    `Situation consolidée en ${currency} — Mouvements validés et en attente`,
    refCode,
    yearLabel,
  );

  const scoped = transactions.filter((t) => t.currency === currency && t.paymentStatus !== 'cancelled');
  const incomePaid = scoped
    .filter((t) => t.entryType === 'income' && t.paymentStatus === 'paid')
    .reduce((acc, t) => acc + t.amount, 0);
  const expensePaid = scoped
    .filter((t) => t.entryType === 'expense' && t.paymentStatus === 'paid')
    .reduce((acc, t) => acc + t.amount, 0);
  const netPaid = incomePaid - expensePaid;
  const pendingTotal = scoped
    .filter((t) => t.paymentStatus === 'pending')
    .reduce((acc, t) => acc + t.amount, 0);

  const kpis = [
    { label: 'RECETTES ENCAISSÉES', value: formatAmountPdf(incomePaid, currency) },
    { label: 'DÉPENSES PAYÉES', value: formatAmountPdf(expensePaid, currency) },
    { label: 'SOLDE NET', value: formatAmountPdf(netPaid, currency) },
    { label: 'MONTANTS EN ATTENTE', value: formatAmountPdf(pendingTotal, currency) },
  ];

  const cardY = 36;
  const gap = 4;
  const cardW = (pageW - 28 - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((k, idx) => {
    const x = 14 + idx * (cardW + gap);
    doc.setFillColor(...CREAM);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, cardY, cardW, 15.5, 2, 2, 'FD');
    doc.setFillColor(...ORANGE);
    doc.rect(x, cardY, 2.2, 15.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...MUTED);
    doc.text(k.label, x + 5.5, cardY + 5.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(k.value, x + 5.5, cardY + 12);
  });

  const rows = scoped.map((t) => [
    t.reference,
    t.transactionDate,
    t.entryType === 'income' ? 'Recette' : 'Dépense',
    t.category,
    t.title,
    t.counterparty || '—',
    PAYMENT_METHOD_LABELS[t.paymentMethod] || t.paymentMethod,
    PAYMENT_STATUS_LABELS[t.paymentStatus] || t.paymentStatus,
    `${t.entryType === 'income' ? '+' : '-'}${formatAmountPdf(t.amount, t.currency)}`,
  ]);

  autoTable(doc, {
    startY: 57,
    margin: { left: 14, right: 14, bottom: 18 },
    head: [['Réf.', 'Date', 'Type', 'Catégorie', 'Libellé', 'Tiers', 'Mode', 'Statut', 'Montant']],
    body: rows.length > 0 ? rows : [['—', '—', '—', '—', 'Aucune écriture en ' + currency, '—', '—', '—', '—']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.6,
      textColor: INK,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 7.6,
    },
    alternateRowStyles: { fillColor: CREAM },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 17, halign: 'center' },
      8: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
    didDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) {
        drawHeader(
          doc,
          logoDataUrl,
          'JOURNAL FINANCIER & COMPTABILITÉ',
          `Situation consolidée en ${currency}`,
          refCode,
          yearLabel,
        );
      }
    },
  });

  drawFooters(doc);
  doc.save(`PEKDEV-Comptabilite-${currency}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

