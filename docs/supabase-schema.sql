-- Median Studio persistence schema.
-- Run once in the Supabase SQL editor of the studio's project.
-- The server talks to PostgREST with the service_role key, which bypasses RLS;
-- enabling RLS with no policies keeps the anon key from reading anything.

create table if not exists ms_projects (
  project_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists ms_sheets (
  project_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists ms_transcripts (
  project_id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists ms_settings (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists ms_sources (
  project_id text not null,
  kind text not null,
  filename text not null,
  mime text not null,
  data text not null,          -- base64 of the uploaded bytes
  bytes bigint not null,
  added_at timestamptz not null default now(),
  primary key (project_id, kind)
);

alter table ms_projects    enable row level security;
alter table ms_sheets      enable row level security;
alter table ms_transcripts enable row level security;
alter table ms_settings    enable row level security;
alter table ms_sources     enable row level security;
