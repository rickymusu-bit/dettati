import { difficulties, difficultyPreset } from "./lib/difficulty";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from "react";
import { parseWords } from "./lib/segments";
import WordWizard from "./WordWizard";
import ChoiceArt, { ArtCredit, ArtCredits } from "./ChoiceArt";
import Library, { TextDetails } from "./Library";
import { library, textGroups, type LibraryFilters } from "./lib/library";
import {
  createReview,
  createWizardState,
  wizardKey,
  wizardLanguages,
  wizardLanguage,
  wizardTopics,
  type WizardState,
  type WizardLanguage,
  type ReviewDraft,
} from "./lib/word-wizard";
import { languageOf, selectContentVoice } from "./lib/voice-selection";
import { selectDictationWords } from "./lib/collections";
import type { Voice } from "./lib/speech";
import type { AudioSpeechEngine } from "./lib/audio-speech";
import type { PlaybackSession } from "./lib/session";
import { RecordedSpeechEngine } from "./lib/recorded-speech";
import { previewText } from "./lib/predefined-material";
import { AudioSession } from "./lib/audio-session";
import { useNavigationHistory } from "./lib/use-navigation-history";
import { prepareAudio } from "./lib/prepared-audio";
import {
  loadPreferences,
  savePreferences,
  type Preferences,
} from "./lib/preferences";

const defaultEngine = new RecordedSpeechEngine();
function baseLanguage(code: string) {
  return languageOf(code);
}

function Icon({ name }: { name: "book" | "sound" | "play" }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      {name === "book" ? (
        <>
          <path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Z" />
          <path d="M12 5v15" />
        </>
      ) : name === "play" ? (
        <path d="m9 5 11 7-11 7V5Z" />
      ) : (
        <>
          <path d="m11 4-6 5H2v6h3l6 5V4Z" />
          <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
        </>
      )}
    </svg>
  );
}

export default function App({
  engine = defaultEngine,
}: {
  engine?: AudioSpeechEngine;
}) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const [view, setView] = useState<
    "home" | "mode" | "words" | "text" | "library"
  >("home");
  const [wizard, setWizard] = useState(() =>
    createWizardState(
      wizardLanguages.find(
        (item) => item.contentLanguage === languageOf(preferences.lang),
      )?.id ?? "en-GB",
    ),
  );
  const selectedLanguage = wizardLanguage(wizard.language);
  const [textId, setTextId] = useState(library[0].id);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryFilters, setLibraryFilters] = useState<LibraryFilters>({});
  const selectedText =
    library.find(
      (t) =>
        t.id === textId &&
        t.language === (selectedLanguage.requiredLocale ?? "fr-FR"),
    ) ??
    library.find(
      (t) => t.language === (selectedLanguage.requiredLocale ?? "fr-FR"),
    )!;
  const topics = useMemo(
    () => wizardTopics(wizard.language, wizard.themeIds),
    [wizard.language, wizard.themeIds],
  );
  const draft =
    wizard.drafts[wizardKey(wizard)] ?? createReview(topics, wizard.kind);
  const [voices, setVoices] = useState<Voice[]>(() => engine.voices());
  const [session, setSession] = useState<PlaybackSession | null>(null);
  const [preparing, setPreparing] = useState(false);
  const preparationController = useRef<AbortController | null>(null);
  const [solution, setSolution] = useState<string[]>([]);
  const [round, setRound] = useState(0);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const previewToken = useRef(0);
  const configHeading = useRef<HTMLHeadingElement>(null);
  useNavigationHistory(
    {
      view,
      language: wizard.language,
      step: wizard.step,
      kind: wizard.kind,
      themeIds: wizard.themeIds,
      playback: preparing || session !== null,
      textId: selectedText.id,
      libraryQuery,
      libraryFilters,
    },
    (target) => {
      cancelPreparation();
      cancelPreview();
      session?.dispose();
      setSession(null);
      setError("");
      setWizard((current) => {
        const next = {
          ...current,
          language: target.language,
          step: target.step,
          kind: target.kind,
          themeIds: target.themeIds,
        };
        const saved = current.drafts[wizardKey(next)];
        return {
          ...next,
          themeIds:
            target.kind === "mix"
              ? (saved?.themeIds ?? target.themeIds)
              : target.themeIds,
        };
      });
      setPreferences((current) => ({
        ...current,
        contentLanguage: wizardLanguage(target.language).contentLanguage,
        mode:
          target.view === "text" || target.view === "library"
            ? "text"
            : target.view === "words"
              ? "list"
              : current.mode,
      }));
      if (target.textId) setTextId(target.textId);
      setLibraryQuery(target.libraryQuery ?? "");
      setLibraryFilters(target.libraryFilters ?? {});
      setView(target.view);
      requestAnimationFrame(() => configHeading.current?.focus());
    },
  );
  const materialLanguage = selectedLanguage.contentLanguage;
  const requiredLocale = selectedLanguage.requiredLocale ?? "fr-FR";
  useEffect(() => {
    configHeading.current?.focus();
  }, [view, preparing]);

  useEffect(() => {
    const refresh = () => setVoices(engine.voices());
    const unsubscribe = engine.subscribeVoices(refresh);
    refresh();
    return () => {
      unsubscribe();
      ++previewToken.current;
      preparationController.current?.abort();
      preparationController.current = null;
      engine.cancel();
    };
  }, [engine]);
  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);
  useEffect(
    () => () => {
      session?.dispose();
    },
    [session],
  );
  useEffect(() => {
    setPreferences((current) => {
      const { lang, voiceId } = selectContentVoice(
        voices,
        materialLanguage,
        current.lang,
        current.voiceId,
        requiredLocale,
      );
      return current.lang === lang && current.voiceId === voiceId
        ? current
        : { ...current, lang, voiceId };
    });
  }, [voices, materialLanguage, requiredLocale]);
  useEffect(() => {
    const leave = () => {
      session?.pause();
      engine.cancel();
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
    };
  }, [engine, session]);

  const voiceSelection = selectContentVoice(
    voices,
    materialLanguage,
    preferences.lang,
    preferences.voiceId,
    requiredLocale,
  );
  const voice = voices.find(
    (item) =>
      item.id === voiceSelection.voiceId &&
      item.lang === voiceSelection.lang &&
      baseLanguage(item.lang) === materialLanguage &&
      (!requiredLocale || item.lang === requiredLocale),
  );
  const availableVoices = voices.filter(
    (item) =>
      item.lang === voiceSelection.lang &&
      baseLanguage(item.lang) === materialLanguage &&
      (!requiredLocale || item.lang === requiredLocale),
  );
  function changeWizard(update: SetStateAction<WizardState>) {
    cancelPreview();
    setError("");
    setWizard(update);
  }
  function updateDraft(update: (draft: ReviewDraft) => ReviewDraft) {
    setWizard((current) => {
      const key = wizardKey(current);
      const currentDraft =
        current.drafts[key] ??
        createReview(
          wizardTopics(current.language, current.themeIds),
          current.kind,
        );
      return {
        ...current,
        drafts: { ...current.drafts, [key]: update(currentDraft) },
      };
    });
  }
  function selectLanguage(language: WizardLanguage) {
    cancelPreview();
    setError("");
    setWizard((current) => ({
      ...current,
      language,
      step: 1,
    }));
    setPreferences((current) => ({
      ...current,
      contentLanguage: wizardLanguage(language).contentLanguage,
    }));
    setView("mode");
  }
  function enterWords() {
    cancelPreview();
    setPreferences((current) => ({ ...current, mode: "list" }));
    setWizard((current) => ({ ...current, step: 1 }));
    setView("words");
  }
  function enterText() {
    cancelPreview();
    setPreferences((current) => ({ ...current, mode: "text" }));
    setLibraryQuery("");
    setLibraryFilters({});
    setView("library");
  }
  function returnTo(destination: "home" | "mode") {
    cancelPreparation();
    cancelPreview();
    session?.dispose();
    setSession(null);
    setError("");
    setView(destination);
  }
  function goHome() {
    returnTo("home");
  }
  function goModes() {
    returnTo("mode");
  }
  const listSegments = useMemo(() => parseWords(draft.text), [draft.text]);
  const literaryGroups = useMemo(
    () => textGroups(selectedText, preferences.grouping),
    [selectedText, preferences.grouping],
  );
  const segments = preferences.mode === "list" ? listSegments : literaryGroups;
  const planned = useMemo(
    () =>
      preferences.mode === "list"
        ? selectDictationWords(segments, preferences.wordCount)
        : [...segments],
    [segments, preferences.mode, preferences.wordCount, round],
  );
  const sessionSize = planned.length;
  const configurationVisible =
    view === "text" || (view === "words" && wizard.step === 3);
  const canStart =
    !!voice && sessionSize > 0 && engine.supported && configurationVisible;

  function cancelPreview() {
    ++previewToken.current;
    engine.cancel();
    setPreviewing(false);
  }
  function change<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    cancelPreview();
    setError("");
    setPreferences((current) => ({ ...current, [key]: value }));
  }
  function preview() {
    if (!voice) return;
    if (previewing) {
      cancelPreview();
      return;
    }
    const token = ++previewToken.current;
    setError("");
    setPreviewing(true);
    engine.speak({
      text: previewText[baseLanguage(voice.lang)] ?? "1, 2, 3.",
      voice,
      rate: preferences.rate,
      onEnd: () => {
        if (token === previewToken.current) setPreviewing(false);
      },
      onError: (message) => {
        if (token === previewToken.current) {
          setPreviewing(false);
          setError(message);
        }
      },
    });
  }
  function cancelPreparation() {
    preparationController.current?.abort();
    preparationController.current = null;
    setPreparing(false);
  }
  async function begin() {
    if (!voice || !canStart) return;
    cancelPreparation();
    cancelPreview();
    session?.dispose();
    setSession(null);
    const ordered = planned;
    const settings = {
      ...preferences,
      textId: preferences.mode === "text" ? selectedText.id : undefined,
      repeatPause: preferences.repetitions === 1 ? 0 : preferences.repeatPause,
      voice,
    };
    setSolution(ordered);
    setError("");
    const controller = new AbortController();
    preparationController.current = controller;
    setPreparing(true);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (controller.signal.aborted) return;
      const clip = engine.prepare
        ? await engine.prepare(ordered, settings, controller.signal, () => {})
        : await prepareAudio(
            engine.render,
            ordered,
            settings,
            controller.signal,
            () => {},
            settings.rate,
          );
      if (controller.signal.aborted) return;
      try {
        await engine.preloadPreview?.(voice, controller.signal);
      } catch {
        /* Optional: the volume test can retry without blocking dictation. */
      }
      if (controller.signal.aborted) return;
      // Explicit second gesture starts a fully prepared stream on mobile Safari too.
      setSession(new AudioSession(clip));
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "Impossibile preparare l’audio. Riprova.",
        );
    } finally {
      if (preparationController.current === controller) {
        preparationController.current = null;
        setPreparing(false);
      }
    }
  }

  function newDictation() {
    cancelPreview();
    setError("");
    session?.dispose();
    setSession(null);
    setRound((current) => current + 1);
    requestAnimationFrame(() => configHeading.current?.focus());
  }

  const settingsPanel = (
    <section className="panel settings" aria-labelledby="settings-title">
      <div className="panel-heading">
        <div>
          <h2 id="settings-title">Voce e lettura</h2>
        </div>
        <span className="line-icon">
          <Icon name="sound" />
        </span>
      </div>
      {!engine.supported && (
        <p className="notice" role="alert">
          Questo browser non supporta la riproduzione audio.
        </p>
      )}
      <fieldset className="difficulty">
        <legend>Difficoltà</legend>
        <div className="difficulty-buttons">
          {difficulties.map((item) => (
            <button
              key={item.id}
              className={preferences.difficulty === item.id ? "selected" : ""}
              aria-pressed={preferences.difficulty === item.id}
              onClick={() => {
                cancelPreview();
                setError("");
                setPreferences((current) => ({
                  ...current,
                  ...difficultyPreset(item.id),
                }));
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
      </fieldset>
      <details className="advanced-settings">
        <summary>Impostazioni avanzate</summary>
        {availableVoices.length > 1 ? (
          <label>
            Voce
            <select
              value={voice?.id ?? ""}
              onChange={(event) => {
                const id = event.target.value;
                if (availableVoices.some((item) => item.id === id))
                  change("voiceId", id);
              }}
            >
              {availableVoices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        ) : voice ? (
          <p className="field-hint">{voice.name}</p>
        ) : null}
        {!voice && engine.supported && (
          <p className="notice" role="status">
            Voce non disponibile. Ricarica la pagina.
          </p>
        )}
        <div className="voice-actions">
          <button
            className="secondary small"
            onClick={preview}
            disabled={!voice || !engine.supported}
          >
            <Icon name="sound" />
            {previewing ? "Interrompi anteprima" : "Ascolta la voce"}
          </button>
        </div>
        <fieldset className="difficulty">
          <legend>Velocità di lettura</legend>
          <label className="range-label" htmlFor="rate">
            Regolazione fine{" "}
            <output htmlFor="rate">{preferences.rate.toFixed(2)}×</output>
          </label>
          <input
            id="rate"
            type="range"
            min="0.5"
            max="1.5"
            step="0.05"
            value={preferences.rate}
            onChange={(event) => change("rate", Number(event.target.value))}
          />
        </fieldset>
        <div className="timing-fields">
          <label>
            {preferences.mode === "list"
              ? "Letture per parola"
              : "Letture per gruppo"}
            <select
              value={preferences.repetitions}
              onChange={(event) =>
                change("repetitions", Number(event.target.value))
              }
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "lettura" : "letture"}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label="Tra le letture"
            disabled={preferences.repetitions === 1}
            value={preferences.repeatPause}
            max={30}
            onChange={(value) => change("repeatPause", value)}
          />
          <NumberField
            label={
              preferences.mode === "text"
                ? "Per scrivere (per parola)"
                : "Per scrivere"
            }
            value={preferences.writePause}
            max={120}
            onChange={(value) => change("writePause", value)}
          />
        </div>
        {preferences.mode === "list" && (
          <div className="word-session-options">
            <fieldset className="word-count">
              <legend>Quante parole dettare</legend>
              <label className="all-words">
                <input
                  type="checkbox"
                  checked={preferences.wordCount === 0}
                  onChange={(event) =>
                    change(
                      "wordCount",
                      event.target.checked
                        ? 0
                        : Math.min(10, segments.length) || 1,
                    )
                  }
                />{" "}
                Tutte le parole della lista
              </label>
              <label className="count-input" htmlFor="word-count">
                Numero di parole
                <input
                  id="word-count"
                  type="number"
                  min="1"
                  max={Math.max(1, segments.length)}
                  disabled={preferences.wordCount === 0 || !segments.length}
                  value={
                    preferences.wordCount === 0
                      ? segments.length
                      : Math.min(preferences.wordCount, segments.length) || 1
                  }
                  onChange={(event) => {
                    const count = event.target.valueAsNumber;
                    if (Number.isFinite(count))
                      change(
                        "wordCount",
                        Math.max(
                          1,
                          Math.min(segments.length, Math.floor(count)),
                        ),
                      );
                  }}
                />
              </label>
            </fieldset>
          </div>
        )}
        {preferences.mode === "text" && (
          <fieldset className="text-reading-options">
            <legend>Lettura del testo</legend>
            <label>
              Gruppi di parole
              <select
                value={preferences.grouping}
                onChange={(e) =>
                  change("grouping", e.target.value as Preferences["grouping"])
                }
              >
                {difficulties.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={preferences.initialReading}
                onChange={(e) => change("initialReading", e.target.checked)}
              />{" "}
              Lettura integrale iniziale
            </label>
            <label>
              <input
                type="checkbox"
                checked={preferences.finalReading}
                onChange={(e) => change("finalReading", e.target.checked)}
              />{" "}
              Rilettura integrale finale
            </label>
            <label>
              Velocità letture integrali
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={preferences.fullReadingRate}
                onChange={(e) =>
                  change("fullReadingRate", Number(e.target.value))
                }
              />
              <output>{preferences.fullReadingRate.toFixed(2)}×</output>
            </label>
            <label>
              <input
                type="checkbox"
                checked={preferences.spokenPunctuation}
                onChange={(e) => change("spokenPunctuation", e.target.checked)}
              />{" "}
              Pronuncia la punteggiatura
            </label>
          </fieldset>
        )}
      </details>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <button
        className="primary start-button"
        disabled={!canStart}
        onClick={() => begin()}
      >
        <Icon name="play" /> Continua
      </button>
      {!segments.length && (
        <p className="start-hint">Seleziona almeno una parola.</p>
      )}
    </section>
  );

  return (
    <>
      <a className="skip" href="#main">
        Vai al contenuto
      </a>
      <header className="site-header">
        <a
          className="brand"
          href="./"
          aria-label="Dettati, pagina iniziale"
          onClick={(event) => {
            event.preventDefault();
            goHome();
          }}
        >
          <img
            className="brand-logo"
            src={`${import.meta.env.BASE_URL}brand/dettati.png`}
            alt="Dettati."
            width="2172"
            height="724"
          />
        </a>
      </header>
      <main id="main">
        {preparing ? (
          <PreparationView onCancel={cancelPreparation} />
        ) : session ? (
          <SessionView
            session={session}
            mode={preferences.mode}
            solution={solution}
            previewing={previewing}
            previewError={error}
            onPreview={preview}
            onStart={() => {
              cancelPreview();
              setError("");
              session.start();
            }}
            onNew={newDictation}
          />
        ) : view === "home" ? (
          <section
            className="word-wizard wizard-card"
            aria-labelledby="home-title"
          >
            <h1 id="home-title" tabIndex={-1} ref={configHeading}>
              Lingua
            </h1>
            <div className="choice-grid languages-grid">
              {wizardLanguages.map((language) => (
                <div className="art-card" key={language.id}>
                  <button
                    key={language.id}
                    className="choice-card"
                    onClick={() => selectLanguage(language.id)}
                  >
                    <ChoiceArt kind={language.id} />
                    <strong>{language.name}</strong>
                  </button>
                  <ArtCredit kind={language.id} />
                </div>
              ))}
            </div>
          </section>
        ) : view === "mode" ? (
          <section className="home-screen" aria-labelledby="mode-title">
            <button className="text-button" onClick={goHome}>
              Cambia lingua
            </button>
            <h1
              className="mode-title"
              id="mode-title"
              tabIndex={-1}
              ref={configHeading}
            >
              {selectedLanguage.name}
            </h1>
            <div className="home-choices">
              <div className="art-card">
                <button
                  className="choice-card home-choice words-choice"
                  aria-label="Lista di parole"
                  onClick={enterWords}
                >
                  <ChoiceArt kind="words" />
                  <strong>Lista di parole</strong>
                </button>
                <ArtCredit kind="words" />
              </div>
              <div className="art-card">
                <button
                  className="choice-card home-choice text-choice"
                  aria-label="Testo"
                  onClick={enterText}
                >
                  <ChoiceArt kind="text" />
                  <strong>Testo</strong>
                </button>
                <ArtCredit kind="text" />
              </div>
            </div>
          </section>
        ) : view === "words" ? (
          <WordWizard
            state={wizard}
            onChange={changeWizard}
            topics={topics}
            draft={draft}
            onDraft={updateDraft}
            settings={settingsPanel}
            onBack={goModes}
          />
        ) : view === "library" ? (
          <Library
            language={requiredLocale}
            query={libraryQuery}
            filters={libraryFilters}
            onQuery={setLibraryQuery}
            onFilters={setLibraryFilters}
            onBack={goModes}
            onSelect={(t) => {
              setTextId(t.id);
              setView("text");
            }}
          />
        ) : (
          <>
            <button className="text-button" onClick={() => setView("library")}>
              Biblioteca
            </button>
            <TextDetails text={selectedText} />
            {settingsPanel}
          </>
        )}
      </main>
      <ArtCredits />
    </>
  );
}

function PreparationView({ onCancel }: { onCancel: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section
      className="session panel loading-panel"
      aria-labelledby="loading-title"
      aria-busy="true"
    >
      <span className="loading-spinner" aria-hidden="true" />
      <h1 id="loading-title" ref={heading} tabIndex={-1} role="status">
        Caricamento…
      </h1>
      <button className="secondary" onClick={onCancel}>
        Annulla
      </button>
    </section>
  );
}

function NumberField({
  label,
  value,
  max,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(String(value));
  }, [value]);
  function commit() {
    editing.current = false;
    const parsed = Number(draft);
    const next =
      draft.trim() && Number.isFinite(parsed)
        ? Math.min(max, Math.max(0, Math.round(parsed)))
        : value;
    setDraft(String(next));
    if (next !== value) onChange(next);
  }
  return (
    <label>
      {label}
      <span className="number-field">
        <input
          type="number"
          disabled={disabled}
          inputMode="numeric"
          min="0"
          max={max}
          step="1"
          value={draft}
          onFocus={() => {
            editing.current = true;
          }}
          onChange={(event) => {
            setDraft(event.target.value);
            const next = event.target.valueAsNumber;
            if (Number.isInteger(next) && next >= 0 && next <= max)
              onChange(next);
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <span aria-hidden="true">sec</span>
      </span>
    </label>
  );
}

function VolumeAlert({ onEnable }: { onEnable: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => {
      element.close();
    };
  }, []);
  return (
    <dialog
      role="alertdialog"
      ref={dialog}
      className="volume-alert"
      aria-labelledby="volume-title"
      aria-describedby="volume-description"
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id="volume-title">Audio disattivato</h2>
      <p id="volume-description">Riattiva l’audio o alza il volume.</p>
      <button className="primary" onClick={onEnable} autoFocus>
        Attiva audio
      </button>
    </dialog>
  );
}

function SessionView({
  session,
  mode,
  solution,
  previewing,
  previewError,
  onPreview,
  onStart,
  onNew,
}: {
  session: PlaybackSession;
  mode: Preferences["mode"];
  solution: string[];
  previewing: boolean;
  previewError: string;
  onPreview: () => void;
  onStart: () => void;
  onNew: () => void;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const stage =
    state.phase === "completed"
      ? "completed"
      : state.phase === "idle"
        ? "ready"
        : "active";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [stage]);
  const answers = state.heardIndices.map((index) => solution[index]);
  return (
    <section
      className={`session panel session-${stage}`}
      aria-labelledby="session-title"
    >
      <h1
        id="session-title"
        className={stage === "completed" ? undefined : "sr-only"}
        ref={heading}
        tabIndex={-1}
      >
        {stage === "completed"
          ? "Soluzioni"
          : stage === "ready"
            ? "Avvio del dettato"
            : "Dettato in corso"}
      </h1>
      {stage === "ready" ? (
        <>
          <p className="volume-advice">
            Assicurati di sentire l’audio. Regola il volume del dispositivo.
          </p>
          <div className="ready-controls">
            <button className="secondary" onClick={onPreview}>
              {previewing ? "Interrompi prova" : "Prova audio"}
            </button>
            <button className="primary" onClick={onStart}>
              Avvia il dettato
            </button>
          </div>
          {previewError && (
            <p className="notice" role="alert">
              {previewError}
            </p>
          )}
        </>
      ) : stage === "active" ? (
        <>
          <p className="word-position" role="status">
            {state.role === "intro" ? (
              "Ascolto integrale"
            ) : state.role === "review" ? (
              "Rilettura integrale"
            ) : (
              <>
                {mode === "list" ? "Parola" : "Gruppo"} {state.index + 1} di{" "}
                {state.total}
              </>
            )}
          </p>
          {state.error && (
            <p className="notice" role="alert">
              {state.error}
            </p>
          )}
          <div className="session-controls">
            <button
              className="secondary"
              onClick={() => session.navigate(-1)}
              disabled={state.steps ? state.step === 0 : state.index === 0}
            >
              Precedente
            </button>
            <button
              className="primary"
              onClick={() =>
                state.phase === "paused" || state.phase === "error"
                  ? session.resume()
                  : session.pause()
              }
            >
              {state.phase === "error"
                ? "Riprova"
                : state.phase === "paused"
                  ? "Riprendi"
                  : "Pausa"}
            </button>
            <button
              className="secondary"
              onClick={() => session.navigate(1)}
              disabled={
                state.steps
                  ? state.step === state.steps - 1
                  : state.index === state.total - 1
              }
            >
              Successivo
            </button>
          </div>
          <button
            className="text-button finish-button"
            onClick={() => session.finish()}
          >
            Termina dettato
          </button>
        </>
      ) : (
        <>
          {answers.length ? (
            <ol className="solution" aria-label="Soluzioni">
              {answers.map((answer, index) => (
                <li key={index}>{answer}</li>
              ))}
            </ol>
          ) : (
            <p>
              Nessuna {mode === "list" ? "parola ascoltata" : "frase ascoltata"}
              .
            </p>
          )}
          <button className="primary" onClick={onNew}>
            Nuovo dettato
          </button>
        </>
      )}
      {state.silenced && stage !== "completed" && (
        <VolumeAlert
          onEnable={() => {
            if (previewing) onPreview();
            session.enableAudio();
          }}
        />
      )}
    </section>
  );
}
