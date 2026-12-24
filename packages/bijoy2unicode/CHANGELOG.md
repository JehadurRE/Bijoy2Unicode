# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.1] - 2026-12-24

### Fixed
- Reph (`©`) now lands in front of the right consonant or conjunct when a
  conjunct follows it (`ch©šÍ` → পর্যন্ত) or when it sits on a conjunct
  (`KvwË©K` → কার্ত্তিক). Thanks @kolinabir (#2).
- Ra-phala followed by ya-phala is no longer turned into a reph
  (`Uª¨vK` → ট্র্যাক).

### Performance
- Reph rearrangement is now linear-time on long text instead of rebuilding
  the whole string for every moved reph, so converting a large
  reph-heavy document no longer takes seconds (#3). Output is unchanged.

## [1.1.0] - 2026-12-11

### Added
- Zero-install CLI: `npx bijoy2unicode`.
  - `bijoy2unicode <file> [--out <path>]` converts `.txt`, `.md`, `.csv`,
    `.json`, `.docx`, `.odt`, `.rtf`, `.html`, and `.htm`.
  - Stdin and stdout piping (`echo "..." | npx bijoy2unicode`).
- Legacy Bijoy `.txt` that is not valid UTF-8 is decoded as Windows-1252
  with an explicit byte table, so Node 18, 20, and 22 agree.
  - `--check` reports leftover unmapped Bijoy characters and exits `1`
    when any remain, so CI and data pipelines can fail the job.
  - `--dir <inputDir> --out-dir <outputDir>` recursive batch conversion.
  - `--help` and `--version`.
- README visual of a Bijoy line, its Unicode result, and the CLI.

Library exports, types, and the string / document converters are unchanged.

## [1.0.2] - 2026-05-24

### Changed
- `homepage` field now points at the live deployment
  <https://bijoy2unicode.jehadurre.me>.
- README now opens with a "Live demo" section linking the primary domain
  and the Vercel mirror.
- Demo app `SITE_URL`, sitemap, robots, and OG metadata updated to the
  primary domain.

## [1.0.1] - 2026-05-24

### Fixed
- `repository`, `homepage`, and `bugs` URLs in `package.json` now use the
  correct repo casing (`JehadurRE/Bijoy2Unicode`).

### Added
- `contributors` field with LinkedIn URL.
- `funding` field for GitHub Sponsors.
- Expanded author section in README with profile badges (GitHub, LinkedIn,
  Email) and core competencies.

## [1.0.0] - 2026-05-24

First public release. Original TypeScript implementation by
**Md. Jehad (Jehadur Rahman Emran)**, with significant corrections and
additions over earlier open-source Bijoy converters that served as
inspiration.

### Added
- `convertBijoyToUnicode(src)` — string-level Bijoy → Unicode conversion.
- `bijoy2unicode/docx` subpath: `convertDocx`, `convertOdt`, `convertRtf`,
  `convertHtml`, `convertTxt`, `convertFile`.
- Strict font-aware detection for `.docx` with full inheritance chain
  (run → run-style → paragraph → paragraph-style → docDefaults).
- Helpers: `looksLikeBijoy`, `hasBengaliUnicode`, `shouldConvertAsBijoy`,
  `scanUnmapped`, `isSuspiciousLeftover`, `describeCodepoint`.
- Trailing-© reph reorder so `Kg©KZ©vi` → `কর্মকর্তার`.
- `Í` (U+00CD) prefix-pair handling so `we¯ÍvwiZ` → `বিস্তারিত`.
- `iæ → রু` multi-byte rule with correct ordering before single-byte `æ → ু`.
- `ÿ → ক্ষ` mapping (alternate Sutonny MJ encoding).
- Precomposed nukta letters (ড়/ঢ়/য়) preserved per Word/Office convention.
- Bigram-based Bijoy detection plus English-word lookup for ambiguous
  low-ASCII runs.
- ESM + CJS dual builds with TypeScript declaration files.
