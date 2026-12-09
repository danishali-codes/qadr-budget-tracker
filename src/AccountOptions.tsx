import type { ReactNode } from "react";
import { accountOptionGroups } from "./accountOptionGroups";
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
  >,
>({
  accounts,
  render = (a) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ),
}: {
  accounts: readonly T[];
  /** Renders one `<option>` (with a key). */
  render?: (account: T) => ReactNode;
}) {
  return accountOptionGroups(accounts).map(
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
