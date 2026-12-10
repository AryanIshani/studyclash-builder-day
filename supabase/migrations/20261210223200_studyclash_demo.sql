-- StudyClash demo: run this entire migration once in the Supabase SQL Editor.
begin;

create schema studyclash_private;
revoke all on schema studyclash_private from public, anon, authenticated;
grant usage on schema studyclash_private to authenticated;

create table public.studyclash_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null,
  host_name text not null check (host_name in ('Comet', 'Orbit', 'Nova', 'Pulsar')),
  guest_id uuid check (guest_id <> host_id),
  guest_name text check (guest_name in ('Comet', 'Orbit', 'Nova', 'Pulsar') and guest_name <> host_name),
  host_ready boolean not null default false,
  guest_ready boolean not null default false,
  result jsonb,
  version integer not null default 0,
  check ((guest_id is null) = (guest_name is null)),
  check (guest_id is not null or (not host_ready and not guest_ready)),
  check ((result is not null) = (host_ready and guest_ready))
);

create index studyclash_rooms_host_idx on public.studyclash_rooms (host_id);
create index studyclash_rooms_guest_idx on public.studyclash_rooms (guest_id);
alter table public.studyclash_rooms enable row level security;
revoke all on public.studyclash_rooms from public, anon, authenticated;
grant select on public.studyclash_rooms to authenticated;
create policy "Room members can read their room" on public.studyclash_rooms
  for select to authenticated
  using ((select auth.uid()) in (host_id, guest_id));

create table studyclash_private.room_details (
  room_id uuid primary key references public.studyclash_rooms(id) on delete cascade,
  invite_code text not null unique,
  host_choice integer check (host_choice between 0 and 3),
  guest_choice integer check (guest_choice between 0 and 3)
);
alter table studyclash_private.room_details enable row level security;
revoke all on studyclash_private.room_details from public, anon, authenticated;

create function studyclash_private.open_room(p_nickname text, p_code text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
  room public.studyclash_rooms;
  invitation text;
begin
  if player_id is null then raise exception 'Sign in to play.'; end if;
  if p_nickname is null or p_nickname not in ('Comet', 'Orbit', 'Nova', 'Pulsar') then
    raise exception 'Choose a demo nickname.';
  end if;

  if p_code is null then
    insert into public.studyclash_rooms (host_id, host_name)
      values (player_id, p_nickname) returning * into room;
    loop
      invitation := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
      insert into studyclash_private.room_details (room_id, invite_code)
        values (room.id, invitation) on conflict (invite_code) do nothing;
      exit when found;
    end loop;
    return jsonb_build_object('room', to_jsonb(room), 'code', invitation);
  end if;

  invitation := upper(btrim(p_code));
  if invitation !~ '^[0-9A-F]{12}$' then raise exception 'Room code not found.'; end if;
  select r.* into room
    from public.studyclash_rooms r
    join studyclash_private.room_details d on d.room_id = r.id
    where d.invite_code = invitation
    for update of r;

  if not found then raise exception 'Room code not found.'; end if;
  if player_id = room.host_id then
    return jsonb_build_object('room', to_jsonb(room), 'code', invitation);
  end if;
  if player_id = room.guest_id then
    return jsonb_build_object('room', to_jsonb(room));
  end if;
  if room.guest_id is not null then raise exception 'This room is full.'; end if;
  if room.host_name = p_nickname then raise exception 'Choose a different demo nickname.'; end if;

  update public.studyclash_rooms
    set guest_id = player_id, guest_name = p_nickname, version = version + 1
    where id = room.id returning * into room;
  return jsonb_build_object('room', to_jsonb(room));
end;
$$;

create function studyclash_private.lock_answer(p_room_id uuid, p_choice integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
  room public.studyclash_rooms;
  details studyclash_private.room_details;
  correct_choice constant integer := 1;
  reveal jsonb;
begin
  if player_id is null then raise exception 'Sign in to play.'; end if;
  if p_choice is null or p_choice not between 0 and 3 then raise exception 'Choose an answer.'; end if;

  -- Serialize submissions so the second committed answer reveals both scores.
  select * into room from public.studyclash_rooms
    where id = p_room_id and player_id in (host_id, guest_id) for update;
  if not found then raise exception 'Room unavailable.'; end if;
  if room.guest_id is null then raise exception 'Wait for your friend to join.'; end if;
  if (player_id = room.host_id and room.host_ready) or
     (player_id = room.guest_id and room.guest_ready) then
    raise exception 'Your answer is already locked.';
  end if;

  update studyclash_private.room_details
    set host_choice = case when player_id = room.host_id then p_choice else host_choice end,
        guest_choice = case when player_id = room.guest_id then p_choice else guest_choice end
    where room_id = room.id returning * into details;

  if details.host_choice is not null and details.guest_choice is not null then
    reveal := jsonb_build_object(
      'correct_choice', correct_choice,
      'explanation', 'Mitochondria make most of the ATP a cell uses for energy during aerobic respiration.',
      'host_choice', details.host_choice,
      'guest_choice', details.guest_choice,
      'host_score', (details.host_choice = correct_choice)::integer,
      'guest_score', (details.guest_choice = correct_choice)::integer
    );
  end if;

  update public.studyclash_rooms
    set host_ready = details.host_choice is not null,
        guest_ready = details.guest_choice is not null,
        result = reveal,
        version = version + 1
    where id = room.id returning * into room;
  return to_jsonb(room);
end;
$$;

-- The Data API exposes only invoker wrappers. The internal functions authenticate
-- each mutation, and clients have no write grants on either table.
create function public.studyclash_open_room(p_nickname text, p_code text default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select studyclash_private.open_room(p_nickname, p_code); $$;

create function public.studyclash_lock_answer(p_room_id uuid, p_choice integer)
returns jsonb language sql security invoker set search_path = ''
as $$ select studyclash_private.lock_answer(p_room_id, p_choice); $$;

revoke all on function studyclash_private.open_room(text, text),
  studyclash_private.lock_answer(uuid, integer),
  public.studyclash_open_room(text, text),
  public.studyclash_lock_answer(uuid, integer) from public, anon, authenticated;
grant execute on function studyclash_private.open_room(text, text),
  studyclash_private.lock_answer(uuid, integer),
  public.studyclash_open_room(text, text),
  public.studyclash_lock_answer(uuid, integer) to authenticated;

alter publication supabase_realtime add table public.studyclash_rooms;
commit;
