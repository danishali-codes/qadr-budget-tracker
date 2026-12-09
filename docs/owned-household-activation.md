# Per-household ownership pilot (default off)

Installing the checkpoint never enrolls a household. The private allowlist starts empty. Existing global booleans are emergency switches only: they cannot activate features in an unenrolled household. Existing partner rows, legacy sharing, ownership, budgets, and expense links are not rewritten. No old global state seeds the allowlist.

## Before a pilot

1. Check the candidate by exact household UUID, not display name. Inventory its active members and actual clients. Verify compatible Android/web releases and that ownership round-trips are supported or that incomplete old-client JSON export/restore is explicitly blocked. The current client refusal is not a replacement for a correct ownership backup; old APKs do not call it. If verification fails, do not enroll.
2. Verify the same real Supabase Auth/PostgREST role grants and lifecycle behavior on staging with synthetic data. Confirm no existing retirement dependency and capture verification evidence privately. A database operator records the client and backup verification timestamps in the private allowlist for **only that candidate**. No user/service-role API is granted this operation.
3. Enable only needed emergency switches. An allowlisted household is eligible for category create/rename when the global category switch is on. Scoped expense assignment and budgets also require separate global switches **and** that same allowlist row's separate subfeature opt-ins (both false by default). Opting in to one does not enroll other households, members or workflows.
4. Confirm each selected user's role and UI, and check a nonselected household still exposes ordinary personal/shared data with ownership features off. Neither a pending invitation nor membership in another household grants read or write access.

## Stop or roll back the pilot

Remove that household's allowlist row, or switch off just its assignment/budget booleans. The emergency switch can stop every enrolled household. Existing owned rows can still be read by active members and remain linked; they are safely read-only when their gate is off. Legacy table APIs still hide owned objects. Because portable backups don't faithfully preserve ownership, current clients continue rejecting an owned workspace even after opt-out. Unselected households with no owned rows retain their legacy-compatible JSON backup behavior. A former member with no remaining owned household no longer fails that preflight.

This checkpoint provides neither full owned retirement nor support for old APK backup flows; re-enable writes only after compatible-client and backup verification. The two-party allowlist/flag locks prevent a concurrent revocation from racing an admitted write, but a portable backup is still a separate operation outside the mutation transaction. Do not activate while a household is conducting a backup/restore.
