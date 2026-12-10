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
 * Code points the standard PDF fonts can actually encode (WinAnsi). The list
 * was read from pdf-lib itself: asking Helvetica to measure a character outside
 * these ranges throws. Anything missing here must be transliterated or dropped.
 */
const WIN_ANSI_RANGES = [
  [0x20, 0x7e], // ASCII printable
  [0xa0, 0xff], // Latin-1 supplement
  [0x152, 0x153], // Œ œ
  [0x160, 0x161], // Š š
  [0x178, 0x178], // Ÿ
  [0x17d, 0x17e], // Ž ž
  [0x192, 0x192], // ƒ
  [0x2c6, 0x2c6], // ˆ
  [0x2dc, 0x2dc], // ˜
  [0x2013, 0x2014], // – —
  [0x2018, 0x201a], // ‘ ’ ‚
  [0x201c, 0x201e], // “ ” „
  [0x2020, 0x2022], // † ‡ •
  [0x2026, 0x2026], // …
  [0x2030, 0x2030], // ‰
  [0x2039, 0x203a], // ‹ ›
  [0x20ac, 0x20ac], // €
  [0x2122, 0x2122] // ™
];

/** @returns {boolean} true when the standard font can draw this code point. */
function isEncodable(codePoint) {
  return WIN_ANSI_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to);
}

/** Characters the font cannot draw, but that still have a readable equivalent. */
const TRANSLITERATIONS = new Map([
  [0x00a0, " "], // non-breaking space
  [0x2190, "<-"],
  [0x2192, "->"],
  [0x2191, "^"],
  [0x2193, "v"],
  [0x2713, "x"],
  [0x2714, "x"],
  [0x2715, "x"],
  [0x2717, "x"]
]);

/**
 * Makes a string safe for the standard PDF fonts: every character the font can
 * encode is kept as it is (accents, œ, €, ×, dashes, curly quotes…), the others
 * are transliterated when possible and replaced by "?" otherwise, so an emoji
 * can never make the export fail. Line breaks are preserved: they carry the
 * layout of multi-line answers.
 * @param {unknown} value
 */
function sanitize(value) {
  let result = "";

  for (const character of String(value ?? "")) {
    const codePoint = character.codePointAt(0);

    // A CRLF pair must stay a single line break, and a tab becomes spaces.
    if (codePoint === 0x0d) {
      continue;
    }
    if (codePoint === 0x0a) {
      result += "\n";
      continue;
    }
    if (codePoint === 0x09) {
      result += "    ";
      continue;
    }

    if (isEncodable(codePoint)) {
      result += character;
      continue;
    }

    const replacement = TRANSLITERATIONS.get(codePoint);
    result += replacement === undefined ? "?" : replacement;
  }

  return result;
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
  const usableHeight = PAGE_HEIGHT - MARGIN - BOTTOM_LIMIT;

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
      const totalLines = Math.max(labelLines.length, valueLines.length);
      const blockHeight = totalLines * LINE_HEIGHT + 2;

      const drawRowLine = (index) => {
        if (labelLines[index]) {
          page.drawText(labelLines[index], {
            x: MARGIN,
            y: cursor - 9.5,
            size: 9.5,
            font: bold,
            color: mutedColor
          });
        }
        if (valueLines[index]) {
          page.drawText(valueLines[index], {
            x: MARGIN + LABEL_WIDTH,
            y: cursor - 10,
            size: 10,
            font,
            color: textColor
          });
        }
      };

      if (cursor - blockHeight >= BOTTOM_LIMIT) {
        // The whole row fits here.
        for (let index = 0; index < totalLines; index += 1) {
          drawRowLine(index);
          cursor -= LINE_HEIGHT;
        }
        cursor -= 2;
        continue;
      }

      if (blockHeight <= usableHeight) {
        // It does not fit here, but it fits on a fresh page: keep it whole.
        addPage();
        for (let index = 0; index < totalLines; index += 1) {
          drawRowLine(index);
          cursor -= LINE_HEIGHT;
        }
        cursor -= 2;
        continue;
      }

      // Taller than a whole page: write it line by line and continue on the
      // following pages instead of running past the bottom margin.
      for (let index = 0; index < totalLines; index += 1) {
        if (cursor - LINE_HEIGHT < BOTTOM_LIMIT) {
          addPage();
        }
        drawRowLine(index);
        cursor -= LINE_HEIGHT;
      }
      cursor -= 2;
    }

    cursor -= 8;
  }

  // Page numbers, once the number of pages is known. The label is sanitised
  // before being measured and drawn, like every other text in the document.
  const pages = document.getPages();
  pages.forEach((currentPage, index) => {
    const label = sanitize(`${footer} ${index + 1}/${pages.length}`);
    const width = font.widthOfTextAtSize(label, 8);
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