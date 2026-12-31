/**
 * Postgres document store (Neon).
 *
 * The studio's data is a handful of JSON documents per project (metadata, the
 * director sheet, the transcript), the uploaded source bytes, and the studio
 * settings. On a hosted deployment the filesystem is per-instance scratch
 * space, so those documents live in Postgres instead; without DATABASE_URL the
 * same interface falls back to the local files in store.ts.
 *
 * The Neon serverless driver talks HTTP, so a serverless function needs no
 * connection pool and no socket to keep warm.
 */
import { neon } from "@neondatabase/serverless";

const connectionString = (): string => process.env.DATABASE_URL?.trim() ?? "";

export const dbEnabled = (): boolean => connectionString().length > 0;

type Row = Record<string, unknown>;

const DOC_TABLES = ["projects", "sheets", "transcripts"] as const;
type DocTable = (typeof DOC_TABLES)[number];

function table(name: string): DocTable {
  const found = DOC_TABLES.find((candidate) => candidate === name);
  if (!found) throw new Error(`unknown document table: ${name}`);
  return found;
}

function client(): ReturnType<typeof neon> {
  const url = connectionString();
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

let schemaReady: Promise<void> | null = null;

/**
 * Creates the tables on first use. Idempotent, so a cold instance pays one
 * round trip and every later call reuses the promise.
 */
export function ensureDbSchema(): Promise<void> {
  if (!dbEnabled()) return Promise.resolve();
  if (!schemaReady) {
    const sql = client();
    schemaReady = (async () => {
      await sql.query(
        `create table if not exists projects (
           project_id text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`,
      );
      await sql.query(
        `create table if not exists sheets (
           project_id text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`,
      );
      await sql.query(
        `create table if not exists transcripts (
           project_id text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`,
      );
      await sql.query(
        `create table if not exists settings (
           key text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`,
      );
      await sql.query(
        `create table if not exists renders (
           render_id text primary key,
           project_id text not null,
           status text not null,
           scenes_code text,
           path text,
           duration_sec double precision,
           bytes bigint,
           log text,
           created_at timestamptz not null default now(),
           updated_at timestamptz not null default now()
         )`,
      );
      await sql.query(
        `create table if not exists pack_files (
           pack_id text not null,
           path text not null,
           mime text not null,
           data text not null,
           bytes bigint not null,
           primary key (pack_id, path)
         )`,
      );
      await sql.query(
        `create table if not exists sources (
           project_id text not null,
           kind text not null,
           filename text not null,
           mime text not null,
           data text not null,
           bytes bigint not null,
           added_at timestamptz not null default now(),
           primary key (project_id, kind)
         )`,
      );
    })().catch((error: unknown) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

// ---- documents -----------------------------------------------------------

export async function dbGetDoc<T>(name: string, projectId: string): Promise<T | null> {
  await ensureDbSchema();
  const rows = (await client().query(`select data from ${table(name)} where project_id = $1 limit 1`, [
    projectId,
  ])) as Row[];
  const row = rows[0];
  return row ? ((row.data as T) ?? null) : null;
}

export async function dbPutDoc(name: string, projectId: string, data: unknown): Promise<void> {
  await ensureDbSchema();
  await client().query(
    `insert into ${table(name)} (project_id, data, updated_at) values ($1, $2::jsonb, now())
     on conflict (project_id) do update set data = excluded.data, updated_at = now()`,
    [projectId, JSON.stringify(data)],
  );
}

export async function dbDeleteDoc(name: string, projectId: string): Promise<void> {
  await ensureDbSchema();
  await client().query(`delete from ${table(name)} where project_id = $1`, [projectId]);
}

export async function dbListDocs<T>(name: string): Promise<Array<{ project_id: string; data: T }>> {
  await ensureDbSchema();
  const rows = (await client().query(`select project_id, data from ${table(name)}`)) as Row[];
  return rows.map((row) => ({ project_id: String(row.project_id), data: row.data as T }));
}

// ---- source bytes --------------------------------------------------------

export interface SourceRow {
  kind: string;
  filename: string;
  mime: string;
  /** base64 */
  data: string;
  bytes: number;
  added_at: string;
}

export async function dbPutSource(projectId: string, row: SourceRow): Promise<void> {
  await ensureDbSchema();
  await client().query(
    `insert into sources (project_id, kind, filename, mime, data, bytes, added_at)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (project_id, kind) do update set
       filename = excluded.filename, mime = excluded.mime, data = excluded.data,
       bytes = excluded.bytes, added_at = excluded.added_at`,
    [projectId, row.kind, row.filename, row.mime, row.data, row.bytes, row.added_at],
  );
}

export async function dbGetSource(projectId: string, kind: string): Promise<SourceRow | null> {
  await ensureDbSchema();
  const rows = (await client().query(
    `select kind, filename, mime, data, bytes, added_at from sources where project_id = $1 and kind = $2 limit 1`,
    [projectId, kind],
  )) as Row[];
  const row = rows[0];
  if (!row) return null;
  return {
    kind: String(row.kind),
    filename: String(row.filename),
    mime: String(row.mime),
    data: String(row.data),
    bytes: Number(row.bytes),
    added_at: String(row.added_at),
  };
}

export async function dbDeleteSources(projectId: string): Promise<void> {
  await ensureDbSchema();
  await client().query(`delete from sources where project_id = $1`, [projectId]);
}

// ---- settings ------------------------------------------------------------

export async function dbGetSetting<T>(key: string): Promise<T | null> {
  await ensureDbSchema();
  const rows = (await client().query(`select data from settings where key = $1 limit 1`, [key])) as Row[];
  return rows[0] ? ((rows[0].data as T) ?? null) : null;
}

export async function dbPutSetting(key: string, data: unknown): Promise<void> {
  await ensureDbSchema();
  await client().query(
    `insert into settings (key, data, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set data = excluded.data, updated_at = now()`,
    [key, JSON.stringify(data)],
  );
}

// ---- pack files ----------------------------------------------------------
//
// A pack is a folder of small files: manifest, constants, fonts, sound
// effects. The instance filesystem is scratch space, so the folder is mirrored
// here and rebuilt on disk when an instance that never saw it needs it.

export interface PackFileRow {
  pack_id: string;
  path: string;
  mime: string;
  /** base64 */
  data: string;
  bytes: number;
}

export async function dbPutPackFile(row: PackFileRow): Promise<void> {
  await ensureDbSchema();
  await client().query(
    `insert into pack_files (pack_id, path, mime, data, bytes) values ($1, $2, $3, $4, $5)
     on conflict (pack_id, path) do update set
       mime = excluded.mime, data = excluded.data, bytes = excluded.bytes`,
    [row.pack_id, row.path, row.mime, row.data, row.bytes],
  );
}

export async function dbListPackIds(): Promise<string[]> {
  await ensureDbSchema();
  const rows = (await client().query(`select distinct pack_id from pack_files order by pack_id`)) as Row[];
  return rows.map((row) => String(row.pack_id));
}

export async function dbListPackFiles(packId: string): Promise<PackFileRow[]> {
  await ensureDbSchema();
  const rows = (await client().query(`select pack_id, path, mime, data, bytes from pack_files where pack_id = $1`, [
    packId,
  ])) as Row[];
  return rows.map((row) => ({
    pack_id: String(row.pack_id),
    path: String(row.path),
    mime: String(row.mime),
    data: String(row.data),
    bytes: Number(row.bytes),
  }));
}

export async function dbDeletePack(packId: string): Promise<void> {
  await ensureDbSchema();
  await client().query(`delete from pack_files where pack_id = $1`, [packId]);
}

// ---- renders -------------------------------------------------------------

export interface RenderRow {
  render_id: string;
  project_id: string;
  status: "queued" | "rendering" | "ready" | "failed";
  scenes_code: string | null;
  path: string | null;
  duration_sec: number | null;
  bytes: number | null;
  log: string | null;
  created_at: string;
  updated_at: string;
}

export async function dbPutRender(row: RenderRow): Promise<void> {
  await ensureDbSchema();
  await client().query(
    `insert into renders (render_id, project_id, status, scenes_code, path, duration_sec, bytes, log, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     on conflict (render_id) do update set
       status = excluded.status, path = excluded.path, duration_sec = excluded.duration_sec,
       bytes = excluded.bytes, log = excluded.log, updated_at = now()`,
    [row.render_id, row.project_id, row.status, row.scenes_code, row.path, row.duration_sec, row.bytes, row.log],
  );
}

export async function dbListRenders(projectId: string): Promise<RenderRow[]> {
  await ensureDbSchema();
  const rows = (await client().query(
    `select render_id, project_id, status, scenes_code, path, duration_sec, bytes, log, created_at, updated_at
     from renders where project_id = $1 order by created_at desc limit 20`,
    [projectId],
  )) as Row[];
  return rows.map((row) => ({
    render_id: String(row.render_id),
    project_id: String(row.project_id),
    status: row.status as RenderRow["status"],
    scenes_code: (row.scenes_code as string) ?? null,
    path: (row.path as string) ?? null,
    duration_sec: row.duration_sec === null ? null : Number(row.duration_sec),
    bytes: row.bytes === null ? null : Number(row.bytes),
    log: (row.log as string) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }));
}

export async function dbGetRender(renderId: string): Promise<RenderRow | null> {
  await ensureDbSchema();
  const rows = (await client().query(
    `select render_id, project_id, status, scenes_code, path, duration_sec, bytes, log, created_at, updated_at
     from renders where render_id = $1 limit 1`,
    [renderId],
  )) as Row[];
  const row = rows[0];
  if (!row) return null;
  return {
    render_id: String(row.render_id),
    project_id: String(row.project_id),
    status: row.status as RenderRow["status"],
    scenes_code: (row.scenes_code as string) ?? null,
    path: (row.path as string) ?? null,
    duration_sec: row.duration_sec === null ? null : Number(row.duration_sec),
    bytes: row.bytes === null ? null : Number(row.bytes),
    log: (row.log as string) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}
