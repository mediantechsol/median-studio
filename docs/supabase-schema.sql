-- Median Studio persistence schema.
-- Run once in the studio's own Supabase project (a dedicated project, so the
-- table names are plain). Also applied through the Management API.
-- The server talks to PostgREST with the service_role key, which bypasses RLS;
-- enabling RLS with no policies keeps the anon key from reading anything.

create table if not exists projects (
  project_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists sheets (
  project_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists transcripts (
  project_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists settings (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists sources (
  project_id text not null,
  kind text not null,
  filename text not null,
  mime text not null,
  data text not null,          -- base64 of the uploaded bytes
  bytes bigint not null,
  added_at timestamptz not null default now(),
  primary key (project_id, kind)
);

alter table projects    enable row level security;
alter table sheets      enable row level security;
alter table transcripts enable row level security;
alter table settings    enable row level security;
alter table sources     enable row level security;
