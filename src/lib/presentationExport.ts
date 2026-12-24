import { jsPDF } from 'jspdf';
import { domToPng } from 'modern-screenshot';
import {
  formatMoney,
  type PresentationBlueprintReport,
  type ReportDiagramScene,
} from '../shared/presentationReport.ts';
import {
  FUNNEL_EXECUTIVE_STATUS_LABELS,
  VALUE_LADDER_ROLE_LABELS,
} from '../shared/types.ts';
import { pluralizePt } from '../shared/brainTypes.ts';

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'funil'
  );
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * jsPDF built-in Helvetica supports Latin-1 (Portuguese accents),
 * so normalize symbols outside Latin-1 (like Unicode arrows) to clean ASCII.
 */
function pdfText(value: unknown): string {
  return String(value ?? '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/[—–]/g, '-')
    .replace(/…/g, '...')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-10, -5);
  ctx.lineTo(-10, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const ZONE_HEX: Record<string, { bg: string; border: string; text: string }> = {
  slate: { bg: 'rgba(241,245,249,0.75)', border: '#CBD5E1', text: '#475569' },
  blue: { bg: 'rgba(239,246,255,0.75)', border: '#BFDBFE', text: '#1D4ED8' },
  emerald: { bg: 'rgba(236,253,245,0.75)', border: '#A7F3D0', text: '#047857' },
  amber: { bg: 'rgba(255,251,235,0.75)', border: '#FDE68A', text: '#B45309' },
  indigo: { bg: 'rgba(238,242,255,0.75)', border: '#C7D2FE', text: '#4338CA' },
};

const CAT_HEX: Record<string, { header: string; accent: string; label: string }> = {
  traffic: { header: '#EFF6FF', accent: '#2563EB', label: 'ORIGEM' },
  page: { header: '#F8FAFC', accent: '#475569', label: 'PAGINA' },
  action: { header: '#FFFBEB', accent: '#D97706', label: 'ACAO' },
  sales: { header: '#ECFDF5', accent: '#059669', label: 'CONVERSAO' },
};

const EDGE_HEX: Record<string, string> = {
  default: '#94A3B8',
  positive: '#10B981',
  negative: '#F43F5E',
  recovery: '#D97706',
};

/**
 * Renders the funnel diagram purely with Canvas 2D + hex colors
 * so PDF export never crashes on Tailwind v4 oklch() colors.
 */
function renderDiagramToPng(
  diagram: ReportDiagramScene,
  currency: 'BRL' | 'USD',
): { dataUrl: string; aspect: number } {
  const targetW = 1920;
  const aspect = Math.max(0.35, Math.min(0.95, diagram.bounds.height / diagram.bounds.width));
  const targetH = Math.max(720, Math.round(targetW * aspect));
  const scale = Math.min(
    (targetW - 48) / diagram.bounds.width,
    (targetH - 48) / diagram.bounds.height,
  );
  const offsetX = (targetW - diagram.bounds.width * scale) / 2 - diagram.bounds.minX * scale;
  const offsetY = (targetH - diagram.bounds.height * scale) / 2 - diagram.bounds.minY * scale;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { dataUrl: '', aspect };

  // Clean dotted background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.fillStyle = '#CBD5E1';
  const step = 28;
  for (let gx = step; gx < targetW; gx += step) {
    for (let gy = step; gy < targetH; gy += step) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 1. Zones
  for (const z of diagram.zones) {
    const pal = ZONE_HEX[z.color] ?? ZONE_HEX.slate;
    roundRectPath(ctx, z.x, z.y, z.width, z.height, 16);
    ctx.fillStyle = pal.bg;
    ctx.fill();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(pdfText(z.label.toUpperCase()), z.x + 16, z.y + 24);
  }

  // 2. Edges
  for (const e of diagram.edges) {
    const color = EDGE_HEX[e.kind] ?? EDGE_HEX.default;
    const path = new Path2D(e.pathD);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    if (e.kind === 'recovery') ctx.setLineDash([7, 5]);
    ctx.stroke(path);
    ctx.setLineDash([]);
    const dx = e.tx - e.midX;
    const dy = e.ty - e.midY;
    const angle = Math.atan2(dy || 0.001, dx || 0.001);
    drawArrowhead(ctx, e.tx, e.ty, angle, color);
  }

  // 3. Cards
  for (const n of diagram.nodes) {
    const pal = CAT_HEX[n.category] ?? CAT_HEX.page;
    const cardH = Math.min(126, Math.max(96, n.height * 0.62));
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    roundRectPath(ctx, n.x, n.y, n.width, cardH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, n.x, n.y, n.width, cardH, 12);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header band
    ctx.save();
    roundRectPath(ctx, n.x, n.y, n.width, cardH, 12);
    ctx.clip();
    ctx.fillStyle = pal.header;
    ctx.fillRect(n.x, n.y, n.width, 28);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(n.x, n.y, 4, 28);
    ctx.restore();

    // Divider below header
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(n.x, n.y + 28);
    ctx.lineTo(n.x + n.width, n.y + 28);
    ctx.stroke();

    // Category label
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(pal.label, n.x + 12, n.y + 18);

    // Title
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 13.5px sans-serif';
    ctx.fillText(truncateCanvasText(ctx, pdfText(n.label), n.width - 24), n.x + 12, n.y + 49);

    // Subtitle
    ctx.fillStyle = '#64748B';
    ctx.font = '11px sans-serif';
    ctx.fillText(
      truncateCanvasText(ctx, pdfText(n.productName || n.subtitle), n.width - 24),
      n.x + 12,
      n.y + 66,
    );

    // Metrics strip
    const metricY = n.y + cardH - 18;
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 11.5px monospace';
    const leftVal = `${n.visitors.toLocaleString('pt-BR')}  ·  ${n.conversionRate.toFixed(0)}%`;
    ctx.fillText(leftVal, n.x + 12, metricY);

    const rightVal =
      n.revenue > 0
        ? formatMoney(n.revenue, currency)
        : n.cost > 0
          ? `-${formatMoney(n.cost, currency)}`
          : '';
    if (rightVal) {
      ctx.fillStyle = n.revenue > 0 ? '#047857' : '#475569';
      const rw = ctx.measureText(rightVal).width;
      ctx.fillText(rightVal, n.x + n.width - 12 - rw, metricY);
    }
  }

  // 4. Edge percentage pills cleanly above cards
  for (const e of diagram.edges) {
    const color = EDGE_HEX[e.kind] === '#94A3B8' ? '#334155' : EDGE_HEX[e.kind] ?? '#334155';
    const text = `${e.conversionRate.toFixed(0)}%${e.volume > 0 ? ` · ${e.volume.toLocaleString('pt-BR')}` : ''}`;
    ctx.font = 'bold 11px monospace';
    const tw = ctx.measureText(text).width;
    const bw = Math.max(52, tw + 16);
    const bh = 22;
    roundRectPath(ctx, e.midX - bw / 2, e.midY - bh / 2, bw, bh, 6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, e.midX, e.midY + 0.5);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  ctx.restore();
  return { dataUrl: canvas.toDataURL('image/png'), aspect };
}

/**
 * Captures the actual rich React NodeCardBody canvas at 1:1 scale via modern-screenshot
 * (native browser foreignObject rendering with full Tailwind v4 oklch() support).
 * Falls back cleanly to the vector Canvas 2D renderer if capture fails.
 */
async function captureRichWorldPng(
  worldEl: HTMLElement | null | undefined,
  diagram: ReportDiagramScene,
  currency: 'BRL' | 'USD',
): Promise<{ dataUrl: string; aspect: number; isRich: boolean }> {
  const { bounds } = diagram;
  const w = Math.ceil(bounds.width);
  const h = Math.ceil(bounds.height);
  const aspect = Math.max(0.32, Math.min(1.05, h / Math.max(1, w)));

  if (!worldEl || w <= 0 || h <= 0) {
    const fallback = renderDiagramToPng(diagram, currency);
    return { ...fallback, isRich: false };
  }

  let container: HTMLDivElement | null = null;
  try {
    container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-99999px';
    container.style.top = '0';
    container.style.width = `${w}px`;
    container.style.height = `${h}px`;
    container.style.overflow = 'hidden';
    container.style.backgroundColor = '#F8FAFC';
    container.style.backgroundImage = 'radial-gradient(#cbd5e1 1px, transparent 1px)';
    container.style.backgroundSize = '20px 20px';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '-1';

    const clone = worldEl.cloneNode(true) as HTMLElement;
    clone.style.transform = `translate(${-bounds.minX}px, ${-bounds.minY}px) scale(1)`;
    clone.style.transformOrigin = '0 0';
    clone.style.position = 'absolute';
    clone.style.left = '0';
    clone.style.top = '0';
    clone.style.width = '1px';
    clone.style.height = '1px';

    // Remove focus/selection ring from captured export image
    clone.querySelectorAll('.ring-2').forEach((el) => {
      el.classList.remove('ring-2', 'ring-blue-500/20', 'border-blue-600');
      el.classList.add('border-slate-200');
    });

    container.appendChild(clone);
    document.body.appendChild(container);

    const captureScale = Math.min(2, Math.max(1.25, 2200 / Math.max(1, w)));
    const dataUrl = await domToPng(container, {
      width: w,
      height: h,
      scale: captureScale,
      backgroundColor: '#F8FAFC',
    });
    if (dataUrl && dataUrl.startsWith('data:image/')) {
      return { dataUrl, aspect, isRich: true };
    }
  } catch {
    // Graceful fallback below
  } finally {
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }

  const fallback = renderDiagramToPng(diagram, currency);
  return { ...fallback, isRich: false };
}

export async function exportPresentationPdf(
  report: PresentationBlueprintReport,
  worldEl?: HTMLElement | null,
): Promise<void> {
  const fmt = (v: number) => formatMoney(v, report.currency);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const drawFooter = (pageNum: number, totalPages: number) => {
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    doc.setDrawColor(226, 232, 240);
    doc.line(14, ph - 11, pw - 14, ph - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfText(`${report.funnelName}  |  Modo Apresentacao (sem dados pessoais)`),
      14,
      ph - 6.5,
    );
    doc.text(`Pagina ${pageNum} de ${totalPages}`, pw - 14, ph - 6.5, { align: 'right' });
  };

  // PAGE 1 — LANDSCAPE ARCHITECTURE MAP + EXECUTIVE KPI STRIP
  const pw1 = doc.internal.pageSize.getWidth();
  const ph1 = doc.internal.pageSize.getHeight();

  // Header band
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pw1, 22, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(0, 22, pw1, 22);

  doc.setFillColor(37, 99, 235);
  doc.roundedRect(14, 6, 9, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfText(report.funnelName), 26, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const subParts = [
    report.brandName,
    report.objectiveLabel,
    report.context.versionLabel,
    report.context.modeLabel,
    `Atualizado ${report.context.updatedAtLabel}`,
  ].filter(Boolean);
  doc.text(pdfText(subParts.join('  |  ')), 26, 17);

  // Health indicator top-right
  const hColor =
    report.verdict.health === 'healthy'
      ? [5, 150, 105]
      : report.verdict.health === 'attention'
        ? [217, 119, 6]
        : [220, 38, 38];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(hColor[0], hColor[1], hColor[2]);
  doc.text(pdfText(`Saude: ${report.verdict.healthLabel}`), pw1 - 14, 12.5, { align: 'right' });

  // Diagram image (captures the exact rich cards from the presentation canvas)
  const mapImg = await captureRichWorldPng(worldEl, report.diagram, report.currency);
  const availW = pw1 - 28;
  const availH = ph1 - 60;
  let drawW = availW;
  let drawH = drawW * mapImg.aspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH / mapImg.aspect;
  }
  const imgX = 14 + (availW - drawW) / 2;
  const imgY = 25 + (availH - drawH) / 2;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 25, availW, availH, 2.5, 2.5, 'FD');
  if (mapImg.dataUrl) {
    doc.addImage(mapImg.dataUrl, 'PNG', imgX, imgY, drawW, drawH);
  }

  // Bottom KPI Strip on Page 1
  const stripCards = report.scorecard.slice(0, 6);
  const gap = 3;
  const cardW = (availW - gap * (stripCards.length - 1)) / Math.max(1, stripCards.length);
  const stripY = ph1 - 31;
  stripCards.forEach((c, idx) => {
    const cx = 14 + idx * (cardW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, stripY, cardW, 17, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(c.label), cx + 3, stripY + 5.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(c.value), cx + 3, stripY + 10.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfText(c.helper), cx + 3, stripY + 14.8);
  });

  // Optional PAGE 2 — PORTRAIT: CAPA EXECUTIVA (Executive Brief + Confidence Breakdown)
  const brief = report.executiveBrief;
  const conf = report.confidenceCounts;
  const hasConfidenceData = Boolean(
    conf && conf.fact + conf.estimate + conf.hypothesis + conf.pending > 0,
  );
  const hasBriefContent = Boolean(
    brief &&
      (brief.headline?.trim() ||
        brief.findings.length > 0 ||
        brief.risks.length > 0 ||
        brief.priorities.length > 0 ||
        brief.missingInputs.length > 0),
  );
  if (hasBriefContent || hasConfidenceData || report.hasRealData === false) {
    doc.addPage('a4', 'portrait');
    const cPw = doc.internal.pageSize.getWidth();
    const cMargin = 14;
    const cW = cPw - cMargin * 2;
    let cy = 18;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const statusText = brief?.projectStatus
      ? FUNNEL_EXECUTIVE_STATUS_LABELS[brief.projectStatus]
      : 'Diagnostico';
    doc.text(
      pdfText(
        [report.brandName, `Status: ${statusText}`, `Atualizado ${report.context.updatedAtLabel}`]
          .filter(Boolean)
          .join('  |  '),
      ),
      cMargin,
      cy,
    );
    cy += 8;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(pdfText(report.funnelName), cW) as string[];
    doc.text(titleLines, cMargin, cy);
    cy += titleLines.length * 7.2 + 2;

    if (brief?.headline?.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(51, 65, 85);
      const hlLines = doc.splitTextToSize(pdfText(brief.headline.trim()), cW) as string[];
      doc.text(hlLines, cMargin, cy);
      cy += hlLines.length * 5.2 + 4;
    }

    if (report.hasRealData === false) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(cMargin, cy, cW, 11, 2, 2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfText(
          'Modo diagnostico - aguardando dados internos. Os numeros financeiros serao exibidos assim que forem registrados.',
        ),
        cMargin + 4,
        cy + 7,
      );
      cy += 16;
    }

    if (conf && conf.total > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText('Grau de confianca das etapas'), cMargin, cy);
      cy += 4;
      const boxes = [
        { lbl: 'Fatos', val: conf.fact, color: [5, 150, 105] as [number, number, number] },
        { lbl: 'Estimativas', val: conf.estimate, color: [37, 99, 235] as [number, number, number] },
        { lbl: 'Hipoteses', val: conf.hypothesis, color: [217, 119, 6] as [number, number, number] },
        { lbl: 'Pendentes', val: conf.pending, color: [100, 116, 139] as [number, number, number] },
      ];
      const bGap = 3.5;
      const bW = (cW - bGap * 3) / 4;
      boxes.forEach((b, idx) => {
        const bx = cMargin + idx * (bW + bGap);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(bx, cy, bW, 16, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(100, 116, 139);
        doc.text(pdfText(b.lbl), bx + 3.5, cy + 5.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(b.color[0], b.color[1], b.color[2]);
        doc.text(String(b.val), bx + 3.5, cy + 12.2);
      });
      cy += 22;
    }

    const drawListSection = (title: string, items: string[], color: [number, number, number]) => {
      if (items.length === 0) return;
      if (cy > 250) {
        doc.addPage('a4', 'portrait');
        cy = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(title), cMargin, cy);
      doc.setDrawColor(226, 232, 240);
      doc.line(cMargin, cy + 1.8, cMargin + cW, cy + 1.8);
      cy += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      items.forEach((rawItem) => {
        const lines = doc.splitTextToSize(pdfText(`- ${rawItem}`), cW - 2) as string[];
        if (cy + lines.length * 4.6 > 275) {
          doc.addPage('a4', 'portrait');
          cy = 18;
        }
        doc.setTextColor(color[0], color[1], color[2]);
        doc.text(lines, cMargin + 1, cy);
        cy += lines.length * 4.6 + 1.4;
      });
      cy += 4;
    };

    if (brief) {
      drawListSection('01. O que esta comprovado', brief.findings, [51, 65, 85]);
      drawListSection('02. Maiores gargalos e riscos', brief.risks, [51, 65, 85]);
      drawListSection(
        '03. Proximos passos priorizados',
        brief.priorities.map((p) => {
          const meta = [p.owner, p.dueDate, p.impact].filter(Boolean).join(' | ');
          return `${p.done ? '[Concluido] ' : ''}${p.title}${meta ? ` (${meta})` : ''}`;
        }),
        [51, 65, 85],
      );
      drawListSection('04. Pendencias para confirmar / enviar', brief.missingInputs, [100, 116, 139]);
    }
  }

  // PAGE 2/3 — PORTRAIT: BLUEPRINT BLOCKS 1 TO 4 (compact balanced rhythm)
  doc.addPage('a4', 'portrait');
  const pw2 = doc.internal.pageSize.getWidth();
  const ph2 = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentW = pw2 - margin * 2;
  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > ph2 - 14) {
      doc.addPage('a4', 'portrait');
      y = 14;
    }
  };

  const sectionTitle = (num: string, title: string) => {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(`${num}. ${title}`), margin, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 1.8, margin + contentW, y + 1.8);
    y += 5.8;
  };

  // Report Page 2 header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfText('Blueprint Executivo do Funil'), margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    pdfText(`${report.funnelName}  |  Gerado em ${new Date(report.generatedAt).toLocaleDateString('pt-BR')}`),
    margin,
    y + 4.4,
  );
  y += 10.5;

  // 1. Context & Trust
  sectionTitle('1', 'Contexto e Confiabilidade dos Dados');
  const trustRows = [
    `Objetivo: ${report.objectiveLabel}   |   Categoria: ${report.categoryLabel}   |   Status: ${report.context.statusLabel}`,
    `Versao: ${report.context.versionLabel}   |   Origem dos numeros: ${report.context.modeLabel}   |   Atualizado: ${report.context.updatedAtLabel}`,
    `Eventos auditados: ${report.context.dedupedEvents} unicos (${report.context.totalEvents} brutos)   |   Cobertura de atribuicao: ${
      report.context.attributionCoveragePct !== null ? `${report.context.attributionCoveragePct}%` : 'N/A'
    }   |   Sem dados pessoais (LGPD)`,
  ];
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 18.5, 2, 2, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  trustRows.forEach((line, i) => {
    doc.text(pdfText(line), margin + 4, y + 5.5 + i * 4.8);
  });
  y += 24;

  // 2. Executive Verdict
  sectionTitle('2', 'Veredito Executivo');
  const narrativeWrapped = report.verdict.narrativeLines.flatMap((line) =>
    doc.splitTextToSize(pdfText(line), contentW - 8) as string[],
  );
  const verdictH = 10.5 + narrativeWrapped.length * 4.2;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, verdictH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(hColor[0], hColor[1], hColor[2]);
  doc.text(pdfText(`${report.verdict.healthLabel} - ${report.verdict.healthReason}`), margin + 4, y + 5.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(narrativeWrapped, margin + 4, y + 10.8);
  y += verdictH + 6.5;

  // 3. Adaptive Scorecard Grid
  sectionTitle('3', 'Placar Principal');
  const cols = report.scorecard.length >= 6 ? 3 : 2;
  const rows = Math.ceil(report.scorecard.length / cols);
  const kpiGap = 3.5;
  const kw = (contentW - kpiGap * (cols - 1)) / cols;
  const kh = 16.5;
  report.scorecard.forEach((item, idx) => {
    const r = Math.floor(idx / cols);
    const col = idx % cols;
    const kx = margin + col * (kw + kpiGap);
    const ky = y + r * (kh + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, ky, kw, kh, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(item.label), kx + 3.5, ky + 4.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(item.value), kx + 3.5, ky + 10.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfText(item.helper), kx + 3.5, ky + 14.3);
  });
  y += rows * (kh + kpiGap) + 5.5;

  // 4. Layers + Waterfall
  sectionTitle('4', 'Fluxo em Cascata e Camadas de Resultado');
  const lw = (contentW - 8) / 3;
  report.layers.forEach((layer, idx) => {
    const lx = margin + idx * (lw + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(lx, y, lw, 17, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(layer.label), lx + 3.5, y + 5.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    const lColor =
      layer.key === 'recovery' ? [217, 119, 6] : layer.key === 'expansion' ? [5, 150, 105] : [37, 99, 235];
    doc.setTextColor(lColor[0], lColor[1], lColor[2]);
    doc.text(
      pdfText(report.objectiveType === 'revenue' ? fmt(layer.revenue) : `${layer.volume.toLocaleString('pt-BR')} un.`),
      lx + 3.5,
      y + 10.6,
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(`${layer.sharePct.toFixed(1)}% do total`), lx + 3.5, y + 14.6);
  });
  y += 22;

  const wfRows = report.waterfall.slice(0, 12);
  if (wfRows.length > 0) {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 6.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text('Etapa', margin + 2, y + 4.2);
    doc.text('Volume', margin + 100, y + 4.2, { align: 'right' });
    doc.text('Passo %', margin + 126, y + 4.2, { align: 'right' });
    doc.text('Acum. %', margin + 150, y + 4.2, { align: 'right' });
    doc.text('Receita', margin + contentW - 2, y + 4.2, { align: 'right' });
    y += 6.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    wfRows.forEach((step) => {
      ensureSpace(6);
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, y + 5.4, margin + contentW, y + 5.4);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(step.label).slice(0, 44), margin + 2, y + 3.9);
      doc.text(step.visitors.toLocaleString('pt-BR'), margin + 100, y + 3.9, { align: 'right' });
      doc.text(`${step.stepRate.toFixed(1)}%`, margin + 126, y + 3.9, { align: 'right' });
      doc.text(`${step.cumulativeRate.toFixed(1)}%`, margin + 150, y + 3.9, { align: 'right' });
      doc.text(step.revenue > 0 ? fmt(step.revenue) : '-', margin + contentW - 2, y + 3.9, {
        align: 'right',
      });
      y += 5.5;
    });
  }

  // PAGE 3 — PORTRAIT: BLUEPRINT BLOCKS 5 TO 8 (explicit clean break — zero orphan Page 4)
  doc.addPage('a4', 'portrait');
  y = 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfText('Origens, Alavancas, Economia e Evidencias'), margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfText(`${report.funnelName}  |  Blocos 5 a 8`), margin, y + 4.4);
  y += 10.5;

  // 5. Origin Breakdown
  sectionTitle('5', 'Desempenho por Origem');
  if (report.channels.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Sem origens de trafego registradas ainda.', margin, y + 3);
    y += 8;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 6.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(71, 85, 105);
    doc.text('Origem', margin + 2, y + 4.2);
    doc.text('Entradas', margin + 84, y + 4.2, { align: 'right' });
    doc.text('Custo', margin + 114, y + 4.2, { align: 'right' });
    doc.text('Receita Atrib.', margin + 148, y + 4.2, { align: 'right' });
    doc.text('ROAS', margin + contentW - 2, y + 4.2, { align: 'right' });
    y += 6.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    report.channels.forEach((ch) => {
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, y + 5.4, margin + contentW, y + 5.4);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(ch.label).slice(0, 34), margin + 2, y + 3.9);
      doc.text(ch.visitors.toLocaleString('pt-BR'), margin + 84, y + 3.9, { align: 'right' });
      doc.text(fmt(ch.cost), margin + 114, y + 3.9, { align: 'right' });
      doc.text(fmt(ch.attributedRevenue), margin + 148, y + 3.9, { align: 'right' });
      doc.setTextColor(ch.roas >= 2 ? 5 : 15, ch.roas >= 2 ? 150 : 23, ch.roas >= 2 ? 105 : 42);
      doc.text(`${ch.roas.toFixed(2)}x`, margin + contentW - 2, y + 3.9, { align: 'right' });
      y += 5.5;
    });
    y += 6;
  }

  // 6. Top 3 Levers & Alerts
  sectionTitle('6', 'Top 3 Alavancas de Impacto e Alertas Ativos');
  if (report.levers.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Nenhum gargalo com ganho adicional estimado.', margin, y + 3);
    y += 8;
  } else {
    report.levers.forEach((lev, i) => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentW, 11.5, 1.8, 1.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(`${i + 1}. ${lev.fromLabel} -> ${lev.toLabel}`), margin + 3.5, y + 4.8);
      doc.setTextColor(5, 150, 105);
      doc.text(pdfText(`+${fmt(lev.estimatedRevenueLift)}/mes`), margin + contentW - 3.5, y + 4.8, {
        align: 'right',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfText(
          `De ${lev.currentRate.toFixed(1)}% para ${lev.targetRate.toFixed(1)}% sobre ${lev.sourceVolume.toLocaleString('pt-BR')} leads`,
        ),
        margin + 3.5,
        y + 9,
      );
      y += 13.2;
    });
  }

  if (report.alerts.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(180, 83, 9);
    doc.text('Alertas operacionais:', margin, y + 3);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    report.alerts.slice(0, 4).forEach((a) => {
      doc.text(pdfText(`- ${a.title}: ${a.detail}`), margin + 2, y + 2.8);
      y += 4.5;
    });
    y += 4;
  } else {
    y += 2;
  }

  // 7. Structure Economics & Capacity
  sectionTitle('7', 'Economia da Estrutura e Capacidade');
  if (report.unitEconomics.tiers.length > 0) {
    report.unitEconomics.tiers.forEach((tier) => {
      const label =
        VALUE_LADDER_ROLE_LABELS[tier.role as keyof typeof VALUE_LADDER_ROLE_LABELS] ?? tier.role;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(
        pdfText(`${label} (${pluralizePt(tier.salesCount, 'venda', 'vendas')} | ${tier.sharePct.toFixed(1)}%)`),
        margin,
        y + 3,
      );
      doc.text(pdfText(`${fmt(tier.revenue)}  (liq. ${fmt(tier.netRevenue)})`), margin + contentW, y + 3, {
        align: 'right',
      });
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(margin, y + 4.4, contentW, 2, 1, 1, 'F');
      doc.setFillColor(37, 99, 235);
      doc.roundedRect(
        margin,
        y + 4.4,
        Math.max(4, (contentW * Math.min(100, tier.sharePct)) / 100),
        2,
        1,
        1,
        'F',
      );
      y += 8.6;
    });
  }
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y + 1, contentW, 8.5, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    pdfText(
      `Demanda media: ${report.capacity.dailyTraffic.toLocaleString('pt-BR')} entradas/dia | ${report.capacity.dailyLeads.toLocaleString('pt-BR')} leads/dia | ${report.capacity.hotLeadsCount} quentes ativos | Capacidade sugerida: ${pluralizePt(report.capacity.suggestedHandlers, 'atendente', 'atendentes')}`,
    ),
    margin + 3.5,
    y + 6.4,
  );
  y += 14.5;

  // 8. Evidence, Decisions & Next Actions
  sectionTitle('8', 'Experimentos, Decisoes e Proximos Passos');
  if (report.experiments.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text('Experimentos A/B:', margin, y + 2.8);
    y += 4.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    report.experiments.slice(0, 4).forEach((ex) => {
      ensureSpace(6);
      const status = ex.hasStats
        ? `Confianca ${ex.confidencePct.toFixed(0)}% | Amostra ${ex.sampleProgressPct.toFixed(0)}% | ${
            ex.winner === 'inconclusive' ? 'Inconclusivo' : `Vencedor ${ex.winner}`
          }`
        : `Lift esperado +${ex.relativeLiftPct.toFixed(1)}%`;
      doc.setTextColor(51, 65, 85);
      doc.text(pdfText(`- ${ex.name}: ${status}`), margin + 2, y + 2.8);
      y += 4.6;
    });
    y += 2.5;
  }

  if (report.decisionsAndLearnings.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text('Decisoes e Aprendizados vinculados:', margin, y + 2.8);
    y += 4.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    report.decisionsAndLearnings.slice(0, 4).forEach((n) => {
      ensureSpace(6);
      doc.setTextColor(51, 65, 85);
      doc.text(pdfText(`- [${n.kindLabel}] ${n.title} (${n.statusLabel})`), margin + 2, y + 2.8);
      y += 4.6;
    });
    y += 2.5;
  }

  if (report.openTasks.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text('Proximas acoes abertas:', margin, y + 2.8);
    y += 4.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    report.openTasks.slice(0, 4).forEach((t) => {
      ensureSpace(6);
      doc.setTextColor(51, 65, 85);
      doc.text(
        pdfText(`- ${t.title} (${t.statusLabel} | ${t.assigneeName} | ${t.dueDate})`),
        margin + 2,
        y + 2.8,
      );
      y += 4.6;
    });
  }

  if (
    report.experiments.length === 0 &&
    report.decisionsAndLearnings.length === 0 &&
    report.openTasks.length === 0
  ) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text('Sem experimentos, decisoes ou tarefas vinculadas a este funil ainda.', margin, y + 3);
  }

  // 9. Optional Fractal Subfunnels Included
  if (report.includeSubfunnels && report.subfunnels && report.subfunnels.length > 0) {
    y += 10;
    ensureSpace(24);
    sectionTitle('9', `Camadas Internas / Subfunis Incluidos (${report.subfunnels.length})`);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    report.subfunnels.forEach((sf) => {
      ensureSpace(9);
      const indent = Math.min(18, (sf.depth - 1) * 4);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin + indent, y, contentW - indent, 7.2, 1.2, 1.2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(
        pdfText(`N${sf.depth} · ${sf.name}`).slice(0, 48),
        margin + indent + 2.5,
        y + 4.7,
      );
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfText(`${sf.nodesCount} etapas | ${sf.conversionRate}% | ${fmt(sf.revenue)} | ROAS ${sf.roas}x`),
        margin + contentW - 2.5,
        y + 4.7,
        { align: 'right' },
      );
      y += 8.6;
    });
  }

  // Stamp page footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    drawFooter(p, totalPages);
  }

  const filename = `apresentacao-${slugify(report.funnelName)}.pdf`;
  doc.save(filename);
}

/**
 * Generates a single self-contained, offline-ready, interactive index.html
 * with the full funnel architecture map (zoom/pan + click-a-card dossier)
 * and the complete 8-block executive dashboard column on the right.
 */
export async function exportPresentationHtml(
  report: PresentationBlueprintReport,
  worldEl?: HTMLElement | null,
): Promise<void> {
  const captured = await captureRichWorldPng(worldEl, report.diagram, report.currency);
  const payload = safeJsonForScript({
    report,
    roleLabels: VALUE_LADDER_ROLE_LABELS,
    richImageUrl: captured.isRich ? captured.dataUrl : null,
  });

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(report.funnelName)} — Apresentacao Executiva</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; height: 100%; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #F8FAFC; color: #0F172A; }
  body { display: flex; flex-direction: column; overflow: hidden; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-variant-numeric: tabular-nums; }
  header { height: 58px; flex-shrink: 0; background: #fff; border-bottom: 1px solid #E2E8F0; padding: 0 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .logo { width: 30px; height: 30px; border-radius: 8px; background: #2563EB; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .title { font-size: 14px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .subtitle { font-size: 11px; color: #64748B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kpi-strip { display: flex; align-items: center; gap: 18px; padding: 6px 14px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; font-size: 12px; }
  .kpi-strip span.lbl { color: #64748B; margin-right: 4px; font-family: inherit; }
  .actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
  button.btn { border: 1px solid #E2E8F0; background: #fff; color: #334155; font-size: 12px; font-weight: 600; padding: 7px 12px; border-radius: 8px; cursor: pointer; white-space: nowrap; }
  button.btn:hover { background: #F1F5F9; }
  button.btn.primary { background: #0F172A; border-color: #0F172A; color: #fff; }
  button.btn.primary:hover { background: #1E293B; }
  .workspace { flex: 1; display: flex; min-height: 0; position: relative; overflow: hidden; }
  .stage { flex: 1; position: relative; overflow: hidden; cursor: grab; user-select: none; background-color: #F8FAFC; background-image: radial-gradient(#CBD5E1 1px, transparent 1px); background-size: 22px 22px; }
  .stage:active { cursor: grabbing; }
  .world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
  .zone { position: absolute; border-radius: 16px; border: 1.5px dashed #CBD5E1; background: rgba(241,245,249,0.68); pointer-events: none; }
  .zone.blue { border-color: #BFDBFE; background: rgba(239,246,255,0.68); color: #1D4ED8; }
  .zone.emerald { border-color: #A7F3D0; background: rgba(236,253,245,0.68); color: #047857; }
  .zone.amber { border-color: #FDE68A; background: rgba(255,251,235,0.68); color: #B45309; }
  .zone.indigo { border-color: #C7D2FE; background: rgba(238,242,255,0.68); color: #4338CA; }
  .zone-title { padding: 8px 14px; font-size: 11px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; opacity: 0.85; }
  .node-card { position: absolute; background: #fff; border: 1.5px solid #CBD5E1; border-radius: 12px; box-shadow: 0 2px 8px rgba(15,23,42,0.05); cursor: pointer; overflow: hidden; transition: border-color 0.15s, box-shadow 0.15s; }
  .node-card:hover { border-color: #3B82F6; }
  .node-card.selected { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.16); }
  .node-head { padding: 6px 12px; font-size: 10px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; border-bottom: 1px solid #E2E8F0; display: flex; justify-content: space-between; }
  .node-head.traffic { background: #EFF6FF; color: #1D4ED8; }
  .node-head.page { background: #F8FAFC; color: #475569; }
  .node-head.action { background: #FFFBEB; color: #B45309; }
  .node-head.sales { background: #ECFDF5; color: #047857; }
  .node-body { padding: 10px 12px; }
  .node-title { font-size: 13px; font-weight: 700; color: #0F172A; line-height: 1.3; margin-bottom: 3px; }
  .node-sub { font-size: 11px; color: #64748B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 10px; }
  .node-metrics { display: flex; justify-content: space-between; align-items: baseline; font-size: 11.5px; font-weight: 700; color: #334155; border-top: 1px solid #F1F5F9; padding-top: 8px; }
  .node-rev { color: #047857; }
  .zoom-bar { position: absolute; bottom: 16px; left: 16px; background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 4px 8px; display: flex; align-items: center; gap: 6px; box-shadow: 0 2px 6px rgba(15,23,42,0.06); z-index: 15; }
  .stage-note { position: absolute; top: 12px; left: 16px; background: rgba(255,255,255,0.95); border: 1px solid #E2E8F0; border-radius: 8px; padding: 6px 12px; font-size: 11px; color: #475569; font-weight: 500; z-index: 15; }
  aside { width: 420px; flex-shrink: 0; background: #fff; border-left: 1px solid #E2E8F0; display: flex; flex-direction: column; overflow: hidden; }
  .aside-head { height: 48px; flex-shrink: 0; padding: 0 16px; border-bottom: 1px solid #E2E8F0; background: #F8FAFC; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .aside-title { font-size: 12.5px; font-weight: 700; color: #0F172A; display: flex; align-items: center; gap: 8px; min-width: 0; }
  .aside-scroll { flex: 1; overflow-y: auto; padding: 16px; font-size: 12px; line-height: 1.45; }
  .sec { border-top: 1px solid #F1F5F9; padding-top: 14px; margin-top: 14px; }
  .sec:first-child { border-top: 0; padding-top: 0; margin-top: 0; }
  .sec-title { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748B; margin-bottom: 8px; }
  .box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 10px 12px; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .kpi-val { font-size: 15px; font-weight: 700; color: #0F172A; margin-top: 2px; }
  .kpi-lbl { font-size: 11px; color: #64748B; }
  .kpi-sub { font-size: 10px; color: #64748B; margin-top: 2px; }
  .pos { color: #047857; }
  .warn { color: #B45309; }
  .crit { color: #DC2626; }
  .bar-bg { height: 6px; background: #E2E8F0; border-radius: 99px; overflow: hidden; margin-top: 4px; }
  .bar-fill { height: 100%; background: #2563EB; border-radius: 99px; }
  .bar-fill.green { background: #10B981; }
  .bar-fill.amber { background: #D97706; }
  .row-between { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; color: #64748B; font-weight: 600; padding: 4px 2px; border-bottom: 1px solid #E2E8F0; }
  td { padding: 6px 2px; border-bottom: 1px solid #F1F5F9; vertical-align: top; }
  th.r, td.r { text-align: right; }
  .meta-line { font-size: 11px; color: #475569; margin-bottom: 4px; }
  @media (max-width: 1180px) { .kpi-strip { display: none; } }
  @media (max-width: 860px) {
    .workspace { flex-direction: column; overflow-y: auto; }
    .stage { min-height: 440px; flex: none; }
    aside { width: 100%; border-left: 0; border-top: 1px solid #E2E8F0; overflow: visible; }
    .aside-scroll { overflow: visible; }
    body { overflow: auto; }
  }
  @media print {
    header .actions, .zoom-bar, .stage-note { display: none !important; }
    body { height: auto; overflow: visible; }
    .workspace { display: block; overflow: visible; }
    .stage { height: 420px; border-bottom: 1px solid #E2E8F0; }
    aside { width: 100%; border: 0; }
    .aside-scroll { overflow: visible; }
  }
</style>
</head>
<body>
<header>
  <div class="brand">
    <div class="logo">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 5h16l-5.5 7.2v5.3l-5 2v-7.3L4 5z" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </div>
    <div style="min-width:0">
      <div class="title" id="hdr-title"></div>
      <div class="subtitle" id="hdr-sub"></div>
    </div>
  </div>
  <div class="kpi-strip mono" id="hdr-kpis"></div>
  <div class="actions">
    <button class="btn" id="btn-fit" type="button">Ajustar Mapa</button>
    <button class="btn primary" id="btn-print" type="button">Imprimir / PDF</button>
  </div>
</header>

<div class="workspace">
  <div class="stage" id="stage">
    <div class="stage-note" id="stage-note"></div>
    <div class="world" id="world">
      <div id="zones-layer"></div>
      <svg id="edges-layer" style="position:absolute;left:0;top:0;overflow:visible;pointer-events:none" width="1" height="1">
        <defs>
          <marker id="arr-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8"/></marker>
          <marker id="arr-positive" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981"/></marker>
          <marker id="arr-negative" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#F43F5E"/></marker>
          <marker id="arr-recovery" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706"/></marker>
        </defs>
      </svg>
      <div id="nodes-layer"></div>
      <svg id="labels-layer" style="position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:10" width="1" height="1"></svg>
    </div>
    <div class="zoom-bar">
      <button class="btn" id="btn-out" type="button" style="padding:4px 9px">-</button>
      <span class="mono" id="zoom-pct" style="font-size:11px;min-width:42px;text-align:center">100%</span>
      <button class="btn" id="btn-in" type="button" style="padding:4px 9px">+</button>
      <button class="btn" id="btn-reset" type="button" style="padding:4px 9px">100%</button>
    </div>
  </div>

  <aside>
    <div class="aside-head">
      <div class="aside-title" id="aside-title"></div>
      <button class="btn" id="btn-back" type="button" style="display:none;padding:4px 9px">Voltar ao Resumo</button>
    </div>
    <div class="aside-scroll" id="aside-content"></div>
  </aside>
</div>

<script id="report-data" type="application/json">${payload}</script>
<script>
(function(){
  var data = JSON.parse(document.getElementById('report-data').textContent);
  var r = data.report;
  var roleLabels = data.roleLabels || {};
  var richImg = data.richImageUrl || null;
  var esc = function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); };
  var fmt = function(v){ return new Intl.NumberFormat('pt-BR',{style:'currency',currency:r.currency||'BRL',maximumFractionDigits:0}).format(Number(v)||0); };
  var num = function(v){ return (Number(v)||0).toLocaleString('pt-BR'); };
  var edgeColor = {default:'#94A3B8',positive:'#10B981',negative:'#F43F5E',recovery:'#D97706'};
  var catLabel = {traffic:'Origem',page:'Pagina',action:'Acao',sales:'Conversao'};

  document.getElementById('hdr-title').textContent = r.funnelName;
  document.getElementById('hdr-sub').textContent = (r.brandName ? r.brandName + ' · ' : '') + r.objectiveLabel + ' · ' + r.context.versionLabel + ' · Sem dados pessoais';
  document.getElementById('stage-note').textContent = r.diagram.nodes.length + ' etapas · ' + r.diagram.edges.length + ' conexoes · Clique em qualquer card para consultar';

  document.getElementById('hdr-kpis').innerHTML = r.scorecard.slice(0,4).map(function(k){
    return '<div><span class="lbl">' + esc(k.label) + '</span><b>' + esc(k.value) + '</b></div>';
  }).join('');

  var zLayer = document.getElementById('zones-layer');
  var eLayer = document.getElementById('edges-layer');
  var lLayer = document.getElementById('labels-layer');
  var nLayer = document.getElementById('nodes-layer');
  var selectedId = null;

  if (richImg && /^(data:image\/(png|jpeg|jpg|webp|gif);base64,|https?:\/\/)/i.test(richImg)) {
    var b = r.diagram.bounds;
    zLayer.innerHTML = '<img src="' + esc(richImg) + '" alt="Mapa do funil" style="position:absolute;left:' + b.minX + 'px;top:' + b.minY + 'px;width:' + b.width + 'px;height:' + b.height + 'px;pointer-events:none;user-select:none;display:block;border-radius:12px" />';
    eLayer.style.display = 'none';
    lLayer.style.display = 'none';
  } else {
    zLayer.innerHTML = r.diagram.zones.map(function(z){
      return '<div class="zone ' + esc(z.color) + '" style="left:' + z.x + 'px;top:' + z.y + 'px;width:' + z.width + 'px;height:' + z.height + 'px"><div class="zone-title">' + esc(z.label) + '</div></div>';
    }).join('');
    var SVG_NS = 'http://www.w3.org/2000/svg';
    r.diagram.edges.forEach(function(e){
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', e.pathD);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', edgeColor[e.kind] || edgeColor.default);
      p.setAttribute('stroke-width', '2.2');
      if (e.kind === 'recovery') p.setAttribute('stroke-dasharray', '6 5');
      p.setAttribute('marker-end', 'url(#arr-' + (edgeColor[e.kind] ? e.kind : 'default') + ')');
      eLayer.appendChild(p);

      var lblText = e.conversionRate.toFixed(0) + '%' + (e.volume > 0 ? ' · ' + num(e.volume) : '');
      var bw = Math.max(54, lblText.length * 6.5 + 14);
      var g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('transform', 'translate(' + e.midX + ',' + e.midY + ')');
      var rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(-bw/2));
      rect.setAttribute('y', '-11');
      rect.setAttribute('width', String(bw));
      rect.setAttribute('height', '22');
      rect.setAttribute('rx', '6');
      rect.setAttribute('fill', '#FFFFFF');
      rect.setAttribute('stroke', '#CBD5E1');
      var txt = document.createElementNS(SVG_NS, 'text');
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('dominant-baseline', 'central');
      txt.setAttribute('font-size', '10.5');
      txt.setAttribute('font-weight', '600');
      txt.setAttribute('font-family', 'ui-monospace, monospace');
      txt.setAttribute('fill', e.kind === 'default' ? '#334155' : (edgeColor[e.kind] || '#334155'));
      txt.textContent = lblText;
      g.appendChild(rect);
      g.appendChild(txt);
      lLayer.appendChild(g);
    });
  }

  function renderNodes(){
    if (richImg) {
      nLayer.innerHTML = r.diagram.nodes.map(function(n){
        var sel = selectedId === n.id;
        return '<div class="node-card" data-id="' + esc(n.id) + '" title="' + esc(n.label) + '" style="position:absolute;left:' + n.x + 'px;top:' + n.y + 'px;width:' + n.width + 'px;height:' + n.height + 'px;background:transparent;border:2px solid ' + (sel ? '#2563EB' : 'transparent') + ';box-shadow:' + (sel ? '0 0 0 4px rgba(37,99,235,0.16)' : 'none') + ';border-radius:12px"></div>';
      }).join('');
    } else {
      nLayer.innerHTML = r.diagram.nodes.map(function(n){
        var h = Math.min(126, Math.max(96, Math.round(n.height * 0.62)));
        var sel = selectedId === n.id ? ' selected' : '';
        var metricRight = n.revenue > 0 ? '<span class="node-rev">' + esc(fmt(n.revenue)) + '</span>' : (n.cost > 0 ? '<span>-' + esc(fmt(n.cost)) + '</span>' : '<span></span>');
        return '<div class="node-card' + sel + '" data-id="' + esc(n.id) + '" style="left:' + n.x + 'px;top:' + n.y + 'px;width:' + n.width + 'px;min-height:' + h + 'px">' +
          '<div class="node-head ' + esc(n.category) + '"><span>' + esc(catLabel[n.category] || n.category) + '</span><span>' + esc(n.conversionRate.toFixed(0)) + '%</span></div>' +
          '<div class="node-body"><div class="node-title">' + esc(n.label) + '</div>' +
          '<div class="node-sub">' + esc(n.productName || n.subtitle) + '</div>' +
          '<div class="node-metrics mono"><span>' + esc(num(n.visitors)) + '</span>' + metricRight + '</div></div></div>';
      }).join('');
    }
    Array.prototype.forEach.call(nLayer.querySelectorAll('.node-card'), function(el){
      el.addEventListener('click', function(ev){
        ev.stopPropagation();
        selectedId = el.getAttribute('data-id');
        renderNodes();
        renderAside();
      });
    });
  }

  function renderAside(){
    var titleEl = document.getElementById('aside-title');
    var backBtn = document.getElementById('btn-back');
    var content = document.getElementById('aside-content');

    if (selectedId && r.nodeDetails[selectedId]) {
      var d = r.nodeDetails[selectedId];
      titleEl.textContent = d.label;
      backBtn.style.display = 'inline-block';
      var out = '<div class="meta-line">' + esc(d.categoryLabel) + (d.productName ? ' · ' + esc(d.productName) : '') + (d.confidenceLabel ? ' · <b>' + esc(d.confidenceLabel) + '</b>' : '') + '</div>';
      if (d.confidenceNote) out += '<div class="meta-line" style="color:#475569;font-style:italic">' + esc(d.confidenceNote) + '</div>';
      out += '<div class="grid2" style="margin-top:8px">' +
        '<div class="box"><div class="kpi-lbl">Volume</div><div class="kpi-val mono">' + esc(num(d.visitors)) + '</div></div>' +
        '<div class="box"><div class="kpi-lbl">Conversao</div><div class="kpi-val mono" style="color:#1D4ED8">' + esc(d.conversionRate.toFixed(1)) + '%</div></div>' +
        '<div class="box"><div class="kpi-lbl">Receita</div><div class="kpi-val mono pos">' + esc(fmt(d.revenue)) + '</div></div>' +
        '<div class="box"><div class="kpi-lbl">Custo</div><div class="kpi-val mono">' + esc(fmt(d.cost)) + '</div></div></div>';
      if (d.pageUrl) out += '<div class="sec"><div class="sec-title">Pagina</div><div style="color:#2563EB;word-break:break-all">' + esc(d.pageUrl) + '</div></div>';
      if (d.creatives.length) {
        out += '<div class="sec"><div class="sec-title">Criativos (' + d.creatives.length + ')</div>' + d.creatives.map(function(c){
          return '<div class="box" style="margin-bottom:6px"><b>' + esc(c.name) + '</b><div style="color:#64748B;margin-top:2px">' + esc(c.hook) + '</div></div>';
        }).join('') + '</div>';
      }
      if (d.scripts.length) {
        out += '<div class="sec"><div class="sec-title">Scripts (' + d.scripts.length + ')</div>' + d.scripts.map(function(s){
          return '<div class="box" style="margin-bottom:6px"><b>' + esc(s.title) + '</b><div style="color:#475569;margin-top:2px;white-space:pre-wrap">' + esc(s.content) + '</div></div>';
        }).join('') + '</div>';
      }
      if (d.brainNotes.length) {
        out += '<div class="sec"><div class="sec-title">Cerebro Conectado (' + d.brainNotes.length + ')</div>' + d.brainNotes.map(function(n){
          return '<div class="box" style="margin-bottom:6px"><div style="font-size:10px;color:#64748B">' + esc(n.kindLabel + ' · ' + n.statusLabel) + '</div><b>' + esc(n.title) + '</b><div style="color:#475569;margin-top:2px">' + esc(n.summary) + '</div></div>';
        }).join('') + '</div>';
      }
      if (d.tasks.length) {
        out += '<div class="sec"><div class="sec-title">Tarefas (' + d.tasks.length + ')</div>' + d.tasks.map(function(t){
          return '<div class="row-between" style="padding:5px 0;border-bottom:1px solid #F1F5F9"><span>' + esc(t.title) + '</span><span style="color:#64748B;font-size:10px">' + esc(t.statusLabel) + '</span></div>';
        }).join('') + '</div>';
      }
      content.innerHTML = out;
      return;
    }

    titleEl.textContent = 'Blueprint Executivo (8 Blocos)';
    backBtn.style.display = 'none';
    var hCls = r.verdict.health === 'healthy' ? 'pos' : (r.verdict.health === 'attention' ? 'warn' : 'crit');
    var html = '';

    // 0. Capa Executiva (quando preenchida ou com classificacoes de confianca)
    var eb = r.executiveBrief;
    var cf = r.confidenceCounts;
    var hasEb = eb && (eb.headline || (eb.findings && eb.findings.length) || (eb.risks && eb.risks.length) || (eb.priorities && eb.priorities.length) || (eb.missingInputs && eb.missingInputs.length));
    var hasCf = cf && (cf.fact + cf.estimate + cf.hypothesis + cf.pending > 0);
    if (hasEb || hasCf || r.hasRealData === false) {
      html += '<div class="sec"><div class="sec-title">Resumo Executivo</div><div class="box">';
      if (eb && eb.headline) html += '<div style="font-weight:700;color:#0F172A;margin-bottom:6px">' + esc(eb.headline) + '</div>';
      if (r.hasRealData === false) html += '<div class="meta-line" style="color:#64748B;margin-bottom:6px">Modo diagnostico — aguardando dados internos.</div>';
      if (cf) {
        html += '<div class="grid2 mono" style="font-size:11px;margin:6px 0">' +
          '<div><span style="color:#047857;font-weight:700">' + cf.fact + '</span> Fatos</div>' +
          '<div><span style="color:#1D4ED8;font-weight:700">' + cf.estimate + '</span> Estimativas</div>' +
          '<div><span style="color:#B45309;font-weight:700">' + cf.hypothesis + '</span> Hipoteses</div>' +
          '<div><span style="color:#475569;font-weight:700">' + cf.pending + '</span> Pendentes</div></div>';
      }
      if (eb && eb.findings && eb.findings.length) {
        html += '<div style="margin-top:8px"><b style="font-size:11px">Comprovado:</b>' + eb.findings.map(function(x){ return '<div style="font-size:11px;color:#334155;margin-top:2px">- ' + esc(x) + '</div>'; }).join('') + '</div>';
      }
      if (eb && eb.risks && eb.risks.length) {
        html += '<div style="margin-top:8px"><b style="font-size:11px">Riscos / gargalos:</b>' + eb.risks.map(function(x){ return '<div style="font-size:11px;color:#334155;margin-top:2px">- ' + esc(x) + '</div>'; }).join('') + '</div>';
      }
      if (eb && eb.priorities && eb.priorities.length) {
        html += '<div style="margin-top:8px"><b style="font-size:11px">Proximos passos:</b>' + eb.priorities.map(function(p){ return '<div style="font-size:11px;color:#334155;margin-top:2px">- ' + (p.done ? '[OK] ' : '') + esc(p.title) + (p.owner ? ' (' + esc(p.owner) + ')' : '') + '</div>'; }).join('') + '</div>';
      }
      if (eb && eb.missingInputs && eb.missingInputs.length) {
        html += '<div style="margin-top:8px"><b style="font-size:11px">Falta confirmar:</b>' + eb.missingInputs.map(function(x){ return '<div style="font-size:11px;color:#64748B;margin-top:2px">- ' + esc(x) + '</div>'; }).join('') + '</div>';
      }
      html += '</div></div>';
    }

    // 1. Contexto & Confiabilidade
    html += '<div class="sec"><div class="sec-title">1. Contexto &amp; Confiabilidade</div><div class="box">' +
      '<div class="meta-line"><b>' + esc(r.objectiveLabel) + '</b> · ' + esc(r.categoryLabel) + '</div>' +
      '<div class="meta-line">' + esc(r.context.versionLabel) + ' · ' + esc(r.context.modeLabel) + ' · Atualizado ' + esc(r.context.updatedAtLabel) + '</div>' +
      '<div class="meta-line mono">' + esc(r.context.dedupedEvents) + ' eventos unicos · ' + (r.context.attributionCoveragePct !== null ? esc(r.context.attributionCoveragePct) + '% atribuidos' : 'Sem eventos auditados') + ' · Zero PII</div>' +
      '</div></div>';

    // 2. Veredito Executivo
    html += '<div class="sec"><div class="sec-title">2. Veredito Executivo</div><div class="box">' +
      '<div class="' + hCls + '" style="font-weight:700;margin-bottom:6px">' + esc(r.verdict.healthLabel + ' — ' + r.verdict.healthReason) + '</div>' +
      r.verdict.narrativeLines.map(function(l){ return '<div style="margin-bottom:4px;color:#334155">' + esc(l) + '</div>'; }).join('') +
      '</div></div>';

    // 3. Placar Principal
    html += '<div class="sec"><div class="sec-title">3. Placar Principal</div><div class="grid2">' +
      r.scorecard.map(function(k){
        var tone = k.tone === 'positive' ? ' pos' : (k.tone === 'warning' ? ' warn' : (k.tone === 'danger' ? ' crit' : ''));
        return '<div class="box"><div class="kpi-lbl">' + esc(k.label) + '</div><div class="kpi-val mono' + tone + '">' + esc(k.value) + '</div><div class="kpi-sub mono">' + esc(k.helper) + '</div></div>';
      }).join('') + '</div></div>';

    // 4. Fluxo em Cascata & Camadas
    html += '<div class="sec"><div class="sec-title">4. Fluxo &amp; Camadas de Resultado</div>' +
      r.layers.map(function(l){
        var val = r.objectiveType === 'revenue' ? fmt(l.revenue) : num(l.volume) + ' un.';
        var bCls = l.key === 'recovery' ? ' amber' : (l.key === 'expansion' ? ' green' : '');
        return '<div style="margin-bottom:8px"><div class="row-between"><b>' + esc(l.label) + '</b><span class="mono"><b>' + esc(val) + '</b> · ' + esc(l.sharePct.toFixed(1)) + '%</span></div>' +
          '<div class="bar-bg"><div class="bar-fill' + bCls + '" style="width:' + Math.max(3, Math.min(100, l.sharePct)) + '%"></div></div>' +
          '<div style="font-size:10px;color:#64748B;margin-top:2px">' + esc(l.description) + '</div></div>';
      }).join('') +
      (r.waterfall.length ? '<table style="margin-top:10px"><thead><tr><th>Etapa</th><th class="r">Vol.</th><th class="r">Passo</th><th class="r">Acum.</th></tr></thead><tbody>' +
        r.waterfall.slice(0,8).map(function(w){
          return '<tr><td>' + esc(w.label) + '</td><td class="r mono">' + esc(num(w.visitors)) + '</td><td class="r mono">' + esc(w.stepRate.toFixed(1)) + '%</td><td class="r mono">' + esc(w.cumulativeRate.toFixed(1)) + '%</td></tr>';
        }).join('') + '</tbody></table>' : '') + '</div>';

    // 5. Origens
    html += '<div class="sec"><div class="sec-title">5. Desempenho por Origem</div>' +
      (r.channels.length ? '<table><thead><tr><th>Origem</th><th class="r">Entr.</th><th class="r">Receita</th><th class="r">ROAS</th></tr></thead><tbody>' +
        r.channels.map(function(c){
          return '<tr><td>' + esc(c.label) + '</td><td class="r mono">' + esc(num(c.visitors)) + '</td><td class="r mono">' + esc(fmt(c.attributedRevenue)) + '</td><td class="r mono"><b>' + esc(c.roas.toFixed(2)) + 'x</b></td></tr>';
        }).join('') + '</tbody></table>' : '<div style="color:#64748B">Sem origens registradas.</div>') + '</div>';

    // 6. Top 3 Alavancas & Alertas
    html += '<div class="sec"><div class="sec-title">6. Top 3 Alavancas &amp; Alertas</div>' +
      (r.levers.length ? r.levers.map(function(lv, i){
        return '<div class="box" style="margin-bottom:6px"><div class="row-between"><b>' + (i+1) + '. ' + esc(lv.fromLabel + ' → ' + lv.toLabel) + '</b><span class="mono pos"><b>+' + esc(fmt(lv.estimatedRevenueLift)) + '</b></span></div>' +
          '<div class="mono" style="font-size:10px;color:#64748B;margin-top:2px">' + esc(lv.currentRate.toFixed(1) + '% → ' + lv.targetRate.toFixed(1) + '% · ' + num(lv.sourceVolume) + ' leads') + '</div></div>';
      }).join('') : '<div style="color:#64748B">Sem gargalo com ganho adicional estimado.</div>') +
      r.alerts.map(function(a){
        var ac = a.severity === 'critical' ? 'crit' : (a.severity === 'warning' ? 'warn' : '');
        return '<div style="margin-top:6px;font-size:11px"><b class="' + ac + '">' + esc(a.title) + ':</b> <span style="color:#475569">' + esc(a.detail) + '</span></div>';
      }).join('') + '</div>';

    // 7. Economia da Estrutura & Capacidade
    html += '<div class="sec"><div class="sec-title">7. Economia &amp; Capacidade</div>' +
      (r.unitEconomics.tiers.length ? r.unitEconomics.tiers.map(function(t){
        return '<div style="margin-bottom:8px"><div class="row-between"><b>' + esc(roleLabels[t.role] || t.role) + '</b><span class="mono"><b>' + esc(fmt(t.revenue)) + '</b> · liq. ' + esc(fmt(t.netRevenue)) + '</span></div>' +
          '<div class="bar-bg"><div class="bar-fill" style="width:' + Math.max(4, Math.min(100, t.sharePct)) + '%"></div></div></div>';
      }).join('') : '<div style="color:#64748B;margin-bottom:6px">Sem receita por nivel registrada.</div>') +
      '<div class="box mono" style="font-size:11px">' + esc(num(r.capacity.dailyTraffic)) + ' entradas/dia · ' + esc(num(r.capacity.dailyLeads)) + ' leads/dia · ' + esc(r.capacity.hotLeadsCount) + ' quentes · Cap. sugerida: ' + esc(r.capacity.suggestedHandlers) + ' atendente(s)</div></div>';

    // 8. Evidencias & Proximos Passos
    html += '<div class="sec"><div class="sec-title">8. Experimentos, Decisoes &amp; Acoes</div>';
    if (r.experiments.length) {
      html += r.experiments.slice(0,4).map(function(ex){
        var st = ex.hasStats ? ('Conf. ' + ex.confidencePct.toFixed(0) + '% · Amostra ' + ex.sampleProgressPct.toFixed(0) + '% · ' + (ex.winner === 'inconclusive' ? 'Inconclusivo' : 'Vencedor ' + ex.winner)) : ('Lift esperado +' + ex.relativeLiftPct.toFixed(1) + '%');
        return '<div class="box" style="margin-bottom:6px"><b>' + esc(ex.name) + '</b><div class="mono" style="font-size:10px;color:#64748B">' + esc(st) + '</div></div>';
      }).join('');
    }
    if (r.decisionsAndLearnings.length) {
      html += r.decisionsAndLearnings.map(function(d){
        return '<div style="padding:4px 0;border-bottom:1px solid #F1F5F9"><b>' + esc(d.title) + '</b> <span style="color:#64748B;font-size:10px">· ' + esc(d.kindLabel + ' · ' + d.statusLabel) + '</span></div>';
      }).join('');
    }
    if (r.openTasks.length) {
      html += r.openTasks.map(function(t){
        return '<div class="row-between" style="padding:4px 0;border-bottom:1px solid #F1F5F9"><span>' + esc(t.title) + '</span><span style="color:#64748B;font-size:10px">' + esc(t.statusLabel + ' · ' + t.dueDate) + '</span></div>';
      }).join('');
    }
    if (!r.experiments.length && !r.decisionsAndLearnings.length && !r.openTasks.length) {
      html += '<div style="color:#64748B">Sem experimentos, decisoes ou tarefas vinculadas.</div>';
    }
    html += '</div>';
    if (r.includeSubfunnels && r.subfunnels && r.subfunnels.length) {
      html += '<div class="sec"><div class="sec-title">9. Camadas Internas / Subfunis (' + r.subfunnels.length + ')</div>';
      html += r.subfunnels.map(function(sf){
        var pad = Math.min(28, (sf.depth - 1) * 10);
        return '<div class="box" style="margin-bottom:6px;margin-left:' + pad + 'px"><div class="row-between"><b>N' + sf.depth + ' · ' + esc(sf.name) + '</b><span class="mono" style="font-size:10px;color:#4F46E5">' + sf.nodesCount + ' nós</span></div><div class="mono" style="font-size:10px;color:#475569;margin-top:3px">' + esc(sf.ownerEntityLabel) + ' · Conv. ' + sf.conversionRate + '% · ' + fmt(sf.revenue) + ' · ROAS ' + sf.roas + 'x</div></div>';
      }).join('');
      html += '</div>';
    }
    content.innerHTML = html;
  }

  // Pan & Zoom
  var stage = document.getElementById('stage');
  var world = document.getElementById('world');
  var zoomPct = document.getElementById('zoom-pct');
  var scale = 0.7, panX = 40, panY = 40, drag = null;
  function applyTransform(){
    world.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + scale + ')';
    zoomPct.textContent = Math.round(scale * 100) + '%';
  }
  function fit(){
    var rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var b = r.diagram.bounds;
    scale = Math.max(0.22, Math.min(1.05, Math.min(rect.width / b.width, rect.height / b.height) * 0.92));
    panX = (rect.width - b.width * scale) / 2 - b.minX * scale;
    panY = (rect.height - b.height * scale) / 2 - b.minY * scale;
    applyTransform();
  }
  stage.addEventListener('wheel', function(e){
    e.preventDefault();
    var rect = stage.getBoundingClientRect();
    var mx = e.clientX - rect.left, my = e.clientY - rect.top;
    var next = Math.max(0.2, Math.min(1.6, scale * (e.deltaY < 0 ? 1.12 : 0.89)));
    var ratio = next / scale;
    scale = next;
    panX = mx - (mx - panX) * ratio;
    panY = my - (my - panY) * ratio;
    applyTransform();
  }, {passive:false});
  stage.addEventListener('mousedown', function(e){
    if (e.target.closest('.node-card')) return;
    drag = {x:e.clientX, y:e.clientY, px:panX, py:panY};
  });
  window.addEventListener('mousemove', function(e){
    if (!drag) return;
    panX = drag.px + (e.clientX - drag.x);
    panY = drag.py + (e.clientY - drag.y);
    applyTransform();
  });
  window.addEventListener('mouseup', function(){ drag = null; });
  document.getElementById('btn-in').addEventListener('click', function(){ scale = Math.min(1.6, scale * 1.15); applyTransform(); });
  document.getElementById('btn-out').addEventListener('click', function(){ scale = Math.max(0.2, scale * 0.85); applyTransform(); });
  document.getElementById('btn-reset').addEventListener('click', function(){ scale = 1; panX = 50; panY = 50; applyTransform(); });
  document.getElementById('btn-fit').addEventListener('click', fit);
  document.getElementById('btn-print').addEventListener('click', function(){ window.print(); });
  document.getElementById('btn-back').addEventListener('click', function(){ selectedId = null; renderNodes(); renderAside(); });
  window.addEventListener('resize', fit);

  renderNodes();
  renderAside();
  requestAnimationFrame(fit);
})();
</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `index-${slugify(report.funnelName)}.html`);
}
