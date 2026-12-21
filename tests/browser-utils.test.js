import { expect, test } from "bun:test";
import { fixtureUrl, readFlags } from "../scripts/utils/browser.js";

const browserModule = new URL("../scripts/utils/browser.js", import.meta.url).href;

for (const ci of ["", "true"]) {
  for (const available of [false, true]) {
    test(`browser availability: CI=${ci || "local"}, Chrome=${available}`, async () => {
      const script = `
        let opened = 0;
        let closed = 0;
        const failure = new Error("Chrome unavailable");
        const createView = () => {
          opened++;
          if (!${available}) throw failure;
          return { close() { closed++; } };
        };
        const { browserAvailable } = await import(${JSON.stringify(browserModule)});
        try {
          const first = await browserAvailable(createView);
          const second = await browserAvailable(createView);
          console.log(JSON.stringify({ first, second, opened, closed }));
        } catch (error) {
          if (error !== failure) throw error;
          console.log(JSON.stringify({ error: error.message, opened, closed }));
          process.exitCode = 1;
        }
      `;
      const proc = Bun.spawn([process.execPath, "--eval", script], {
        env: { ...process.env, CI: ci },
        stdout: "pipe",
        stderr: "pipe",
      });
      const [stdout, stderr, code] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      const mustFail = Boolean(ci) && !available;
      expect(stderr).toBe("");
      expect(code).toBe(mustFail ? 1 : 0);
      expect(JSON.parse(stdout)).toEqual(
        mustFail
          ? { error: "Chrome unavailable", opened: 1, closed: 0 }
          : { first: available, second: available, opened: 1, closed: available ? 1 : 0 },
      );
    });
  }
}

test("local browser fixtures need no HTTP server port", () => {
  const url = new URL(fixtureUrl("tests/browser/mobile-overflow.html"));
  expect(url.protocol).toBe("file:");
  expect(url.port).toBe("");
});

test("fixture URLs keep their query and hash", () => {
  const url = new URL(fixtureUrl("scripts/fixtures/aura-paint.html?variant=rotate&n=20#top"));
  expect(url.pathname.endsWith("/scripts/fixtures/aura-paint.html")).toBe(true);
  expect(url.searchParams.get("variant")).toBe("rotate");
  expect(url.hash).toBe("#top");
});

test("readFlags consumes boolean flags without eating the next argument", () => {
  const args = ["page.html", "--src-css", "--width", "900"];
  const flags = readFlags(args, {
    "--src-css": { boolean: true },
    "--top-layer": { boolean: true },
    "--width": { fallback: "1280" },
  });

  expect(flags).toEqual({ "--src-css": true, "--top-layer": false, "--width": "900" });
  expect(args).toEqual(["page.html"]);
});

// The first view of a process sets Chrome's flags for all the others: one
// call site without them would turn hover off for the whole suite on CI.
test("every Bun.WebView launches the shared Chrome", async () => {
  const strays = [];
  for await (const file of new Bun.Glob("{src,scripts,tests}/**/*.js").scan(".")) {
    if (/backend:\s*["']chrome["']/.test(await Bun.file(file).text())) strays.push(file);
  }
  expect(strays).toEqual([]);
});
