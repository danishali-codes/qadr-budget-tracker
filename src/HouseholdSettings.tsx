import { translateText as uiText } from "./i18n";
import { useCallback, useEffect, useState } from "react";
import type { SettleHouseholdInput } from "./backendTypes";
import { OwnedHouseholdCategories, type OwnedCategoryBackend } from "./OwnedHouseholdCategories";
import { SharedExpensesPanel } from "./SharedExpensesPanel";
import { confirmDialog } from "./dialogStore";
import {
  Check,
  Copy,
  LogOut,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  errorMessage,
  today,
  type Account,
  type Budget,
  type Category,
  type Household,
  type HouseholdExpense,
  type HouseholdMember,
  type HouseholdRole,
  type HouseholdSettleMode,
  type HouseholdSettlement,
} from "./domain";
import {
  HOUSEHOLD_ROLE_LABELS,
  canChangeRole,
  createDemoHouseholdState,
  demoSampleHousehold,
  generateDemoInviteCode,
  householdMembersFor,
  inviteDaysLeft,
  normalizeInviteCode,
  normalizeInviteEmail,
  planLeave,
  userRoleInHousehold,
  validateHouseholdName,
} from "./household";

const demoStore = createDemoHouseholdState();

export type HouseholdSection =
  "expenses" | "members" | "accounts" | "budgets" | "categories";

export function HouseholdSettings({
  demo,
  userId,
  userEmail,
  accounts,
  budgets,
  categories,
  busy,
  onLoadHouseholds,
  onCreateHousehold,
  onCreateInvite,
  onJoinHousehold,
  onLeaveHousehold,
  onDeleteHousehold,
  onSetMemberRole,
  onRemoveMember,
  onToggleAccountShare,
  onCreateAccount,
  onGiveAccountToHousehold,
  onToggleBudgetShare,
  onToggleCategoryShare,
  ownedCategoryBackend,
  onReloadLedger,
  onDemoSample,
  onLoadSharedExpenses,
  onSettle,
  onDeleteSettlement,
  onSetSettleMode,
  section,
  onOpenBudgets,
}: {
  /** Show one part only (a page of the Household section); all parts when unset. */
  section?: HouseholdSection;
  /** Opens the Budgets page showing this household's budgets. */
  onOpenBudgets?: (householdId: string) => void;
  demo: boolean;
  userId?: string;
  userEmail?: string;
  accounts: Account[];
  budgets: Budget[];
  categories: Category[];
  ownedCategoryBackend?: OwnedCategoryBackend;
  busy?: boolean;
  onLoadHouseholds?: () => Promise<{
    households: Household[];
    members: HouseholdMember[];
    supported: boolean;
  }>;
  onCreateHousehold?: (name: string) => Promise<{
    household: Household;
    member: HouseholdMember;
  }>;
  onCreateInvite?: (
    householdId: string,
    role: HouseholdRole,
    inviteEmail?: string,
  ) => Promise<HouseholdMember>;
  onJoinHousehold?: (inviteCode: string) => Promise<{
    household: Household;
    member: HouseholdMember;
  }>;
  onLeaveHousehold?: (
    householdId: string,
    successorMemberId?: string,
  ) => Promise<void>;
  onDeleteHousehold?: (householdId: string) => Promise<void>;
  onSetMemberRole?: (
    memberId: string,
    role: HouseholdRole,
  ) => Promise<HouseholdMember>;
  onRemoveMember?: (memberId: string) => Promise<void>;
  onToggleAccountShare: (
    accountId: string,
    householdId: string | null,
  ) => Promise<void>;
  onCreateAccount?: (home: { id: string; name: string }) => void;
  onGiveAccountToHousehold?: (accountId: string) => Promise<void>;
  onToggleBudgetShare?: (
    budgetId: string,
    householdId: string | null,
  ) => Promise<void>;
  onToggleCategoryShare?: (
    categoryId: string,
    householdId: string | null,
  ) => Promise<void>;
  onReloadLedger?: () => Promise<void>;
  /** Demo only: add the sample household's joint account to the ledger. */
  onDemoSample?: () => void;
  onLoadSharedExpenses?: () => Promise<{
    expenses: HouseholdExpense[];
    settlements: HouseholdSettlement[];
    supported: boolean;
  }>;
  onSettle?: (input: SettleHouseholdInput) => Promise<void>;
  onDeleteSettlement?: (id: string) => Promise<void>;
  onSetSettleMode?: (
    householdId: string,
    mode: HouseholdSettleMode,
  ) => Promise<Household>;
}) {
  const effectiveUserId = demo ? "demo-user" : (userId ?? "");
  const effectiveEmail = demo ? "demo@qadr.local" : (userEmail ?? "");

  const [households, setHouseholds] = useState<Household[]>(() =>
    demo ? [...demoStore.households] : [],
  );
  const [members, setMembers] = useState<HouseholdMember[]>(() =>
    demo ? [...demoStore.members] : [],
  );
  const [supported, setSupported] = useState(true);
  const [loading, setLoading] = useState(!demo);
  const [working, setWorking] = useState(false);
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [inviteRole, setInviteRole] = useState<HouseholdRole>("editor");
  const [inviteEmail, setInviteEmail] = useState("");
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [successorId, setSuccessorId] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (demo || !onLoadHouseholds) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    onLoadHouseholds()
      .then((res) => {
        if (!active) return;
        setHouseholds(res.households);
        setMembers(res.members);
        setSupported(res.supported);
      })
      .catch((e) => {
        if (!active) return;
        setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demo, onLoadHouseholds]);

  const [shared, setShared] = useState<{
    expenses: HouseholdExpense[];
    settlements: HouseholdSettlement[];
  } | null>(() => (demo ? (demoStore.shared ?? null) : null));
  const refreshShared = useCallback(async () => {
    if (demo || !onLoadSharedExpenses) return;
    try {
      const res = await onLoadSharedExpenses();
      setShared(res.supported ? res : null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [demo, onLoadSharedExpenses]);
  useEffect(() => {
    void refreshShared();
  }, [refreshShared]);

  // The demo has no server, so it offers a made-up household to look around.
  function loadDemoSample() {
    const sample = demoSampleHousehold(effectiveUserId, effectiveEmail, today());
    demoStore.households = [...demoStore.households, ...sample.households];
    demoStore.members = [...demoStore.members, ...sample.members];
    demoStore.shared = sample.shared;
    setHouseholds([...demoStore.households]);
    setMembers([...demoStore.members]);
    setShared(sample.shared);
    onDemoSample?.();
    setStatus(uiText("Added a sample household. Everything in it is made up."));
  }

  async function demoSettle(input: SettleHouseholdInput) {
    const settlement: HouseholdSettlement = {
      id: `demo-settle-${Date.now()}`,
      household_id: input.householdId,
      created_by: effectiveUserId,
      from_user: input.fromUser ?? effectiveUserId,
      to_user: input.toUser ?? null,
      for_account_id: input.forAccountId ?? null,
      amount: Math.trunc(input.amount),
      currency: input.currency ?? "AED",
      date: input.date ?? today(),
      transaction_id: null,
      note: input.note ?? "",
    };
    const next = {
      expenses: shared?.expenses ?? [],
      settlements: [...(shared?.settlements ?? []), settlement],
    };
    demoStore.shared = next;
    setShared(next);
  }

  const disabled = Boolean(busy || loading || working || !supported);
  const show = (part: HouseholdSection) => !section || section === part;
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  async function handleCreateHousehold(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("");
    try {
      const name = validateHouseholdName(newName);
      setWorking(true);
      if (demo) {
        const hh: Household = {
          id: `hh-${Date.now()}`,
          name,
          owner_id: effectiveUserId,
        };
        const member: HouseholdMember = {
          id: `hm-${Date.now()}`,
          household_id: hh.id,
          user_id: effectiveUserId,
          role: "owner",
          status: "active",
          member_email: effectiveEmail,
        };
        demoStore.households = [...demoStore.households, hh];
        demoStore.members = [...demoStore.members, member];
        setHouseholds([...demoStore.households]);
        setMembers([...demoStore.members]);
      } else if (onCreateHousehold) {
        const res = await onCreateHousehold(name);
        setHouseholds((prev) => [...prev, res.household]);
        setMembers((prev) => [...prev, res.member]);
      }
      setNewName("");
      setStatus(`Created household "${name}".`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function handleJoinHousehold(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("");
    const code = normalizeInviteCode(joinCode);
    if (!code) {
      setError("Enter an invite code.");
      return;
    }
    try {
      setWorking(true);
      if (demo) {
        const invite = demoStore.members.find(
          (m) => m.status === "pending" && m.invite_code === code,
        );
        if (!invite) {
          throw new Error("Invalid or expired invite code.");
        }
        invite.user_id = effectiveUserId;
        invite.status = "active";
        invite.invite_code = undefined;
        invite.member_email = effectiveEmail;
        setHouseholds([...demoStore.households]);
        setMembers([...demoStore.members]);
        setStatus("Joined household.");
      } else if (onJoinHousehold) {
        const res = await onJoinHousehold(code);
        setHouseholds((prev) =>
          prev.some((h) => h.id === res.household.id)
            ? prev
            : [...prev, res.household],
        );
        setMembers((prev) => [
          ...prev.filter((m) => m.id !== res.member.id),
          res.member,
        ]);
        if (onLoadHouseholds) {
          const fresh = await onLoadHouseholds();
          setHouseholds(fresh.households);
          setMembers(fresh.members);
        }
        await onReloadLedger?.();
        setStatus(`Joined "${res.household.name}".`);
      }
      setJoinCode("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function handleGenerateInvite(householdId: string) {
    setError("");
    setStatus("");
    try {
      setWorking(true);
      const email = normalizeInviteEmail(inviteEmail);
      if (demo) {
        const invite: HouseholdMember = {
          id: `hm-${Date.now()}`,
          household_id: householdId,
          user_id: null,
          role: inviteRole,
          status: "pending",
          invite_code: generateDemoInviteCode(),
          invite_expires_at: new Date(
            Date.now() + 7 * 86_400_000,
          ).toISOString(),
          invite_email: email ?? null,
        };
        demoStore.members = [...demoStore.members, invite];
        setMembers([...demoStore.members]);
      } else if (onCreateInvite) {
        const invite = await onCreateInvite(householdId, inviteRole, email);
        setMembers((prev) => [...prev, invite]);
      }
      setInviteEmail("");
      setStatus(uiText("Invite code generated. It works for 7 days."));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function refreshAfterChange() {
    if (demo) {
      setHouseholds([...demoStore.households]);
      setMembers([...demoStore.members]);
      return;
    }
    if (onLoadHouseholds) {
      const fresh = await onLoadHouseholds();
      setHouseholds(fresh.households);
      setMembers(fresh.members);
    }
  }

  function demoReleaseAccounts(householdId: string) {
    return Promise.all(
      accounts
        .filter((a) => a.household_id === householdId)
        .map((a) => onToggleAccountShare(a.id, null)),
    );
  }

  async function startLeave(household: Household) {
    setError("");
    setStatus("");
    const plan = planLeave(members, household.id, effectiveUserId);
    if (plan.kind === "needs-successor") {
      setLeavingId(household.id);
      setSuccessorId(plan.candidates[0]?.id ?? "");
      return;
    }
    const ok = await confirmDialog({
      title: uiText("Leave household?"),
      message:
        plan.kind === "last-member"
          ? uiText(
              "You're the only member, so the household will be deleted. Accounts and budgets you shared become private again.",
            )
          : uiText(
              "The household stays for everyone else. Accounts and budgets you shared become private again, and you lose access to the rest.",
            ),
      confirmLabel: uiText("Leave household"),
      tone: "danger",
    });
    if (ok) await finishLeave(household, undefined);
  }

  async function finishLeave(household: Household, successor?: string) {
    setError("");
    setStatus("");
    try {
      setWorking(true);
      if (demo) {
        const me = demoStore.members.find(
          (m) =>
            m.household_id === household.id && m.user_id === effectiveUserId,
        );
        demoStore.members = demoStore.members
          .filter((m) => m !== me)
          .map((m) => (m.id === successor ? { ...m, role: "owner" } : m));
        if (
          !demoStore.members.some(
            (m) => m.household_id === household.id && m.status === "active",
          )
        ) {
          demoStore.households = demoStore.households.filter(
            (h) => h.id !== household.id,
          );
          demoStore.members = demoStore.members.filter(
            (m) => m.household_id !== household.id,
          );
        }
        await demoReleaseAccounts(household.id);
      } else if (onLeaveHousehold) {
        await onLeaveHousehold(household.id, successor);
      }
      setHouseholds((prev) => prev.filter((h) => h.id !== household.id));
      setMembers((prev) => prev.filter((m) => m.household_id !== household.id));
      if (demo) {
        setHouseholds(
          [...demoStore.households].filter((h) => h.id !== household.id),
        );
      }
      setLeavingId(null);
      await onReloadLedger?.();
      setStatus(`${uiText("Left household")} "${household.name}".`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function handleDeleteHousehold(household: Household) {
    setError("");
    setStatus("");
    const ok = await confirmDialog({
      title: uiText("Delete household?"),
      message: uiText(
        "This removes the household for every member. Shared accounts and budgets go back to the people who shared them.",
      ),
      confirmLabel: uiText("Delete household"),
      tone: "danger",
    });
    if (!ok) return;
    try {
      setWorking(true);
      if (demo) {
        demoStore.households = demoStore.households.filter(
          (h) => h.id !== household.id,
        );
        demoStore.members = demoStore.members.filter(
          (m) => m.household_id !== household.id,
        );
        await demoReleaseAccounts(household.id);
      } else if (onDeleteHousehold) {
        await onDeleteHousehold(household.id);
      }
      setHouseholds((prev) => prev.filter((h) => h.id !== household.id));
      setMembers((prev) => prev.filter((m) => m.household_id !== household.id));
      await onReloadLedger?.();
      setStatus(`${uiText("Deleted household")} "${household.name}".`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function handleSetRole(member: HouseholdMember, role: HouseholdRole) {
    setError("");
    setStatus("");
    if (!canChangeRole(members, member, role)) {
      if (member.role !== role) {
        setError(uiText("Make someone else an owner first."));
      }
      return;
    }
    try {
      setWorking(true);
      if (demo) {
        demoStore.members = demoStore.members.map((m) =>
          m.id === member.id ? { ...m, role } : m,
        );
        setMembers([...demoStore.members]);
      } else if (onSetMemberRole) {
        const updated = await onSetMemberRole(member.id, role);
        setMembers((prev) =>
          prev.map((m) => (m.id === updated.id ? updated : m)),
        );
      }
      setStatus(uiText("Role updated."));
    } catch (err) {
      setError(errorMessage(err));
      await refreshAfterChange().catch(() => undefined);
    } finally {
      setWorking(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setError("");
    setStatus("");
    try {
      setWorking(true);
      if (demo) {
        demoStore.members = demoStore.members.filter((m) => m.id !== memberId);
        setMembers([...demoStore.members]);
      } else if (onRemoveMember) {
        await onRemoveMember(memberId);
        setMembers((prev) => prev.filter((m) => m.id !== memberId));
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function handleCopyCode(id: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      setStatus(`Invite code: ${code}`);
    }
  }

  async function toggleAccount(account: Account, householdId: string) {
    setError("");
    setStatus("");
    try {
      setWorking(true);
      const next = account.household_id === householdId ? null : householdId;
      await onToggleAccountShare(account.id, next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function giveAccount(account: Account, household: Household) {
    if (!onGiveAccountToHousehold) return;
    setError("");
    setStatus("");
    const ok = await confirmDialog({
      title: uiText("Give this account to the household?"),
      message: uiText(
        "The household will own it: it stays with the household if you leave, and only an owner can give it back to you.",
      ),
      confirmLabel: uiText("Give to household"),
    });
    if (!ok) return;
    try {
      setWorking(true);
      await onGiveAccountToHousehold(account.id);
      setStatus(`${account.name} → ${household.name}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  async function toggleBudget(budget: Budget, householdId: string) {
    if (!onToggleBudgetShare) return;
    setError("");
    setStatus("");
    try {
      setWorking(true);
      const next = budget.household_id === householdId ? null : householdId;
      await onToggleBudgetShare(budget.id, next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  // Role changes and owner/email invites need the household roles migration.
  const canSetRoles = demo || Boolean(onSetMemberRole);

  function memberLabel(m: HouseholdMember): string {
    if (m.user_id === effectiveUserId) {
      return `${m.member_email || effectiveEmail || uiText("You")} (${uiText("you")})`;
    }
    return (
      m.member_email || `${uiText("Member")} ${m.user_id?.slice(0, 6) ?? ""}`
    );
  }

  function planLeaveCandidates(householdId: string): HouseholdMember[] {
    const plan = planLeave(members, householdId, effectiveUserId);
    return plan.kind === "needs-successor" ? plan.candidates : [];
  }

  function inviteNote(inv: HouseholdMember) {
    const days = inviteDaysLeft(inv);
    const parts: string[] = [];
    if (inv.invite_email) parts.push(`${uiText("For")} ${inv.invite_email}`);
    if (days === 0) parts.push(uiText("Expired"));
    else if (days === 1) parts.push(uiText("Expires in 1 day"));
    else if (days !== null)
      parts.push(`${uiText("Expires in")} ${days} ${uiText("days")}`);
    if (!parts.length) return null;
    return (
      <span
        className={`household-invite-expiry${days === 0 ? " is-expired" : ""}`}
      >
        {parts.join(" · ")}
      </span>
    );
  }

  return (
    <section
      className="household-settings"
      aria-labelledby={
        !section || households.length === 0
          ? "household-settings-title"
          : undefined
      }
      aria-label={
        section && households.length > 0 ? uiText("Household") : undefined
      }
    >
      {(!section || households.length === 0) && (
        <div className="household-head">
          <div>
            <h3
              id="household-settings-title"
              className={section ? "sr-only" : undefined}
            >
              <Users size={15} /> {uiText("Household sharing")}{" "}
            </h3>
            {(!section || households.length === 0) && (
              <p className="muted small">
                {" "}
                {uiText(
                  "Share selected accounts and budgets with a partner or family while keeping your other accounts private.",
                )}{" "}
              </p>
            )}
          </div>
        </div>
      )}

      {!supported && (
        <p className="muted small">
          {" "}
          {uiText(
            "Household sharing isn't installed on the server yet. Apply the latest server migrations to enable it.",
          )}{" "}
        </p>
      )}

      {error && (
        <p className="error-text small" role="alert">
          {error}
        </p>
      )}
      {status && (
        <p className="muted small" role="status">
          {status}
        </p>
      )}

      {supported &&
        households.map((hh) => {
          const hhMembers = householdMembersFor(members, hh.id);
          const myRole = userRoleInHousehold(
            members,
            hh.id,
            effectiveUserId,
            hh.owner_id,
          );
          const isOwner = myRole === "owner";
          const canShare = myRole === "owner" || myRole === "editor";
          const activeMembers = hhMembers.filter((m) => m.status === "active");
          const pendingInvites = hhMembers.filter(
            (m) => m.status === "pending" && m.invite_code,
          );

          return (
            <div className="household-card" key={hh.id}>
              <div className="household-card-head">
                <div className="household-card-title">
                  <span>{hh.name}</span>
                  {myRole && (
                    <span className="household-role-badge">
                      {HOUSEHOLD_ROLE_LABELS[myRole]}
                    </span>
                  )}
                </div>
                {show("members") && (
                  <div className="household-card-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={disabled || leavingId === hh.id}
                      onClick={() => startLeave(hh)}
                    >
                      <LogOut size={14} /> {uiText("Leave household")}
                    </button>
                    {isOwner && (demo || onDeleteHousehold) && (
                      <button
                        type="button"
                        className="secondary danger"
                        disabled={disabled}
                        onClick={() => handleDeleteHousehold(hh)}
                      >
                        <Trash2 size={14} /> {uiText("Delete household")}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {show("members") && leavingId === hh.id && (
                <div
                  className="household-leave-panel"
                  role="group"
                  aria-label={uiText("Leave household")}
                >
                  <p>
                    <strong>{uiText("Choose who takes over as owner")}</strong>
                  </p>
                  <p className="muted small">
                    {uiText(
                      "You're the only owner. The household, its members and everything shared by others stay. Accounts and budgets you shared become private again.",
                    )}
                  </p>
                  <select
                    aria-label={uiText("New owner")}
                    value={successorId}
                    disabled={disabled}
                    onChange={(e) => setSuccessorId(e.target.value)}
                  >
                    {planLeaveCandidates(hh.id).map((m) => (
                      <option key={m.id} value={m.id}>
                        {memberLabel(m)} ·{" "}
                        {uiText(HOUSEHOLD_ROLE_LABELS[m.role])}
                      </option>
                    ))}
                  </select>
                  <div className="household-card-actions">
                    <button
                      type="button"
                      className="primary"
                      disabled={disabled || !successorId}
                      onClick={() => finishLeave(hh, successorId)}
                    >
                      {uiText("Make owner and leave")}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={working}
                      onClick={() => setLeavingId(null)}
                    >
                      {uiText("Cancel")}
                    </button>
                  </div>
                </div>
              )}

              {show("members") && (
                <div>
                  <div className="household-section-label">
                    {uiText("Members")}
                  </div>
                  <div className="household-list">
                    {activeMembers.map((m) => (
                      <div className="household-member-row" key={m.id}>
                        <div className="household-member-info">
                          <span className="household-member-name">
                            {memberLabel(m)}
                          </span>
                          {!(isOwner && canSetRoles) && (
                            <span className="household-role-badge">
                              {uiText(HOUSEHOLD_ROLE_LABELS[m.role])}
                            </span>
                          )}
                        </div>
                        <div className="household-member-actions">
                          {isOwner && canSetRoles && (
                            <select
                              className="household-role-select"
                              aria-label={`${uiText("Role for")} ${memberLabel(m)}`}
                              value={m.role}
                              disabled={disabled}
                              onChange={(e) =>
                                handleSetRole(
                                  m,
                                  e.target.value as HouseholdRole,
                                )
                              }
                            >
                              <option value="owner">{uiText("Owner")}</option>
                              <option value="editor">{uiText("Editor")}</option>
                              <option value="viewer">{uiText("Viewer")}</option>
                            </select>
                          )}
                          {isOwner && m.user_id !== effectiveUserId && (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={uiText("Remove member")}
                              disabled={disabled}
                              onClick={() => handleRemoveMember(m.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {pendingInvites.map((inv) => (
                      <div className="household-member-row" key={inv.id}>
                        <div className="household-member-info">
                          <span className="household-invite-code">
                            {inv.invite_code}
                          </span>
                          <span className="household-role-badge is-pending">
                            {" "}
                            {uiText("Pending ·")}{" "}
                            {uiText(HOUSEHOLD_ROLE_LABELS[inv.role])}
                          </span>
                          {inviteNote(inv)}
                        </div>
                        <div className="household-member-actions">
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Copy invite code ${inv.invite_code}`}
                            onClick={() =>
                              handleCopyCode(inv.id, inv.invite_code!)
                            }
                          >
                            {copiedId === inv.id ? (
                              <Check size={14} />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={uiText("Revoke invite")}
                              disabled={disabled}
                              onClick={() => handleRemoveMember(inv.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {show("members") && isOwner && (
                <div className="household-inline-form">
                  <select
                    aria-label={uiText("Invite role")}
                    value={inviteRole}
                    disabled={disabled}
                    onChange={(e) =>
                      setInviteRole(e.target.value as HouseholdRole)
                    }
                  >
                    {(demo || canSetRoles) && (
                      <option value="owner">
                        {uiText("Owner (full control)")}
                      </option>
                    )}
                    <option value="editor">
                      {uiText("Editor (can add/edit)")}
                    </option>
                    <option value="viewer">
                      {uiText("Viewer (read-only)")}
                    </option>
                  </select>
                  {(demo || canSetRoles) && (
                    <input
                      type="email"
                      placeholder={uiText("Their email (optional)")}
                      aria-label={uiText("Only this email can use the invite")}
                      value={inviteEmail}
                      disabled={disabled}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={disabled}
                    onClick={() => handleGenerateInvite(hh.id)}
                  >
                    <UserPlus size={14} /> {uiText("Generate invite code")}{" "}
                  </button>
                </div>
              )}

              {show("expenses") && !shared && section === "expenses" && (
                <p className="muted small">
                  {demo
                    ? uiText(
                        "The demo has no server, so shared expenses only show for the sample household.",
                      )
                    : uiText(
                        "Shared expenses need the latest server update before they show here.",
                      )}
                </p>
              )}
              {show("expenses") && shared && (
                <SharedExpensesPanel
                  household={hh}
                  members={activeMembers}
                  userId={effectiveUserId}
                  accounts={accounts}
                  categories={categories}
                  expenses={shared.expenses}
                  settlements={shared.settlements}
                  canEdit={canShare}
                  isOwner={isOwner}
                  disabled={disabled}
                  memberLabel={(uid) => {
                    const m = activeMembers.find((x) => x.user_id === uid);
                    return m ? memberLabel(m) : uiText("A former member");
                  }}
                  onSettle={
                    demo
                      ? demoSettle
                      : onSettle
                      ? async (input) => {
                          await onSettle(input);
                          await refreshShared();
                          await onReloadLedger?.();
                        }
                      : undefined
                  }
                  onDeleteSettlement={
                    onDeleteSettlement
                      ? async (id) => {
                          setError("");
                          try {
                            await onDeleteSettlement(id);
                            await refreshShared();
                            await onReloadLedger?.();
                          } catch (e) {
                            setError(errorMessage(e));
                          }
                        }
                      : undefined
                  }
                  onSetSettleMode={
                    onSetSettleMode
                      ? async (mode) => {
                          setError("");
                          try {
                            const updated = await onSetSettleMode(hh.id, mode);
                            setHouseholds((list) =>
                              list.map((h) =>
                                h.id === hh.id ? { ...h, ...updated } : h,
                              ),
                            );
                          } catch (e) {
                            setError(errorMessage(e));
                          }
                        }
                      : undefined
                  }
                />
              )}

              {section &&
                section !== "members" &&
                section !== "expenses" &&
                !canShare && (
                  <p className="muted small">
                    {uiText(
                      "Only owners and editors can change what's shared.",
                    )}
                  </p>
                )}
              {show("accounts") && canShare && onCreateAccount && (
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled}
                  onClick={() => onCreateAccount({ id: hh.id, name: hh.name })}
                >
                  {uiText("Create household account")}
                </button>
              )}
              {show("accounts") && canShare && accounts.length > 0 && (
                <div>
                  <div className="household-section-label">
                    {uiText("Shared from a personal workspace")}
                  </div>
                  <div className="household-share-list">
                    {accounts
                      .filter(
                        (a) => !a.household_id || a.household_id === hh.id,
                      )
                      .map((a) => {
                        const isShared = a.household_id === hh.id;
                        const label = (
                          <span>
                            {a.emoji ? `${a.emoji} ` : ""}
                            {a.name}
                          </span>
                        );
                        // Household-owned, or shared by someone else: not ours to toggle.
                        const notMine =
                          a.household_owned ||
                          (!demo && a.user_id && a.user_id !== effectiveUserId);
                        if (isShared && notMine) {
                          return (
                            <div className="household-share-item" key={a.id}>
                              {label}
                              <span className="shared-badge">
                                {a.household_owned
                                  ? `${uiText("Household account")} · ${uiText("Owned by this household")}`
                                  : uiText("Shared from a personal workspace")}
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div className="household-share-item" key={a.id}>
                            <label>
                              <input
                                type="checkbox"
                                checked={isShared}
                                disabled={disabled}
                                onChange={() => toggleAccount(a, hh.id)}
                              />
                              {label}
                            </label>
                            {isShared && onGiveAccountToHousehold && (
                              <button
                                type="button"
                                className="text-button"
                                disabled={disabled}
                                onClick={() => giveAccount(a, hh)}
                              >
                                {uiText("Give to household")}
                              </button>
                            )}
                            {isShared && (
                              <span className="shared-badge">
                                {uiText("Shared from a personal workspace")}
                              </span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {show("categories") && ownedCategoryBackend && (
                <OwnedHouseholdCategories key={hh.id} backend={ownedCategoryBackend} householdId={hh.id} />
              )}
              {show("categories") &&
                canShare &&
                categories.length > 0 &&
                onToggleCategoryShare && (
                  <div>
                    <div className="household-section-label">
                      {uiText("Shared categories")}
                    </div>
                    <p className="muted small">
                      {uiText("Shared from a personal workspace")} —{" "}
                      {uiText(
                        "Existing personal categories shared into this household remain owned by the member who shared them.",
                      )}
                    </p>
                    <div className="household-share-list">
                      {categories
                        .filter(
                          (c) =>
                            !c.household_owned &&
                            (!c.user_id || c.user_id === effectiveUserId) &&
                            (!c.household_id || c.household_id === hh.id),
                        )
                        .map((c) => (
                          <label className="household-share-item" key={c.id}>
                            <input
                              type="checkbox"
                              checked={c.household_id === hh.id}
                              disabled={disabled}
                              onChange={async () => {
                                setWorking(true);
                                setError("");
                                try {
                                  await onToggleCategoryShare(
                                    c.id,
                                    c.household_id === hh.id ? null : hh.id,
                                  );
                                } catch (err) {
                                  setError(errorMessage(err));
                                } finally {
                                  setWorking(false);
                                }
                              }}
                            />
                            <span>
                              {c.emoji} {c.name}
                            </span>
                          </label>
                        ))}
                    </div>
                  </div>
                )}
              {show("budgets") && onOpenBudgets && (
                <div className="household-budget-lead">
                  <p className="muted small">
                    {uiText("The household's own budgets, with what's been spent this month, are on the Budgets page for this household.")}
                  </p>
                  <div className="household-card-actions">
                    <button
                      type="button"
                      className="primary"
                      onClick={() => onOpenBudgets(hh.id)}
                    >
                      {uiText("See this household's budgets")}
                    </button>
                  </div>
                </div>
              )}
              {show("budgets") &&
                canShare &&
                budgets.length > 0 &&
                onToggleBudgetShare && (
                  <div>
                    <div className="household-section-label household-subhead">
                      {uiText("Your budgets the household can see")}
                    </div>
                    <div className="household-share-list">
                      {budgets
                        .filter(
                          (b) => !b.household_id || b.household_id === hh.id,
                        )
                        .map((b) => {
                          const isShared = b.household_id === hh.id;
                          const cat = categoryById.get(b.category_id);
                          return (
                            <div className="household-share-item" key={b.id}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={isShared}
                                  disabled={disabled}
                                  onChange={() => toggleBudget(b, hh.id)}
                                />
                                <span>
                                  {cat
                                    ? `${cat.emoji ?? ""} ${cat.name}`
                                    : uiText("Budget")}
                                </span>
                              </label>
                              {isShared && (
                                <span className="shared-badge">
                                  {uiText("Shared")}
                                </span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
            </div>
          );
        })}

      {supported &&
        (!section || section === "members" || households.length === 0) && (
          <div className="household-forms">
            {households.length === 0 && (
              <form
                className="household-inline-form"
                onSubmit={handleCreateHousehold}
              >
                <input
                  type="text"
                  placeholder={uiText("New household name (e.g. Home)")}
                  aria-label={uiText("New household name")}
                  maxLength={80}
                  value={newName}
                  disabled={disabled}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <button
                  type="submit"
                  className="secondary"
                  disabled={disabled || !newName.trim()}
                >
                  <Plus size={14} /> {uiText("Create household")}{" "}
                </button>
              </form>
            )}
            {demo && households.length === 0 && (
              <div className="household-demo-sample">
                <p className="muted small">
                  {uiText(
                    "Or look around a sample household: you and a partner, a joint account and a few shared expenses.",
                  )}
                </p>
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled}
                  onClick={loadDemoSample}
                >
                  <Users size={14} /> {uiText("Try a sample household")}
                </button>
              </div>
            )}
            <form
              className="household-inline-form"
              onSubmit={handleJoinHousehold}
            >
              <input
                type="text"
                placeholder={uiText("Enter invite code to join")}
                aria-label={uiText("Household invite code")}
                maxLength={32}
                value={joinCode}
                disabled={disabled}
                onChange={(e) => setJoinCode(e.target.value)}
              />
              <button
                type="submit"
                className="secondary"
                disabled={disabled || !joinCode.trim()}
              >
                {" "}
                {uiText("Join household")}{" "}
              </button>
            </form>
          </div>
        )}
    </section>
  );
}
