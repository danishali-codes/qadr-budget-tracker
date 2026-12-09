# Household workspaces & personal-card attribution rollout

Household workspaces give **Me**, each **Household**, and **Everything** separate accounts, categories, and budgets:

1. Within a household workspace, household-owned items (**Owned by this household**) appear first and existing personal items shared into the household (**Shared from a personal workspace**) appear in a secondary section without quietly converting ownership, IDs, balances, or history.
2. A household owner or editor can record an unsplit household expense on a personal card using a category owned by that household. The charge stays on the card, projects only the explicitly shared fields (`date`, `payee`, `amount`, `currency`, `category_id`, `paid_by`, and optional card name if opted in) into `qadr_household_expenses`, counts once toward the household budget, is excluded from personal spending, and counts once in Everything.

## Database migrations

- `supabase/migrations/20261212001000_personal_card_household_attribution.sql`: installs `qadr_attribute_personal_expense(...)` and `qadr_create_personal_attributed_expense(...)`, extends `qadr_owned_category_capability(p_household_id)` with `can_attribute_personal_expenses`, and keeps older-client and portable JSON backup guards strict.
- `supabase/migrations/20261214000000_auto_enroll_household_workspaces.sql`: turns on `qadr_owned_category_rollout` (`enabled`, `expense_assignment_enabled`, `budget_enabled`, `auto_enroll_households`), enrolls all existing households in `qadr_owned_household_allowlist`, and installs the `qadr_households_auto_enroll_workspace` trigger so every future household is automatically enabled on creation.

## Applying to Supabase

Push migrations via `supabase db push` (or run `20261212001000_personal_card_household_attribution.sql` followed by `20261214000000_auto_enroll_household_workspaces.sql` in the SQL Editor). No per-household SQL is needed for existing or future households.

Run the SQL authorization test suite against disposable Postgres:

```bash
PGHOST=<host> PGPORT=<port> PGUSER=postgres supabase/tests/run.sh
```

## Compatibility & explicit boundaries

- **Older clients**: Legacy table RLS continues hiding `household_owned` categories and budgets. `qadr_protect_owned_category_link()` rejects direct REST/older-client updates that change `category_id`, `share_household_id`, `share_amount`, or `account_id` on an attributed row, and blocks bulk updates (`qadr_bulk_update_transactions`) from clearing or overwriting owned category links.
- **Portable JSON backups**: Both `qadr_can_roundtrip_portable_backup()` (server) and `createBackup()` (client) refuse legacy JSON export when any transaction references a household-owned category, preventing silent loss of attribution links on restore.
- **Split transactions**: Untouched and explicitly disabled in the UI when a household-owned category is selected, and rejected server-side (`splits <> '[]'::jsonb`). Users can save as a single expense or pick a personal category to split.
- **Bulk imports (CSV / SMS / PDF) & bulk edit**: Untouched for household-owned categories; imported transactions continue using personal/legacy categories and can be attributed individually afterward.
- **Unchanged domains**: Net Worth calculations, asset records, loan payoff, and recurring schedules are untouched.

## Emergency stop / per-household opt-out

To pause writes for a single household without affecting existing data:

```sql
update public.qadr_owned_household_allowlist
set expense_assignment_allowed = false, budgets_allowed = false
where household_id = '<home_uuid>';
```

To pause globally (and stop auto-enrolling newly created households):

```sql
update public.qadr_owned_category_rollout
set enabled = false, expense_assignment_enabled = false, budget_enabled = false, auto_enroll_households = false
where singleton;
```

Even after pausing or leaving a household, the personal card owner can still remove household attribution (`p_household_id => null`) via `qadr_attribute_personal_expense` to move their expense cleanly back to their personal workspace.
