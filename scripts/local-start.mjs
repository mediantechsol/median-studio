/**
 * The studio, on this machine.
 *
 * Loads .env, makes sure the web build exists, points the data folder at the
 * repo (so films survive a restart), and starts the standalone server — not the
 * serverless entry, which expects Vercel's /tmp and a read-only repo.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";

const root = process.cwd();

if (existsSync(path.join(root, ".env"))) {
  for (const line of readFileSync(path.join(root, ".env"), "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

process.env.DATA_DIR ??= path.join(root, ".data");
process.env.PACKS_DIR ??= path.join(root, "packs");
process.env.PORT ??= "8787";
process.env.CHROME_PATH ??= "/usr/bin/chromium";

const run = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { cwd: root, stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args.join(" ")} exited ${code}`))));
  });

/**
 * The interface is served from a build, so a pull that changes the UI does
 * nothing until it is rebuilt. Compare the newest source file against the
 * built page instead of making the reader remember a second command.
 */
function newestMtime(target) {
  let newest = 0;
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else newest = Math.max(newest, statSync(full).mtimeMs);
    }
  };
  if (existsSync(target)) walk(target);
  return newest;
}

const distIndex = path.join(root, "apps", "web", "dist", "index.html");
const sourceNewest = Math.max(
  newestMtime(path.join(root, "apps", "web", "src")),
  newestMtime(path.join(root, "apps", "web", "public")),
  newestMtime(path.join(root, "packages")),
);
if (!existsSync(distIndex) || sourceNewest > statSync(distIndex).mtimeMs) {
  console.log("building the interface…");
  await run(["npm", "run", "build", "--workspace", "@median/web"]);
}

console.log(`ميديان ستوديو على http://localhost:${process.env.PORT}`);
console.log(`البيانات في ${process.env.DATA_DIR}`);
await run(["npx", "tsx", "apps/server/src/index.ts"]);
