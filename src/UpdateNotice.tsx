import { useEffect, useState } from "react";
import { updateUrl, watchUpdates } from "./lib/site-updates";

export default function UpdateNotice({ busy }: { busy: boolean }) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    if (import.meta.env.PROD) return watchUpdates(setVersion);
  }, []);
  if (!version) return null;
  return (
    <aside className="update-notice" aria-label="Aggiornamento del sito">
      <p role="status">È disponibile un aggiornamento.</p>
      <button className="secondary small" disabled={busy}
        onClick={() => window.location.replace(updateUrl(window.location.href, version))}>
        Aggiorna
      </button>
      {busy && <p className="field-hint">Potrai aggiornare dopo il dettato o la prova audio.</p>}
    </aside>
  );
}
