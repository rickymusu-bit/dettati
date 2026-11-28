import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from "react";
import { parseWords, segmentText } from "./lib/segments";
import WordWizard from "./WordWizard";
import ChoiceArt from "./ChoiceArt";
import {
  createReview,
  createWizardState,
  wizardKey,
  wizardTopics,
  type WizardState,
  type ReviewDraft,
} from "./lib/word-wizard";
import { languageOf, selectContentVoice } from "./lib/voice-selection";
import {
  collectionLanguages,
  effectiveWordCount,
  selectDictationWords,
} from "./lib/collections";
import {
  BrowserSpeechEngine,
  type SpeechEngine,
  type Voice,
} from "./lib/speech";
import { DictationSession } from "./lib/session";
import {
  loadPreferences,
  savePreferences,
  type Preferences,
} from "./lib/preferences";

const defaultEngine = new BrowserSpeechEngine();
const languageNames =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["it"], { type: "language" })
    : null;
function languageName(code: string) {
  try {
    return languageNames?.of(code) ?? code;
  } catch {
    return code;
  }
}
function baseLanguage(code: string) {
  return languageOf(code);
}
const previewText: Record<string, string> = {
  it: "Ciao! Ascolta e scrivi con calma. Sole, città, perché.",
  en: "Hello! Listen and write at your own pace. Sun, school, thought.",
  fr: "Bonjour ! Écoute et écris à ton rythme. Soleil, école, cœur.",
  de: "Hallo! Höre zu und schreibe in deinem Tempo. Sonne, Schule, schön.",
  es: "¡Hola! Escucha y escribe a tu ritmo. Sol, escuela, corazón.",
  pt: "Olá! Ouve e escreve ao teu ritmo. Sol, escola, coração.",
};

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
  engine?: SpeechEngine;
}) {
  const [preferences, setPreferences] = useState(loadPreferences);
  const [text, setText] = useState("");
  const [view, setView] = useState<"home" | "words" | "text">("home");
  const [wizard, setWizard] = useState(() =>
    createWizardState(languageOf(preferences.lang) === "fr" ? "fr" : "en-GB"),
  );
  const topics = useMemo(
    () => wizardTopics(wizard.language, wizard.themeIds),
    [wizard.language, wizard.themeIds],
  );
  const draft = wizard.drafts[wizardKey(wizard)] ?? createReview(topics);
  const [voices, setVoices] = useState<Voice[]>(() => engine.voices());
  const [session, setSession] = useState<DictationSession | null>(null);
  const [solution, setSolution] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const previewToken = useRef(0);
  const configHeading = useRef<HTMLHeadingElement>(null);
  const materialLanguage =
    preferences.mode === "list"
      ? languageOf(wizard.language)
      : preferences.contentLanguage;
  const requiredLocale =
    preferences.mode === "list" && wizard.language === "en-GB"
      ? "en-GB"
      : undefined;
  useEffect(() => {
    configHeading.current?.focus();
  }, [view]);

  useEffect(() => {
    const refresh = () => setVoices(engine.voices());
    const unsubscribe = engine.subscribeVoices(refresh);
    refresh();
    return () => {
      unsubscribe();
      ++previewToken.current;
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
    const hide = () => {
      if (document.hidden) session?.pause();
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hide);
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
  const languages = [
    ...collectionLanguages,
    preferences.contentLanguage,
    ...new Set(voices.map((item) => baseLanguage(item.lang))),
  ]
    .filter((lang, index, all) => all.indexOf(lang) === index)
    .sort();
  const variants = [
    ...new Set(
      voices
        .filter(
          (item) =>
            baseLanguage(item.lang) === materialLanguage &&
            (!requiredLocale || item.lang === requiredLocale),
        )
        .map((item) => item.lang),
    ),
  ].sort();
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
        createReview(wizardTopics(current.language, current.themeIds));
      return {
        ...current,
        drafts: { ...current.drafts, [key]: update(currentDraft) },
      };
    });
  }
  function enterWords() {
    cancelPreview();
    setPreferences((current) => ({ ...current, mode: "list" }));
    setWizard((current) => ({ ...current, step: 1, combining: false }));
    setView("words");
  }
  function enterText() {
    cancelPreview();
    setPreferences((current) => ({ ...current, mode: "text" }));
    setView("text");
  }
  function goHome() {
    cancelPreview();
    session?.dispose();
    setSession(null);
    setRevealed(false);
    setView("home");
  }
  const segments = useMemo(
    () =>
      preferences.mode === "list"
        ? parseWords(draft.text)
        : segmentText(text, voiceSelection.lang),
    [text, draft.text, preferences.mode, voiceSelection.lang],
  );
  const sessionSize =
    preferences.mode === "list"
      ? effectiveWordCount(segments.length, preferences.wordCount)
      : segments.length;
  const canStart =
    !!voice &&
    sessionSize > 0 &&
    engine.supported &&
    (view === "text" || (view === "words" && wizard.step === 4));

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
  function chooseVariant(lang: string) {
    if (
      baseLanguage(lang) !== materialLanguage ||
      (requiredLocale && lang !== requiredLocale)
    )
      return;
    cancelPreview();
    setError("");
    setPreferences((current) => ({
      ...current,
      lang,
      voiceId: voices.find((item) => item.lang === lang)?.id ?? "",
    }));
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
  function begin(reuse = false) {
    if (!voice || (!reuse && !canStart)) return;
    cancelPreview();
    session?.dispose();
    const ordered = reuse
      ? solution
      : preferences.mode === "list"
        ? selectDictationWords(
            segments,
            preferences.wordCount,
            preferences.random,
          )
        : [...segments];
    const next = new DictationSession(engine, ordered, {
      ...preferences,
      voice,
    });
    setSolution(ordered);
    setRevealed(false);
    setError("");
    setSession(next);
    next.start(); // Explicit user gesture, including on mobile browsers.
  }
  function back() {
    session?.dispose();
    setSession(null);
    setRevealed(false);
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
      {!engine.supported ? (
        <p className="notice" role="alert">
          Questo browser non supporta la sintesi vocale. Prova una versione
          aggiornata di Chrome, Edge o Safari.
        </p>
      ) : voices.length === 0 && !requiredLocale ? (
        <p className="notice" role="status">
          Nessuna voce disponibile. Ricarica le voci o installane una sul
          dispositivo.
        </p>
      ) : null}
      <div className="two-columns">
        <label>
          Lingua
          <select value={materialLanguage} disabled>
            <option value={materialLanguage}>
              {languageName(materialLanguage)}
            </option>
          </select>
        </label>
        <label>
          Variante
          <select
            value={voiceSelection.lang}
            onChange={(event) => chooseVariant(event.target.value)}
            disabled={!!requiredLocale || !variants.length}
          >
            {!variants.includes(voiceSelection.lang) && (
              <option value={voiceSelection.lang}>
                {voiceSelection.lang || "Nessuna variante"} — non disponibile
              </option>
            )}
            {variants.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Voce
        <select
          value={voice?.id ?? ""}
          onChange={(event) => change("voiceId", event.target.value)}
          disabled={!availableVoices.length}
        >
          {!voice && <option value="">Scegli una voce disponibile</option>}
          {availableVoices.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {item.local ? "locale" : "servizio remoto"}
            </option>
          ))}
        </select>
      </label>
      {!voice && engine.supported && (requiredLocale || voices.length > 0) && (
        <p className="notice" role="status">
          {requiredLocale
            ? "Serve una voce britannica (en-GB). Ricarica le voci o installane una sul dispositivo."
            : `Nessuna voce per la lingua ${materialLanguage}. Scegli una variante o installa una voce sul dispositivo.`}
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
        <button
          className="text-button"
          onClick={() => setVoices(engine.voices())}
        >
          Ricarica voci
        </button>
      </div>
      <fieldset className="difficulty">
        <legend>Velocità di lettura</legend>
        <div className="difficulty-buttons">
          {[
            { name: "Facile", rate: 0.75 },
            { name: "Intermedio", rate: 1 },
            { name: "Difficile", rate: 1.2 },
          ].map((item) => (
            <button
              key={item.name}
              className={preferences.rate === item.rate ? "selected" : ""}
              aria-pressed={preferences.rate === item.rate}
              onClick={() => change("rate", item.rate)}
            >
              {item.name}
            </button>
          ))}
        </div>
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
            : "Letture per segmento"}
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
          value={preferences.repeatPause}
          max={30}
          onChange={(value) => change("repeatPause", value)}
        />
        <NumberField
          label="Per scrivere"
          value={preferences.writePause}
          max={120}
          onChange={(value) => change("writePause", value)}
        />
      </div>
      {preferences.mode === "list" && (
        <div className="word-session-options">
          <fieldset className="order-field">
            <legend>Ordine di lettura</legend>
            <label>
              <input
                type="radio"
                name="order"
                checked={!preferences.random}
                onChange={() => change("random", false)}
              />{" "}
              Come nella lista
            </label>
            <label>
              <input
                type="radio"
                name="order"
                checked={preferences.random}
                onChange={() => change("random", true)}
              />{" "}
              Casuale
            </label>
          </fieldset>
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
                      Math.max(1, Math.min(segments.length, Math.floor(count))),
                    );
                }}
              />
            </label>
          </fieldset>
        </div>
      )}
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
        <Icon name="play" /> Avvia il dettato
      </button>
      {!segments.length && (
        <p className="start-hint">Aggiungi il materiale per iniziare.</p>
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
          <span className="brand-icon">
            <Icon name="book" />
          </span>{" "}
          dettati<span className="brand-dot">.</span>
        </a>
      </header>
      <main id="main">
        {session ? (
          <SessionView
            session={session}
            repetitions={preferences.repetitions}
            revealed={revealed}
            solution={solution}
            onReveal={() => setRevealed((value) => !value)}
            onBack={back}
            onRestart={() => begin(true)}
            canRestart={!!voice}
          />
        ) : view === "home" ? (
          <section className="home-screen" aria-labelledby="home-title">
            <h1
              className="sr-only"
              id="home-title"
              tabIndex={-1}
              ref={configHeading}
            >
              Dettato
            </h1>
            <div className="home-choices">
              <button
                className="choice-card home-choice words-choice"
                aria-label="Lista di parole"
                onClick={enterWords}
              >
                <ChoiceArt kind="words" />
                <strong>Lista di parole</strong>
              </button>
              <button
                className="choice-card home-choice text-choice"
                aria-label="Testo"
                onClick={enterText}
              >
                <ChoiceArt kind="text" />
                <strong>Testo</strong>
              </button>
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
            britishAvailable={voices.some((item) => item.lang === "en-GB")}
            onHome={goHome}
          />
        ) : (
          <>
            <section className="intro text-intro">
              <button className="text-button" onClick={goHome}>
                Torna alla home
              </button>
            </section>
            <div className="workspace">
              <section
                className="panel material"
                aria-labelledby="material-title"
              >
                <div className="panel-heading">
                  <h1 id="material-title" ref={configHeading} tabIndex={-1}>
                    Testo
                  </h1>
                  <span className="line-icon">
                    <Icon name="book" />
                  </span>
                </div>
                <label>
                  Lingua del materiale
                  <select
                    value={preferences.contentLanguage}
                    onChange={(event) =>
                      change("contentLanguage", event.target.value)
                    }
                  >
                    {languages.map((lang) => (
                      <option key={lang} value={lang}>
                        {languageName(lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="input-label" htmlFor="material">
                  Il testo da dettare
                </label>
                <textarea
                  id="material"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  spellCheck={false}
                />
                <div className="material-meta">
                  <span aria-live="polite">
                    <strong>{segments.length}</strong> segmenti
                  </span>
                  <button
                    className="text-button"
                    disabled={!text}
                    onClick={() => setText("")}
                  >
                    Svuota
                  </button>
                </div>
              </section>
              {settingsPanel}
            </div>
          </>
        )}
        <footer>
          <details>
            <summary>Informazioni</summary>
            <p>
              Il materiale resta in memoria e non viene salvato. Sul dispositivo
              conserviamo solo le preferenze.
            </p>
            <p>
              Le voci «servizio remoto» possono inviare il testo al fornitore e
              richiedere Internet. Voci, pronuncia, velocità e disponibilità
              offline dipendono dal browser e dal dispositivo. Non è disponibile
              un file audio.
            </p>
            <p>
              Il testo viene diviso in segmenti; verifica le abbreviazioni.
              Durante il dettato resta nascosto finché scegli «Mostra
              soluzione». Una lettura interrotta dalla pausa ricomincia alla
              ripresa. Cambiare scheda mette in pausa la sessione.
            </p>
          </details>
        </footer>
      </main>
    </>
  );
}

function NumberField({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label>
      {label}
      <span className="number-field">
        <input
          type="number"
          min="0"
          max={max}
          step="1"
          value={value}
          onChange={(event) => {
            const n = event.target.valueAsNumber;
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(0, n)));
          }}
        />
        <span>sec</span>
      </span>
    </label>
  );
}

function SessionView({
  session,
  repetitions,
  revealed,
  solution,
  onReveal,
  onBack,
  onRestart,
  canRestart,
}: {
  session: DictationSession;
  repetitions: number;
  revealed: boolean;
  solution: string[];
  onReveal: () => void;
  onBack: () => void;
  onRestart: () => void;
  canRestart: boolean;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const completed = state.phase === "completed";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [completed]);
  const status = {
    idle: "Pronto",
    speaking: "Ascolta",
    waiting: state.waitKind === "repeat" ? "Pausa tra le letture" : "Scrivi",
    paused: "In pausa",
    completed: "Dettato concluso.",
    error: "La voce si è interrotta",
  }[state.phase];
  return (
    <section className="session panel" aria-labelledby="session-title">
      <h1 id="session-title" ref={heading} tabIndex={-1}>
        Dettato
      </h1>
      <p className="session-status" role="status">
        {status}
      </p>
      <div
        className={`session-orb ${state.phase}`}
        role={state.phase === "waiting" ? "timer" : undefined}
        aria-label={state.phase === "waiting" ? "Secondi rimanenti" : undefined}
        aria-hidden={state.phase === "waiting" ? undefined : true}
      >
        {completed ? (
          "✓"
        ) : state.phase === "waiting" ? (
          <>
            {state.remaining}
            <span className="timer-unit">sec</span>
          </>
        ) : state.phase === "paused" ? (
          "Ⅱ"
        ) : (
          <Icon name="sound" />
        )}
      </div>
      {!completed && (
        <>
          <p className="progress-label">
            Segmento <strong>{state.index + 1}</strong> di{" "}
            <strong>{state.total}</strong>
            <span>
              Lettura {state.reading} di {repetitions}
            </span>
          </p>
          <progress
            max={state.total}
            value={state.index}
            aria-label="Segmenti completati"
          />
          {state.error && (
            <p className="notice" role="alert">
              {state.error}
            </p>
          )}
          <div className="session-controls">
            <button
              className="secondary"
              onClick={() => session.navigate(-1)}
              disabled={state.index === 0}
            >
              Precedente
            </button>
            {state.phase === "error" ? (
              <button className="primary" onClick={() => session.repeat()}>
                Riprova
              </button>
            ) : (
              <button
                className="primary"
                onClick={() =>
                  state.phase === "paused" ? session.resume() : session.pause()
                }
              >
                {state.phase === "paused" ? "Riprendi" : "Pausa"}
              </button>
            )}
            <button
              className="secondary"
              onClick={() => session.navigate(1)}
              disabled={state.index === state.total - 1}
            >
              Successivo
            </button>
          </div>
          <div className="session-secondary">
            <button className="text-button" onClick={() => session.repeat()}>
              Ripeti segmento
            </button>
            <button className="text-button" onClick={() => session.finish()}>
              Termina dettato
            </button>
          </div>
        </>
      )}
      {completed && (
        <>
          <div className="session-controls">
            <button className="secondary" onClick={onBack}>
              Torna alla configurazione
            </button>
            <button
              className="primary"
              onClick={onRestart}
              disabled={!canRestart}
            >
              Ripeti la sessione
            </button>
          </div>
          {!canRestart && (
            <p className="notice">
              La voce non è più disponibile. Torna alla configurazione per
              sceglierne una.
            </p>
          )}
        </>
      )}
      <div className="solution-area">
        <button
          className="text-button"
          onClick={onReveal}
          aria-expanded={revealed}
          aria-controls="solution"
        >
          {revealed ? "Nascondi soluzione" : "Mostra soluzione"}
        </button>
        {revealed && (
          <div id="solution" className="solution">
            <h2>La soluzione</h2>
            <ol>
              {solution.map((segment, index) => (
                <li key={index}>{segment}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
      {!completed && (
        <button className="text-button return-config" onClick={onBack}>
          Torna alla configurazione
        </button>
      )}
    </section>
  );
}
