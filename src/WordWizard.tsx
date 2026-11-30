import InkBorder from "./InkBorder";
import {
  useEffect,
  useRef,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import SchoolCefr from "./SchoolCefr";
import { cefrRange } from "./lib/cefr";
import ChoiceArt from "./ChoiceArt";
import { transcriptionHint } from "./lib/orthography";
import { themes, type Theme } from "./lib/collections";
import {
  changeReviewTopics,
  createReview,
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
      <section
        className="wizard-card ink-surface"
        aria-labelledby="wizard-title"
      >
        <InkBorder
          id={`wizard:${state.language}:${state.kind}:${state.step}`}
        />
        <h1 ref={heading} id="wizard-title" tabIndex={-1}>
          {names[state.step - 1]}
        </h1>
        {state.step < 3 && <SchoolCefr />}
        {state.step === 1 && (
          <>
            <div className="choice-grid collections-grid">
              {themes.map((theme) => (
                <div className="art-card" key={theme.id}>
                  <button
                    className="choice-card collection-choice ink-surface"
                    aria-label={wizardThemeName(theme.id)}
                    key={theme.id}
                    onClick={() => review("theme", [theme.id])}
                  >
                    <InkBorder
                      id={`collection:${state.language}:${theme.id}`}
                    />
                    <ChoiceArt kind={theme.id} />
                    <strong>{wizardThemeName(theme.id)}</strong>
                    <span className="card-meta">
                      {cefrRange(
                        state.language,
                        wizardTopics(state.language, [theme.id]),
                      )}
                    </span>
                  </button>
                </div>
              ))}
            </div>
            <div className="choice-grid special-choices">
              <div className="art-card">
                <button
                  className="choice-card ink-surface"
                  aria-label="Mischia le liste"
                  onClick={() => review("mix", [])}
                >
                  <InkBorder id={`mix:${state.language}`} />
                  <ChoiceArt kind="mix" />
                  <strong>Mischia le liste</strong>
                  <span className="card-meta">Da definire</span>
                </button>
              </div>
            </div>
          </>
        )}
        {state.step === 2 && (
          <>
            <p className="cefr-range">
              CEFR{" "}
              {cefrRange(
                state.language,
                topics.filter((t) => draft.topicIds.includes(t.id)),
              )}
            </p>
            {state.kind === "mix" && (
              <fieldset className="mix-collections">
                <legend>Raccolte</legend>
                <div className="topic-options">
                  {themes.map((theme) => (
                    <label className="ink-surface" key={theme.id}>
                      <InkBorder
                        id={`mix-theme:${state.language}:${theme.id}`}
                        selected={state.themeIds.includes(theme.id)}
                      />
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
                          <label className="ink-surface" key={topic.id}>
                            <InkBorder
                              id={`topic:${state.language}:${topic.id}`}
                              selected={draft.topicIds.includes(topic.id)}
                            />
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
            <>
              {transcriptionHint(state.themeIds) && (
                <p>{transcriptionHint(state.themeIds)}</p>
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
