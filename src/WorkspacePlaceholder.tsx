import { useEffect, useRef } from "react";
import { translateText as uiText, useLocale } from "./i18n";

export type WorkspacePending =
  | { kind: "loading" }
  | { kind: "error"; message: string };

export function WorkspacePlaceholder({
  page,
  state,
  onRetry,
  announceLoading = true,
}: {
  page: string;
  state: WorkspacePending;
  onRetry: () => void;
  announceLoading?: boolean;
}) {
  const { t } = useLocale();
  if (state.kind === "error") {
    return (
      <section className="workspace-load-error" role="alert">
        <h2>{t("common.workspaceLoadError")}</h2>
        <p>{state.message}</p>
        <button type="button" className="secondary" onClick={onRetry}>
          {t("common.retry")}
        </button>
      </section>
    );
  }
  const home = page === "Overview";
  const cards = home || page === "Accounts";
  return (
    <section className="workspace-loading">
      {announceLoading && (
        <p className="sr-only" role="status">{t("common.loadingWorkspace")}</p>
      )}
      <div className="workspace-skeleton" aria-hidden="true">
        {home && (
          <div className="workspace-sk-card workspace-sk-hero">
            <i /><i /><i />
          </div>
        )}
        {cards && (
          <div className="workspace-sk-grid">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="workspace-sk-card"><i /><i /><i /></div>
            ))}
          </div>
        )}
        {!cards && (
          <div className="workspace-sk-card workspace-sk-list">
            {Array.from({ length: 5 }, (_, i) => <i key={i} />)}
          </div>
        )}
      </div>
    </section>
  );
}

/** Confirmations cannot open against incomplete dependency data. */
export function WorkspaceDependencyDialog({
  page,
  state,
  onRetry,
  onClose,
}: {
  page: string;
  state: WorkspacePending;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const current = dialog.current;
    if (!current?.open) current?.showModal();
    return () => { current?.close(); };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-label={t("common.loadingWorkspace")}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      <WorkspacePlaceholder page={page} state={state} onRetry={onRetry} />
      <button type="button" className="secondary" onClick={onClose}>
        {uiText("Cancel")}
      </button>
    </dialog>
  );
}
