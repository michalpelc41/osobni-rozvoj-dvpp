-- One shared resource order for the DVPP team. Event ordering is unchanged.
create table public.dvpp_resource_order (
  id boolean primary key default true check (id),
  resource_ids uuid[] not null default '{}'
    check (array_position(resource_ids, null) is null),
  revision integer not null default 0 check (revision >= 0)
);

alter table public.dvpp_resource_order enable row level security;
revoke all on public.dvpp_resource_order from public, anon, authenticated;
grant select on public.dvpp_resource_order to authenticated;
grant update (resource_ids, revision) on public.dvpp_resource_order to authenticated;

create policy resource_order_team_read on public.dvpp_resource_order
  for select to authenticated
  using ((select dvpp_private.is_team_member()));
create policy resource_order_team_update on public.dvpp_resource_order
  for update to authenticated
  using ((select dvpp_private.is_team_member()))
  with check ((select dvpp_private.is_team_member()));

insert into public.dvpp_resource_order (id) values (true);
