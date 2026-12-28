import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export interface PdfMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PdfExportOptions {
  orientation?: 'portrait' | 'landscape';
  unit?: 'mm' | 'pt' | 'px';
  format?: 'a4' | 'letter';
  filename?: string;
  marginMm?: number;
  margins?: Partial<PdfMarginsMm>;
  scale?: number;
}

export interface PdfPageGeometry {
  format: 'a4' | 'letter';
  orientation: 'portrait' | 'landscape';
  pageWidthMm: number;
  pageHeightMm: number;
  margins: PdfMarginsMm;
  printableWidthMm: number;
  printableHeightMm: number;
}

function clampMarginMm(val: number | undefined, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(2, Math.min(35, Math.round(val * 10) / 10));
}

export function resolvePdfPageGeometry(options: PdfExportOptions = {}): PdfPageGeometry {
  const format: 'a4' | 'letter' = options.format === 'letter' ? 'letter' : 'a4';
  const orientation: 'portrait' | 'landscape' = options.orientation === 'landscape' ? 'landscape' : 'portrait';

  const baseW = format === 'letter' ? 215.9 : 210;
  const baseH = format === 'letter' ? 279.4 : 297;

  const pageWidthMm = orientation === 'landscape' ? baseH : baseW;
  const pageHeightMm = orientation === 'landscape' ? baseW : baseH;

  const uniformFallback = clampMarginMm(options.marginMm, 8);
  const margins: PdfMarginsMm = {
    top: clampMarginMm(options.margins?.top, uniformFallback),
    right: clampMarginMm(options.margins?.right, uniformFallback),
    bottom: clampMarginMm(options.margins?.bottom, uniformFallback),
    left: clampMarginMm(options.margins?.left, uniformFallback),
  };

  const printableWidthMm = Math.max(50, pageWidthMm - margins.left - margins.right);
  const printableHeightMm = Math.max(50, pageHeightMm - margins.top - margins.bottom);

  return {
    format,
    orientation,
    pageWidthMm,
    pageHeightMm,
    margins,
    printableWidthMm,
    printableHeightMm,
  };
}

const FIXED_PDF_LAYOUT_CSS = `
  [data-pdf-fixed-header="true"] {
    position: relative !important;
    width: 100% !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  [data-pdf-corner-left="true"] {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    z-index: 20 !important;
  }
  [data-pdf-corner-right="true"] {
    position: absolute !important;
    right: 0 !important;
    top: 0 !important;
    z-index: 20 !important;
  }
  [data-pdf-center-insignia="true"] {
    text-align: center !important;
    margin-left: auto !important;
    margin-right: auto !important;
  }
  [data-pdf-fixed-student="true"] {
    width: 100% !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  [data-pdf-student-grid] {
    flex: 1 1 0% !important;
    min-width: 0 !important;
    width: 100% !important;
  }
  [data-pdf-student-grid="2"] {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="3"] {
    display: grid !important;
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="4"] {
    display: grid !important;
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="5"] {
    display: grid !important;
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="6"] {
    display: grid !important;
    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid] > .col-span-2 {
    grid-column: span 2 / span 2 !important;
  }
  [data-pdf-student-grid] > .col-span-3 {
    grid-column: span 3 / span 3 !important;
  }
  [data-pdf-student-grid] > .col-span-4 {
    grid-column: span 4 / span 4 !important;
  }
  [data-pdf-student-grid] > .text-right {
    text-align: right !important;
  }
  [data-pdf-student-grid] > .text-center {
    text-align: center !important;
  }
  [data-pdf-student-grid] > .justify-self-end {
    justify-self: end !important;
  }
  [data-pdf-student-grid] > .whitespace-nowrap {
    white-space: nowrap !important;
  }
  [data-pdf-student-row="true"] {
    display: flex !important;
    flex-direction: row !important;
    align-items: center !important;
    width: 100% !important;
  }
  [data-pdf-fixed-signatures="true"],
  [data-pdf-fixed-qr="true"],
  tr {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  [data-passes-page="true"],
  [data-pdf-page="true"] {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
    break-after: page !important;
    page-break-after: always !important;
  }
  [data-passes-page="true"]:last-child,
  [data-pdf-page="true"]:last-child {
    break-after: auto !important;
    page-break-after: auto !important;
  }
  [data-doc-root="true"] .truncate,
  [data-passes-grid="true"] .truncate,
  [data-pdf-page="true"] .truncate,
  [data-passes-page="true"] .truncate,
  .documento-oficial-print .truncate {
    overflow: visible !important;
    text-overflow: clip !important;
    white-space: normal !important;
    word-break: break-word !important;
    overflow-wrap: anywhere !important;
  }
  [data-doc-root="true"] .overflow-hidden,
  [data-passes-grid="true"] .overflow-hidden,
  .documento-oficial-print .overflow-hidden {
    overflow: visible !important;
  }
  [data-doc-root="true"] .overflow-x-auto,
  .documento-oficial-print .overflow-x-auto {
    overflow-x: visible !important;
  }
  [data-doc-root="true"] table,
  .documento-oficial-print table {
    border-collapse: collapse !important;
    box-sizing: border-box !important;
  }
  [data-doc-root="true"] th,
  [data-doc-root="true"] td,
  .documento-oficial-print th,
  .documento-oficial-print td {
    overflow: visible !important;
    text-overflow: clip !important;
    vertical-align: middle !important;
    line-height: 1.35 !important;
    box-sizing: border-box !important;
  }
  [data-boletim-visto="true"] {
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    justify-content: center !important;
    text-align: center !important;
  }
  [data-boletim-visto="true"] p,
  [data-boletim-visto="true"] span,
  [data-boletim-visto="true"] div {
    text-align: center !important;
  }
  .boletins-grid-4 {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 8px !important;
    width: 100% !important;
  }
  .boletins-stack-2 {
    display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
    width: 100% !important;
  }
  [data-passes-grid="true"] .passes-sheet-grid,
  .passes-sheet-grid {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 8px !important;
    width: 100% !important;
  }
`;

const UNSUPPORTED_COLOR_RE = /(?:oklch|oklab|lab|lch|color-mix|color)\s*\(/i;
const COLOR_FN_START_RE = /(?:^|[^a-zA-Z0-9_-])(oklch|oklab|lab|lch|color-mix|color)\s*\(/gi;

let colorSamplerCtx: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, string>();

function getColorSamplerContext(): CanvasRenderingContext2D | null {
  if (colorSamplerCtx) return colorSamplerCtx;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    colorSamplerCtx = c.getContext('2d', { willReadFrequently: true });
    return colorSamplerCtx;
  } catch {
    return null;
  }
}

/**
 * Encontra e substitui funções de cor modernas (incluindo parênteses aninhados de qualquer profundidade,
 * ex: color-mix(in oklab, oklch(...) 50%, transparent)).
 */
function replaceModernColorFunctions(
  input: string,
  replacer: (expr: string) => string
): string {
  if (!input || !UNSUPPORTED_COLOR_RE.test(input)) return input;

  let out = '';
  let cursor = 0;
  COLOR_FN_START_RE.lastIndex = 0;

  while (cursor < input.length) {
    COLOR_FN_START_RE.lastIndex = cursor;
    const match = COLOR_FN_START_RE.exec(input);
    if (!match) {
      out += input.slice(cursor);
      break;
    }

    const fullMatch = match[0];
    const fnName = match[1];
    const fnOffsetInMatch = fullMatch.toLowerCase().indexOf(fnName.toLowerCase());
    const fnStart = match.index + fnOffsetInMatch;
    const openParenIdx = input.indexOf('(', fnStart);
    if (openParenIdx === -1) {
      out += input.slice(cursor);
      break;
    }

    let depth = 0;
    let endIdx = -1;
    let quote: string | null = null;
    for (let i = openParenIdx; i < input.length; i++) {
      const ch = input[i];
      if (quote) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }

    if (endIdx === -1) {
      out += input.slice(cursor);
      break;
    }

    out += input.slice(cursor, fnStart);
    const expr = input.slice(fnStart, endIdx);
    out += replacer(expr);
    cursor = endIdx;
  }

  return out;
}

/**
 * Converte qualquer expressão de cor moderna (oklch, lab, oklab, color-mix, color(, var) para rgba(...)
 * através de resolução CSS + rasterização em canvas 1x1 — compatível 100% com html2canvas v1.4.
 */
function normalizeColorForCanvas(colorStr: string): string {
  if (
    !colorStr ||
    colorStr === 'transparent' ||
    colorStr === 'inherit' ||
    colorStr === 'initial' ||
    colorStr === 'unset' ||
    colorStr === 'none' ||
    colorStr.toLowerCase() === 'currentcolor'
  ) {
    return colorStr;
  }
  const trimmed = colorStr.trim();
  const cached = colorCache.get(trimmed);
  if (cached) return cached;

  try {
    let resolved = trimmed;
    if (trimmed.includes('var(') || !trimmed.startsWith('rgb')) {
      const probe = document.createElement('div');
      probe.style.position = 'fixed';
      probe.style.left = '-9999px';
      probe.style.color = 'rgb(17, 24, 39)';
      probe.style.color = trimmed;
      document.body.appendChild(probe);
      resolved = window.getComputedStyle(probe).color || trimmed;
      document.body.removeChild(probe);
    }

    if (UNSUPPORTED_COLOR_RE.test(resolved) || resolved.includes('var(')) {
      const ctx = getColorSamplerContext();
      if (ctx) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = '#111827';
        try {
          ctx.fillStyle = resolved;
        } catch {}
        ctx.fillRect(0, 0, 1, 1);
        const data = ctx.getImageData(0, 0, 1, 1).data;
        const alpha = Number((data[3] / 255).toFixed(3));
        const rgba = `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`;
        colorCache.set(trimmed, rgba);
        return rgba;
      }
    }

    if (UNSUPPORTED_COLOR_RE.test(resolved)) {
      const fallback = 'rgba(17, 24, 39, 1)';
      colorCache.set(trimmed, fallback);
      return fallback;
    }

    colorCache.set(trimmed, resolved);
    return resolved;
  } catch {
    return UNSUPPORTED_COLOR_RE.test(trimmed) ? 'rgba(17, 24, 39, 1)' : trimmed;
  }
}

/**
 * Substitui expressões oklch/lab/oklab/color-mix/color() dentro de blocos CSS ou propriedades compostas
 */
function sanitizeCssForCanvas(cssText: string): string {
  if (!cssText || !UNSUPPORTED_COLOR_RE.test(cssText)) {
    return cssText;
  }
  return replaceModernColorFunctions(cssText, (expr) => {
    const converted = normalizeColorForCanvas(expr);
    if (UNSUPPORTED_COLOR_RE.test(converted)) {
      return 'rgba(17, 24, 39, 1)';
    }
    return converted;
  });
}

interface ClonedLayoutMetrics {
  domWidth: number;
  unbreakableIntervals: Array<{ top: number; bottom: number }>;
}

function sanitizeClonedDocumentForCanvas(
  clonedDoc: Document,
  options: {
    captureWidthPx: number;
    isLandscape: boolean;
    passesMode?: boolean;
  }
): ClonedLayoutMetrics {
  const { captureWidthPx, isLandscape, passesMode = false } = options;

  // 1. Extrair e sanitizar todas as regras CSSOM reais (eliminando oklch/oklab/color-mix do Tailwind v4)
  let compiledCss = '';
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const rules = sheet.cssRules || sheet.rules;
      if (rules) {
        for (let i = 0; i < rules.length; i++) {
          compiledCss += sanitizeCssForCanvas(rules[i].cssText) + '\n';
        }
      }
    } catch {}
  });

  // Remover links externos crus e sanitizar todos os <style> presentes no clone
  clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    if (node.tagName === 'STYLE') {
      node.textContent = sanitizeCssForCanvas(node.textContent || '');
    } else {
      node.remove();
    }
  });

  if (compiledCss.trim().length > 0) {
    const fullStyle = clonedDoc.createElement('style');
    fullStyle.setAttribute('data-sge-compiled-styles', 'true');
    fullStyle.textContent = compiledCss;
    clonedDoc.head.appendChild(fullStyle);
  }

  // 2. Estilos normativos de impressão exata
  const overrideStyle = clonedDoc.createElement('style');
  overrideStyle.innerHTML = `
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
      box-sizing: border-box !important;
    }
    body {
      background-color: #ffffff !important;
      color: #000000 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .no-print, button, input[type="button"], input[type="submit"], nav {
      display: none !important;
    }
    .print\\:block, .print-only {
      display: block !important;
    }
    .print\\:flex {
      display: flex !important;
    }
    .documento-oficial-print {
      background-color: #ffffff !important;
      color: #000000 !important;
      display: block !important;
      visibility: visible !important;
    }
    ${FIXED_PDF_LAYOUT_CSS}
  `;
  clonedDoc.head.appendChild(overrideStyle);

  // 3. Normalizar viewport e alvo no clone (inclusive passes e elementos offscreen)
  clonedDoc.documentElement.style.width = `${captureWidthPx}px`;
  clonedDoc.documentElement.style.minWidth = `${captureWidthPx}px`;
  clonedDoc.body.style.width = `${captureWidthPx}px`;
  clonedDoc.body.style.minWidth = `${captureWidthPx}px`;
  clonedDoc.body.style.margin = '0';
  clonedDoc.body.style.padding = '0';
  clonedDoc.body.style.overflow = 'visible';
  clonedDoc.body.style.backgroundColor = '#ffffff';

  const targetEl = clonedDoc.querySelector('[data-sge-pdf-target="true"]') as HTMLElement | null;
  if (targetEl) {
    let ancestor: HTMLElement | null = targetEl;
    while (ancestor && ancestor !== clonedDoc.body && ancestor !== clonedDoc.documentElement) {
      ancestor.classList.remove('no-print');
      if (ancestor.style.display === 'none') {
        ancestor.style.display = 'block';
      }
      ancestor.style.visibility = 'visible';
      ancestor.style.overflow = 'visible';
      ancestor = ancestor.parentElement;
    }
    if (
      targetEl.style.position === 'fixed' ||
      targetEl.style.position === 'absolute' ||
      (targetEl.style.left && targetEl.style.left.startsWith('-'))
    ) {
      targetEl.style.position = 'static';
      targetEl.style.left = 'auto';
      targetEl.style.top = 'auto';
    }
    targetEl.style.width = `${captureWidthPx}px`;
    targetEl.style.minWidth = `${captureWidthPx}px`;
    targetEl.style.maxWidth = `${captureWidthPx}px`;
    (targetEl.style as any).zoom = '1';
    targetEl.style.transform = 'none';
    targetEl.style.margin = '0 auto';
    targetEl.style.boxSizing = 'border-box';
    targetEl.style.overflow = 'visible';
    targetEl.style.backgroundColor = '#ffffff';
  }

  clonedDoc.querySelectorAll('[style*="zoom"]').forEach((node) => {
    (node as HTMLElement).style.zoom = '1';
  });

  clonedDoc.querySelectorAll('[data-passes-grid="true"] .grid, .passes-grid-container, .passes-sheet-grid').forEach((pg) => {
    const el = pg as HTMLElement;
    el.style.display = 'grid';
    el.style.gridTemplateColumns = isLandscape ? 'repeat(4, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))';
    el.style.gap = '8px';
    el.style.width = '100%';
  });

  clonedDoc.querySelectorAll('.boletins-grid-4').forEach((bg) => {
    const el = bg as HTMLElement;
    el.style.display = 'grid';
    el.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    el.style.gap = '8px';
    el.style.width = '100%';
  });

  clonedDoc.querySelectorAll('.overflow-x-auto, [class*="overflow-x"], .overflow-y-auto, .overflow-hidden, .max-h-\\[75vh\\]').forEach((w) => {
    const el = w as HTMLElement;
    if (passesMode && el.tagName === 'IMG') return;
    el.style.overflow = 'visible';
    el.style.maxHeight = 'none';
    if (!el.closest('[data-passes-grid="true"]')) {
      el.style.width = el.classList.contains('overflow-x-auto') ? '100%' : el.style.width;
      el.style.maxWidth = el.classList.contains('overflow-x-auto') ? 'none' : el.style.maxWidth;
    }
  });

  // Garantir que blocos de assinatura oficial nunca sejam cortados e preservem nitidez no PDF
  clonedDoc.querySelectorAll('[data-official-signature="true"]').forEach((sigNode) => {
    const el = sigNode as HTMLElement;
    el.style.overflow = 'visible';
    if (el.parentElement) {
      el.parentElement.style.overflow = 'visible';
    }
  });
  clonedDoc.querySelectorAll('[data-official-signature-img="true"]').forEach((imgNode) => {
    const img = imgNode as HTMLImageElement;
    img.style.maxWidth = 'none';
    img.style.imageRendering = 'auto';
  });

  clonedDoc.querySelectorAll('.truncate').forEach((trNode) => {
    const el = trNode as HTMLElement;
    el.style.overflow = 'visible';
    el.style.textOverflow = 'clip';
    el.style.whiteSpace = 'normal';
    el.style.wordBreak = 'break-word';
  });

  // Se alguma tabela larga ultrapassar captureWidthPx, expandir largura do clone para não cortar colunas
  let effectiveDomWidth = captureWidthPx;
  const unbreakableIntervals: Array<{ top: number; bottom: number }> = [];
  if (targetEl) {
    if (!passesMode) {
      const measuredScrollW = targetEl.scrollWidth || 0;
      if (measuredScrollW > captureWidthPx + 4) {
        effectiveDomWidth = Math.min(measuredScrollW + 16, 2400);
        clonedDoc.documentElement.style.width = `${effectiveDomWidth}px`;
        clonedDoc.documentElement.style.minWidth = `${effectiveDomWidth}px`;
        clonedDoc.body.style.width = `${effectiveDomWidth}px`;
        clonedDoc.body.style.minWidth = `${effectiveDomWidth}px`;
        targetEl.style.width = `${effectiveDomWidth}px`;
        targetEl.style.minWidth = `${effectiveDomWidth}px`;
        targetEl.style.maxWidth = `${effectiveDomWidth}px`;
      }
    }
    const targetRect = targetEl.getBoundingClientRect();
    if (targetRect.width > 0) {
      effectiveDomWidth = targetRect.width;
    }
    const nodes = targetEl.querySelectorAll(
      'tr, thead, [data-pdf-fixed-signatures="true"], [data-pdf-fixed-student="true"], [data-pdf-fixed-qr="true"], article'
    );
    nodes.forEach((node) => {
      const r = (node as HTMLElement).getBoundingClientRect();
      const top = r.top - targetRect.top;
      const bottom = r.bottom - targetRect.top;
      if (bottom > top && bottom - top < 540) {
        unbreakableIntervals.push({ top, bottom });
      }
    });
  }

  // Garantir dimensões explícitas em SVGs e limpar atributos vetoriais modernos
  clonedDoc.querySelectorAll('svg').forEach((svg) => {
    const rect = svg.getBoundingClientRect();
    if (!svg.getAttribute('width') && rect.width > 0) {
      svg.setAttribute('width', String(Math.round(rect.width)));
    }
    if (!svg.getAttribute('height') && rect.height > 0) {
      svg.setAttribute('height', String(Math.round(rect.height)));
    }
  });

  // 4. Sanitizar TODAS as cores computadas (HTML e SVG, incluindo textDecorationColor,
  // webkitTextStrokeColor, boxShadow, textShadow, backgroundImage, fill, stroke, etc.)
  const view = clonedDoc.defaultView || window;
  const singleColorProps: Array<[string, string]> = [
    ['color', 'color'],
    ['backgroundColor', 'background-color'],
    ['borderTopColor', 'border-top-color'],
    ['borderRightColor', 'border-right-color'],
    ['borderBottomColor', 'border-bottom-color'],
    ['borderLeftColor', 'border-left-color'],
    ['outlineColor', 'outline-color'],
    ['textDecorationColor', 'text-decoration-color'],
    ['webkitTextStrokeColor', '-webkit-text-stroke-color'],
    ['caretColor', 'caret-color'],
    ['accentColor', 'accent-color'],
    ['columnRuleColor', 'column-rule-color'],
    ['fill', 'fill'],
    ['stroke', 'stroke'],
    ['stopColor', 'stop-color'],
    ['floodColor', 'flood-color'],
    ['lightingColor', 'lighting-color']
  ];
  const multiColorProps: Array<[string, string, string]> = [
    ['backgroundImage', 'background-image', 'none'],
    ['boxShadow', 'box-shadow', 'none'],
    ['textShadow', 'text-shadow', 'none'],
    ['borderColor', 'border-color', 'rgba(17, 24, 39, 1)'],
    ['listStyleImage', 'list-style-image', 'none'],
    ['filter', 'filter', 'none'],
    ['backdropFilter', 'backdrop-filter', 'none']
  ];
  const svgAttrs = ['fill', 'stroke', 'stop-color', 'color', 'style'];

  clonedDoc.querySelectorAll('*').forEach((node) => {
    const el = node as HTMLElement | SVGElement;
    for (const attr of svgAttrs) {
      const attrVal = el.getAttribute?.(attr);
      if (attrVal && UNSUPPORTED_COLOR_RE.test(attrVal)) {
        el.setAttribute(attr, sanitizeCssForCanvas(attrVal));
      }
    }
    if (!el.style) return;
    try {
      const comp = view.getComputedStyle(el);
      if (!comp) return;
      for (const [camel, kebab] of singleColorProps) {
        const raw = (comp as any)[camel] || comp.getPropertyValue(kebab);
        if (raw && UNSUPPORTED_COLOR_RE.test(raw)) {
          const safe = normalizeColorForCanvas(raw);
          el.style.setProperty(kebab, UNSUPPORTED_COLOR_RE.test(safe) ? 'rgba(17, 24, 39, 1)' : safe, 'important');
        }
      }
      for (const [camel, kebab, fallback] of multiColorProps) {
        const raw = (comp as any)[camel] || comp.getPropertyValue(kebab);
        if (raw && UNSUPPORTED_COLOR_RE.test(raw)) {
          const sanitized = sanitizeCssForCanvas(raw);
          el.style.setProperty(kebab, UNSUPPORTED_COLOR_RE.test(sanitized) ? fallback : sanitized, 'important');
        }
      }
    } catch {}
  });

  return { domWidth: effectiveDomWidth, unbreakableIntervals };
}

/**
 * Aguarda carregamento de fontes e imagens presentes no elemento HTML alvo
 */
async function aguardarRecursosProntos(elemento: HTMLElement): Promise<void> {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((r) => setTimeout(r, 1200))
      ]);
    }
  } catch {}

  const imagens = Array.from(elemento.querySelectorAll('img'));
  const promises = imagens.map((img) => {
    if (img.complete && img.naturalHeight !== 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      setTimeout(resolve, 2500);
    });
  });
  await Promise.all(promises);
}

/**
 * Encontra a melhor linha horizontal (em Y) próxima de `idealY` que respeite limites de linhas <tr>
 * e blocos inquebráveis (assinaturas/QR/cabeçalhos), evitando cortar disciplinas ou notas ao meio.
 */
function encontrarMelhorQuebraPaginaY(
  canvas: HTMLCanvasElement,
  idealY: number,
  minY: number,
  maxPageHeightPx: number,
  unbreakableIntervalsPx: Array<{ top: number; bottom: number }> = []
): number {
  // 1. Verificar se idealY atravessa alguma linha <tr> ou bloco inquebrável medido no DOM
  const maxAllowedHeight = Math.max(120, Math.floor(maxPageHeightPx * 0.88));
  let spanningTop: number | null = null;
  for (const iv of unbreakableIntervalsPx) {
    const height = iv.bottom - iv.top;
    if (height <= 0 || height > maxAllowedHeight) continue;
    if (iv.top < idealY && iv.bottom > idealY) {
      if (spanningTop === null || iv.top < spanningTop) {
        spanningTop = iv.top;
      }
    }
  }
  if (spanningTop !== null) {
    const safeSnap = Math.floor(spanningTop) - 2;
    if (safeSnap - minY >= 100) {
      return safeSnap;
    }
  }

  // 2. Fallback por análise de pixels tolerando até ~4% de linhas verticais de borda de tabela
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return idealY;

  const width = canvas.width;
  const maxScanDown = Math.min(canvas.height - 2, idealY + 18);
  const maxScanUp = Math.max(minY + 60, idealY - 140);
  const stepX = Math.max(2, Math.floor(width / 200));

  let melhorY = idealY;
  let melhorPontuacao = -1;

  for (let y = maxScanDown; y >= maxScanUp; y--) {
    try {
      const rowData = ctx.getImageData(0, y, width, 1).data;
      let pixelsBrancosOuUniformes = 0;
      let totalAmostras = 0;

      for (let x = 0; x < width; x += stepX) {
        const idx = x * 4;
        const r = rowData[idx];
        const g = rowData[idx + 1];
        const b = rowData[idx + 2];
        if (r >= 240 && g >= 240 && b >= 240) {
          pixelsBrancosOuUniformes++;
        }
        totalAmostras++;
      }

      const ratio = totalAmostras > 0 ? pixelsBrancosOuUniformes / totalAmostras : 0;
      if (ratio >= 0.96) {
        return y; // Linha limpa ou entre células de tabela com bordas verticais finas
      }
      if (ratio > melhorPontuacao) {
        melhorPontuacao = ratio;
        melhorY = y;
      }
    } catch {
      return idealY;
    }
  }

  return melhorPontuacao >= 0.85 ? melhorY : idealY;
}

/**
 * Motor Oficial SGE-NG de Exportação PDF (.pdf) com Suporte A4 / Carta, Margens Configuráveis,
 * Posicionamento Fixo da Insígnia & Dados do Aluno, Tabelas, Cores, Assinaturas e Códigos QR.
 */
export async function downloadElementAsPdf(
  elementOrId: HTMLElement | string,
  filename: string,
  options: PdfExportOptions = {}
): Promise<boolean> {
  let element: HTMLElement | null = null;

  if (typeof elementOrId === 'string') {
    element = document.getElementById(elementOrId);
  } else {
    element = elementOrId;
  }

  if (!element) {
    console.error('downloadElementAsPdf: Elemento não encontrado no DOM', elementOrId);
    return false;
  }

  const cleanFilename = filename.replace(/\.pdf$/i, '').trim() || 'Documento_Oficial_MED';
  const scale = options.scale || 2.3;
  const geom = resolvePdfPageGeometry(options);
  const { format, orientation, margins, printableWidthMm, printableHeightMm } = geom;

  await aguardarRecursosProntos(element);

  const originalBackground = element.style.backgroundColor;
  const hadMarker = element.hasAttribute('data-sge-pdf-target');
  const originalWidthPx = element.getBoundingClientRect().width;
  const originalScrollWidth = element.scrollWidth;
  const isThermalReceipt =
    element.id === 'recibo-imprimir-modal' ||
    (originalWidthPx > 0 && originalWidthPx <= 430 && !element.querySelector('table'));

  element.style.backgroundColor = '#ffffff';
  element.setAttribute('data-sge-pdf-target', 'true');

  try {
    const isLandscape = orientation === 'landscape';
    // Largura base proporcional em 96 DPI conforme formato (A4 vs Carta) e orientação
    const baseTargetWidthPx =
      format === 'letter'
        ? (isLandscape ? 1056 : 816)
        : (isLandscape ? 1122 : 794);
    const captureWidthPx = isThermalReceipt
      ? Math.max(320, Math.round(originalWidthPx || 360))
      : Math.max(baseTargetWidthPx, Math.round(originalScrollWidth || baseTargetWidthPx));

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format,
      compress: true
    });

    const passesPages = Array.from(element.querySelectorAll('[data-passes-page="true"]')) as HTMLElement[];
    const paginatedPages =
      passesPages.length > 0
        ? passesPages
        : (Array.from(element.querySelectorAll('[data-pdf-page="true"]')) as HTMLElement[]);
    const isPassesPaginated = passesPages.length > 0;

    if (paginatedPages.length > 0) {
      for (let idx = 0; idx < paginatedPages.length; idx++) {
        const pageNode = paginatedPages[idx];
        if (idx > 0) {
          pdf.addPage(format, orientation);
        }
        const hadPageMarker = pageNode.hasAttribute('data-sge-pdf-target');
        pageNode.setAttribute('data-sge-pdf-target', 'true');
        const pageCaptureWidth = isPassesPaginated
          ? baseTargetWidthPx
          : Math.max(baseTargetWidthPx, Math.round(pageNode.scrollWidth || baseTargetWidthPx));
        try {
          const pageCanvas = await html2canvas(pageNode, {
            scale,
            useCORS: true,
            allowTaint: false,
            backgroundColor: '#ffffff',
            logging: false,
            imageTimeout: 15000,
            windowWidth: Math.max(pageCaptureWidth + 80, isLandscape ? 1280 : 1024),
            onclone: (clonedDoc) => {
              try {
                sanitizeClonedDocumentForCanvas(clonedDoc, {
                  captureWidthPx: pageCaptureWidth,
                  isLandscape,
                  passesMode: isPassesPaginated
                });
              } catch (cloneErr) {
                console.warn('[PDF Generator] Aviso no ajuste do clone:', cloneErr);
              }
            }
          });

          const ratioW = printableWidthMm / pageCanvas.width;
          const naturalH = pageCanvas.height * ratioW;
          const fitScale = naturalH > printableHeightMm ? printableHeightMm / naturalH : 1;
          const finalW = printableWidthMm * fitScale;
          const finalH = naturalH * fitScale;
          const offsetX = margins.left + Math.max(0, (printableWidthMm - finalW) / 2);

          pdf.addImage(
            pageCanvas.toDataURL('image/png'),
            'PNG',
            offsetX,
            margins.top,
            finalW,
            finalH,
            undefined,
            'FAST'
          );
        } finally {
          if (!hadPageMarker) {
            pageNode.removeAttribute('data-sge-pdf-target');
          }
        }
      }
      pdf.save(`${cleanFilename}.pdf`);
      return true;
    }

    let clonedMetrics: ClonedLayoutMetrics = {
      domWidth: captureWidthPx,
      unbreakableIntervals: []
    };

    const canvas = await html2canvas(element, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      imageTimeout: 15000,
      windowWidth: Math.max(captureWidthPx + 80, isLandscape ? 1280 : 1024),
      onclone: (clonedDoc) => {
        try {
          clonedMetrics = sanitizeClonedDocumentForCanvas(clonedDoc, {
            captureWidthPx,
            isLandscape,
            passesMode: false
          });
        } catch (cloneErr) {
          console.warn('[PDF Generator] Aviso no ajuste do clone:', cloneErr);
        }
      }
    });

    const canvasTotalHeight = canvas.height;
    const canvasTotalWidth = canvas.width;
    const domToCanvasScale = canvasTotalWidth / Math.max(1, clonedMetrics.domWidth);
    const unbreakableIntervalsPx = clonedMetrics.unbreakableIntervals.map((iv) => ({
      top: iv.top * domToCanvasScale,
      bottom: iv.bottom * domToCanvasScale
    }));

    // Recibo térmico estreito: manter proporção elegante centralizada sem esticar
    if (isThermalReceipt) {
      const targetReceiptMm = Math.min(printableWidthMm, 105);
      const receiptHeightMm = (canvasTotalHeight * targetReceiptMm) / canvasTotalWidth;
      const offsetX = margins.left + Math.max(0, (printableWidthMm - targetReceiptMm) / 2);
      const offsetY = margins.top + 2;
      const imgData = canvas.toDataURL('image/png');
      pdf.addImage(
        imgData,
        'PNG',
        offsetX,
        offsetY,
        targetReceiptMm,
        Math.min(receiptHeightMm, Math.max(20, printableHeightMm - 4)),
        undefined,
        'FAST'
      );
      pdf.save(`${cleanFilename}.pdf`);
      return true;
    }

    const imgWidthMm = printableWidthMm;
    const totalHeightMm = (canvasTotalHeight * imgWidthMm) / canvasTotalWidth;

    if (totalHeightMm <= printableHeightMm + 2) {
      const imgData = canvas.toDataURL('image/png');
      pdf.addImage(
        imgData,
        'PNG',
        margins.left,
        margins.top,
        imgWidthMm,
        Math.min(totalHeightMm, printableHeightMm),
        undefined,
        'FAST'
      );
    } else {
      const maxPageHeightPx = Math.floor((canvasTotalWidth * printableHeightMm) / imgWidthMm);
      let yOffset = 0;
      let pageIndex = 0;

      while (yOffset < canvasTotalHeight - 2) {
        if (pageIndex > 0) {
          pdf.addPage(format, orientation);
        }

        const remaining = canvasTotalHeight - yOffset;
        let sliceHeightPx: number;

        if (remaining <= maxPageHeightPx) {
          sliceHeightPx = remaining;
        } else {
          const idealEnd = yOffset + maxPageHeightPx;
          const smartEnd = encontrarMelhorQuebraPaginaY(
            canvas,
            idealEnd,
            yOffset,
            maxPageHeightPx,
            unbreakableIntervalsPx
          );
          sliceHeightPx = Math.max(120, Math.min(remaining, smartEnd - yOffset));
        }

        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvasTotalWidth;
        pageCanvas.height = sliceHeightPx;
        const pageCtx = pageCanvas.getContext('2d');

        if (pageCtx) {
          pageCtx.fillStyle = '#ffffff';
          pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          pageCtx.drawImage(
            canvas,
            0,
            yOffset,
            canvasTotalWidth,
            sliceHeightPx,
            0,
            0,
            canvasTotalWidth,
            sliceHeightPx
          );

          const sliceImgData = pageCanvas.toDataURL('image/png');
          const sliceHeightMm = (sliceHeightPx * imgWidthMm) / canvasTotalWidth;
          pdf.addImage(
            sliceImgData,
            'PNG',
            margins.left,
            margins.top,
            imgWidthMm,
            sliceHeightMm,
            undefined,
            'FAST'
          );
        }

        yOffset += sliceHeightPx;
        pageIndex++;
      }
    }

    pdf.save(`${cleanFilename}.pdf`);
    return true;
  } catch (error) {
    console.error('[PDF Generator] Falha na renderização de canvas:', error);
    imprimirElementoDiretamente(element, cleanFilename, options);
    return true;
  } finally {
    element.style.backgroundColor = originalBackground;
    if (!hadMarker) {
      element.removeAttribute('data-sge-pdf-target');
    }
  }
}

/**
 * Impressão direta de alta fidelidade via iframe com preservação de formato (A4/Carta), margens,
 * estilos, tabelas, insígnia e dados do aluno fixos.
 */
export function imprimirElementoDiretamente(
  element: HTMLElement,
  title: string,
  options: PdfExportOptions = {}
): void {
  try {
    const geom = resolvePdfPageGeometry(options);
    const { format, orientation, margins } = geom;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    let compiledCss = '';
    Array.from(document.styleSheets).forEach((sheet) => {
      try {
        const rules = sheet.cssRules || sheet.rules;
        if (rules) {
          for (let i = 0; i < rules.length; i++) {
            compiledCss += rules[i].cssText + '\n';
          }
        }
      } catch {}
    });

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html lang="pt-AO">
        <head>
          <meta charset="utf-8">
          <title>${title}</title>
          <style>${compiledCss}</style>
          <style>
            @page {
              size: ${format} ${orientation};
              margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm;
            }
            body { 
              background: #ffffff !important; 
              color: #000000 !important; 
              padding: 0 !important; 
              margin: 0 !important; 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important; 
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print, button { display: none !important; }
            .print\\:block { display: block !important; }
            .print\\:flex { display: flex !important; }
            svg { display: inline-block !important; }
            #despacho-direcao-a4-pdf, #ata-direcao-a4-pdf {
              position: static !important;
              left: auto !important;
              top: auto !important;
              width: 100% !important;
            }
            .truncate {
              overflow: visible !important;
              text-overflow: clip !important;
              white-space: normal !important;
              word-break: break-word !important;
            }
            ${FIXED_PDF_LAYOUT_CSS}
          </style>
        </head>
        <body>
          <div style="background: #ffffff; width: 100%; overflow: visible;">
            ${element.outerHTML}
          </div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) {
            document.body.removeChild(iframe);
          }
        }, 2000);
      }
    }, 450);
  } catch (err) {
    console.error('[PDF Generator] Erro na impressão direta:', err);
    window.print();
  }
}
