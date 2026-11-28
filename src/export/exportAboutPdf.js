import path from 'node:path';
import fs from 'node:fs';
import {
  ABOUT_PDF_CONTENT,
  ABOUT_PDF_EXPORT_FILE_NAME,
  ARROW,
  ARROW_SYMBOL_BYTE,
  BOLD,
  LEFT_MARGIN,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  REGULAR,
  SYMBOL,
  TOP_MARGIN,
  WINANSI_EXTRA,
} from '../core/constants.js';

function encodeWinAnsiChar(char) {
  const code = char.codePointAt(0);
  if (code < 0x80) return code;
  if (WINANSI_EXTRA[char] !== undefined) return WINANSI_EXTRA[char];
  throw new Error(`No WinAnsi mapping for character ${JSON.stringify(char)} (U+${code.toString(16)}) in About PDF content`);
}

function pdfLiteralFromBytes(bytes) {
  let out = '';
  for (const byte of bytes) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out += `\\${String.fromCharCode(byte)}`;
    else out += String.fromCharCode(byte);
  }
  return out;
}

// Splits a line on the arrow character into runs tagged by which font they
// need. No base-14 Latin font's built-in glyph set includes an arrow, but
// Symbol (also base-14, no embedding needed) does — code 0xAE, confirmed by
// rendering. Consecutive Tj calls across the font switch chain onto one
// visual line automatically; no manual position math needed (confirmed the
// same way).
function splitRuns(text) {
  const runs = [];
  const parts = text.split(ARROW);
  parts.forEach((part, index) => {
    if (part) runs.push({ font: null, bytes: [...part].map(encodeWinAnsiChar) });
    if (index < parts.length - 1) runs.push({ font: SYMBOL, bytes: [ARROW_SYMBOL_BYTE] });
  });
  return runs;
}

// Fixed leading per font size rather than real font-metric measurement — the
// content above is hand-wrapped to fit the page width already, so this only
// needs to step the cursor down a sane amount per line, not lay out
// arbitrary text.
function lineHeight(size) {
  return Math.round(size * 1.3);
}

function buildContentStream() {
  const lines = [];
  let cursorY = PAGE_HEIGHT - TOP_MARGIN;
  let currentFont = null;
  let currentSize = null;

  lines.push('BT');
  for (const item of ABOUT_PDF_CONTENT) {
    const size = item.blank ? 9 : item.size;
    cursorY -= item.blank ? lineHeight(size) * 0.6 : lineHeight(size);
    if (item.blank) continue;

    lines.push(`1 0 0 1 ${LEFT_MARGIN} ${cursorY} Tm`);
    for (const run of splitRuns(item.text)) {
      const font = run.font || item.font;
      if (font !== currentFont || item.size !== currentSize) {
        lines.push(`/${font} ${item.size} Tf`);
        currentFont = font;
        currentSize = item.size;
      }
      lines.push(`(${pdfLiteralFromBytes(run.bytes)}) Tj`);
    }
  }
  lines.push('ET');

  return lines.join('\n');
}

// Hand-rolled, dependency-free PDF writer — deliberately not pulling in a
// PDF library for a single static, text-only page. Uncompressed content
// stream (no Flate) keeps this readable/debuggable and the file is tiny
// either way with no images involved.
function buildPdf() {
  const stream = buildContentStream();
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /Resources << /Font << /${REGULAR} 5 0 R /${BOLD} 6 0 R /${SYMBOL} 7 0 R >> >> /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}

export async function exportAboutPdf({ downloadsDir }) {
  fs.mkdirSync(downloadsDir, { recursive: true });
  const outputPath = path.join(downloadsDir, ABOUT_PDF_EXPORT_FILE_NAME);
  // A fresh file each time, not an in-place overwrite — force:true means a
  // missing prior export (the common case) is a silent no-op, not an error.
  fs.rmSync(outputPath, { force: true });
  fs.writeFileSync(outputPath, buildPdf());
  return outputPath;
}
