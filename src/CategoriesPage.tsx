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
  visibleCategories = ledger.categories,
  showScopeGroups = false,
  canAdd = true,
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
  visibleCategories?: Category[];
  showScopeGroups?: boolean;
  canAdd?: boolean;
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
  const selected = visibleCategories.filter((c) => selectedCategories.has(c.id));
  const rowProps = (c: Category, index: number, list: Category[], group: string) => ({
    ...reorderRowProps(c.id, group),
    ...itemMenuProps(() =>
      standardItemMenu(actions, "category", c, c.name, stepMoves(actions, "category", list, index)),
    ),
  });
  const handle = (c: Category, index: number, size: number, axis: "y" | "grid", list: Category[], group: string) =>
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
  const renderList = (list: Category[], group: string, includeAddCard: boolean) =>
    density === "compact" ? (
        <section className="panel compact-list">
          <div className="compact-head categories" aria-hidden>
            <span>{uiText("Category")}</span>
            <span>{uiText("Description")}</span>
            <span className="num">{uiText("Transactions")}</span>
            <span />
          </div>
          {list.map((c, index) => (
            <div
              className={`compact-row categories ${selectedCategories.has(c.id) ? "is-selected" : ""}`}
              key={c.id}
              {...rowProps(c, index, list, group)}
            >
              <span className="compact-name">
                {handle(c, index, 14, "y", list, group)}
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
        </section>
      ) : (
        <div className="account-grid full category-cards">
          {list.map((c, index) => (
            <article
              className={`account-card ${selectedCategories.has(c.id) ? "is-selected" : ""}`}
              key={c.id}
              {...rowProps(c, index, list, group)}
            >
              <div className="account-top">
                {handle(c, index, 16, "grid", list, group)}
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
          {includeAddCard && <button
            className="add-account-card"
            onClick={() => onOpenModal({ kind: "category" })}
          >
            <span>
              <Plus size={22} />
            </span>
            <b>{uiText("Add a category")}</b>
            <small>{uiText("Groceries, rent, salary, anything")}</small>
          </button>}
        </div>
      );
  const groups = showScopeGroups
    ? [
        { id: "personal", label: uiText("Personal categories"), list: visibleCategories.filter((c) => !c.household_id) },
        { id: "shared", label: uiText("Shared categories"), list: visibleCategories.filter((c) => !!c.household_id) },
      ]
    : [{ id: "categories", label: undefined, list: visibleCategories }];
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
      {visibleCategories.length > 0 && (
        <div className="panel bulk-toolbar category-toolbar">
          <label className="selection-label">
            <input
              type="checkbox"
              disabled={busy}
              checked={
                selected.length === visibleCategories.length
              }
              ref={(el) => {
                if (el)
                  el.indeterminate =
                    selected.length > 0 && selected.length < visibleCategories.length;
              }}
              onChange={(e) =>
                setSelectedCategories(
                  e.target.checked
                    ? new Set(visibleCategories.map((c) => c.id))
                    : new Set(),
                )
              }
            />{" "}
            {uiText("Select all")}{" "}
          </label>
          <span className="muted small">
            {selected.length} {uiText("selected")}
          </span>
          <button
            className="secondary danger-outline"
            disabled={busy || !selected.length}
            onClick={() =>
              onDeleteCategories(
                selected.map((c) => c.id),
              )
            }
          >
            <Trash2 size={15} /> {uiText("Delete selected")}{" "}
          </button>
          {selected.length > 0 && (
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
      {groups.filter(({ list }) => list.length > 0).map(({ id, label, list }) => (
        <section key={id} aria-label={label}>
          {label && (
            <div className="accounts-section-head">
              <h2>{label}</h2>
            </div>
          )}
          {renderList(list, id, canAdd && id !== "shared")}
        </section>
      ))}
      {!visibleCategories.length && (
        <div className="panel">
          <div className="panel-body">
            <Empty
              title={uiText("No categories in this view")}
              text={uiText(canAdd ? "Create categories that fit your life." : "Share an existing category from Household → Shared categories.")}
            />
          </div>
        </div>
      )}
    </>
  );
}
