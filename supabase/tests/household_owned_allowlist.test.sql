\set ON_ERROR_STOP 1
create function pg_temp.as_user(u text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || u, false) $$;
create function pg_temp.expect(ok boolean, what text) returns void language plpgsql as
  $$ begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.fails(q text, code text, what text) returns void language plpgsql as
  $$ begin begin execute q; exception when others then
     if sqlstate <> code then raise; end if; raise notice 'ok: %', what; return;
     end; raise exception 'FAILED: %', what; end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id,email) values
 ('00000000-0000-0000-0000-00000000000a','a@example.test'),
 ('00000000-0000-0000-0000-00000000000b','b@example.test'),
 ('00000000-0000-0000-0000-00000000000c','c@example.test'),
 ('00000000-0000-0000-0000-00000000000d','d@example.test'),
 ('00000000-0000-0000-0000-00000000000e','e@example.test');
create table fixture_allowlist_codes (recipient text, code text);
grant all on fixture_allowlist_codes to authenticated;
update public.qadr_owned_category_rollout
  set enabled = false, expense_assignment_enabled = false, budget_enabled = false, auto_enroll_households = false
  where singleton;
delete from public.qadr_owned_household_allowlist;
set role authenticated;
select pg_temp.as_user('0a');
insert into public.qadr_households (id,name) values
 ('10000000-0000-0000-0000-000000000001','Pilot'),
 ('10000000-0000-0000-0000-000000000002','Nonpilot');
insert into fixture_allowlist_codes select 'b', public.qadr_household_invite('10000000-0000-0000-0000-000000000001','editor')->>'invite_code';
insert into fixture_allowlist_codes select 'c', public.qadr_household_invite('10000000-0000-0000-0000-000000000001','viewer')->>'invite_code';
insert into fixture_allowlist_codes select 'd', public.qadr_household_invite('10000000-0000-0000-0000-000000000002','editor')->>'invite_code';
insert into fixture_allowlist_codes select 'e', public.qadr_household_invite('10000000-0000-0000-0000-000000000001','editor','e@example.test')->>'invite_code';
select pg_temp.fails($$insert into public.qadr_owned_household_allowlist (household_id,verified_clients_at,verified_backups_at)
 values ('10000000-0000-0000-0000-000000000001',now(),now())$$,'42501','household owner cannot approve their own rollout');
select pg_temp.fails($$select public.qadr_owned_household_enabled('10000000-0000-0000-0000-000000000001','categories')$$,'42501','private activation helper is not client-callable');
insert into public.qadr_accounts (id,name,household_id,household_owned) values
 ('20000000-0000-0000-0000-000000000001','Pilot account','10000000-0000-0000-0000-000000000001',true),
 ('20000000-0000-0000-0000-000000000002','Nonpilot account','10000000-0000-0000-0000-000000000002',true);
insert into public.qadr_transactions (id,type,amount,account_id,date) values
 ('30000000-0000-0000-0000-000000000001','expense',500,'20000000-0000-0000-0000-000000000001',current_date),
 ('30000000-0000-0000-0000-000000000002','expense',500,'20000000-0000-0000-0000-000000000002',current_date);
reset role;
update public.qadr_owned_category_rollout set enabled = true, expense_assignment_enabled = true, budget_enabled = true;
set role authenticated;
select pg_temp.as_user('0a');
select pg_temp.expect(not (public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000001')->>'enabled')::boolean,'global switches alone leave every household off');
select pg_temp.expect(public.qadr_can_roundtrip_portable_backup(),'global switches alone do not block legacy-compatible JSON backup');
reset role;
insert into public.qadr_owned_household_allowlist (household_id,verified_clients_at,verified_backups_at)
 values ('10000000-0000-0000-0000-000000000001',now(),now());
set role authenticated;
select pg_temp.as_user('0a');
select pg_temp.expect((public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000001')->>'can_write')::boolean,'allowlisted owner can write categories');
select pg_temp.expect(not (public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000001')->>'can_assign_expenses')::boolean and
  not (public.qadr_owned_budget_capability('10000000-0000-0000-0000-000000000001')->>'enabled')::boolean,'assignment and budget require distinct household opt-ins');
select pg_temp.expect(not public.qadr_can_roundtrip_portable_backup(),'pilot memberships block the portable JSON guard before first owned insert');
reset role;
update public.qadr_owned_household_allowlist set expense_assignment_allowed = true, budgets_allowed = true
  where household_id = '10000000-0000-0000-0000-000000000001';
set role authenticated;
select pg_temp.as_user('0b');
select public.qadr_household_join((select code from fixture_allowlist_codes where recipient = 'b'));
select pg_temp.expect((public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000001')->>'can_assign_expenses')::boolean and
  (public.qadr_owned_budget_capability('10000000-0000-0000-0000-000000000001')->>'can_write')::boolean,'authorized first-household editor gets all verified capabilities');
select public.qadr_save_owned_category('10000000-0000-0000-0000-000000000001','Pilot category');
with category as materialized (select id from public.qadr_list_owned_categories('10000000-0000-0000-0000-000000000001'))
select pg_temp.expect((select (public.qadr_assign_owned_expense_category('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',id)).category_id = id from category),'authorized scoped assignment succeeds');
with category as materialized (select id from public.qadr_list_owned_categories('10000000-0000-0000-0000-000000000001'))
select pg_temp.expect((select (public.qadr_save_owned_budget_in_currency('10000000-0000-0000-0000-000000000001',id,600,'AED','2028-01')).category_id = id from category),'authorized currency-aware budget save succeeds');
select pg_temp.fails($$select public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000002')$$,'42501','membership in pilot cannot access other household');
select pg_temp.as_user('0c');
select public.qadr_household_join((select code from fixture_allowlist_codes where recipient = 'c'));
select pg_temp.expect((select count(*) from public.qadr_list_owned_budgets('10000000-0000-0000-0000-000000000001')) = 1
  and not (public.qadr_owned_budget_capability('10000000-0000-0000-0000-000000000001')->>'can_write')::boolean,'active pilot viewer can read but not write');
select pg_temp.as_user('0d');
select public.qadr_household_join((select code from fixture_allowlist_codes where recipient = 'd'));
select pg_temp.expect(not (public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000002')->>'can_write')::boolean and
  not (public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000002')->>'can_assign_expenses')::boolean and
  not (public.qadr_owned_budget_capability('10000000-0000-0000-0000-000000000002')->>'can_write')::boolean,'unselected household stays off while pilot is active');
select pg_temp.expect(public.qadr_can_roundtrip_portable_backup(),'nonpilot-only membership retains portable JSON backup');
select pg_temp.fails($$select public.qadr_save_owned_category('10000000-0000-0000-0000-000000000002','No writes')$$,'55000','nonpilot editor cannot use category writer directly');
select pg_temp.fails($$select public.qadr_save_owned_budget('10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001',600,'2027-01')$$,'55000','nonpilot editor cannot use budget writer directly');
select pg_temp.fails($$select public.qadr_assign_owned_expense_category('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002')$$,'55000','nonpilot editor cannot use assignment writer directly');
select pg_temp.fails($$select * from public.qadr_list_owned_categories('10000000-0000-0000-0000-000000000001')$$,'42501','nonpilot membership cannot read pilot category list');
select pg_temp.fails($$select * from public.qadr_list_owned_budgets('10000000-0000-0000-0000-000000000001')$$,'42501','nonpilot membership cannot read pilot budget list');
select pg_temp.as_user('0e');
select pg_temp.fails($$select public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000001')$$,'42501','unaccepted invite grants no capabilities');
select pg_temp.fails($$select public.qadr_save_owned_category('10000000-0000-0000-0000-000000000001','No pending writes')$$,'42501','unaccepted invite cannot write');
select pg_temp.expect(public.qadr_can_roundtrip_portable_backup(),'pending invite does not affect JSON backup');
reset role;
delete from public.qadr_owned_household_allowlist where household_id = '10000000-0000-0000-0000-000000000001';
set role authenticated;
select pg_temp.as_user('0b');
select pg_temp.expect(not (public.qadr_owned_category_capability('10000000-0000-0000-0000-000000000001')->>'enabled')::boolean and
  not (public.qadr_owned_budget_capability('10000000-0000-0000-0000-000000000001')->>'enabled')::boolean,'removing allowlist closes pilot writes and capability');
select pg_temp.expect((select count(*) from public.qadr_list_owned_categories('10000000-0000-0000-0000-000000000001')) = 1 and
  (select count(*) from public.qadr_list_owned_budgets('10000000-0000-0000-0000-000000000001')) = 1,'opt-out preserves owned category and budget rows as read-only');
select pg_temp.expect((select category_id is not null from public.qadr_transactions where id = '30000000-0000-0000-0000-000000000001'),'opt-out keeps existing expense link untouched');
select pg_temp.expect(not public.qadr_can_roundtrip_portable_backup(),'old JSON guard still blocks retained owned rows after opt-out');
select public.qadr_household_leave('10000000-0000-0000-0000-000000000001',null);
select pg_temp.fails($$select * from public.qadr_list_owned_budgets('10000000-0000-0000-0000-000000000001')$$,'42501','departed member cannot read retained data');
select pg_temp.expect(public.qadr_can_roundtrip_portable_backup(),'departed member can back up their own legacy-visible records');
reset role;
