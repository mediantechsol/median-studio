/**
 * Supabase-backed document store.
 *
 * The studio's data is a handful of JSON documents per project (metadata, the
 * director sheet, the transcript) plus the uploaded source bytes. On a hosted
 * deployment the filesystem is per-instance scratch space, so those documents
 * live in Postgres instead; without credentials the same interface falls back
 * to the local files in store.ts.
 *
 * PostgREST is used directly over fetch: no driver, no connection pool to keep
 * warm in a serverless function.
 */

export interface DbConfig {
  url: string;
  key: string;
}

export function dbConfig(): DbConfig | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_KEY?.trim();
  return url && key ? { url, key } : null;
}

export const dbEnabled = (): boolean => dbConfig() !== null;

type Row = Record<string, unknown>;

async function call<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const cfg = dbConfig();
  if (!cfg) throw new Error("database is not configured");
  const headers: Record<string, string> = {
    apikey: cfg.key,
    authorization: `Bearer ${cfg.key}`,
    "content-type": "application/json",
    ...(init.prefer ? { prefer: init.prefer } : {}),
  };
  const response = await fetch(`${cfg.url}/rest/v1/${path}`, { ...init, headers });
  const text = await response.text();
  if (!response.ok) throw new Error(`supabase ${response.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

async function selectOne<T>(table: string, filter: string): Promise<T | null> {
  const rows = await call<Row[]>(`${table}?${filter}&limit=1`);
  const row = rows?.[0];
  return row ? ((row.data as T) ?? null) : null;
}

async function upsert(table: string, row: Row, onConflict: string): Promise<void> {
  await call(`${table}?on_conflict=${onConflict}`, {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: JSON.stringify(row),
  });
}

async function remove(table: string, filter: string): Promise<void> {
  await call(`${table}?${filter}`, { method: "DELETE", prefer: "return=minimal" });
}

const eq = (value: string): string => `eq.${encodeURIComponent(value)}`;

// ---- documents -----------------------------------------------------------

export async function dbGetDoc<T>(table: string, projectId: string): Promise<T | null> {
  return selectOne<T>(table, `project_id=${eq(projectId)}`);
}

export async function dbPutDoc(table: string, projectId: string, data: unknown): Promise<void> {
  await upsert(
    table,
    { project_id: projectId, data, updated_at: new Date().toISOString() },
    "project_id",
  );
}

export async function dbDeleteDoc(table: string, projectId: string): Promise<void> {
  await remove(table, `project_id=${eq(projectId)}`);
}

export async function dbListDocs<T>(table: string): Promise<Array<{ project_id: string; data: T }>> {
  const rows = await call<Row[]>(`${table}?select=project_id,data`);
  return (rows ?? []).map((row) => ({ project_id: String(row.project_id), data: row.data as T }));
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
  await upsert(
    "ms_sources",
    {
      project_id: projectId,
      kind: row.kind,
      filename: row.filename,
      mime: row.mime,
      data: row.data,
      bytes: row.bytes,
      added_at: row.added_at,
    },
    "project_id,kind",
  );
}

export async function dbGetSource(projectId: string, kind: string): Promise<SourceRow | null> {
  const rows = await call<Row[]>(`ms_sources?project_id=${eq(projectId)}&kind=${eq(kind)}&limit=1`);
  const row = rows?.[0];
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
  await remove("ms_sources", `project_id=${eq(projectId)}`);
}

// ---- settings ------------------------------------------------------------

export async function dbGetSetting<T>(key: string): Promise<T | null> {
  const rows = await call<Row[]>(`ms_settings?key=${eq(key)}&limit=1`);
  return rows?.[0] ? ((rows[0].data as T) ?? null) : null;
}

export async function dbPutSetting(key: string, data: unknown): Promise<void> {
  await upsert("ms_settings", { key, data, updated_at: new Date().toISOString() }, "key");
}
