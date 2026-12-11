import { useContext, type ReactNode } from "react";
import { accountOptionGroups, isReadOnlyAccount } from "./accountOptionGroups";
import { AccountViewerContext } from "./accountViewer";
import type { Account } from "./domain";
import { translateText as uiText } from "./i18n";

export function accountOptionGroupLabel(label: string, offBudget: boolean) {
  return offBudget
    ? `${uiText(label)} (${uiText("Off budget")})`
    : uiText(label);
}

/** Native option groups keep duplicate names distinguishable without
 * changing option values or restricting the caller's eligible accounts. */
export function AccountOptions<
  T extends Pick<
    Account,
    "id" | "name" | "off_budget" | "household_id" | "household_owned"
  > &
    Partial<Pick<Account, "user_id">>,
>({
  accounts,
  includeReadOnly = false,
  keep,
  render = (a) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ),
}: {
  accounts: readonly T[];
  /** Also list accounts other members shared with you (filters, read-only views). */
  includeReadOnly?: boolean;
  /** An account to keep listed even if read-only (the current value). */
  keep?: string | null;
  /** Renders one `<option>` (with a key). */
  render?: (account: T) => ReactNode;
}) {
  const viewer = useContext(AccountViewerContext);
  const listed = includeReadOnly
    ? accounts
    : accounts.filter((a) => a.id === keep || !isReadOnlyAccount(a, viewer));
  return accountOptionGroups(listed).map(
    ({ label, offBudget, accounts: choices }) =>
      label ? (
        <optgroup
          key={`${label}:${offBudget}`}
          label={accountOptionGroupLabel(label, offBudget)}
        >
          {choices.map(render)}
        </optgroup>
      ) : (
        choices.map(render)
      ),
  );
}
