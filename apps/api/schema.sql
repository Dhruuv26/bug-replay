create table projects (
  id serial primary key, key text unique not null, name text not null, origins text[] not null);
create table error_groups (
  id serial primary key, project_id int not null references projects on delete cascade,
  fingerprint text not null, name text not null, message text not null,
  count int not null default 1, first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(), unique (project_id, fingerprint));
create table sessions (
  id uuid primary key default gen_random_uuid(),
  group_id int not null references error_groups on delete cascade,
  url text not null, created_at timestamptz not null default now(), payload bytea not null);
create index on sessions (group_id, created_at desc);
create table rate_limits (bucket text primary key, hits int not null);

insert into projects (key, name, origins)
values ('pk_demo_local', 'Demo shop', '{http://localhost:5173,http://localhost:4173}');
