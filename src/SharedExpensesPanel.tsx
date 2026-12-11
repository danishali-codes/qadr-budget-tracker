import { useEffect, useMemo, useState } from "react";
import { AccountOptions } from "./AccountOptions";
import { parseCurrencyMinor, formatCurrencyInput } from "./currency";
import {
  errorMessage,
  money,
  type Account,
  type Category,
  type Household,
  type HouseholdExpense,
  type HouseholdMember,
  type HouseholdSettleMode,
  type HouseholdSettlement,
} from "./domain";
import type { SettleHouseholdInput } from "./backendTypes";
import { confirmDialog } from "./dialogStore";
import { translateText as uiText } from "./i18n";
import {
  openExpenses,
  reimburseBalances,
  needsConvertedTotal,
  splitDebts,
  type HouseholdBalances,
  type ReimburseBalance,
} from "./sharedExpenses";

/**
 * Shared expenses for one household: who owes whom (by paying account when
 * names are shared), the latest shared expenses, and settling up.
 */
export function SharedExpensesPanel({
  household,
  members,
  userId,
  accounts,
  categories,
  expenses,
  settlements,
  canEdit,
  isOwner,
  disabled,
  memberLabel,
  onSettle,
  onDeleteSettlement,
  onSetSettleMode,
  loadBalances,
}: {
  household: Household;
  /** Active members of this household. */
  members: HouseholdMember[];
  userId: string;
  accounts: Account[];
  categories: Category[];
  expenses: HouseholdExpense[];
  settlements: HouseholdSettlement[];
  canEdit: boolean;
  isOwner: boolean;
  disabled: boolean;
  memberLabel: (userId: string | null) => string;
  onSettle?: (input: SettleHouseholdInput) => Promise<void>;
  onDeleteSettlement?: (id: string, removeTransfer?: boolean) => Promise<void>;
  onSetSettleMode?: (mode: HouseholdSettleMode) => Promise<void>;
  /** Server totals in the household's currency (null on older servers). */
  loadBalances?: (householdId: string) => Promise<HouseholdBalances | null>;
}) {
  const mode: HouseholdSettleMode = household.settle_mode ?? "reimburse";
  const memberIds = members
    .map((m) => m.user_id)
    .filter((id): id is string => !!id);
  const balances = useMemo(
    () => reimburseBalances(household.id, expenses, settlements),
    [household.id, expenses, settlements],
  );
  const debts = useMemo(
    () =>
      splitDebts(
        household.id,
        memberIds,
        expenses,
        settlements,
        household.split ?? {},
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [household.id, memberIds.join(","), expenses, settlements, household.split],
  );
  // Totals across currencies come from the server, which converts with the
  // stored exchange rates. Refetch whenever the expenses or settle-ups change.
  const [serverBalances, setServerBalances] =
    useState<HouseholdBalances | null>(null);
  useEffect(() => {
    if (!loadBalances) return;
    let live = true;
    loadBalances(household.id)
      .then((b) => {
        if (live) setServerBalances(b);
      })
      .catch(() => {
        if (live) setServerBalances(null);
      });
    return () => {
      live = false;
    };
  }, [loadBalances, household.id, expenses, settlements, household.settle_mode]);
  const converted =
    serverBalances && serverBalances.householdId === household.id && needsConvertedTotal(serverBalances)
      ? serverBalances
      : null;
  const missingRates = converted
    ? [...new Set(converted.people.flatMap((p) => p.missing))].sort()
    : [];
  const recent = useMemo(
    () => openExpenses(household.id, expenses).slice(0, 8),
    [household.id, expenses],
  );
  const recentSettlements = settlements
    .filter((s) => s.household_id === household.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 5);
  const categoryName = (id: string | null) =>
    categories.find((c) => c.id === id)?.name ?? "";

  // Pay back from an account the household owns, or one of yours you shared:
  // another member's shared card is theirs to move money from.
  const homeAccounts = accounts.filter(
    (a) =>
      a.household_id === household.id &&
      (a.household_owned || a.user_id === userId),
  );
  const myAccounts = accounts.filter(
    (a) => !a.household_owned && (!a.user_id || a.user_id === userId),
  );

  const [settling, setSettling] = useState<{
    currency: string;
    forAccountId: string;
    amountText: string;
    fromAccountId: string;
    toAccountId: string;
    toUser: string;
  } | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  // A settle-up transfer only moves money between accounts in its currency.
  const inCurrency = (list: typeof accounts, currency: string) =>
    list.filter((a) => (a.currency || "AED") === currency);

  function startSettle(currency: string, amount: number, forAccountId = "") {
    setError("");
    const from = inCurrency(homeAccounts, currency);
    const to = inCurrency(myAccounts, currency);
    setSettling({
      currency,
      forAccountId,
      amountText: formatCurrencyInput(Math.max(0, amount), currency),
      fromAccountId: from[0]?.id ?? "",
      toAccountId:
        forAccountId && to.some((a) => a.id === forAccountId)
          ? forAccountId
          : (to[0]?.id ?? ""),
      toUser: "",
    });
  }

  async function submitSettle() {
    if (!settling || !onSettle) return;
    setError("");
    setWorking(true);
    try {
      const amount = parseCurrencyMinor(settling.amountText, settling.currency);
      if (!(amount > 0)) throw new Error(uiText("Enter an amount to settle."));
      const transfer =
        mode === "reimburse" && settling.fromAccountId && settling.toAccountId;
      await onSettle({
        householdId: household.id,
        amount,
        currency: settling.currency,
        ...(mode === "split"
          ? { toUser: settling.toUser || null }
          : { forAccountId: settling.forAccountId || null }),
        ...(transfer
          ? {
              fromAccountId: settling.fromAccountId,
              toAccountId: settling.toAccountId,
            }
          : {}),
      });
      setSettling(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }

  // Undo keeps the transfer unless they choose to remove it: the money may
  // really have moved between the accounts.
  async function undoSettlement(s: HouseholdSettlement) {
    if (!onDeleteSettlement) return;
    const ok = await confirmDialog({
      title: uiText("Undo this settle-up?"),
      message: uiText("Balances go back to how they were before it."),
      confirmLabel: uiText("Undo"),
    });
    if (!ok) return;
    const removeTransfer = s.transaction_id
      ? await confirmDialog({
          title: uiText("Remove the transfer too?"),
          message: uiText(
            "This settle-up also recorded a transfer between accounts. Keep it if the money really moved.",
          ),
          confirmLabel: uiText("Remove transfer"),
          cancelLabel: uiText("Keep transfer"),
          tone: "danger",
        })
      : false;
    await onDeleteSettlement(s.id, removeTransfer);
  }

  const myBalances = balances.filter((b) => b.userId === userId);
  const busy = disabled || working;

  function balanceLine(b: ReimburseBalance) {
    const who = b.userId === userId ? uiText("you") : memberLabel(b.userId);
    return b.amount > 0
      ? `${household.name} ${uiText("owes")} ${who} ${money(b.amount, b.currency)}`
      : `${who} ${uiText("was paid back")} ${money(-b.amount, b.currency)} ${uiText("too much")}`;
  }

  return (
    <div className="shared-expenses">
      <div className="household-section-label">{uiText("Shared expenses")}</div>
      {isOwner && onSetSettleMode && (
        <div
          className="segmented"
          role="group"
          aria-label={uiText("How shared expenses are settled")}
        >
          {(["reimburse", "split"] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={busy}
              aria-pressed={mode === m}
              className={`segmented-btn ${mode === m ? "active" : ""}`}
              onClick={() => void onSetSettleMode(m)}
            >
              {m === "reimburse"
                ? uiText("Household pays back")
                : uiText("Split between members")}
            </button>
          ))}
        </div>
      )}

      {mode === "reimburse" ? (
        balances.length ? (
          <div className="household-list">
            {balances.map((b) => (
              <div className="shared-balance" key={`${b.userId}|${b.currency}`}>
                <div className="shared-balance-head">
                  <strong>{balanceLine(b)}</strong>
                  {b.userId === userId &&
                    b.amount > 0 &&
                    canEdit &&
                    onSettle && (
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => startSettle(b.currency, b.amount)}
                      >
                        {uiText("Settle up")}
                      </button>
                    )}
                </div>
                {b.byAccount.length > 1 ||
                (b.byAccount.length === 1 && b.byAccount[0].accountId) ? (
                  <ul className="shared-balance-parts">
                    {b.byAccount.map((part) => (
                      <li key={part.accountId ?? "personal"}>
                        <span>{part.label ?? uiText("Personal account")}</span>
                        <span className="num">
                          {money(part.amount, b.currency)}
                        </span>
                        {b.userId === userId &&
                          part.accountId &&
                          canEdit &&
                          onSettle && (
                            <button
                              type="button"
                              className="text-button"
                              disabled={busy}
                              onClick={() =>
                                startSettle(
                                  b.currency,
                                  part.amount,
                                  part.accountId ?? "",
                                )
                              }
                            >
                              {uiText("Settle this")}
                            </button>
                          )}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">{uiText("All settled up.")}</p>
        )
      ) : debts.length ? (
        <div className="household-list">
          {debts.map((d) => (
            <div
              className="shared-balance"
              key={`${d.from}|${d.to}|${d.currency}`}
            >
              <div className="shared-balance-head">
                <strong>
                  {d.from === userId ? uiText("You") : memberLabel(d.from)}{" "}
                  {uiText("owe(s)")}{" "}
                  {d.to === userId ? uiText("you") : memberLabel(d.to)}{" "}
                  {money(d.amount, d.currency)}
                </strong>
                {d.from === userId && canEdit && onSettle && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      startSettle(d.currency, d.amount);
                      setSettling((s) => (s ? { ...s, toUser: d.to } : s));
                    }}
                  >
                    {uiText("Settle up")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">{uiText("All settled up.")}</p>
      )}


      {converted && (
        <div className="household-list">
          <div className="household-section-label">
            {uiText("In")} {converted.currency}
          </div>
          {converted.mode === "split" ? (
            converted.debts.length ? (
              converted.debts.map((d) => (
                <div className="shared-balance" key={`total|${d.from}|${d.to}`}>
                  <div className="shared-balance-head">
                    <strong>
                      {d.from === userId ? uiText("You") : memberLabel(d.from)}{" "}
                      {uiText("owe(s)")}{" "}
                      {d.to === userId ? uiText("you") : memberLabel(d.to)}{" "}
                      {money(d.amount, d.currency)}
                    </strong>
                  </div>
                </div>
              ))
            ) : (
              <p className="muted small">{uiText("All settled up.")}</p>
            )
          ) : (
            converted.people
              .filter((p) => p.total !== 0)
              .map((p) => (
                <div className="shared-balance" key={`total|${p.userId}`}>
                  <div className="shared-balance-head">
                    <strong>
                      {p.total > 0
                        ? `${household.name} ${uiText("owes")} ${p.userId === userId ? uiText("you") : memberLabel(p.userId)} ${money(p.total, converted.currency)}`
                        : `${p.userId === userId ? uiText("you") : memberLabel(p.userId)} ${uiText("was paid back")} ${money(-p.total, converted.currency)} ${uiText("too much")}`}
                    </strong>
                  </div>
                </div>
              ))
          )}
          {missingRates.length > 0 && (
            <p className="muted small">
              {uiText("No exchange rate yet for")} {missingRates.join(", ")}.{" "}
              {uiText("Those amounts are left out of this total and shown in their own currency above.")}
            </p>
          )}
        </div>
      )}

      {settling && (
        <div className="household-leave-panel">
          <label>
            {uiText("Amount")} ({settling.currency})
            <input
              inputMode="decimal"
              value={settling.amountText}
              onChange={(e) =>
                setSettling({ ...settling, amountText: e.target.value })
              }
            />
          </label>
          {mode === "reimburse" ? (
            <>
              <label>
                {uiText("Paid from")}
                <select
                  value={settling.fromAccountId}
                  onChange={(e) =>
                    setSettling({ ...settling, fromAccountId: e.target.value })
                  }
                >
                  <option value="">
                    {uiText("No transfer, just record it")}
                  </option>
                  <AccountOptions accounts={inCurrency(homeAccounts, settling.currency)} />
                </select>
              </label>
              {settling.fromAccountId && (
                <label>
                  {uiText("Into")}
                  <select
                    value={settling.toAccountId}
                    onChange={(e) =>
                      setSettling({ ...settling, toAccountId: e.target.value })
                    }
                  >
                    <AccountOptions accounts={inCurrency(myAccounts, settling.currency)} />
                  </select>
                </label>
              )}
            </>
          ) : (
            <label>
              {uiText("Paid to")}
              <select
                value={settling.toUser}
                onChange={(e) =>
                  setSettling({ ...settling, toUser: e.target.value })
                }
              >
                <option value="">{uiText("Choose a member")}</option>
                {[
                  ...new Set([
                    ...memberIds,
                    // Former members you still owe can be paid too.
                    ...debts.filter((d) => d.from === userId).map((d) => d.to),
                  ]),
                ]
                  .filter((id) => id !== userId)
                  .map((id) => (
                    <option key={id} value={id}>
                      {memberLabel(id)}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <div className="household-card-actions">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => void submitSettle()}
            >
              {uiText("Record settle-up")}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={working}
              onClick={() => setSettling(null)}
            >
              {uiText("Cancel")}
            </button>
          </div>
        </div>
      )}

      {myBalances.length === 0 && recent.length === 0 && (
        <p className="muted small">
          {uiText(
            "Share an expense from one of your own accounts and it shows here. The household sees the date, payee, shared amount and category, never your account's other activity.",
          )}
        </p>
      )}

      {recent.length > 0 && (
        <div className="household-list">
          {recent.map((e) => (
            <div className="household-member-row" key={e.id}>
              <div className="household-member-info">
                <span className="household-member-name">
                  {e.payee || uiText("Expense")}
                </span>
                <span className="muted small">
                  {e.date} ·{" "}
                  {e.paid_by === userId
                    ? uiText("you")
                    : memberLabel(e.paid_by)}
                  {" · "}
                  {e.paid_from_label ?? uiText("Personal account")}
                  {e.category_id ? ` · ${categoryName(e.category_id)}` : ""}
                </span>
              </div>
              <span className="num">{money(e.amount, e.currency)}</span>
            </div>
          ))}
        </div>
      )}

      {recentSettlements.length > 0 && (
        <div className="household-list">
          {recentSettlements.map((s) => (
            <div className="household-member-row" key={s.id}>
              <div className="household-member-info">
                <span className="household-member-name">
                  {s.from_user
                    ? `${s.from_user === userId ? uiText("You") : memberLabel(s.from_user)} ${uiText("paid")} ${s.to_user === userId ? uiText("you") : memberLabel(s.to_user)}`
                    : `${household.name} ${uiText("paid back")} ${s.to_user === userId ? uiText("you") : memberLabel(s.to_user)}`}
                </span>
                <span className="muted small">{s.date}</span>
              </div>
              <div className="household-member-actions">
                <span className="num">{money(s.amount, s.currency)}</span>
                {s.created_by === userId && onDeleteSettlement && (
                  <button
                    type="button"
                    className="text-button"
                    disabled={busy}
                    onClick={() => void undoSettlement(s)}
                  >
                    {uiText("Undo")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
