import { readdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src", "js");
const OUT = join(ROOT, "dist", "types");

// Every module is a public entry (package.json#exports maps ./js/* to it), so
// each one gets its own declaration file.
const entrypoints = (await readdir(SRC)).filter((f) => f.endsWith(".js")).map((f) => join(SRC, f));

// why: package.json#exports pairs each source with its "types" file in
// dist/types, and Bun.build's dts reads that existing file instead of the
// source. Left in place, the previous build wins and a new export goes
// missing. Clearing also drops declarations of deleted modules.
await rm(OUT, { recursive: true, force: true });

const result = await Bun.build({ entrypoints, root: SRC, dts: true, write: false, throw: false });
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

const declarations = result.outputs.filter((output) => output.kind === "declaration");
await Promise.all(declarations.map((output) => Bun.write(join(OUT, output.path), output)));
console.log(`Built ${declarations.length} declaration files in dist/types/`);
