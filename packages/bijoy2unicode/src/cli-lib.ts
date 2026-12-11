/**
 * CLI implementation for `bijoy2unicode`.
 *
 * String and document conversion go through the existing public helpers
 * (`convertBijoyToUnicode`, `convertTxt`, `convertDocx`, and the other
 * document converters). This module only adds argument parsing, batch
 * file I/O, and the `--check` report.
 */

import { readFileSync } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { extname, isAbsolute, join, dirname, basename, relative, resolve, sep } from "node:path";
import { Readable, Writable } from "node:stream";
import JSZip from "jszip";
import {
  convertBijoyToUnicode,
  describeCodepoint,
  hasBengaliUnicode,
  looksLikeBijoy,
  scanUnmapped,
} from "./core.js";
import { convertDocx, convertOdt, convertRtf, convertTxt } from "./docx.js";

export const SUPPORTED_EXTENSIONS = [
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".docx",
  ".odt",
  ".rtf",
  ".html",
  ".htm",
] as const;

const SUPPORTED_SET = new Set<string>(SUPPORTED_EXTENSIONS);
const BINARY_EXTENSIONS = new Set([".docx", ".odt"]);

export class UsageError extends Error {
  readonly exitCode = 2 as const;
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export class ConvertError extends Error {
  readonly exitCode = 1 as const;
  constructor(message: string) {
    super(message);
    this.name = "ConvertError";
  }
}

export interface CliIo {
  stdin: Readable;
  stdout: Writable;
  stderr: Writable;
  cwd: string;
}

export interface ConvertArgs {
  check: boolean;
  force: boolean;
  out?: string;
  dir?: string;
  outDir?: string;
  file?: string;
}

export type ParseResult =
  | { ok: true; mode: "help" }
  | { ok: true; mode: "version" }
  | { ok: true; mode: "convert"; args: ConvertArgs }
  | { ok: false; error: string };

interface RawArgs {
  help: boolean;
  version: boolean;
  check: boolean;
  force: boolean;
  out?: string;
  dir?: string;
  outDir?: string;
  file?: string;
}

export function packageVersion(): string {
  const url = new URL("../package.json", import.meta.url);
  const pkg = JSON.parse(readFileSync(url, "utf8")) as { version: string };
  return pkg.version;
}

export function usage(): string {
  const version = packageVersion();
  return `bijoy2unicode ${version} — convert Bijoy / Sutonny MJ Bangla to Unicode

Usage:
  bijoy2unicode <file> [--out <path>] [--check] [--force]
  bijoy2unicode --dir <inputDir> --out-dir <outputDir> [--check] [--force]
  echo "..." | bijoy2unicode [--check] [--force]

Options:
  --out <path>       Write to this file instead of stdout
  --dir <dir>        Convert supported files under a directory
  --out-dir <dir>    Output directory for --dir (folders are kept)
  --check            Report leftover Bijoy characters and exit 1 if any
  --force            Also convert text that has no Bijoy-only bytes
  -h, --help         Show this help
  -v, --version      Show the version

Inputs:
  ${SUPPORTED_EXTENSIONS.join(" ")} or stdin
  Stdin is plain text. .csv and .json keep their structure.
  .docx uses font-aware conversion, so English in a Latin font stays put.
  A .docx or .odt with no --out is written to stdout when stdout is piped,
  and to <name>-unicode.<ext> when stdout is a terminal.

Exit codes:
  0  converted, or --check found no leftover Bijoy characters
  1  leftover Bijoy characters, or a file failed to convert
  2  invalid usage

Examples:
  echo "Avgvi †mvbvi evsjv" | npx bijoy2unicode
  npx bijoy2unicode notes.txt --out notes-unicode.txt
  npx bijoy2unicode form.docx --out form-unicode.docx
  npx bijoy2unicode --check data.txt
  npx bijoy2unicode --dir ./in --out-dir ./out
`;
}

function hasFlag(argv: string[], names: readonly string[]): boolean {
  for (const token of argv) {
    if (token === "--") return false;
    if (names.includes(token)) return true;
  }
  return false;
}

export function parseArgs(argv: string[]): ParseResult {
  if (hasFlag(argv, ["-h", "--help"])) return { ok: true, mode: "help" };
  if (hasFlag(argv, ["-v", "--version"])) return { ok: true, mode: "version" };

  const raw: RawArgs = { help: false, version: false, check: false, force: false };
  const positionals: string[] = [];

  const takeValue = (flag: string, index: number): { value: string; next: number } => {
    const token = argv[index]!;
    if (token.startsWith(`${flag}=`)) {
      const value = token.slice(flag.length + 1);
      if (!value) throw new UsageError(`${flag} needs a path`);
      return { value, next: index };
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("-")) {
      throw new UsageError(`${flag} needs a path`);
    }
    return { value, next: index + 1 };
  };

  const assign = (key: "out" | "dir" | "outDir", value: string) => {
    if (raw[key] !== undefined) throw new UsageError(`duplicate ${key === "outDir" ? "--out-dir" : "--" + key}`);
    raw[key] = value;
  };

  try {
    for (let i = 0; i < argv.length; i++) {
      const token = argv[i]!;
      if (token === "--") {
        positionals.push(...argv.slice(i + 1));
        break;
      }
      if (token === "-h" || token === "--help") {
        raw.help = true;
        continue;
      }
      if (token === "-v" || token === "--version") {
        raw.version = true;
        continue;
      }
      if (token === "--check") {
        raw.check = true;
        continue;
      }
      if (token === "--force") {
        raw.force = true;
        continue;
      }
      if (token === "--out" || token.startsWith("--out=")) {
        const taken = takeValue("--out", i);
        assign("out", taken.value);
        i = taken.next;
        continue;
      }
      if (token === "--dir" || token.startsWith("--dir=")) {
        const taken = takeValue("--dir", i);
        assign("dir", taken.value);
        i = taken.next;
        continue;
      }
      if (token === "--out-dir" || token.startsWith("--out-dir=")) {
        const taken = takeValue("--out-dir", i);
        assign("outDir", taken.value);
        i = taken.next;
        continue;
      }
      if (token.startsWith("-")) {
        throw new UsageError(`unknown option ${token}`);
      }
      positionals.push(token);
    }
  } catch (err) {
    if (raw.help && err instanceof UsageError) {
      return { ok: true, mode: "help" };
    }
    if (err instanceof UsageError) return { ok: false, error: err.message };
    throw err;
  }

  if (raw.help) return { ok: true, mode: "help" };
  if (raw.version) return { ok: true, mode: "version" };

  if (positionals.length > 1) {
    return { ok: false, error: "only one input file is allowed" };
  }
  raw.file = positionals[0];
  if (raw.file && raw.dir) {
    return { ok: false, error: "pass a file or --dir, not both" };
  }
  if (raw.dir && !raw.outDir) {
    return { ok: false, error: "--dir needs --out-dir <path>" };
  }
  if (raw.outDir && !raw.dir) {
    return { ok: false, error: "--out-dir needs --dir <path>" };
  }
  if (raw.dir && raw.out) {
    return { ok: false, error: "--out cannot be used with --dir; use --out-dir" };
  }

  const args: ConvertArgs = {
    check: raw.check,
    force: raw.force,
    out: raw.out,
    dir: raw.dir,
    outDir: raw.outDir,
    file: raw.file,
  };
  return { ok: true, mode: "convert", args };
}

/** Convert one string the same way a `.txt` line is converted. */
export function convertSegment(text: string, force: boolean): string {
  if (!text) return text;
  if (hasBengaliUnicode(text)) return text;
  if (force || looksLikeBijoy(text)) return convertBijoyToUnicode(text);
  return text;
}

function convertBlock(text: string, force: boolean): string {
  return text.replace(/[^\r\n]+/g, (line) => convertSegment(line, force));
}

/**
 * Windows-1252 bytes 0x80–0x9F. Node's `TextDecoder("windows-1252")` leaves
 * these as U+0080–U+009F on some ICU builds (Node 20), so Bijoy's dagger
 * byte never becomes U+2020. This is the same table `docx.ts` uses for RTF.
 */
const CP1252_C1 = [
  0x20ac, 0x0081, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021,
  0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x008d, 0x017d, 0x008f,
  0x0090, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x009d, 0x017e, 0x0178,
];

function cp1252Byte(byte: number): string {
  if (byte >= 0x80 && byte <= 0x9f) return String.fromCharCode(CP1252_C1[byte - 0x80]!);
  return String.fromCharCode(byte);
}

function decodeWindows1252(buf: Uint8Array): string {
  let out = "";
  for (const byte of buf) out += cp1252Byte(byte);
  return out;
}

/**
 * Decode a Bijoy text file. Valid UTF-8 is used as-is. Bytes that are not
 * UTF-8 are read as Windows-1252, which is how legacy Bijoy editors saved
 * `.txt` files.
 */
export function decodeInput(buf: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return decodeWindows1252(buf);
  }
}

export function convertCsv(text: string, force: boolean): string {
  interface Field {
    value: string;
    quoted: boolean;
  }
  interface Record {
    fields: Field[];
    sep: string;
  }

  const records: Record[] = [];
  let i = 0;
  const len = text.length;

  while (i < len) {
    const fields: Field[] = [];
    let sep = "";
    for (;;) {
      if (i >= len) break;
      if (text[i] === '"') {
        i += 1;
        let value = "";
        while (i < len) {
          if (text[i] === '"') {
            if (text[i + 1] === '"') {
              value += '"';
              i += 2;
              continue;
            }
            i += 1;
            break;
          }
          value += text[i];
          i += 1;
        }
        fields.push({ value, quoted: true });
      } else {
        let value = "";
        while (i < len && text[i] !== "," && text[i] !== "\n" && text[i] !== "\r") {
          value += text[i];
          i += 1;
        }
        fields.push({ value, quoted: false });
      }

      if (i < len && text[i] === ",") {
        i += 1;
        if (i >= len) fields.push({ value: "", quoted: false });
        continue;
      }
      if (i < len && (text[i] === "\n" || text[i] === "\r")) {
        if (text[i] === "\r" && text[i + 1] === "\n") {
          sep = "\r\n";
          i += 2;
        } else {
          sep = text[i]!;
          i += 1;
        }
      }
      break;
    }
    records.push({ fields, sep });
  }

  return records
    .map((record) => {
      const line = record.fields
        .map((field) => serializeCsvField(convertSegment(field.value, force), field.quoted))
        .join(",");
      return line + record.sep;
    })
    .join("");
}

function serializeCsvField(value: string, quoted: boolean): string {
  if (quoted || /[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function convertJson(text: string, force: boolean): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ConvertError(`invalid JSON: ${message}`);
  }
  const indent = detectIndent(text);
  let out = JSON.stringify(walkJson(data, force), null, indent);
  if (text.endsWith("\n")) out += "\n";
  return out;
}

function walkJson(value: unknown, force: boolean): unknown {
  if (typeof value === "string") return convertSegment(value, force);
  if (Array.isArray(value)) return value.map((item) => walkJson(item, force));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = Object.create(null);
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[convertSegment(key, force)] = walkJson(val, force);
    }
    return out;
  }
  return value;
}

function detectIndent(text: string): number | string | undefined {
  if (!text.includes("\n")) return undefined;
  const tab = text.match(/\n(\t+)/);
  if (tab) return "\t";
  const space = text.match(/\n( +)/);
  if (space) return space[1]!.length;
  return undefined;
}

/** Convert HTML text nodes. `<script>` and `<style>` contents are kept. */
export function convertHtmlSource(html: string, force: boolean): string {
  const pieces: string[] = [];
  const re = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    pieces.push(convertHtmlFragment(html.slice(last, match.index), force));
    pieces.push(match[0]);
    last = match.index + match[0].length;
  }
  pieces.push(convertHtmlFragment(html.slice(last), force));
  return pieces.join("");
}

function convertHtmlFragment(fragment: string, force: boolean): string {
  if (!fragment.includes("<")) return convertBlock(fragment, force);
  let out = fragment.replace(
    />([^<]*)</g,
    (_full, text: string) => `>${convertBlock(text, force)}<`
  );
  out = out.replace(/^([^<]+)/, (_full, text: string) => convertBlock(text, force));
  return out;
}

export function formatCheckReport(label: string, leftovers: Map<string, number>): string {
  const lines = [`${label}: leftover Bijoy characters`];
  const entries = [...leftovers.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return (a[0].codePointAt(0) ?? 0) - (b[0].codePointAt(0) ?? 0);
  });
  for (const [ch, count] of entries) {
    const cp = ch.codePointAt(0) ?? 0;
    const printable = cp >= 0x20 && cp !== 0x7f && !(cp >= 0x80 && cp < 0xa0);
    const glyph = printable ? ` ${JSON.stringify(ch)}` : "";
    lines.push(`  ${describeCodepoint(ch)}${glyph} ×${count}`);
  }
  return lines.join("\n");
}

export interface Converted {
  body: Buffer;
  checkText: string;
}

export async function convertBuffer(
  filename: string,
  input: Buffer,
  force: boolean
): Promise<Converted> {
  const ext = extname(filename).toLowerCase();
  if (!SUPPORTED_SET.has(ext)) {
    const shown = ext || "(none)";
    throw new UsageError(
      `unsupported file type ${shown}. Supported: ${SUPPORTED_EXTENSIONS.join(" ")}`
    );
  }
  try {
    switch (ext) {
      case ".txt":
      case ".md":
        return convertPlain(decodeInput(input), force);
      case ".csv": {
        const out = convertCsv(decodeInput(input), force);
        return { body: Buffer.from(out, "utf8"), checkText: out };
      }
      case ".json": {
        const out = convertJson(decodeInput(input), force);
        return { body: Buffer.from(out, "utf8"), checkText: out };
      }
      case ".html":
      case ".htm": {
        const out = convertHtmlSource(decodeInput(input), force);
        return { body: Buffer.from(out, "utf8"), checkText: out };
      }
      case ".docx":
        return convertZipDocument(input, force, "docx");
      case ".odt":
        return convertZipDocument(input, force, "odt");
      case ".rtf":
        return convertRtfBuffer(input, force);
      default:
        throw new UsageError(
          `unsupported file type ${ext}. Supported: ${SUPPORTED_EXTENSIONS.join(" ")}`
        );
    }
  } catch (err) {
    if (err instanceof UsageError || err instanceof ConvertError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new ConvertError(`could not convert ${basename(filename)}: ${message}`);
  }
}

function blobFromBuffer(input: Buffer): Blob {
  const bytes = new Uint8Array(input.byteLength);
  bytes.set(input);
  return new Blob([bytes]);
}

async function convertPlain(text: string, force: boolean): Promise<Converted> {
  const blob = await convertTxt(new Blob([text]), { force });
  const out = await blob.text();
  return { body: Buffer.from(out, "utf8"), checkText: out };
}

async function convertZipDocument(
  input: Buffer,
  force: boolean,
  kind: "docx" | "odt"
): Promise<Converted> {
  const blob =
    kind === "docx"
      ? await convertDocx(blobFromBuffer(input), { force })
      : await convertOdt(blobFromBuffer(input), { force });
  const body = Buffer.from(await blob.arrayBuffer());
  const checkText = kind === "docx" ? await docxCheckText(body) : await odtCheckText(body);
  return { body, checkText };
}

async function convertRtfBuffer(input: Buffer, force: boolean): Promise<Converted> {
  const blob = await convertRtf(blobFromBuffer(input), { force });
  const out = await blob.text();
  return { body: Buffer.from(out, "utf8"), checkText: rtfCheckText(out) };
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

async function docxCheckText(body: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(body);
  const parts = [
    /^word\/document\.xml$/,
    /^word\/header\d*\.xml$/,
    /^word\/footer\d*\.xml$/,
    /^word\/footnotes\.xml$/,
    /^word\/endnotes\.xml$/,
    /^word\/comments\.xml$/,
    /^word\/glossary\/document\.xml$/,
  ];
  let text = "";
  for (const name of Object.keys(zip.files)) {
    if (!parts.some((re) => re.test(name))) continue;
    const xml = await zip.file(name)!.async("string");
    const re = /<w:(?:t|instrText)(?:\s[^>]*)?>([\s\S]*?)<\/w:(?:t|instrText)>/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(xml))) {
      text += decodeXml(match[1] ?? "");
      text += "\n";
    }
  }
  return text;
}

async function odtCheckText(body: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(body);
  const entry = zip.file("content.xml");
  if (!entry) return "";
  const xml = await entry.async("string");
  return decodeXml(xml.replace(/<[^>]+>/g, "\n"));
}

function rtfCheckText(rtf: string): string {
  return rtf
    .replace(/\\'([0-9a-fA-F]{2})/g, (_full, hex: string) =>
      cp1252Byte(Number.parseInt(hex, 16))
    )
    .replace(/\\u(-?\d+)\??/g, (_full, num: string) => {
      let code = Number(num);
      if (code < 0) code += 0x10000;
      return String.fromCharCode(code);
    });
}

function streamIsTTY(stream: Readable | Writable): boolean {
  return Boolean((stream as { isTTY?: boolean }).isTTY);
}

function writeStream(stream: Writable, data: string | Buffer): Promise<void> {
  return new Promise((resolveWrite, reject) => {
    const done = (err?: Error | null) => (err ? reject(err) : resolveWrite());
    if (typeof data === "string") stream.write(data, "utf8", done);
    else stream.write(data, done);
  });
}

function readStream(stream: Readable): Promise<Buffer> {
  return new Promise((resolveRead, reject) => {
    const chunks: Buffer[] = [];
    const onData = (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk));
    };
    const onEnd = () => {
      cleanup();
      resolveRead(Buffer.concat(chunks));
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      stream.off("data", onData);
      stream.off("end", onEnd);
      stream.off("error", onError);
    };
    stream.on("data", onData);
    stream.on("end", onEnd);
    stream.on("error", onError);
  });
}

function displayPath(cwd: string, target: string): string {
  const rel = relative(cwd, target);
  if (!rel || rel.startsWith("..") || isAbsolute(rel)) return target;
  return rel;
}

function siblingUnicodePath(inputPath: string): string {
  const base = basename(inputPath);
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  return join(dirname(inputPath), `${stem}-unicode${ext}`);
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}

async function pathStat(target: string): Promise<import("node:fs").Stats | undefined> {
  try {
    return await stat(target);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return undefined;
    throw err;
  }
}

export async function run(argv: string[], io?: Partial<CliIo>): Promise<number> {
  const streams: CliIo = {
    stdin: io?.stdin ?? process.stdin,
    stdout: io?.stdout ?? process.stdout,
    stderr: io?.stderr ?? process.stderr,
    cwd: io?.cwd ?? process.cwd(),
  };
  try {
    return await dispatch(argv, streams);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await writeStream(streams.stderr, `bijoy2unicode: ${message}\n`);
    if (err instanceof UsageError) return err.exitCode;
    return 1;
  }
}

async function dispatch(argv: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    await writeStream(io.stderr, `bijoy2unicode: ${parsed.error}\n`);
    await writeStream(io.stderr, "Run bijoy2unicode --help for usage.\n");
    return 2;
  }
  if (parsed.mode === "help") {
    await writeStream(io.stdout, usage());
    return 0;
  }
  if (parsed.mode === "version") {
    await writeStream(io.stdout, `${packageVersion()}\n`);
    return 0;
  }

  const args = parsed.args;
  if (args.dir) return convertDirectory(args, io);
  if (args.file) return convertFileArg(args, io);

  if (streamIsTTY(io.stdin)) {
    await writeStream(io.stdout, usage());
    return 0;
  }
  const input = await readStream(io.stdin);
  const converted = await convertPlain(decodeInput(input), args.force);
  return emitOne(converted, "<stdin>", args, io, undefined);
}

async function convertFileArg(args: ConvertArgs, io: CliIo): Promise<number> {
  const inputPath = resolve(io.cwd, args.file!);
  const info = await pathStat(inputPath);
  if (!info) throw new ConvertError(`no such file: ${args.file}`);
  if (!info.isFile()) throw new UsageError(`${args.file} is not a file`);
  const input = await readFile(inputPath);
  const converted = await convertBuffer(inputPath, input, args.force);
  return emitOne(converted, args.file!, args, io, inputPath);
}

async function emitOne(
  converted: Converted,
  label: string,
  args: ConvertArgs,
  io: CliIo,
  inputPath: string | undefined
): Promise<number> {
  const ext = inputPath ? extname(inputPath).toLowerCase() : ".txt";
  let outFile: string | undefined;
  if (args.out) {
    outFile = resolve(io.cwd, args.out);
  } else if (inputPath && BINARY_EXTENSIONS.has(ext) && streamIsTTY(io.stdout)) {
    outFile = siblingUnicodePath(inputPath);
  }
  if (outFile && inputPath && resolve(outFile) === resolve(inputPath)) {
    throw new UsageError("refusing to overwrite the input file");
  }
  if (outFile) {
    await mkdir(dirname(outFile), { recursive: true });
    await writeFile(outFile, converted.body);
    await writeStream(io.stderr, `bijoy2unicode: wrote ${displayPath(io.cwd, outFile)}\n`);
  } else {
    await writeStream(io.stdout, converted.body);
  }
  return reportCheck(label, converted.checkText, args.check, io);
}

async function reportCheck(
  label: string,
  checkText: string,
  check: boolean,
  io: CliIo
): Promise<number> {
  if (!check) return 0;
  const leftovers = scanUnmapped(checkText);
  if (leftovers.size === 0) {
    await writeStream(io.stderr, "bijoy2unicode: no leftover Bijoy characters\n");
    return 0;
  }
  await writeStream(io.stderr, `${formatCheckReport(label, leftovers)}\n`);
  return 1;
}

async function convertDirectory(args: ConvertArgs, io: CliIo): Promise<number> {
  const dir = resolve(io.cwd, args.dir!);
  const outDir = resolve(io.cwd, args.outDir!);
  if (resolve(dir) === resolve(outDir)) {
    throw new UsageError("refusing to write --out-dir onto --dir");
  }
  const dirInfo = await pathStat(dir);
  if (!dirInfo) throw new ConvertError(`no such directory: ${args.dir}`);
  if (!dirInfo.isDirectory()) throw new UsageError(`${args.dir} is not a directory`);

  const files = await collectFiles(dir, outDir);
  if (files.length === 0) {
    await writeStream(io.stderr, `bijoy2unicode: no supported files in ${args.dir}\n`);
    return 0;
  }

  let failed = 0;
  let dirty = 0;
  for (const file of files) {
    const rel = relative(dir, file);
    const dest = join(outDir, rel);
    if (resolve(dest) === resolve(file)) {
      failed += 1;
      await writeStream(io.stderr, `bijoy2unicode: ${rel}: refusing to overwrite the input file\n`);
      continue;
    }
    try {
      const input = await readFile(file);
      const converted = await convertBuffer(file, input, args.force);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, converted.body);
      if (args.check) {
        const leftovers = scanUnmapped(converted.checkText);
        if (leftovers.size > 0) {
          dirty += 1;
          await writeStream(io.stderr, `${formatCheckReport(rel, leftovers)}\n`);
        }
      }
    } catch (err) {
      failed += 1;
      const message = err instanceof Error ? err.message : String(err);
      await writeStream(io.stderr, `bijoy2unicode: ${rel}: ${message}\n`);
    }
  }

  const convertedCount = files.length - failed;
  const noun = convertedCount === 1 ? "file" : "files";
  await writeStream(
    io.stderr,
    `bijoy2unicode: converted ${convertedCount} ${noun} to ${displayPath(io.cwd, outDir)}\n`
  );
  if (args.check && failed === 0 && dirty === 0) {
    await writeStream(io.stderr, "bijoy2unicode: no leftover Bijoy characters\n");
  }
  if (failed > 0 || (args.check && dirty > 0)) return 1;
  return 0;
}

async function collectFiles(dir: string, outDir: string): Promise<string[]> {
  const found: string[] = [];
  const walk = async (current: string): Promise<void> => {
    if (isInside(outDir, current)) return;
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const target = join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        await walk(target);
        continue;
      }
      if (entry.isFile() && SUPPORTED_SET.has(extname(entry.name).toLowerCase())) {
        found.push(target);
      }
    }
  };
  await walk(dir);
  found.sort();
  return found;
}
