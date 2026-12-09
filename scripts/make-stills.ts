// Generates each scenario's product packshot and the host's first frame (host holding that product).
// Usage: bun scripts/make-stills.ts [scenarioId ...]   (reads FAL_KEY from .env.local)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { CAMERA, scenarios } from "../src/lib/scenarios";

const KEY = readFileSync(".env.local", "utf8").match(/^FAL_KEY=(.+)$/m)?.[1];
if (!KEY) throw new Error("FAL_KEY missing from .env.local");
const OUT = "src/data/stills.json";
const stills: Record<string, { product: string; host: string; productLocal: string; hostLocal: string }> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const only = process.argv.slice(2);

async function run(endpoint: string, input: object) {
  const started = Date.now();
  const res = await fetch(`https://fal.run/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Key ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const json = await res.json();
  const url = json?.images?.[0]?.url;
  if (!res.ok || !url) throw new Error(`${endpoint} ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
  console.log(`  ${endpoint} ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return url as string;
}

async function save(url: string, path: string) {
  const res = await fetch(url);
  writeFileSync(`public${path}`, Buffer.from(await res.arrayBuffer()));
  return path;
}

mkdirSync("public/stills", { recursive: true });
for (const s of scenarios) {
  if (only.length && !only.includes(s.id)) continue;
  console.log(s.id);
  const product = await run("google/nano-banana-3", { prompt: s.packshotPrompt, aspect_ratio: "1:1", resolution: "1K", output_format: "jpeg" });
  const host = await run("google/nano-banana-3/edit", {
    image_urls: [product],
    prompt: `${CAMERA} ${s.host.look} ${s.host.pronoun} holds the product from the reference image naturally in one hand at chest height, label toward the camera, keeping its exact shape, colours and label. Friendly mid-sentence expression, looking straight into the lens. Photorealistic frame from a vertical live shopping stream, 9:16. No text overlays, no captions, no watermark, no phone visible.`,
    aspect_ratio: "9:16",
    resolution: "2K",
    output_format: "jpeg",
  });
  stills[s.id] = {
    product,
    host,
    productLocal: await save(product, `/stills/${s.id}-product.jpg`),
    hostLocal: await save(host, `/stills/${s.id}-host.jpg`),
  };
  writeFileSync(OUT, JSON.stringify(stills, null, 2));
}
console.log("done");
