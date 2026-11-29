import {
  useEffect,
  useRef,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import ChoiceArt from "./ChoiceArt";
import { themes, type Theme } from "./lib/collections";
import {
  changeReviewTopics,
  createReview,
  editReview,
  removeReviewEntry,
  wizardKey,
  wizardLanguage,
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
  onBack,
}: {
  state: WizardState;
  onChange: Dispatch<SetStateAction<WizardState>>;
  topics: WordTopic[];
  draft: ReviewDraft;
  onDraft: (update: (draft: ReviewDraft) => ReviewDraft) => void;
  settings: ReactNode;
  onBack: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [state.step]);
  const names = ["Raccolta", "Parole", "Impostazioni"];
  function review(kind: WizardState["kind"], ids: Theme[]) {
    onChange((previous) => {
      const next = { ...previous, kind, themeIds: ids, step: 2 as const };
      const key = wizardKey(next);
      const existing = previous.drafts[key];
      const prepared =
        existing ?? createReview(wizardTopics(next.language, ids), kind);
      return {
        ...next,
        themeIds: prepared.themeIds,
        drafts: { ...previous.drafts, [key]: prepared },
      };
    });
  }
  function collections(ids: Theme[]) {
    onChange((previous) => {
      const key = wizardKey(previous);
      const current = previous.drafts[key] ?? draft;
      const nextTopics = wizardTopics(previous.language, ids);
      const selected = nextTopics
        .filter((topic) => current.topicSelections[topic.id] ?? true)
        .map((topic) => topic.id);
      const next = {
        ...changeReviewTopics(current, nextTopics, selected),
        themeIds: ids,
      };
      return {
        ...previous,
        themeIds: ids,
        drafts: { ...previous.drafts, [key]: next },
      };
    });
  }
  function back() {
    if (state.step === 1) onBack();
    else
      onChange((previous) => ({
        ...previous,
        step: (previous.step - 1) as WizardState["step"],
      }));
  }
  return (
    <div className="word-wizard">
      <div className="wizard-topline">
        <button className="text-button" onClick={onBack}>
          Torna alle modalità
        </button>
        <span>{state.step}/3</span>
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
            <span className="wizard-step-name">{name}</span>
          </li>
        ))}
      </ol>
      <section className="wizard-card" aria-labelledby="wizard-title">
        <h1 ref={heading} id="wizard-title" tabIndex={-1}>
          {names[state.step - 1]}
        </h1>
        {state.step === 1 && (
          <>
            <div className="choice-grid collections-grid">
              {themes.map((theme) => (
                <button
                  className="choice-card collection-choice"
                  key={theme.id}
                  onClick={() => review("theme", [theme.id])}
                >
                  <ChoiceArt kind={theme.id} />
                  <strong>{wizardThemeName(theme.id)}</strong>
                </button>
              ))}
            </div>
            <div className="choice-grid special-choices">
              <button
                className="choice-card"
                onClick={() => review("custom", [])}
              >
                <ChoiceArt kind="custom" />
                <strong>Crea la tua lista</strong>
              </button>
            </div>
          </>
        )}
        {state.step === 2 && (
          <>
            {state.kind === "custom" && (
              <fieldset className="custom-collections">
                <legend>Raccolte</legend>
                <div className="topic-options">
                  {themes.map((theme) => (
                    <label key={theme.id}>
                      <input
                        type="checkbox"
                        checked={state.themeIds.includes(theme.id)}
                        onChange={(event) =>
                          collections(
                            event.target.checked
                              ? [...state.themeIds, theme.id]
                              : state.themeIds.filter((id) => id !== theme.id),
                          )
                        }
                      />
                      <span>{wizardThemeName(theme.id)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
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
                            <span>{topic.name}</span>
                          </label>
                        ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
            {state.kind === "custom" ? (
              <>
                <label htmlFor="review-text">Le parole da dettare</label>
                <p className="field-hint" id="review-hint">
                  Separa con righe o virgole
                </p>
                <textarea
                  spellCheck={false}
                  lang={
                    wizardLanguage(state.language).requiredLocale ?? "fr-FR"
                  }
                  id="review-text"
                  aria-describedby="review-hint"
                  value={draft.text}
                  placeholder={wizardLanguage(state.language).example}
                  onChange={(event) =>
                    onDraft((current) =>
                      editReview(current, topics, event.target.value),
                    )
                  }
                />
                <p role="status">
                  {draft.entries.length}{" "}
                  {draft.entries.length === 1 ? "parola" : "parole"}
                </p>
              </>
            ) : (
              <>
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
                            onDraft((current) =>
                              removeReviewEntry(current, index),
                            );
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
                  <p className="empty-list">Nessuna parola selezionata.</p>
                )}
              </>
            )}
          </>
        )}
        {state.step === 3 && settings}
        <div className="wizard-navigation">
          <button className="secondary" onClick={back}>
            Indietro
          </button>
          {state.step === 2 && (
            <button
              className="primary"
              disabled={!draft.entries.length}
              onClick={() => onChange((previous) => ({ ...previous, step: 3 }))}
            >
              Conferma la lista
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
