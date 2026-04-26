create extension if not exists pgcrypto;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  storage_path text not null,
  status text not null check (status in ('uploaded', 'processing', 'ready', 'failed')),
  page_count integer,
  content_hash text not null unique,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  page_number integer not null,
  display_page_number integer not null,
  text text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (document_id, page_number)
);

create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  page_start integer not null,
  page_end integer not null,
  display_page_start integer not null,
  display_page_end integer not null,
  content text not null,
  quote text not null,
  token_count integer not null,
  metadata jsonb not null default '{}'::jsonb,
  search_vector tsvector generated always as (to_tsvector('simple', content)) stored,
  created_at timestamptz not null default now()
);

create table if not exists chat_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references chat_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists documents_status_idx on documents(status);
create index if not exists document_chunks_document_id_idx on document_chunks(document_id);
create index if not exists document_chunks_search_idx on document_chunks using gin(search_vector);

create or replace function keyword_document_chunks(
  query_text text,
  match_count integer,
  document_ids uuid[] default null
)
returns table (
  id uuid,
  document_id uuid,
  page_start integer,
  page_end integer,
  display_page_start integer,
  display_page_end integer,
  content text,
  quote text,
  token_count integer,
  rank real
)
language sql
stable
as $$
  select
    c.id,
    c.document_id,
    c.page_start,
    c.page_end,
    c.display_page_start,
    c.display_page_end,
    c.content,
    c.quote,
    c.token_count,
    ts_rank(c.search_vector, plainto_tsquery('simple', query_text)) as rank
  from document_chunks c
  where c.search_vector @@ plainto_tsquery('simple', query_text)
    and (document_ids is null or c.document_id = any(document_ids))
  order by rank desc
  limit match_count;
$$;
