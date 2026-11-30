import InkBorder from "./InkBorder";
import { useId, useRef } from "react";
export default function SchoolCefr() {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  return (
    <>
      <button
        className="secondary small"
        onClick={() => ref.current?.showModal()}
      >
        Scuola e CEFR
      </button>
      <dialog
        ref={ref}
        className="cefr-dialog ink-surface"
        aria-labelledby={id}
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
      >
        <InkBorder id="dialog:school-cefr" />
        <button
          className="secondary"
          autoFocus
          onClick={() => ref.current?.close()}
        >
          Chiudi
        </button>
        <h2 id={id}>Scuola e CEFR</h2>
        <p>
          Traguardi orientativi in uscita, non equivalenze individuali o
          certificazioni. I livelli delle raccolte sono stime editoriali.
        </p>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Confronto scuola e CEFR"
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Percorso</th>
                <th scope="col">CEFR</th>
                <th scope="col">Requisiti linguistici</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Fine primaria</th>
                <td>A1 inglese</td>
                <td>
                  Parole familiari, espressioni quotidiane e frasi minime.
                </td>
              </tr>
              <tr>
                <th scope="row">Fine secondaria di primo grado</th>
                <td>A2 inglese; A1 seconda lingua</td>
                <td>
                  Comprendere messaggi quotidiani e usare strutture semplici;
                  competenze iniziali nella seconda lingua.
                </td>
              </tr>
              <tr>
                <th scope="row">Secondaria di secondo grado</th>
                <td>B1–B2 secondo il percorso</td>
                <td>
                  Comprendere e produrre testi collegati, con lessico e
                  strutture progressivamente più articolati.
                </td>
              </tr>
              <tr>
                <th scope="row">Competenza avanzata</th>
                <td>C1–C2</td>
                <td>
                  Comprendere testi complessi, sfumature e registri. Nessuna
                  equivalenza scolastica automatica.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          <a href="https://www.gazzettaufficiale.it/eli/id/2026/01/27/26G00021/sg">
            Indicazioni nazionali
          </a>{" "}
          ·{" "}
          <a href="https://www.coe.int/en/web/common-european-framework-reference-languages/table-1-cefr-3.3-common-reference-levels-global-scale">
            Descrittori del Consiglio d’Europa
          </a>
        </p>
      </dialog>
    </>
  );
}
