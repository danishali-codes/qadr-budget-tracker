import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { errorMessage, type Budget, type Category } from "./domain";
import { translateText as uiText } from "./i18n";
import type { ScopeHousehold } from "./scope";

export type CategoryBatchEdit = {
  id: string;
  name?: string;
  description?: string;
  color?: string;
};

export interface WorkspaceItemOperations {
  userId: string;
  categoryBatch: (
    edits: CategoryBatchEdit[],
    move?: { destination: string | null },
  ) => Promise<void>;
  moveBudget: (
    budgetId: string,
    destination: string | null,
    categoryId: string,
  ) => Promise<void>;
  destinationCategories: (householdId: string | null) => Promise<Category[]>;
}

const PERSONAL = "personal";

export function WorkspaceItemEditor(
  props: {
    operations: WorkspaceItemOperations;
    homes: ScopeHousehold[];
    onClose: () => void;
  } & (
    | {
        kind: "categories";
        categories: Category[];
      }
    | {
        kind: "budget";
        budget: Budget;
        categoryName: string;
      }
  ),
) {
  const { operations, homes, onClose, kind } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [destination, setDestination] = useState("");
  const [replaceDescription, setReplaceDescription] = useState(false);
  const [replaceColor, setReplaceColor] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [budgetCategories, setBudgetCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const categoryLoader = operations.destinationCategories;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    if (kind !== "budget" || !destination) return;
    let current = true;
    void categoryLoader(destination === PERSONAL ? null : destination)
      .then((rows) => {
        if (current) setBudgetCategories(rows);
      })
      .catch((cause: unknown) => {
        if (current) setError(errorMessage(cause));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [kind, destination, categoryLoader]);

  const possibleHomes =
    kind === "budget"
      ? homes.filter(
          (home) =>
            !props.budget.household_owned ||
            props.budget.household_id !== home.id,
        )
      : homes;
  const canMoveToPersonal =
    kind !== "budget" || Boolean(props.budget.household_id);
  const destinations = (
    <>
      {canMoveToPersonal && (
        <option value={PERSONAL}>{uiText("Personal workspace")}</option>
      )}
      {possibleHomes.map((home) => (
        <option key={home.id} value={home.id}>
          {home.name}
        </option>
      ))}
    </>
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading) return;
    const values = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      const target = destination === PERSONAL ? null : destination;
      if (props.kind === "budget") {
        await operations.moveBudget(props.budget.id, target, selectedCategory);
      } else {
        const color = String(values.get("color") ?? "").trim();
        const description = String(values.get("description") ?? "").trim();
        const edits = props.categories.map((category) => {
          const rawName = String(values.get(`name-${category.id}`) ?? "");
          return {
            id: category.id,
            ...(rawName !== category.name ? { name: rawName.trim() } : {}),
            ...(values.has("apply-description") ? { description } : {}),
            ...(values.has("apply-color") ? { color } : {}),
          };
        });
        if (
          !destination &&
          edits.every((item) => Object.keys(item).length === 1)
        ) {
          throw new Error(uiText("Change a category or select a destination."));
        }
        await operations.categoryBatch(
          edits,
          destination ? { destination: target } : undefined,
        );
      }
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <div className="modal-head">
        <h2 id={titleId}>
          {uiText(
            kind === "budget" ? "Move budget" : "Edit selected categories",
          )}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={uiText("Close dialog")}
          disabled={saving}
          onClick={onClose}
        >
          <X size={21} />
        </button>
      </div>
      <form onSubmit={submit}>
        <label>
          {uiText("Destination workspace")}
          <select
            disabled={saving}
            required={kind === "budget"}
            value={destination}
            onChange={(event) => {
              setDestination(event.target.value);
              setSelectedCategory("");
              setBudgetCategories([]);
              setLoading(kind === "budget" && !!event.target.value);
              setError("");
            }}
          >
            <option value="">
              {uiText(
                kind === "budget"
                  ? "Choose a workspace"
                  : "Keep current workspace",
              )}
            </option>
            {destinations}
          </select>
        </label>
        {props.kind === "budget" ? (
          <>
            <p className="form-hint">
              {props.categoryName} ·{" "}
              {uiText(
                "The limit and dates move. Transactions stay in their original categories.",
              )}
            </p>
            {destination && (
              <label>
                {uiText("Destination category")}
                <select
                  required
                  disabled={saving || loading || !budgetCategories.length}
                  value={selectedCategory}
                  onChange={(event) => setSelectedCategory(event.target.value)}
                >
                  <option value="">
                    {uiText(loading ? "Loading…" : "Choose a category")}
                  </option>
                  {budgetCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {destination && !loading && !error && !budgetCategories.length && (
              <p className="form-hint">
                {uiText(
                  "Create a category in that workspace before moving this budget.",
                )}
              </p>
            )}
          </>
        ) : (
          <>
            {destination && (
              <p className="form-hint">
                {uiText(
                  "Only unused categories can move. Existing transactions and rules will not be shared.",
                )}
              </p>
            )}
            {props.categories.map((category) => (
              <label key={category.id}>
                {uiText("Category name")}: {category.name}
                <input
                  name={`name-${category.id}`}
                  required
                  maxLength={80}
                  defaultValue={category.name}
                  disabled={saving}
                />
              </label>
            ))}
            <label className="selection-label">
              <input
                type="checkbox"
                name="apply-description"
                disabled={saving}
                checked={replaceDescription}
                onChange={(e) => setReplaceDescription(e.target.checked)}
              />
              {uiText("Replace description for all selected")}
            </label>
            <label>
              {uiText("Description")}
              <input
                name="description"
                disabled={saving || !replaceDescription}
                maxLength={500}
              />
            </label>
            <label className="selection-label">
              <input
                type="checkbox"
                name="apply-color"
                disabled={saving}
                checked={replaceColor}
                onChange={(e) => setReplaceColor(e.target.checked)}
              />
              {uiText("Set one color for all selected")}
            </label>
            <label>
              {uiText("Color")}
              <input
                type="color"
                name="color"
                disabled={saving || !replaceColor}
                defaultValue="#54245f"
              />
            </label>
          </>
        )}
        {error && (
          <p className="error-text small" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="secondary"
            disabled={saving}
            onClick={onClose}
          >
            {uiText("Cancel")}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={
              saving || loading || (kind === "budget" && !selectedCategory)
            }
          >
            {uiText(
              saving
                ? "Saving…"
                : destination
                  ? "Move to workspace"
                  : "Save changes",
            )}
          </button>
        </div>
      </form>
    </dialog>
  );
}
