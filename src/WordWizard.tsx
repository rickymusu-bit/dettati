import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import ChoiceArt from "./ChoiceArt";
import { themes, type Theme } from "./lib/collections";
import { parseWords } from "./lib/segments";
import {
  addReviewWords,
  changeReviewTopics,
  createReview,
  editReview,
  removeReviewEntry,
  wizardKey,
  wizardThemeName,
  wizardTopics,
  type ReviewDraft,
  type WizardState,
  type WordTopic,
} from "./lib/word-wizard";

export default function WordWizard({
  state,
  onChange,
  topics,
  draft,
  onDraft,
  settings,
  britishAvailable,
  onHome,
}: {
  state: WizardState;
  onChange: Dispatch<SetStateAction<WizardState>>;
  topics: WordTopic[];
  draft: ReviewDraft;
  onDraft: (update: (draft: ReviewDraft) => ReviewDraft) => void;
  settings: ReactNode;
  britishAvailable: boolean;
  onHome: () => void;
}) {
  const [addition, setAddition] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [state.step, state.combining]);
  const names = ["Lingua", "Raccolta", "Parole", "Impostazioni"];
  const titles = [
    "In che lingua ci esercitiamo?",
    state.combining ? "Facciamo un bel mix." : "Da dove vuoi cominciare?",
    "Facciamo spazio alle tue parole.",
    "Trova il tuo ritmo.",
  ];
  function review(kind: WizardState["kind"], themeIds: Theme[]) {
    setAddition("");
    onChange((previous) => {
      const next = {
        ...previous,
        kind,
        themeIds,
        combining: false,
        step: 3 as const,
      };
      const key = wizardKey(next);
      const nextTopics = wizardTopics(next.language, themeIds);
      const existing = previous.drafts[key];
      const prepared =
        existing && kind === "combine"
          ? changeReviewTopics(existing, nextTopics, [
              ...existing.topicIds,
              ...nextTopics
                .filter((topic) => !existing.knownTopicIds.includes(topic.id))
                .map((topic) => topic.id),
            ])
          : (existing ?? createReview(nextTopics));
      return {
        ...next,
        drafts: {
          ...previous.drafts,
          [key]: prepared,
        },
      };
    });
  }
  function back() {
    if (state.step === 1) onHome();
    else if (state.step === 2 && state.combining)
      onChange((previous) => ({ ...previous, combining: false }));
    else
      onChange((previous) => ({
        ...previous,
        step: (previous.step - 1) as WizardState["step"],
      }));
  }
  return (
    <div className="word-wizard">
      <div className="wizard-topline">
        <button className="text-button" onClick={onHome}>
          Torna alla home
        </button>
        <span>Passaggio {state.step} di 4</span>
      </div>
      <ol
        className="wizard-progress"
        aria-label="Passaggi della lista di parole"
      >
        {names.map((name, index) => (
          <li
            key={name}
            aria-current={state.step === index + 1 ? "step" : undefined}
            className={state.step > index + 1 ? "done" : ""}
          >
            <span aria-hidden="true">
              {state.step > index + 1 ? "✓" : index + 1}
            </span>
            {name}
          </li>
        ))}
      </ol>
      <section className="wizard-card" aria-labelledby="wizard-title">
        <span className="eyebrow">OGNI PAROLA È UNA SCOPERTA</span>
        <h1 ref={heading} id="wizard-title" tabIndex={-1}>
          {titles[state.step - 1]}
        </h1>
        {state.step === 1 && (
          <>
            <p className="wizard-description">
              Scegli la lingua. Le raccolte e la voce ti seguiranno.
            </p>
            <fieldset className="choice-grid languages-grid">
              <legend className="sr-only">Lingua delle parole</legend>
              {[
                {
                  id: "en-GB",
                  name: "Inglese britannico",
                  detail: "Parole e voce in inglese britannico",
                },
                {
                  id: "fr",
                  name: "Francese",
                  detail: "Parole e voce in francese",
                },
              ].map((language) => (
                <label
                  className={`choice-card ${state.language === language.id ? "chosen" : ""}`}
                  key={language.id}
                >
                  <input
                    type="radio"
                    name="wizard-language"
                    checked={state.language === language.id}
                    onChange={() =>
                      onChange((previous) => ({
                        ...previous,
                        language: language.id as WizardState["language"],
                      }))
                    }
                  />
                  <ChoiceArt kind={language.id as "en-GB" | "fr"} />
                  <strong>{language.name}</strong>
                  <span>{language.detail}</span>
                  <span className="choice-mark">
                    {state.language === language.id
                      ? "✓ Selezionata"
                      : "Seleziona"}
                  </span>
                </label>
              ))}
            </fieldset>
            {state.language === "en-GB" && !britishAvailable && (
              <p className="notice" role="status">
                Sul dispositivo non è disponibile una voce britannica (en-GB).
                Puoi preparare la lista; per ascoltarla dovrai installare o
                rendere disponibile una voce britannica. Non useremo una voce
                americana.
              </p>
            )}
          </>
        )}
        {state.step === 2 && (
          <>
            <p className="wizard-description">
              {state.combining
                ? "Seleziona almeno due raccolte da unire. Poi potrai personalizzare tutte le parole."
                : "Una raccolta pronta, le tue parole o un po’ di entrambe."}
            </p>
            <div className="choice-grid collections-grid">
              {themes.map((theme) =>
                state.combining ? (
                  <label
                    className={`choice-card collection-choice ${state.themeIds.includes(theme.id) ? "chosen" : ""}`}
                    key={theme.id}
                  >
                    <input
                      type="checkbox"
                      checked={state.themeIds.includes(theme.id)}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        onChange((previous) => ({
                          ...previous,
                          themeIds: checked
                            ? [...previous.themeIds, theme.id]
                            : previous.themeIds.filter((id) => id !== theme.id),
                        }));
                      }}
                    />
                    <ChoiceArt kind={theme.id} />
                    <strong>{wizardThemeName(theme.id)}</strong>
                    <span className="choice-mark">
                      {state.themeIds.includes(theme.id)
                        ? "✓ Selezionata"
                        : "Seleziona"}
                    </span>
                  </label>
                ) : (
                  <button
                    className="choice-card collection-choice"
                    key={theme.id}
                    onClick={() => review("theme", [theme.id])}
                  >
                    <ChoiceArt kind={theme.id} />
                    <strong>{wizardThemeName(theme.id)}</strong>
                    <span>Esplora le parole</span>
                  </button>
                ),
              )}
            </div>
            {!state.combining && (
              <div className="choice-grid special-choices">
                <button
                  className="choice-card"
                  onClick={() => review("custom", [])}
                >
                  <ChoiceArt kind="custom" />
                  <strong>Scrivi la tua lista</strong>
                  <span>Parti da un foglio bianco</span>
                </button>
                <button
                  className="choice-card"
                  onClick={() =>
                    onChange((previous) => ({
                      ...previous,
                      kind: "combine",
                      themeIds:
                        previous.kind === "combine" ? previous.themeIds : [],
                      combining: true,
                    }))
                  }
                >
                  <ChoiceArt kind="combine" />
                  <strong>Combina le raccolte</strong>
                  <span>Crea il tuo mix di parole</span>
                </button>
              </div>
            )}
          </>
        )}
        {state.step === 3 && (
          <>
            <p className="wizard-description">
              {state.kind === "custom"
                ? "Scrivi o incolla la tua lista, poi aggiungi il tuo tocco."
                : "Scegli gli argomenti e prepara la lista proprio come vuoi tu."}
            </p>
            {!!topics.length && (
              <div className="topic-groups">
                {state.themeIds.map((theme) => (
                  <fieldset key={theme}>
                    <legend>{wizardThemeName(theme)}</legend>
                    <div className="topic-options">
                      {topics
                        .filter((topic) => topic.theme === theme)
                        .map((topic) => (
                          <label key={topic.id}>
                            <input
                              type="checkbox"
                              checked={draft.topicIds.includes(topic.id)}
                              onChange={(event) => {
                                const checked = event.target.checked;
                                onDraft((current) =>
                                  changeReviewTopics(
                                    current,
                                    topics,
                                    checked
                                      ? [...current.topicIds, topic.id]
                                      : current.topicIds.filter(
                                          (id) => id !== topic.id,
                                        ),
                                  ),
                                );
                              }}
                            />
                            <span>
                              {topic.name}
                              <small>{topic.words.length} parole</small>
                            </span>
                          </label>
                        ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
            {!!topics.length && (
              <p className="field-hint edit-policy">
                Le parole aggiunte restano; quelle eliminate non ricompaiono
                cambiando sottoargomento.
                {state.kind === "combine" &&
                  " Le parole comuni a più raccolte compaiono una sola volta; puoi aggiungere ripetizioni."}
              </p>
            )}
            {state.kind === "custom" ? (
              <>
                <label htmlFor="review-text">Le parole da dettare</label>
                <p className="field-hint" id="review-hint">
                  Una parola per riga, oppure separale con una virgola. Accenti,
                  maiuscole e ripetizioni restano come li scrivi.
                </p>
                <textarea
                  id="review-text"
                  aria-describedby="review-hint"
                  value={draft.text}
                  placeholder={
                    state.language === "fr"
                      ? "soleil\nmaison\naujourd’hui"
                      : "sun\nhouse\ntoday"
                  }
                  onChange={(event) =>
                    onDraft((current) =>
                      editReview(current, topics, event.target.value),
                    )
                  }
                />
              </>
            ) : (
              <details className="bulk-editor">
                <summary>Modifica o incolla tutta la lista</summary>
                <label htmlFor="review-text">Le parole da dettare</label>
                <textarea
                  id="review-text"
                  value={draft.text}
                  onChange={(event) =>
                    onDraft((current) =>
                      editReview(current, topics, event.target.value),
                    )
                  }
                />
              </details>
            )}
            <h2 className="review-heading">
              La tua lista{" "}
              <span role="status">
                {draft.entries.length}{" "}
                {draft.entries.length === 1 ? "parola" : "parole"}
              </span>
            </h2>
            {draft.entries.length ? (
              <ul
                className="word-chips"
                ref={list}
                tabIndex={-1}
                aria-label="Parole della lista"
              >
                {draft.entries.map((entry, index) => (
                  <li key={index}>
                    <span>{entry.text}</span>
                    <button
                      aria-label={`Rimuovi parola ${index + 1}: ${entry.text}`}
                      onClick={() => {
                        onDraft((current) => removeReviewEntry(current, index));
                        requestAnimationFrame(() =>
                          (list.current ?? heading.current)?.focus(),
                        );
                      }}
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-list">
                Ancora nessuna parola. Aggiungine almeno una per continuare.
              </p>
            )}
            <form
              className="add-words"
              onSubmit={(event) => {
                event.preventDefault();
                if (!parseWords(addition).length) return;
                onDraft((current) => addReviewWords(current, addition));
                setAddition("");
              }}
            >
              <label htmlFor="add-words">Aggiungi parole</label>
              <div>
                <input
                  id="add-words"
                  value={addition}
                  onChange={(event) => setAddition(event.target.value)}
                  placeholder="Una parola o più parole con virgole"
                />
                <button
                  className="secondary"
                  type="submit"
                  disabled={!parseWords(addition).length}
                >
                  Aggiungi
                </button>
              </div>
            </form>
          </>
        )}
        {state.step === 4 && (
          <>
            <p className="wizard-description">
              La lista è pronta: {draft.entries.length} parole in{" "}
              {state.language === "en-GB" ? "inglese britannico" : "francese"}.
              Ora scegli come ascoltarle.
            </p>
            {settings}
          </>
        )}
        <div className="wizard-navigation">
          <button className="secondary" onClick={back}>
            Indietro
          </button>
          {state.step === 1 && (
            <button
              className="primary"
              onClick={() => onChange((previous) => ({ ...previous, step: 2 }))}
            >
              Continua
            </button>
          )}
          {state.step === 2 && state.combining && (
            <button
              className="primary"
              disabled={state.themeIds.length < 2}
              onClick={() => review("combine", state.themeIds)}
            >
              Rivedi la lista
            </button>
          )}
          {state.step === 3 && (
            <button
              className="primary"
              disabled={!draft.entries.length}
              onClick={() => onChange((previous) => ({ ...previous, step: 4 }))}
            >
              Conferma la lista
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
