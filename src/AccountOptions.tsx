import type { ReactNode } from "react";
import type { Account } from "./domain";
import { translateText as uiText } from "./i18n";
import { isOffBudget } from "./offBudget";

/**
 * `<option>`s for an account picker. When some accounts are off budget, they
 * go in their own "Off budget" group below the on-budget ones.
 */
export function AccountOptions<
  T extends Pick<Account, "id" | "name" | "off_budget">,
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
  const off = accounts.filter((a) => isOffBudget(a));
  if (!off.length) return <>{accounts.map(render)}</>;
  const on = accounts.filter((a) => !isOffBudget(a));
  return (
    <>
      {on.length > 0 && (
        <optgroup label={uiText("On budget")}>{on.map(render)}</optgroup>
      )}
      <optgroup label={uiText("Off budget")}>{off.map(render)}</optgroup>
    </>
  );
}
