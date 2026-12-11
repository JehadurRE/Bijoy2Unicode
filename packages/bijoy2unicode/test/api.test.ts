import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import * as api from "../src/index.ts";
import * as docx from "../src/docx.ts";

test("default entry exports stay the same", () => {
  assert.deepEqual(Object.keys(api).sort(), [
    "convertBijoyToUnicode",
    "describeCodepoint",
    "hasBengaliUnicode",
    "isSuspiciousLeftover",
    "looksLikeBijoy",
    "scanUnmapped",
    "shouldConvertAsBijoy",
  ]);
});

test("docx entry exports stay the same", () => {
  assert.deepEqual(Object.keys(docx).sort(), [
    "convertDocx",
    "convertFile",
    "convertHtml",
    "convertOdt",
    "convertRtf",
    "convertTxt",
    "detectExt",
    "suggestOutputName",
  ]);
});

test("package bin points at dist/cli.js", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8")
  ) as { bin: { bijoy2unicode: string }; version: string };
  assert.equal(pkg.bin.bijoy2unicode, "./dist/cli.js");
  assert.equal(pkg.version, "1.1.0");
});
