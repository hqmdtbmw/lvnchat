import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const records = JSON.parse(await readFile(new URL("../src/core/omniBrands.json", import.meta.url), "utf8"));
const dest = new URL("../public/data/brand-images/", import.meta.url);
await mkdir(dest, { recursive: true });
let saved = 0;

async function refresh(brand) {
  for (const url of brand.urls) {
    try {
      const { stdout: bytes } = await run("curl", ["--silent", "--fail", "--location", "--proto", "=https",
        "--proto-redir", "=https", "--max-time", "9", url], { encoding: "buffer", maxBuffer: 1_500_000, windowsHide: true });
      let mime;
      if (bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) mime = "image/png";
      else if (bytes[0] === 255 && bytes[1] === 216) mime = "image/jpeg";
      else if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") mime = "image/webp";
      else if (/^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(bytes.toString("utf8"))) mime = "image/svg+xml";
      if (!mime) continue;
      const data = { refreshedAt: Date.now(), source: url, dataUrl: "data:" + mime + ";base64," + bytes.toString("base64") };
      await writeFile(new URL(brand.domain + ".json", dest), JSON.stringify(data));
      saved++;
      return;
    } catch { /* Keep the previous snapshot if a host is unavailable. */ }
  }
  console.warn("No refresh for", brand.name);
}

let cursor = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (cursor < records.length) await refresh(records[cursor++]);
}));
console.log("Refreshed", saved, "of", records.length, "brand images.");
