/**
 * Copies installed style packs into the web build so the browser can load their
 * fonts, palettes and example assets, and so a pack can be downloaded as-is.
 */
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const source = path.join(root, "packs");
const target = path.join(root, "apps/web/public/packs");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
try {
  await cp(source, target, { recursive: true });
  console.log("packs copied to apps/web/public/packs");
} catch (error) {
  console.warn("no packs to copy:", error.message);
}
