alter table projects add column owner_id bigint, add column is_demo boolean not null default false;
update projects set is_demo = true where key = 'pk_demo_local';
alter table sessions add column visitor uuid;
