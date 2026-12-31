import { promises as fs } from "node:fs";
import path from "node:path";
import type { InstalledPack } from "@median/schema";

/**
 * Builds the directory the stage page is served from.
 *
 * A pack is authored by hand, and its stage may reference folders relative to a
 * place the pack does not have (bariq's page loads `styles/…` while the styles
 * live at the pack root). The manifest records that as a mount, and this
 * function materializes it with symlinks so nothing is copied per render.
 */
export async function materializeRunDir(pack: InstalledPack, runDir: string): Promise<void> {
  await fs.rm(runDir, { recursive: true, force: true });
  await fs.mkdir(path.dirname(runDir), { recursive: true });
  await fs.cp(pack.dir, runDir, {
    recursive: true,
    dereference: false,
    filter: (source) => !source.includes(`${path.sep}reference${path.sep}`),
  });

  for (const mount of pack.mounts) {
    const target = path.join(runDir, mount.target);
    const source = path.join(runDir, mount.source);
    await fs.rm(target, { recursive: true, force: true });
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.symlink(source, target, "dir");
  }
}
