import { test } from "node:test";
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable, Writable } from "node:stream";
import JSZip from "jszip";
import {
  convertCsv,
  convertHtmlSource,
  convertJson,
  convertSegment,
  decodeInput,
  formatCheckReport,
  parseArgs,
  run,
} from "../src/cli-lib.ts";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const CLI = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    version: string;
  }
).version;

const BIJOY = "Avgvi †mvbvi evsjv";
const UNICODE = "আমার সোনার বাংলা";

interface CliResult {
  code: number;
  stdout: Buffer;
  stderr: string;
}

function runCli(args: string[], input?: Buffer | string): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", CLI, ...args], {
      cwd: PKG,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`CLI timed out: bijoy2unicode ${args.join(" ")}`));
    }, 20000);
    child.stdout.on("data", (chunk: Buffer) => out.push(Buffer.from(chunk)));
    child.stderr.on("data", (chunk: Buffer) => err.push(Buffer.from(chunk)));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        code: code ?? 1,
        stdout: Buffer.concat(out),
        stderr: Buffer.concat(err).toString("utf8"),
      });
    });
    if (input !== undefined) child.stdin.write(input);
    child.stdin.end();
  });
}

class MemWriter extends Writable {
  chunks: Buffer[] = [];
  isTTY: boolean;
  constructor(isTTY = false) {
    super();
    this.isTTY = isTTY;
  }
  override _write(
    chunk: Buffer | string,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void
  ): void {
    this.chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk));
    callback();
  }
  text(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "bijoy2unicode-"));
}

async function makeDocx(runs: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${runs}</w:body>
</w:document>`
  );
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

const DOCX_RUNS = `
<w:p>
  <w:r>
    <w:rPr><w:rFonts w:ascii="SutonnyMJ" w:hAnsi="SutonnyMJ" w:cs="SutonnyMJ"/></w:rPr>
    <w:t xml:space="preserve">${BIJOY}</w:t>
  </w:r>
</w:p>
<w:p>
  <w:r>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr>
    <w:t>Hello world</w:t>
  </w:r>
</w:p>`;

test("cli entry starts with a node shebang", () => {
  const src = readFileSync(CLI, "utf8");
  assert.equal(src.startsWith("#!/usr/bin/env node\n"), true);
});

test("parseArgs accepts the supported shapes", () => {
  assert.equal(parseArgs(["--help"]).ok && parseArgs(["--help"]).mode, "help");
  assert.equal(parseArgs(["-h"]).mode, "help");
  assert.equal(parseArgs(["--version"]).mode, "version");
  assert.equal(parseArgs(["-v"]).mode, "version");
  assert.equal(parseArgs(["--bogus", "--help"]).mode, "help");

  const file = parseArgs(["notes.txt", "--out", "out.txt", "--check", "--force"]);
  assert.equal(file.ok, true);
  if (file.ok && file.mode === "convert") {
    assert.equal(file.args.file, "notes.txt");
    assert.equal(file.args.out, "out.txt");
    assert.equal(file.args.check, true);
    assert.equal(file.args.force, true);
  }

  const eq = parseArgs(["notes.txt", "--out=out.txt"]);
  assert.equal(eq.mode, "convert");
  if (eq.ok && eq.mode === "convert") assert.equal(eq.args.out, "out.txt");

  const dirArgs = parseArgs(["--dir=in", "--out-dir=out"]);
  assert.equal(dirArgs.mode, "convert");
  if (dirArgs.ok && dirArgs.mode === "convert") {
    assert.equal(dirArgs.args.dir, "in");
    assert.equal(dirArgs.args.outDir, "out");
  }

  const dashed = parseArgs(["--", "--odd.txt"]);
  assert.equal(dashed.ok, true);
  if (dashed.ok && dashed.mode === "convert") assert.equal(dashed.args.file, "--odd.txt");
});

test("parseArgs rejects invalid combinations", () => {
  assert.equal(parseArgs(["--nope"]).ok, false);
  assert.match(parseArgs(["--dir", "in"]).ok ? "" : (parseArgs(["--dir", "in"]) as { error: string }).error, /--out-dir/);
  assert.match(
    (parseArgs(["--out-dir", "out"]) as { error: string }).error,
    /--dir/
  );
  assert.match((parseArgs(["a.txt", "b.txt"]) as { error: string }).error, /one input file/);
  assert.match(
    (parseArgs(["a.txt", "--dir", "in", "--out-dir", "out"]) as { error: string }).error,
    /not both/
  );
  assert.match(
    (parseArgs(["--dir", "in", "--out-dir", "out", "--out", "x"]) as { error: string }).error,
    /--out cannot/
  );
  assert.match((parseArgs(["--out"]) as { error: string }).error, /--out needs a path/);
});

test("convertSegment leaves English and converts Bijoy", () => {
  assert.equal(convertSegment("Hello world", false), "Hello world");
  assert.equal(convertSegment(BIJOY, false), UNICODE);
  assert.equal(convertSegment("evsjv", false), "evsjv");
  assert.equal(convertSegment("evsjv", true), "বাংলা");
  assert.equal(convertSegment("আমার", false), "আমার");
});

test("convertCsv converts Bijoy fields and keeps quoting", () => {
  const input = `name,phrase\n"Hello, friend","${BIJOY}"\nplain,Hello\n`;
  const out = convertCsv(input, false);
  assert.equal(out, `name,phrase\n"Hello, friend","${UNICODE}"\nplain,Hello\n`);
});

test("convertJson converts string values and keeps structure", () => {
  const input = `{\n  "title": "${BIJOY}",\n  "note": "Hello",\n  "n": 3\n}\n`;
  const out = convertJson(input, false);
  const parsed = JSON.parse(out) as { title: string; note: string; n: number };
  assert.equal(parsed.title, UNICODE);
  assert.equal(parsed.note, "Hello");
  assert.equal(parsed.n, 3);
  assert.match(out, /\n {2}"title"/);
  assert.equal(convertJson(`{"title":"${BIJOY}"}`, false), `{"title":"${UNICODE}"}`);
  assert.throws(() => convertJson("{", false), /invalid JSON/);
});

test("convertHtmlSource converts text nodes and skips scripts", () => {
  const html = `<p>${BIJOY}</p><script>Avgvi †mvbvi</script><p>Hello</p>`;
  const out = convertHtmlSource(html, false);
  assert.match(out, new RegExp(`<p>${UNICODE}</p>`));
  assert.match(out, /<script>Avgvi †mvbvi<\/script>/);
  assert.match(out, /<p>Hello<\/p>/);
});

test("decodeInput reads Windows-1252 Bijoy text", () => {
  const buf = Buffer.concat([
    Buffer.from("Avgvi ", "ascii"),
    Buffer.from([0x86]),
    Buffer.from("mvbvi evsjv", "ascii"),
  ]);
  assert.equal(decodeInput(buf), BIJOY);
  assert.equal(decodeInput(Buffer.from(`${BIJOY}\n`, "utf8")), `${BIJOY}\n`);
});

test("formatCheckReport lists codepoints", () => {
  const report = formatCheckReport("data.txt", new Map([["\u0090", 1]]));
  assert.match(report, /data\.txt: leftover Bijoy characters/);
  assert.match(report, /U\+0090 ×1/);
});

test("run() prints help and version without touching the process", async () => {
  const helpOut = new MemWriter();
  const helpErr = new MemWriter();
  const helpCode = await run(["--help"], { stdout: helpOut, stderr: helpErr, cwd: PKG });
  assert.equal(helpCode, 0);
  assert.match(helpOut.text(), /--check/);
  assert.match(helpOut.text(), /--dir/);
  assert.match(helpOut.text(), /--out-dir/);
  assert.match(helpOut.text(), new RegExp(VERSION));
  assert.equal(helpErr.text(), "");

  const verOut = new MemWriter();
  const verCode = await run(["-v"], { stdout: verOut, stderr: new MemWriter(), cwd: PKG });
  assert.equal(verCode, 0);
  assert.equal(verOut.text(), `${VERSION}\n`);
});

test("run() writes a .docx beside the input when stdout is a terminal", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "form.docx");
    await writeFile(input, await makeDocx(DOCX_RUNS));
    const stdout = new MemWriter(true);
    const stderr = new MemWriter();
    const code = await run([input], {
      stdin: Readable.from([]),
      stdout,
      stderr,
      cwd: dir,
    });
    assert.equal(code, 0);
    assert.equal(stdout.text(), "");
    assert.match(stderr.text(), /wrote form-unicode\.docx/);
    const xml = await JSZip.loadAsync(await readFile(join(dir, "form-unicode.docx"))).then((zip) =>
      zip.file("word/document.xml")!.async("string")
    );
    assert.match(xml, new RegExp(UNICODE));
    assert.match(xml, /Hello world/);
    assert.equal(xml.includes("Avgvi"), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("--help and --version from the process", async () => {
  const help = await runCli(["--help"]);
  assert.equal(help.code, 0);
  assert.match(help.stdout.toString("utf8"), /bijoy2unicode/);
  assert.match(help.stdout.toString("utf8"), /--check/);
  assert.match(help.stdout.toString("utf8"), /--out-dir/);
  assert.match(help.stdout.toString("utf8"), /echo "Avgvi †mvbvi evsjv"/);
  assert.equal(help.stderr, "");

  const version = await runCli(["--version"]);
  assert.equal(version.code, 0);
  assert.equal(version.stdout.toString("utf8"), `${VERSION}\n`);
  assert.equal(version.stderr, "");

  const short = await runCli(["-h"]);
  assert.equal(short.code, 0);
  assert.match(short.stdout.toString("utf8"), /--force/);
  const shortVersion = await runCli(["-v"]);
  assert.equal(shortVersion.stdout.toString("utf8"), `${VERSION}\n`);
});

test("stdin/stdout converts a Bijoy phrase", async () => {
  const result = await runCli([], `${BIJOY}\n`);
  assert.equal(result.code, 0);
  assert.equal(result.stdout.toString("utf8"), `${UNICODE}\n`);
});

test("a .txt file converts on stdout and with --out", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "notes.txt");
    await writeFile(input, `${BIJOY}\n`, "utf8");
    const piped = await runCli([input]);
    assert.equal(piped.code, 0);
    assert.equal(piped.stdout.toString("utf8"), `${UNICODE}\n`);

    const out = join(dir, "nested", "notes-unicode.txt");
    const written = await runCli([input, "--out", out]);
    assert.equal(written.code, 0);
    assert.equal(written.stdout.toString("utf8"), "");
    assert.match(written.stderr, /wrote/);
    assert.equal(await readFile(out, "utf8"), `${UNICODE}\n`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Windows-1252 .txt and .md files convert", async () => {
  const dir = await tempDir();
  try {
    const txt = join(dir, "legacy.TXT");
    await writeFile(
      txt,
      Buffer.concat([
        Buffer.from("Avgvi ", "ascii"),
        Buffer.from([0x86]),
        Buffer.from("mvbvi evsjv\n", "ascii"),
      ])
    );
    const txtResult = await runCli([txt]);
    assert.equal(txtResult.code, 0);
    assert.equal(txtResult.stdout.toString("utf8"), `${UNICODE}\n`);

    const md = join(dir, "page.md");
    await writeFile(md, `# ${BIJOY}\n\nHello\n`, "utf8");
    const mdResult = await runCli([md]);
    assert.equal(mdResult.code, 0);
    assert.equal(mdResult.stdout.toString("utf8"), `# ${UNICODE}\n\nHello\n`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test(".csv and .json files keep structure", async () => {
  const dir = await tempDir();
  try {
    const csv = join(dir, "sheet.csv");
    await writeFile(csv, `name,phrase\nHello,"${BIJOY}"\n`, "utf8");
    const csvResult = await runCli([csv]);
    assert.equal(csvResult.code, 0);
    assert.equal(csvResult.stdout.toString("utf8"), `name,phrase\nHello,"${UNICODE}"\n`);

    const json = join(dir, "data.json");
    await writeFile(json, `{"title":"${BIJOY}","note":"Hello"}\n`, "utf8");
    const jsonResult = await runCli([json]);
    assert.equal(jsonResult.code, 0);
    const parsed = JSON.parse(jsonResult.stdout.toString("utf8")) as {
      title: string;
      note: string;
    };
    assert.equal(parsed.title, UNICODE);
    assert.equal(parsed.note, "Hello");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("English text is not converted unless --force is set", async () => {
  const plain = await runCli([], "Hello, world!\n");
  assert.equal(plain.code, 0);
  assert.equal(plain.stdout.toString("utf8"), "Hello, world!\n");

  const forced = await runCli(["--force"], "evsjv\n");
  assert.equal(forced.code, 0);
  assert.equal(forced.stdout.toString("utf8"), "বাংলা\n");
});

test(".docx conversion reuses font-aware document conversion", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "form.docx");
    const out = join(dir, "form-unicode.docx");
    await writeFile(input, await makeDocx(DOCX_RUNS));
    const result = await runCli([input, "--out", out]);
    assert.equal(result.code, 0);
    assert.match(result.stderr, /wrote/);
    const xml = await JSZip.loadAsync(await readFile(out)).then((zip) =>
      zip.file("word/document.xml")!.async("string")
    );
    assert.match(xml, new RegExp(UNICODE));
    assert.match(xml, /Hello world/);
    assert.equal(xml.includes("Avgvi"), false);
    assert.match(xml, /Nikosh/);

    const piped = await runCli([input]);
    assert.equal(piped.code, 0);
    assert.equal(piped.stdout.subarray(0, 2).toString("utf8"), "PK");
    const pipedXml = await JSZip.loadAsync(piped.stdout).then((zip) =>
      zip.file("word/document.xml")!.async("string")
    );
    assert.match(pipedXml, new RegExp(UNICODE));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test(".rtf conversion reuses the library converter", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "note.rtf");
    await writeFile(input, "{\\rtf1 Avgvi \\'86mvbvi evsjv}", "utf8");
    const result = await runCli([input]);
    assert.equal(result.code, 0);
    assert.match(result.stdout.toString("utf8"), /\\u2438\?/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("--check exits 0 when nothing is left over", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "clean.txt");
    await writeFile(input, `${BIJOY}\n`, "utf8");
    const result = await runCli([input, "--check"]);
    assert.equal(result.code, 0);
    assert.equal(result.stdout.toString("utf8"), `${UNICODE}\n`);
    assert.match(result.stderr, /no leftover Bijoy characters/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("--check exits 1 when unmapped Bijoy characters remain", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "dirty.txt");
    const out = join(dir, "dirty-unicode.txt");
    await writeFile(input, `${BIJOY} \u0090\n`, "utf8");
    const result = await runCli([input, "--check", "--out", out]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /dirty\.txt: leftover Bijoy characters/);
    assert.match(result.stderr, /U\+0090 ×1/);
    assert.equal(result.stdout.toString("utf8"), "");
    const written = await readFile(out, "utf8");
    assert.match(written, new RegExp(UNICODE));
    assert.equal(written.includes("\u0090"), true);

    const piped = await runCli(["--check"], `${BIJOY} \u0090\n`);
    assert.equal(piped.code, 1);
    assert.match(piped.stderr, /<stdin>: leftover Bijoy characters/);
    assert.match(piped.stdout.toString("utf8"), new RegExp(UNICODE));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("--dir converts a tree and --check fails the batch when one file is dirty", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "in");
    const out = join(dir, "out");
    await mkdir(join(input, "nested"), { recursive: true });
    await writeFile(join(input, "a.txt"), `${BIJOY}\n`, "utf8");
    await writeFile(join(input, "nested", "page.md"), `${BIJOY}\n`, "utf8");
    await writeFile(join(input, "data.json"), `{"title":"${BIJOY}"}\n`, "utf8");
    await writeFile(join(input, "sheet.csv"), `phrase\n"${BIJOY}"\n`, "utf8");
    await writeFile(join(input, "form.docx"), await makeDocx(DOCX_RUNS));
    await writeFile(join(input, "skip.pdf"), "leave me", "utf8");
    await writeFile(join(input, "dirty.txt"), `\u0090\n`, "utf8");

    const result = await runCli(["--dir", input, "--out-dir", out, "--check"]);
    assert.equal(result.code, 1);
    assert.equal(await readFile(join(out, "a.txt"), "utf8"), `${UNICODE}\n`);
    assert.equal(await readFile(join(out, "nested", "page.md"), "utf8"), `${UNICODE}\n`);
    assert.equal(
      JSON.parse(await readFile(join(out, "data.json"), "utf8")).title,
      UNICODE
    );
    assert.match(await readFile(join(out, "sheet.csv"), "utf8"), new RegExp(UNICODE));
    const xml = await JSZip.loadAsync(await readFile(join(out, "form.docx"))).then((zip) =>
      zip.file("word/document.xml")!.async("string")
    );
    assert.match(xml, new RegExp(UNICODE));
    assert.match(xml, /Hello world/);
    await assert.rejects(readFile(join(out, "skip.pdf")));
    assert.match(result.stderr, /dirty\.txt: leftover Bijoy characters/);
    assert.match(result.stderr, /converted 6 files/);
    assert.equal(result.stderr.includes("no leftover"), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("--dir with a clean tree exits 0", async () => {
  const dir = await tempDir();
  try {
    const input = join(dir, "in");
    const out = join(dir, "out");
    await mkdir(input, { recursive: true });
    await writeFile(join(input, "a.txt"), `${BIJOY}\n`, "utf8");
    const result = await runCli(["--dir", input, "--out-dir", out, "--check"]);
    assert.equal(result.code, 0);
    assert.match(result.stderr, /no leftover Bijoy characters/);
    assert.match(result.stderr, /converted 1 file/);
    assert.equal(await readFile(join(out, "a.txt"), "utf8"), `${UNICODE}\n`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("usage errors exit 2 and missing files exit 1", async () => {
  const unknown = await runCli(["--nope"]);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /unknown option --nope/);

  const missingDir = await runCli(["--dir", "in"]);
  assert.equal(missingDir.code, 2);
  assert.match(missingDir.stderr, /--out-dir/);

  const missingFile = await runCli(["missing-file.txt"]);
  assert.equal(missingFile.code, 1);
  assert.match(missingFile.stderr, /no such file/);

  const dir = await tempDir();
  try {
    const pdf = join(dir, "notes.pdf");
    await writeFile(pdf, "nope", "utf8");
    const bad = await runCli([pdf]);
    assert.equal(bad.code, 2);
    assert.match(bad.stderr, /unsupported file type/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("no arguments on a pipe converts stdin, and a terminal shows help", async () => {
  const empty = await runCli([]);
  assert.equal(empty.code, 0);
  assert.equal(empty.stdout.toString("utf8"), "");

  const stdout = new MemWriter(true);
  const code = await run([], {
    stdin: Object.assign(Readable.from([]), { isTTY: true }),
    stdout,
    stderr: new MemWriter(),
    cwd: PKG,
  });
  assert.equal(code, 0);
  assert.match(stdout.text(), /Usage:/);
});
