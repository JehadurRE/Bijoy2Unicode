/**
 * bijoy2unicode — Bijoy ASCII (Sutonny MJ etc.) → Bengali Unicode converter.
 *
 * Original work by Md. Jehad (Jehadur Rahman Emran). The mapping tables and
 * reorder algorithm have been extensively modified, expanded, and rewritten
 * for correctness against real-world Bijoy/Sutonny MJ documents.
 *
 * Inspired by:
 *   - Mad-FOX/bijoy2unicode (Python) — initial mapping inspiration
 *   - bnwebtools / nishiafia/bijoytounicodeconverter — additional coverage
 *
 * Notable additions / fixes original to this implementation:
 *   - Trailing-© reph reorder (`Kg©KZ©vi` → কর্মকর্তার)
 *   - `Í` (U+00CD) prefix-pair handling (`we¯ÍvwiZ` → বিস্তারিত)
 *   - `iæ → রু` ordered before single-byte `æ → ু`
 *   - `ÿ → ক্ষ` mapping for the alternate Sutonny MJ encoding
 *   - Precomposed nukta forms (ড়/ঢ়/য়) preserved per real-world usage
 *   - Bigram-based and font-aware detection helpers (in adjacent files)
 */

type CharMap = Array<[RegExp, string]>;

const buildMap = (raw: Record<string, string>): CharMap =>
  Object.entries(raw).map(([k, v]) => [
    new RegExp(escapeForRegex(k), "g"),
    v,
  ]);

function escapeForRegex(literal: string): string {
  // The Python implementation uses re.sub directly. A handful of the source
  // keys are already valid escape sequences ("\\|", "\\&", "\\^", "\\["),
  // which collapse to single-character literals here. Treat every key as a
  // plain literal to keep behaviour identical.
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const preConversionMap: CharMap = buildMap({
  "  ": " ",
  yy: "y",
  vv: "v",
  "\u00AD\u00AD": "\u00AD",
  "y&": "y",
  "\u201E&": "\u201E",
  "\u2021u": "u\u2021",
  wu: "uw",
  " ,": ",",
  " |": "|",
  "\\ ": "",
  " \\": "",
  "\\": "",
  "\n ": "\n",
  " \n": "\n",
  "\n\n\n\n\n": "\n\n",
  "\n\n\n\n": "\n\n",
  "\n\n\n": "\n\n",
});

const conversionMap: CharMap = buildMap({
  // ---- Multi-character sequences first ----
  // These must run before the single-byte mappings below, otherwise the
  // single-byte mapping on the second char of a sequence would consume
  // it (e.g. `iæ` → `রু` must match before `æ` → `ু`).
  // Some entries are inherited from earlier converters; many are original
  // additions for real-world Sutonny MJ documents.
  "i\u00E6": "রু",
  "i\u201C": "রু", // ru with smart-quote variant
  "i\u0192": "রূ", // rū
  "M\u00F8": "গ্ল",
  "\u201DQ\u00A6": "চ্ছ্ব",
  "c\u00F8": "প্ল",
  "e\u00F8": "ব্ল",
  "k\u00F8": "শ্ল",
  "\u00A4\u00F8": "ম্ল",
  "\u00AF\u00F8": "স্ল",
  "\u00E5\u201C": "ভ্রু",
  // 'Í' (U+00CD) is a Sutonny MJ alternate for '—' (em-dash) used in
  // ন্ত / স্ত / ক্ত style conjuncts. Map every prefix-pair first, then the
  // remaining bare 'Í' falls through to the single-byte map below.
  "\u00AF\u00CD": "স্ত",  // ¯Í -> স্ত
  "\u0161\u00CD": "ন্ত",  // šÍ -> ন্ত
  "\u00AF\u00CD\u00A1": "স্ত্ব", // ¯Í¡ -> স্ত্ব
  "\u0161\u00CD\u00A1": "ন্ত্ব", // šÍ¡ -> ন্ত্ব
  "\u00CB\u00A1": "ত্ত্ব", // Ë¡ overrides the single-byte Ë mapping
  "\\\\": "॥",

  // ---- Vowels (Av must come before A) ----
  Av: "আ",
  A: "অ",
  B: "ই",
  C: "ঈ",
  D: "উ",
  E: "ঊ",
  F: "ঋ",
  G: "এ",
  H: "ঐ",
  I: "ও",
  J: "ঔ",
  // Consonants
  K: "ক",
  L: "খ",
  M: "গ",
  N: "ঘ",
  O: "ঙ",
  P: "চ",
  Q: "ছ",
  R: "জ",
  S: "ঝ",
  T: "ঞ",
  U: "ট",
  V: "ঠ",
  W: "ড",
  X: "ঢ",
  Y: "ণ",
  Z: "ত",
  _: "থ",
  "`": "দ",
  a: "ধ",
  b: "ন",
  c: "প",
  d: "ফ",
  e: "ব",
  f: "ভ",
  g: "ম",
  h: "য",
  i: "র",
  j: "ল",
  k: "শ",
  l: "ষ",
  m: "স",
  n: "হ",
  o: "\u09DC", // ড় (precomposed)
  p: "\u09DD", // ঢ় (precomposed)
  q: "\u09DF", // য় (precomposed)
  r: "ৎ",
  s: "ং",
  t: "ঃ",
  u: "ঁ",
  // Numbers
  "0": "০",
  "1": "১",
  "2": "২",
  "3": "৩",
  "4": "৪",
  "5": "৫",
  "6": "৬",
  "7": "৭",
  "8": "৮",
  "9": "৯",
  // Kars
  "\u2022": "ঙ্",
  v: "া",
  w: "ি",
  x: "ী",
  y: "ু",
  z: "ু",
  "\u201C": "ু",
  "\u2013": "ু",
  "~": "ূ",
  "\u0192": "ূ",
  "\u201A": "ূ",
  "\u201E\u201E": "ৃ",
  "\u201E": "ৃ",
  "\u2026": "ৃ",
  "\u2020": "ে",
  "\u2021": "ে",
  "\u02C6": "ৈ",
  "\u2030": "ৈ",
  "\u0160": "ৗ",
  "|": "।",
  "&": "্\u200C",
  // Conjuncts
  "^": "্ব",
  "\u2018": "্তু",
  "\u2019": "্থ",
  "\u2039": "্ক",
  "\u0152": "্ক্র",
  "\u201D": "চ্",
  "\u2014": "্ত",
  "\u02DC": "দ্",
  "\u2122": "দ্",
  "\u0161": "ন্",
  "\u203A": "ন্",
  "\u0153": "্ন",
  "\u0178": "্ব",
  "\u00A1": "্ব",
  "\u00A2": "্ভ",
  "\u00A3": "্ভ্র",
  "\u00A4": "ম্",
  "\u00A5": "্ম",
  "\u00A6": "্ব",
  "\u00A7": "্ম",
  "\u00A8": "্য",
  "\u00A9": "র্",
  "\u00AA": "্র",
  "\u00AB": "্র",
  "\u00AC": "্ল",
  "\u00AD": "্ল",
  "\u00AE": "ষ্",
  "\u00AF": "স্",
  "\u00B0": "ক্ক",
  "\u00B1": "ক্ট",
  "\u00B2": "ক্ষ্ণ",
  "\u00B3": "ক্ত",
  "\u00B4": "ক্ম",
  "\u00B5": "ক্র",
  "\u00B6": "ক্ষ",
  "\u00B7": "ক্স",
  "\u00B8": "গু",
  "\u00B9": "জ্ঞ",
  "\u00BA": "গ্দ",
  "\u00BB": "গ্ধ",
  "\u00BC": "ঙ্ক",
  "\u00BD": "ঙ্গ",
  "\u00BE": "জ্জ",
  "\u00BF": "্ত্র",
  "\u00C0": "জ্ঝ",
  "\u00C1": "জ্ঞ",
  "\u00C2": "ঞ্চ",
  "\u00C3": "ঞ্ছ",
  "\u00C4": "ঞ্জ",
  "\u00C5": "ঞ্ঝ",
  "\u00C6": "ট্ট",
  "\u00C7": "ড্ড",
  "\u00C8": "ণ্ট",
  "\u00C9": "ণ্ঠ",
  "\u00CA": "ণ্ড",
  "\u00CB": "ত্ত",
  "\u00CC": "ত্থ",
  "\u00CD": "ত্ম",
  "\u00CE": "ত্র",
  "\u00CF": "দ্দ",
  "\u00D0": "-",
  "\u00D1": "-",
  "\u00D2": '"',
  "\u00D3": '"',
  "\u00D4": "'",
  "\u00D5": "'",
  "\u00D6": "্র",
  "\u00D7": "দ্ধ",
  "\u00D8": "দ্ব",
  "\u00D9": "দ্ম",
  "\u00DA": "ন্ঠ",
  "\u00DB": "ন্ড",
  "\u00DC": "ন্ধ",
  "\u00DD": "ন্স",
  "\u00DE": "প্ট",
  "\u00DF": "প্ত",
  "\u00E0": "প্প",
  "\u00E1": "প্স",
  "\u00E2": "ব্জ",
  "\u00E3": "ব্দ",
  "\u00E4": "ব্ধ",
  "\u00E5": "ভ্র",
  "\u00E6": "ু", // æ — u-kar variant (matches Sutonny MJ usage and bnwebtools).
                  // The rare ম্ন conjunct uses other byte sequences (e.g. gœ).
  "\u00E7": "ম্ফ",
  "\u00E8": "্ন",
  "\u00E9": "ল্ক",
  "\u00EA": "ল্গ",
  "\u00EB": "ল্ট",
  "\u00EC": "ল্ড",
  "\u00ED": "ল্প",
  "\u00EE": "ল্ফ",
  "\u00EF": "শু",
  "\u00F0": "শ্চ",
  "\u00F1": "শ্ছ",
  "\u00F2": "ষ্ণ",
  "\u00F3": "ষ্ট",
  "\u00F4": "ষ্ঠ",
  "\u00F5": "ষ্ফ",
  "\u00F6": "স্খ",
  "\u00F7": "স্ট",
  "\u00F8": "স্ন",
  "\u00F9": "স্ফ",
  "\u00FA": "্প",
  "\u00FB": "হু",
  "\u00FC": "হৃ",
  "\u00FD": "হ্ন",
  "\u00FE": "হ্ম",
  // ---- Additional real-world Bijoy / Sutonny MJ encodings (alternate `ÿ`,
  // etc.). Single-byte additions only — multi-char sequences are at the top
  // of this map.
  "\u00FF": "ক্ষ", // ÿ alternate code for ক্ষ (kkho)
});

const proConversionMap: CharMap = buildMap({
  "্্": "্",
});

const postConversionMap: CharMap = buildMap({
  "০ঃ": "০:",
  "১ঃ": "১:",
  "২ঃ": "২:",
  "৩ঃ": "৩:",
  "৪ঃ": "৪:",
  "৫ঃ": "৫:",
  "৬ঃ": "৬:",
  "৭ঃ": "৭:",
  "৮ঃ": "৮:",
  "৯ঃ": "৯:",
  " ঃ": ":",
  "\nঃ": "\n:",
  "]ঃ": "]:",
  "[ঃ": "[:",
  "  ": " ",
  "অা": "আ",
  "্\u200C্\u200C": "্\u200C",
});

function applyMap(text: string, map: CharMap): string {
  let out = text;
  for (const [pattern, replacement] of map) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

const HALANT = "\u09CD";

function isBanglaPreKar(c: string): boolean {
  return c === "ি" || c === "ৈ" || c === "ে";
}

function isBanglaPostKar(c: string): boolean {
  return (
    c === "া" ||
    c === "ো" ||
    c === "ৌ" ||
    c === "ৗ" ||
    c === "ু" ||
    c === "ূ" ||
    c === "ী" ||
    c === "ৃ"
  );
}

function isBanglaKar(c: string): boolean {
  return isBanglaPreKar(c) || isBanglaPostKar(c);
}

function isBanglaBanjonborno(c: string): boolean {
  if (!c) return false;
  return (
    "কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ".includes(c) ||
    c === "ড়" || // U+09DC
    c === "ঢ়" || // U+09DD
    c === "য়" || // U+09DF
    c === "ৎ" ||
    c === "ং" ||
    c === "ঃ" ||
    c === "ঁ"
  );
}

function isBanglaNukta(c: string): boolean {
  return c === "ঁ";
}

function isBanglaHalant(c: string): boolean {
  return c === HALANT;
}

function isSpace(c: string): boolean {
  return c === " " || c === "\t" || c === "\n" || c === "\r";
}

function rearrange(input: string): string {
  // Two half glyphs (`¤§`) give a double halant; keep the one after a reph (`©¨`).
  const collapsed = input.replace(/([^র]্)্+/g, "$1");

  // Work on an array of UTF-16 code units (the same indexing the string
  // version used) and join once at the end. Every edit below only permutes
  // a small local window — the consonant cluster a reph sits on, or two or
  // three neighbouring characters — so no edit rebuilds or shifts the whole
  // text. That keeps rearrangement linear in the length of the input
  // instead of quadratic on long reph-heavy documents (issue #3).
  let chars = collapsed.split("");
  let length = chars.length;
  // Logical indices removed by the one shrinking edit (ে + া → ো and
  // ে + ৗ → ৌ below). The removed slot is left as "" in `chars` — a
  // tombstone the final join drops — instead of shifting the whole suffix
  // left on every merge. Deletions happen at the scan cursor, which only
  // moves forward, so this list stays sorted and a logical index maps to
  // its physical slot by counting the deletions at or before it.
  let deletedAt: number[] = [];

  const physicalIndex = (logical: number): number => {
    let lo = 0;
    let hi = deletedAt.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (deletedAt[mid] <= logical) lo = mid + 1;
      else hi = mid;
    }
    return logical + lo;
  };
  const at = (logical: number): string =>
    logical < 0 || logical >= length ? "" : chars[physicalIndex(logical)];
  const setAt = (logical: number, ch: string): void => {
    chars[physicalIndex(logical)] = ch;
  };
  const reset = (text: string): void => {
    chars = text.split("");
    length = chars.length;
    deletedAt = [];
  };
  // Rotate the window [start, end) right by `shift` places, in place.
  const rotateRight = (start: number, end: number, shift: number): void => {
    const size = end - start;
    if (size <= 1) return;
    const by = ((shift % size) + size) % size;
    if (by === 0) return;
    const window: string[] = [];
    for (let k = 0; k < size; k++) window.push(at(start + k));
    for (let k = 0; k < size; k++) {
      setAt(start + k, window[(k - by + size) % size]);
    }
  };
  // Move the র + halant at i in front of the cluster [i - j, i).
  const moveRephBeforeCluster = (i: number, j: number): void => {
    const start = i - j;
    if (start >= 0) {
      rotateRight(start, i + 2, 2);
      return;
    }
    // A cluster walk that runs past the start of the string: keep the
    // original slice-based result for this pathological case.
    const str = chars.join("");
    reset(
      str.slice(0, start) +
        at(i) +
        at(i + 1) +
        str.slice(start, i) +
        str.slice(i + 2)
    );
  };

  let i = 0;

  // Reph reorder for the trailing-© case: pattern is [consonant cluster] +
  // র + ্, whatever follows it.
  // Bijoy types `©` right after the consonant the reph attaches to, so we
  // need to move `র + ্` *before* the consonant cluster it sits behind.
  // Examples handled:
  //   ক ড র ্      → ক র ্ ড      (Bijoy `KW©`)
  //   ক ম র ্ ক ত র ্ া র → কর্মকর্তার (Bijoy `Kg©KZ©vi`)
  while (i < length - 1) {
    if (
      at(i) === "র" &&
      isBanglaHalant(at(i + 1)) &&
      i > 0 &&
      // The consonant (or last consonant of a conjunct) the reph sits on.
      isBanglaBanjonborno(at(i - 1))
    ) {
      // Walk backwards over any consonant + halant pairs to find the start
      // of the cluster the reph should attach to.
      let j = 1;
      while (true) {
        if (
          isBanglaHalant(at(i - j - 1)) &&
          isBanglaBanjonborno(at(i - j - 2)) &&
          at(i - j - 2) !== "র" // never walk back over an earlier reph
        ) {
          j += 2;
        } else {
          break;
        }
      }
      moveRephBeforeCluster(i, j);
      i += 2; // skip past the now-relocated reph
      continue;
    }
    i += 1;
  }

  reset(applyMap(chars.join(""), proConversionMap));

  // Second pass.
  i = 0;
  while (i < length) {
    // Reph reorder when followed by another conjunct.
    if (
      i < length - 1 &&
      at(i) === "র" &&
      isBanglaHalant(at(i + 1)) &&
      !isBanglaHalant(at(i - 1)) &&
      isBanglaHalant(at(i + 2))
    ) {
      let j = 1;
      while (true) {
        if (i - j < 0) break;
        if (isBanglaBanjonborno(at(i - j)) && isBanglaHalant(at(i - j - 1))) {
          j += 2;
        } else if (j === 1 && isBanglaKar(at(i - j))) {
          j += 1;
        } else {
          break;
        }
      }
      moveRephBeforeCluster(i, j);
      i += 1;
      continue;
    }

    // Vowel + halant + consonant -> halant + consonant + vowel
    if (
      i > 0 &&
      at(i) === HALANT &&
      (isBanglaKar(at(i - 1)) || isBanglaNukta(at(i - 1))) &&
      i < length - 1
    ) {
      rotateRight(i - 1, i + 2, 2);
    }

    // র + halant + vowel -> vowel + র + halant
    if (
      i > 0 &&
      i < length - 1 &&
      at(i) === HALANT &&
      at(i - 1) === "র" &&
      at(i - 2) !== HALANT &&
      isBanglaKar(at(i + 1))
    ) {
      rotateRight(i - 1, i + 2, 1);
    }

    // Pre-kar to post-kar Unicode placement.
    if (i < length - 1 && isBanglaPreKar(at(i)) && !isSpace(at(i + 1))) {
      let j = 1;
      while (i + j < length - 1 && isBanglaBanjonborno(at(i + j))) {
        if (i + j < length && isBanglaHalant(at(i + j + 1))) {
          j += 2;
        } else {
          break;
        }
      }
      // ে + া → ো and ে + ৗ → ৌ merge into one character, dropping the
      // া / ৗ after the cluster.
      let placed = at(i);
      let merge = false;
      if (at(i) === "ে" && at(i + j + 1) === "া") {
        placed = "ো";
        merge = true;
      } else if (at(i) === "ে" && at(i + j + 1) === "ৗ") {
        placed = "ৌ";
        merge = true;
      }
      // Move the pre-kar behind its cluster: rotate [i, i + j + 1) left
      // by one. The cluster may run to the end of the string, in which
      // case the window ends there.
      const end = Math.min(i + j + 1, length);
      rotateRight(i, end, end - i - 1);
      setAt(end - 1, placed);
      if (merge) {
        chars[physicalIndex(i + j + 1)] = "";
        deletedAt.push(i + j + 1);
        length -= 1;
      }
      i += j;
    }

    // Nukta after kar
    if (i < length - 1 && isBanglaNukta(at(i)) && isBanglaPostKar(at(i + 1))) {
      rotateRight(i, i + 2, 1);
    }

    i += 1;
  }

  return chars.join("");
}

/**
 * Convert a single string of Bijoy ASCII text to Unicode Bengali.
 *
 * NOTE: We deliberately do *not* run Unicode NFC/NFD normalization on the
 * output. The Bengali letters ড় (U+09DC), ঢ় (U+09DD), and য় (U+09DF) are
 * in the Unicode "Composition Exclusions" list, which means NFC would split
 * them into the base consonant + nukta. Word, Office, and most published
 * Bangla content all use the precomposed forms, so we preserve them as-is.
 */
export function convertBijoyToUnicode(src: string): string {
  if (!src) return src;
  let out = applyMap(src, preConversionMap);
  out = applyMap(out, conversionMap);
  out = rearrange(out);
  out = applyMap(out, postConversionMap);
  return out;
}

/**
 * After conversion, scan the result for characters that are likely unmapped
 * Bijoy bytes. Anything in Latin-1 Supplement / Latin Extended that didn't
 * get converted, plus stray smart quotes / control glyphs, is suspicious.
 */
export function scanUnmapped(unicodeText: string): Map<string, number> {
  const out = new Map<string, number>();
  if (!unicodeText) return out;
  for (const ch of unicodeText) {
    if (isSuspiciousLeftover(ch)) {
      out.set(ch, (out.get(ch) ?? 0) + 1);
    }
  }
  return out;
}

export function isSuspiciousLeftover(ch: string): boolean {
  const code = ch.codePointAt(0)!;
  // Bengali block – fine.
  if (code >= 0x0980 && code <= 0x09ff) return false;
  // ASCII printable + tab/newline/cr – fine (numbers, English, punctuation).
  if (code >= 0x20 && code <= 0x7e) return false;
  if (code === 0x09 || code === 0x0a || code === 0x0d) return false;
  // Zero-width joiner / non-joiner – fine.
  if (code === 0x200c || code === 0x200d) return false;
  // Bengali danda + double danda – fine.
  if (code === 0x0964 || code === 0x0965) return false;
  // Latin-1 Supplement, Latin Extended-A, Latin Extended-B → almost certainly
  // unmapped Bijoy/Sutonny bytes.
  if (code >= 0x0080 && code <= 0x024f) return true;
  // Smart quotes, em-dash, bullet etc. that Bijoy uses for conjuncts.
  if (code >= 0x2010 && code <= 0x203a) return true;
  // Curly quotes range we sometimes see leftover.
  if (code === 0x0152 || code === 0x0153 || code === 0x0160 || code === 0x0161) return true;
  return false;
}

export function describeCodepoint(ch: string): string {
  const cp = ch.codePointAt(0)!;
  return "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Heuristic check: does this string look like Bijoy ASCII text?
 * We look for the high-byte / control chars that the Bijoy keyboard layout
 * uses. Plain English / Latin text will return false.
 */
export function looksLikeBijoy(text: string): boolean {
  if (!text) return false;
  // High-byte codepoints common in Bijoy (0x80–0xFF, smart quotes, etc.)
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x0080 && code <= 0x024f) return true;
    if (code >= 0x2010 && code <= 0x203a) return true;
  }
  return false;
}

/** Check whether a string already contains Unicode Bengali. */
export function hasBengaliUnicode(text: string): boolean {
  if (!text) return false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x0980 && code <= 0x09ff) return true;
  }
  return false;
}

/**
 * Decide whether a chunk of text should be run through the Bijoy → Unicode
 * converter. Skip it if it already contains Unicode Bengali, or if it looks
 * like plain English with no Bijoy-specific bytes.
 *
 * `fontIsBijoy === true` forces conversion (the run is explicitly tagged
 * with a Bijoy font), `fontIsBijoy === false` blocks it (explicitly Unicode
 * font), `undefined` lets the heuristic decide.
 */
export function shouldConvertAsBijoy(
  text: string,
  fontIsBijoy?: boolean
): boolean {
  if (!text) return false;
  if (fontIsBijoy === true) return true;
  if (fontIsBijoy === false) return false;
  if (hasBengaliUnicode(text)) return false;
  return looksLikeBijoy(text);
}
