/**
 * PDF generation for the requirements sheet.
 *
 * pdf-lib (MIT licence, vendored in assets/vendor/) is loaded as a plain script
 * and exposes the global `PDFLib`. Everything happens in the browser: no
 * request leaves the page and the library uses neither `eval` nor `Function`.
 *
 * This module only lays out the document: the rows come from the questionnaire
 * engine, already translated and formatted.
 */

const PAGE_WIDTH = 595.28; // A4, in PDF points
const PAGE_HEIGHT = 841.89;
const MARGIN = 46;
const LABEL_WIDTH = 152;
const BOTTOM_LIMIT = 62;
const LINE_HEIGHT = 13.5;

/** True when the vendored library is already loaded. */
export function isPdfAvailable() {
  return typeof window.PDFLib?.PDFDocument === "function";
}

/** Path of the vendored library, relative to the site root. */
const LIBRARY_URL = "/assets/vendor/pdf-lib.min.js";

/** @type {Promise<void> | null} */
let loading = null;

/**
 * Loads the library on first use only: 513 KB have no reason to be downloaded
 * by a visitor who never asks for a PDF. Injected as a same-origin script, so
 * the strict CSP (`script-src 'self'`) allows it.
 * @returns {Promise<void>}
 */
function loadLibrary() {
  if (isPdfAvailable()) {
    return Promise.resolve();
  }
  if (loading) {
    return loading;
  }

  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = LIBRARY_URL;
    script.onload = () => (isPdfAvailable() ? resolve() : reject(new Error("PDFLib global missing")));
    script.onerror = () => reject(new Error("pdf-lib could not be loaded"));
    document.head.append(script);
  }).catch((error) => {
    loading = null;
    throw error;
  });

  return loading;
}

/**
 * Makes a string safe for the standard PDF fonts (WinAnsi): typographic
 * characters are replaced by their plain equivalent, anything else becomes "?".
 * @param {unknown} value
 */
function sanitize(value) {
  return String(value ?? "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00D7\u2715]/g, "x")
    .replace(/[\u2022\u25CF\u25AA]/g, "-")
    .replace(/[\u2192\u27A1]/g, "->")
    .replace(/[\u20AC]/g, "EUR ")
    .replace(/[^\x20-\x7E\u00A1-\u00FF]/g, "?");
}

/**
 * Splits a word wider than the available width into chunks that fit. Needed for
 * URLs, e-mail addresses and any text written without a space to break on.
 * @returns {string[]} at least one chunk, the last one being the remainder
 */
function splitWord(word, font, size, maxWidth) {
  const chunks = [];
  let current = "";

  for (const character of Array.from(word)) {
    const candidate = current + character;

    if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      chunks.push(current);
      current = character;
    } else {
      current = candidate;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.length > 0 ? chunks : [""];
}

/** Splits a text into lines that fit `maxWidth`. */
function wrap(text, font, size, maxWidth) {
  const lines = [];

  for (const paragraph of sanitize(text).split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;

      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = "";
      }

      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        continue;
      }

      const chunks = splitWord(word, font, size, maxWidth);
      lines.push(...chunks.slice(0, -1));
      current = chunks[chunks.length - 1];
    }

    if (current) {
      lines.push(current);
    }
  }

  return lines;
}

/** Suggested file name: no personal data, just the date. */
export function sheetFileName(date = new Date()) {
  return `briefmypc-sheet-${date.toISOString().slice(0, 10)}.pdf`;
}

/**
 * Builds the sheet.
 * @param {{ title: string, dateLine: string, disclaimer: string, footer: string,
 *           groups: Array<{ title: string, rows: Array<{ label: string, value: string }> }> }} sheet
 * @returns {Promise<Blob>}
 */
export async function createSheetPdf({ title, dateLine, disclaimer, footer, groups }) {
  await loadLibrary();

  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const textColor = rgb(0.06, 0.12, 0.1);
  const mutedColor = rgb(0.34, 0.4, 0.4);

  document.setTitle(sanitize(title));
  document.setCreator("BriefMyPC");
  document.setProducer("BriefMyPC (pdf-lib)");

  let page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursor = PAGE_HEIGHT - MARGIN;

  const addPage = () => {
    page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    cursor = PAGE_HEIGHT - MARGIN;
  };

  const writeLine = (line, { x = MARGIN, size, usedFont, color, indent = 0 }) => {
    if (cursor - LINE_HEIGHT < BOTTOM_LIMIT) {
      addPage();
    }
    page.drawText(line, { x: x + indent, y: cursor - size, size, font: usedFont, color });
    cursor -= LINE_HEIGHT;
  };

  const writeParagraph = (text, { size, usedFont, color, maxWidth, indent = 0 }) => {
    for (const line of wrap(text, usedFont, size, maxWidth)) {
      writeLine(line, { size, usedFont, color, indent });
    }
  };

  writeParagraph(title, {
    size: 17,
    usedFont: bold,
    color: textColor,
    maxWidth: PAGE_WIDTH - MARGIN * 2
  });
  cursor -= 4;
  writeParagraph(dateLine, {
    size: 10,
    usedFont: font,
    color: mutedColor,
    maxWidth: PAGE_WIDTH - MARGIN * 2
  });
  writeParagraph(disclaimer, {
    size: 9,
    usedFont: font,
    color: mutedColor,
    maxWidth: PAGE_WIDTH - MARGIN * 2
  });
  cursor -= 12;

  const valueWidth = PAGE_WIDTH - MARGIN * 2 - LABEL_WIDTH;

  for (const group of groups) {
    if (cursor - 40 < BOTTOM_LIMIT) {
      addPage();
    }
    writeParagraph(group.title, {
      size: 12,
      usedFont: bold,
      color: textColor,
      maxWidth: PAGE_WIDTH - MARGIN * 2
    });
    cursor -= 4;

    for (const row of group.rows) {
      const labelLines = wrap(row.label, bold, 9.5, LABEL_WIDTH - 10);
      const valueLines = wrap(row.value, font, 10, valueWidth);
      const blockHeight = Math.max(labelLines.length, valueLines.length) * LINE_HEIGHT + 2;

      if (cursor - blockHeight < BOTTOM_LIMIT) {
        addPage();
      }

      const start = cursor;
      labelLines.forEach((line, index) => {
        page.drawText(line, {
          x: MARGIN,
          y: start - 9.5 - index * LINE_HEIGHT,
          size: 9.5,
          font: bold,
          color: mutedColor
        });
      });
      valueLines.forEach((line, index) => {
        page.drawText(line, {
          x: MARGIN + LABEL_WIDTH,
          y: start - 10 - index * LINE_HEIGHT,
          size: 10,
          font,
          color: textColor
        });
      });
      cursor = start - blockHeight;
    }

    cursor -= 8;
  }

  // Page numbers, once the number of pages is known.
  const pages = document.getPages();
  pages.forEach((currentPage, index) => {
    const label = `${footer} ${index + 1}/${pages.length}`;
    const width = font.widthOfTextAtSize(sanitize(label), 8);
    currentPage.drawText(label, {
      x: (PAGE_WIDTH - width) / 2,
      y: 30,
      size: 8,
      font,
      color: mutedColor
    });
  });

  const bytes = await document.save();
  return new Blob([bytes], { type: "application/pdf" });
}