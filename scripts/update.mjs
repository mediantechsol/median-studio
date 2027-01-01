#!/usr/bin/env node
/**
 * Updating an install that came from a tarball, not a clone.
 *
 * The Termux path installs the studio by unpacking a GitHub tarball, so there
 * is no `.git` and `git pull` cannot work. This fetches the current `main`,
 * checks it is a whole single-rooted archive, and unpacks it over the install.
 *
 * What it never touches: `.env`, `.data/` (projects, sheets, renders), and any
 * style pack he created in `packs/` — the archive only carries tracked files,
 * and extraction adds and replaces without deleting. `npm install` runs only
 * when the dependency manifest actually changed.
 */
import { createWriteStream, existsSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import https from "node:https";
import os from "node:os";
import path from "node:path";

const SRC = process.env.SRC ?? "https://codeload.github.com/mediantechsol/median-studio/tar.gz/refs/heads/main";
const root = process.cwd();

const run = (args, options = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { cwd: root, stdio: "inherit", ...options });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args.join(" ")} exited with ${code}`))));
  });

const capture = (args, options = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { cwd: root, ...options });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err += chunk));
    child.on("exit", (code) => (code === 0 ? resolve(out) : reject(new Error(`${args.join(" ")}: ${err.trim() || code}`))));
  });

function download(url, target, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error("too many redirects"));
    https
      .get(url, { headers: { "user-agent": "median-studio-updater" } }, (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          return resolve(download(response.headers.location, target, redirects + 1));
        }
        if (status !== 200) {
          response.resume();
          return reject(new Error(`HTTP ${status} for ${url}`));
        }
        const file = createWriteStream(target);
        response.pipe(file);
        file.on("finish", () => file.close(() => resolve(target)));
        file.on("error", reject);
      })
      .on("error", reject);
  });
}

const hash = (file) => (existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : "");

const before = {
  packageJson: hash(path.join(root, "package.json")),
  lock: hash(path.join(root, "package-lock.json")),
};

const work = await mkdtemp(path.join(os.tmpdir(), "median-update-"));
const archive = path.join(work, "median-studio.tar.gz");

try {
  console.log(`تنزيل ${SRC}`);
  let fetched = false;
  for (let attempt = 1; attempt <= 3 && !fetched; attempt += 1) {
    try {
      await download(SRC, archive);
      const size = statSync(archive).size;
      if (size < 100_000) throw new Error(`archive too small (${size} bytes)`);
      fetched = true;
    } catch (error) {
      console.log(`المحاولة ${attempt} فشلت: ${error instanceof Error ? error.message : String(error)}`);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
    }
  }
  if (!fetched) throw new Error("تعذّر تنزيل نسخة المشروع");

  // Every entry must sit under one root folder, otherwise --strip-components=1
  // would scatter files across the install instead of replacing it.
  const entries = (await capture(["tar", "-tzf", archive]))
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (entries.length === 0) throw new Error("الأرشيف فارغ");
  const roots = new Set(entries.map((entry) => entry.split("/")[0]));
  if (roots.size !== 1) throw new Error(`الأرشيف ليس مجلداً واحداً (${[...roots].slice(0, 3).join(", ")})`);
  if (!entries.some((entry) => entry.split("/").slice(1).join("/") === "package.json")) {
    throw new Error("الأرشيف لا يحتوي package.json — تنزيل ناقص");
  }

  console.log("فكّ الأرشيف فوق التثبيت (بدون المساس بـ .env و .data ومكتبتك)");
  await run(["tar", "-xzf", archive, "-C", root, "--strip-components=1"]);
} finally {
  await rm(work, { recursive: true, force: true });
}

const after = {
  packageJson: hash(path.join(root, "package.json")),
  lock: hash(path.join(root, "package-lock.json")),
};

if (after.packageJson !== before.packageJson || after.lock !== before.lock) {
  console.log("الاعتماديات تغيّرت — npm install");
  await run(["npm", "install", "--no-audit", "--no-fund"]);
} else {
  console.log("الاعتماديات كما هي — لا npm install");
}

const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
console.log(`تم التحديث إلى ${version}.`);
console.log("أعد التشغيل: npm run start:local (يبني الواجهة من نفسه إذا تغيّرت).");
