# Household workspaces & personal-card attribution rollout

This rollout extends the default-off household ownership pilot (`docs/owned-household-activation.md`) so:

1. **Me**, each **Household**, and **Everything** act as clear workspaces with separate accounts, categories, and budgets.
2. Within a household workspace, household-owned items (**Owned by this household**) appear first and existing personal items shared into the household (**Shared from a personal workspace**) appear in a secondary section without quietly converting ownership, IDs, balances, or history.
3. A household owner or editor can record an unsplit household expense on a personal card using a category owned by that household. The charge stays on the card, projects only the explicitly shared fields (`date`, `payee`, `amount`, `currency`, `category_id`, `paid_by`, and optional card name if opted in) into `qadr_household_expenses`, counts once toward the household budget, is excluded from personal spending, and counts once in Everything.

## Database migration (default off)

Migration file: `supabase/migrations/20261212001000_personal_card_household_attribution.sql`

- Installs `qadr_attribute_personal_expense(...)` and `qadr_create_personal_attributed_expense(...)`.
- Extends `qadr_owned_category_capability(p_household_id)` with `can_attribute_personal_expenses`.
- Keeps `qadr_protect_owned_category_link()` and `qadr_can_roundtrip_portable_backup()` strict so older clients, direct REST updates, bulk edits, split transactions, and unverified portable JSON backups cannot drop or corrupt owned category links.
- Does **not** enable any rollout switch and does **not** enroll any household in `qadr_owned_household_allowlist`.

## Staging setup (disposable or staging Supabase)

1. Apply all migrations in order, including `20261212001000_personal_card_household_attribution.sql`.
2. Run the SQL authorization test suite against disposable Postgres:
   ```bash
   PGHOST=<host> PGPORT=<port> PGUSER=postgres supabase/tests/run.sh
   ```
   Verify `personal_card_household_attribution.test.sql` and all existing household RLS tests pass.
3. Create synthetic test data with:
   - Member A (owner of **Home** and **Second Home**) with a personal card (`share_name_with_household = false`), a household-owned account, and same-name `Groceries` categories in Personal and Home.
   - Member B (viewer in **Home**; later tested as editor).
   - **Second Home** left **un-enrolled** (pilot off).
4. Enable the pilot **only** for the exact staging household UUID (`<home_uuid>`):
   ```sql
   update public.qadr_owned_category_rollout
   set
     enabled = true,
     expense_assignment_enabled = true,
     budgets_enabled = true,
     updated_at = now()
   where id = true;

   insert into public.qadr_owned_household_allowlist (
     household_id,
     clients_verified_at,
     backup_verified_at,
     expense_assignment_enabled,
     budgets_enabled,
     note
   ) values (
     '<home_uuid>',
     now(),
     now(),
     true,
     true,
     'Staging pilot verification'
   )
   on conflict (household_id) do update set
     clients_verified_at = excluded.clients_verified_at,
     backup_verified_at = excluded.backup_verified_at,
     expense_assignment_enabled = true,
     budgets_enabled = true,
     updated_at = now();
   ```
5. Verify in the web app:
   - Member A sees **Me / Home / Second Home / Everything** in the workspace switch.
   - In **Home**, Member A can create/rename owned categories and budgets, record an expense on their personal card using Home's `Groceries` category (seeing the pre-save sharing preview), inspect `Personal / Household / Total` on the card settings screen and drill down into Activity, and edit/reclassify/remove attribution without duplicating the transaction or changing the card balance.
   - Member B (viewer) sees the projected shared expense and Home budget totals, cannot see Member A's personal card balance, private notes, or unrelated personal transactions, and cannot mutate categories, budgets, or attributions.
   - **Second Home** stays completely isolated with pilot features off.

## Compatibility & explicit boundaries

- **Older clients**: Legacy table RLS continues hiding `household_owned` categories and budgets. `qadr_protect_owned_category_link()` rejects direct REST/older-client updates that change `category_id`, `share_household_id`, `share_amount`, or `account_id` on an attributed row, and blocks bulk updates (`qadr_bulk_update_transactions`) from clearing or overwriting owned category links.
- **Portable JSON backups**: Both `qadr_can_roundtrip_portable_backup()` (server) and `createBackup()` (client) refuse legacy JSON export when any transaction references a household-owned category, preventing silent loss of attribution links on restore.
- **Split transactions**: Untouched and explicitly disabled in the UI when a household-owned category is selected, and rejected server-side (`splits <> '[]'::jsonb`). Users can save as a single expense or pick a personal category to split.
- **Bulk imports (CSV / SMS / PDF) & bulk edit**: Untouched for household-owned categories; imported transactions continue using personal/legacy categories and can be attributed individually afterward.
- **Unchanged domains**: Net Worth calculations, asset records, loan payoff, and recurring schedules are untouched.

## Rollback / stop

To pause writes for a single household without affecting existing data:

```sql
update public.qadr_owned_household_allowlist
set expense_assignment_enabled = false, budgets_enabled = false, updated_at = now()
where household_id = '<home_uuid>';
```

To stop the pilot globally:

```sql
update public.qadr_owned_category_rollout
set enabled = false, expense_assignment_enabled = false, budgets_enabled = false, updated_at = now()
where id = true;
```

Even after pausing or leaving a household, the personal card owner can still remove household attribution (`p_household_id => null`) via `qadr_attribute_personal_expense` to move their expense cleanly back to their personal workspace.
