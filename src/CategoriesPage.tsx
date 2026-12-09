import { translateText as uiText, useLocale } from "./i18n";
import {
  GripVertical,
  ListPlus,
  Pencil,
  Plus,
  Sparkles,
  Tags,
  Trash2,
  Wand2,
} from "lucide-react";
import type { Category } from "./domain";
import { standardItemMenu, stepMoves, useItemActions } from "./itemActions";
import { itemMenuProps } from "./ui/ItemMenu";
import { reorderHandleProps, reorderRowProps } from "./ui/reorder";
import { plural, type Ledger } from "./domain";
import type { EditorModalState } from "./EditorModal";
import { Empty } from "./TransactionList";

export function CategoriesPage({
  ledger,
  density,
  busy,
  categoryCounts,
  selectedCategories,
  setSelectedCategories,
  toggleCategory,
  onDeleteCategories,
  onOpenModal,
  onOpenRules,
  onOpenRecommendedCategories,
  onBulkAdd,
}: {
  ledger: Ledger;
  density: "compact" | "relaxed";
  busy: boolean;
  categoryCounts: Map<string, number>;
  selectedCategories: Set<string>;
  setSelectedCategories: (next: Set<string>) => void;
  toggleCategory: (id: string) => void;
  onDeleteCategories: (ids: string[]) => void;
  onOpenModal: (modal: EditorModalState) => void;
  onOpenRules?: () => void;
  onOpenRecommendedCategories?: () => void;
  onBulkAdd?: () => void;
}) {
  const { t } = useLocale();
  const actions = useItemActions();
  const list = ledger.categories;
  const group = "categories";
  const rowProps = (c: Category, index: number) => ({
    ...reorderRowProps(c.id, group),
    ...itemMenuProps(() =>
      standardItemMenu(actions, "category", c, c.name, stepMoves(actions, "category", list, index)),
    ),
  });
  const handle = (c: Category, index: number, size: number, axis: "y" | "grid") =>
    actions.canReorder && list.length > 1 ? (
      <button
        {...reorderHandleProps({
          id: c.id,
          group,
          axis,
          label: `${uiText("Drag to reorder")} ${c.name}`,
          disabled: busy,
          onDrop: (targetId, position) =>
            actions.reorder("category", list, c.id, targetId, position),
          onStep: (delta) => {
            const m = stepMoves(actions, "category", list, index);
            (delta < 0 ? m.moveUp : m.moveDown)?.();
          },
        })}
      >
        <GripVertical size={size} aria-hidden />
      </button>
    ) : null;
  return (
    <>
      {(onOpenRules || onOpenRecommendedCategories || onBulkAdd) && (
        <div className="panel bulk-toolbar category-toolbar">
          <span className="muted small">
            {" "}
            {uiText(
              "Automate categorization & tagging with deterministic rules.",
            )}{" "}
          </span>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {onBulkAdd && (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={onBulkAdd}
              >
                <ListPlus size={15} /> {uiText("Add several")}
              </button>
            )}
            {onOpenRecommendedCategories && (
              <button
                type="button"
                className="secondary"
                data-tour="categories-recommended"
                disabled={busy}
                onClick={onOpenRecommendedCategories}
              >
                <Sparkles size={15} /> {t("recCat.button")}
              </button>
            )}
            {onOpenRules && (
              <button
                type="button"
                className="secondary"
                data-tour="categories-rules"
                disabled={busy}
                onClick={onOpenRules}
              >
                <Wand2 size={15} /> {uiText("Manage rules (")}
                {ledger.rules?.length ?? 0})
              </button>
            )}
          </div>
        </div>
      )}
      {ledger.categories.length > 0 && (
        <div className="panel bulk-toolbar category-toolbar">
          <label className="selection-label">
            <input
              type="checkbox"
              disabled={busy}
              checked={
                selectedCategories.size > 0 &&
                ledger.categories.every((c) => selectedCategories.has(c.id))
              }
              ref={(el) => {
                if (el)
                  el.indeterminate =
                    selectedCategories.size > 0 &&
                    !ledger.categories.every((c) =>
                      selectedCategories.has(c.id),
                    );
              }}
              onChange={(e) =>
                setSelectedCategories(
                  e.target.checked
                    ? new Set(ledger.categories.map((c) => c.id))
                    : new Set(),
                )
              }
            />{" "}
            {uiText("Select all")}{" "}
          </label>
          <span className="muted small">
            {selectedCategories.size} {uiText("selected")}
          </span>
          <button
            className="secondary danger-outline"
            disabled={busy || !selectedCategories.size}
            onClick={() =>
              onDeleteCategories(
                ledger.categories
                  .filter((c) => selectedCategories.has(c.id))
                  .map((c) => c.id),
              )
            }
          >
            <Trash2 size={15} /> {uiText("Delete selected")}{" "}
          </button>
          {selectedCategories.size > 0 && (
            <button
              className="text-button"
              disabled={busy}
              onClick={() => setSelectedCategories(new Set())}
            >
              {" "}
              {uiText("Clear selection")}{" "}
            </button>
          )}
        </div>
      )}
      {density === "compact" ? (
        <section className="panel compact-list">
          <div className="compact-head categories" aria-hidden>
            <span>{uiText("Category")}</span>
            <span>{uiText("Description")}</span>
            <span className="num">{uiText("Transactions")}</span>
            <span />
          </div>
          {ledger.categories.map((c, index) => (
            <div
              className={`compact-row categories ${selectedCategories.has(c.id) ? "is-selected" : ""}`}
              key={c.id}
              {...rowProps(c, index)}
            >
              <span className="compact-name">
                {handle(c, index, 14, "y")}
                <input
                  type="checkbox"
                  className="transaction-select category-select"
                  aria-label={`Select ${c.name}`}
                  disabled={busy}
                  checked={selectedCategories.has(c.id)}
                  onChange={() => toggleCategory(c.id)}
                />
                <span
                  className="compact-symbol"
                  style={{ color: c.color, background: c.color + "18" }}
                >
                  {c.emoji || <Tags size={15} />}
                </span>
                <b>{c.name}</b>
              </span>
              <span className="muted compact-text" title={c.description}>
                {c.description || "—"}
              </span>
              <span className="num muted">{categoryCounts.get(c.id) ?? 0}</span>
              <span className="compact-actions">
                <button
                  className="icon-button"
                  aria-label={`Edit ${c.name}`}
                  onClick={() => onOpenModal({ kind: "category", item: c })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="icon-button"
                  disabled={busy}
                  aria-label={`Delete ${c.name}`}
                  onClick={() => onDeleteCategories([c.id])}
                >
                  <Trash2 size={14} />
                </button>
              </span>
            </div>
          ))}
          {!ledger.categories.length && (
            <Empty
              title={uiText("Make it your own")}
              text="Create categories that fit your life."
            />
          )}
        </section>
      ) : (
        <div className="account-grid full category-cards">
          {ledger.categories.map((c, index) => (
            <article
              className={`account-card ${selectedCategories.has(c.id) ? "is-selected" : ""}`}
              key={c.id}
              {...rowProps(c, index)}
            >
              <div className="account-top">
                {handle(c, index, 16, "grid")}
                <input
                  type="checkbox"
                  className="transaction-select category-select"
                  aria-label={`Select ${c.name}`}
                  disabled={busy}
                  checked={selectedCategories.has(c.id)}
                  onChange={() => toggleCategory(c.id)}
                />
                <span
                  className="account-symbol"
                  style={{ background: c.color + "18", color: c.color }}
                >
                  {c.emoji || <Tags size={20} />}
                </span>
                <div className="row-actions">
                  <button
                    className="icon-button"
                    aria-label={`Edit ${c.name}`}
                    onClick={() => onOpenModal({ kind: "category", item: c })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    disabled={busy}
                    aria-label={`Delete ${c.name}`}
                    onClick={() => onDeleteCategories([c.id])}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <h3>{c.name}</h3>
              <p className="muted small category-card-text">
                {c.description || "No description"}
              </p>
              <span className="account-kind">
                {plural(categoryCounts.get(c.id) ?? 0, "transaction")}
              </span>
            </article>
          ))}
          <button
            className="add-account-card"
            onClick={() => onOpenModal({ kind: "category" })}
          >
            <span>
              <Plus size={22} />
            </span>
            <b>{uiText("Add a category")}</b>
            <small>{uiText("Groceries, rent, salary, anything")}</small>
          </button>
        </div>
      )}
    </>
  );
}
