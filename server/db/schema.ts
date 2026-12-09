import { sql } from './client.ts'

export async function migrate() {
  await sql.unsafe(`
    create table if not exists users (
      id serial primary key,
      username text not null unique,
      password_hash text not null,
      created_at timestamptz not null default now()
    );
    alter table users add column if not exists email text unique;
    alter table users add column if not exists display_name text;

    create table if not exists sessions (
      token_hash text primary key,
      user_id int not null references users(id) on delete cascade,
      expires_at timestamptz not null
    );
    create index if not exists sessions_user_idx on sessions(user_id);

    create table if not exists pets (
      id serial primary key,
      user_id int not null unique references users(id) on delete cascade,
      name text,
      belly real not null default 70,
      battery real not null default 70,
      mood real not null default 70,
      stats_at timestamptz not null default now(),
      hatched_at timestamptz,
      created_at timestamptz not null default now()
    );

    alter table pets add column if not exists species text not null default 'Voltbit';
    alter table pets add column if not exists color text not null default 'mint';
    alter table pets add column if not exists fullness real;
    alter table pets add column if not exists energy real;
    alter table pets add column if not exists bond real not null default 12;
    alter table pets add column if not exists xp integer not null default 0;
    alter table pets add column if not exists stage integer not null default 1;
    alter table pets add column if not exists evolution_form text;
    alter table pets add column if not exists wish_type text not null default 'feed';
    alter table pets add column if not exists wish_created_at timestamptz not null default now();
    alter table pets add column if not exists last_tick_at timestamptz;
    alter table pets add column if not exists last_seen_at timestamptz not null default now();
    alter table pets add column if not exists updated_at timestamptz not null default now();

    update pets set fullness = belly where fullness is null;
    update pets set energy = battery where energy is null;
    update pets set last_tick_at = stats_at where last_tick_at is null;
    update pets set last_seen_at = coalesce(hatched_at, created_at) where last_seen_at is null;
    alter table pets alter column fullness set default 70;
    alter table pets alter column energy set default 70;
    alter table pets alter column last_tick_at set default now();
    alter table pets alter column fullness set not null;
    alter table pets alter column energy set not null;
    alter table pets alter column last_tick_at set not null;

    create table if not exists meals (
      id serial primary key,
      pet_id int not null references pets(id) on delete cascade,
      item text not null,
      category text not null,
      color text not null,
      verdict text not null check (verdict in ('yum','yuck')),
      created_at timestamptz not null default now()
    );
    create index if not exists meals_pet_idx on meals(pet_id, created_at);

    create table if not exists care_events (
      id serial primary key,
      pet_id int not null references pets(id) on delete cascade,
      action text not null,
      created_at timestamptz not null default now()
    );
    create index if not exists care_pet_idx on care_events(pet_id, created_at);
    update care_events set action = 'feed' where action = 'snack';

    create table if not exists chat_messages (
      id serial primary key,
      pet_id int not null references pets(id) on delete cascade,
      role text not null check (role in ('user','pet')),
      text text not null,
      created_at timestamptz not null default now()
    );
    create index if not exists chat_pet_idx on chat_messages(pet_id, created_at);

    create table if not exists diary_entries (
      id serial primary key,
      pet_id int not null references pets(id) on delete cascade,
      kind text not null check (kind in ('staticcast','night','evolution','welcome')),
      body text not null,
      created_at timestamptz not null default now()
    );
    create index if not exists diary_pet_idx on diary_entries(pet_id, created_at);

    create table if not exists pet_memories (
      id serial primary key,
      pet_id int not null references pets(id) on delete cascade,
      fact text not null,
      created_at timestamptz not null default now()
    );
    create index if not exists memories_pet_idx on pet_memories(pet_id, created_at);

    create table if not exists pet_events (
      id serial primary key,
      pet_id int not null references pets(id) on delete cascade,
      title text not null,
      body text not null,
      created_at timestamptz not null default now()
    );
    create index if not exists events_pet_idx on pet_events(pet_id, created_at);
  `)
}
