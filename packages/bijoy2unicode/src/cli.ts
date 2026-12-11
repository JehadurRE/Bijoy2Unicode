#!/usr/bin/env node
/**
 * `bijoy2unicode` command. Library imports stay on `bijoy2unicode` and
 * `bijoy2unicode/docx`; this file is only the bin entry.
 */
import { run } from "./cli-lib.js";

run(process.argv.slice(2))
  .then((code) => {
    // Let the last stdout/stderr write flush before exiting. Calling
    // process.exit immediately can drop a piped conversion.
    const exit = () => process.exit(code);
    if (process.stdout.writableNeedDrain || process.stderr.writableNeedDrain) {
      let pending = 0;
      const done = () => {
        pending -= 1;
        if (pending === 0) exit();
      };
      if (process.stdout.writableNeedDrain) {
        pending += 1;
        process.stdout.once("drain", done);
      }
      if (process.stderr.writableNeedDrain) {
        pending += 1;
        process.stderr.once("drain", done);
      }
      return;
    }
    process.nextTick(exit);
  })
  .catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`bijoy2unicode: ${message}\n`, () => {
      process.exit(1);
    });
  });
