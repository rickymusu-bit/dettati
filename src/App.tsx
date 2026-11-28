import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { parseWords, segmentText } from "./lib/segments";
import WordListEditor from "./WordListEditor";
import { languageOf, selectContentVoice } from "./lib/voice-selection";
import {
  collectionWords,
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
  const [wordDrafts, setWordDrafts] = useState<Record<string, string>>({});
  const [voices, setVoices] = useState<Voice[]>(() => engine.voices());
  const [session, setSession] = useState<DictationSession | null>(null);
  const [solution, setSolution] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState("");
  const previewToken = useRef(0);
  const configHeading = useRef<HTMLHeadingElement>(null);
  const themedList =
    preferences.mode === "list" && preferences.collectionId !== "custom";
  const materialLanguage = themedList
    ? preferences.collectionLanguage
    : preferences.contentLanguage;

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
      );
      return current.lang === lang && current.voiceId === voiceId
        ? current
        : { ...current, lang, voiceId };
    });
  }, [voices, materialLanguage]);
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
  );
  const voice = voices.find(
    (item) =>
      item.id === voiceSelection.voiceId &&
      item.lang === voiceSelection.lang &&
      baseLanguage(item.lang) === materialLanguage,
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
        .filter((item) => baseLanguage(item.lang) === materialLanguage)
        .map((item) => item.lang),
    ),
  ].sort();
  const availableVoices = voices.filter(
    (item) =>
      item.lang === voiceSelection.lang &&
      baseLanguage(item.lang) === materialLanguage,
  );
  const collectionKey =
    preferences.collectionId === "custom"
      ? "custom"
      : `${preferences.collectionLanguage}:${preferences.collectionId}:${preferences.vocabularyLevel}`;
  const preset =
    preferences.collectionId === "custom"
      ? ""
      : collectionWords(
          preferences.collectionLanguage,
          preferences.collectionId,
          preferences.vocabularyLevel,
        ).join("\n");
  const listText = wordDrafts[collectionKey] ?? preset;
  function updateList(value: string) {
    setWordDrafts((current) => ({ ...current, [collectionKey]: value }));
  }
  function updateCollection(patch: Partial<Preferences>) {
    cancelPreview();
    setPreferences((current) => ({ ...current, ...patch }));
  }
  const segments = useMemo(
    () =>
      preferences.mode === "list"
        ? parseWords(listText)
        : segmentText(text, voiceSelection.lang),
    [text, listText, preferences.mode, voiceSelection.lang],
  );
  const sessionSize =
    preferences.mode === "list"
      ? effectiveWordCount(segments.length, preferences.wordCount)
      : segments.length;
  const canStart = !!voice && sessionSize > 0 && engine.supported;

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
    if (baseLanguage(lang) !== materialLanguage) return;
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
            back();
          }}
        >
          <span className="brand-icon">
            <Icon name="book" />
          </span>{" "}
          dettati<span className="brand-dot">.</span>
        </a>
        <span className="header-note">
          Uno spazio per imparare, una parola alla volta
        </span>
        <span className="free-label">Libero, senza account</span>
      </header>
      <main id="main">
        {!session ? (
          <>
            <section className="intro">
              <span className="eyebrow">ASCOLTA · SCRIVI · IMPARA</span>
              <h1>Ogni parola, al tuo ritmo.</h1>
              <p>
                Un dettato per la tua classe o un momento per esercitarti.
                <br className="desktop-break" /> Scegli una raccolta o le tue
                parole, trova una voce e mettiti in ascolto.
              </p>
            </section>
            <div className="workspace">
              <section
                className="panel material"
                aria-labelledby="material-title"
              >
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">IL PUNTO DI PARTENZA</span>
                    <h2 id="material-title" ref={configHeading} tabIndex={-1}>
                      Il tuo dettato
                    </h2>
                  </div>
                  <span className="line-icon">
                    <Icon name="book" />
                  </span>
                </div>
                <fieldset className="mode-field">
                  <legend className="sr-only">Modalità del dettato</legend>
                  <div className="mode-switch">
                    {(["list", "text"] as const).map((mode) => (
                      <label
                        key={mode}
                        className={preferences.mode === mode ? "selected" : ""}
                      >
                        <input
                          type="radio"
                          name="mode"
                          value={mode}
                          checked={preferences.mode === mode}
                          onChange={() => change("mode", mode)}
                        />
                        {mode === "list" ? "Lista di parole" : "Testo"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {!themedList && (
                  <>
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
                    <p className="field-hint">
                      Scegli la lingua delle parole o del testo: la voce si
                      aggiorna automaticamente.
                    </p>
                  </>
                )}
                {preferences.mode === "list" ? (
                  <WordListEditor
                    preferences={preferences}
                    value={listText}
                    preset={preset}
                    onChange={updateList}
                    onSettings={updateCollection}
                  />
                ) : (
                  <>
                    <label className="input-label" htmlFor="material">
                      Il testo da dettare
                    </label>
                    <p id="material-hint" className="field-hint">
                      Incolla un testo: lo divideremo in frasi o segmenti brevi.
                    </p>
                    <textarea
                      id="material"
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      aria-describedby="material-hint"
                      placeholder="Ogni giorno è una nuova occasione per imparare. Cominciamo da qui."
                      spellCheck={false}
                    />
                  </>
                )}
                <div className="material-meta">
                  <span aria-live="polite">
                    <strong>{segments.length}</strong>{" "}
                    {preferences.mode === "list"
                      ? "parole riconosciute"
                      : "segmenti riconosciuti"}
                  </span>
                  <button
                    className="text-button"
                    disabled={preferences.mode === "list" ? !listText : !text}
                    onClick={() =>
                      preferences.mode === "list" ? updateList("") : setText("")
                    }
                  >
                    Svuota
                  </button>
                </div>
                {preferences.mode === "list" && (
                  <p className="selection-summary" role="status">
                    Il dettato userà <strong>{sessionSize}</strong>{" "}
                    {sessionSize === 1 ? "parola" : "parole"} su{" "}
                    {segments.length} disponibili.
                  </p>
                )}
                {preferences.mode === "list" && (
                  <fieldset className="order-field">
                    <legend>Ordine di lettura</legend>
                    <label>
                      <input
                        type="radio"
                        name="order"
                        checked={!preferences.random}
                        onChange={() => change("random", false)}
                      />{" "}
                      Come nel testo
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
                )}
                <aside className="quiet-note">
                  <span aria-hidden="true">✦</span>
                  <div>
                    <strong>Prepara carta e penna.</strong>
                    <p>
                      Durante il dettato il testo sarà nascosto. Potrai
                      consultare la soluzione quando vorrai.
                    </p>
                  </div>
                </aside>
              </section>
              <section
                className="panel settings"
                aria-labelledby="settings-title"
              >
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">TROVA IL TUO RITMO</span>
                    <h2 id="settings-title">Voce e lettura</h2>
                  </div>
                  <span className="line-icon">
                    <Icon name="sound" />
                  </span>
                </div>
                {!engine.supported ? (
                  <p className="notice" role="alert">
                    Questo browser non supporta la sintesi vocale. Prova una
                    versione aggiornata di Chrome, Edge o Safari.
                  </p>
                ) : voices.length === 0 ? (
                  <p className="notice" role="status">
                    Nessuna voce disponibile al momento. Le voci vengono
                    caricate dal dispositivo; puoi premere «Ricarica voci» o
                    installare una voce nelle impostazioni del sistema.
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
                      disabled={!variants.length}
                    >
                      {!variants.includes(voiceSelection.lang) && (
                        <option value={voiceSelection.lang}>
                          {voiceSelection.lang || "Nessuna variante"} — non
                          disponibile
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
                <p className="field-hint">
                  La lingua della voce segue sempre quella del materiale. Puoi
                  scegliere una variante e una voce disponibili per questa
                  lingua.
                </p>
                <label>
                  Voce
                  <select
                    value={voice?.id ?? ""}
                    onChange={(event) => change("voiceId", event.target.value)}
                    disabled={!availableVoices.length}
                  >
                    {!voice && (
                      <option value="">Scegli una voce disponibile</option>
                    )}
                    {availableVoices.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ·{" "}
                        {item.local ? "locale" : "servizio remoto"}
                      </option>
                    ))}
                  </select>
                </label>
                {preferences.voiceId && voices.length > 0 && !voice && (
                  <p className="notice" role="status">
                    La voce salvata non è disponibile. Scegli una voce per
                    questa variante oppure cambia lingua.
                  </p>
                )}
                {!voice && engine.supported && (
                  <p className="notice" role="status">
                    Nessuna voce utilizzabile per la lingua del materiale (
                    {materialLanguage}). Scegli una variante o installa una voce
                    per questa lingua sul dispositivo.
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
                        className={
                          preferences.rate === item.rate ? "selected" : ""
                        }
                        aria-pressed={preferences.rate === item.rate}
                        onClick={() => change("rate", item.rate)}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                  <label className="range-label" htmlFor="rate">
                    Regolazione fine{" "}
                    <output htmlFor="rate">
                      {preferences.rate.toFixed(2)}×
                    </output>
                  </label>
                  <input
                    id="rate"
                    type="range"
                    min="0.5"
                    max="1.5"
                    step="0.05"
                    value={preferences.rate}
                    onChange={(event) =>
                      change("rate", Number(event.target.value))
                    }
                  />
                  <div className="range-limits">
                    <span>Più lenta</span>
                    <span>Più veloce</span>
                  </div>
                </fieldset>
                <div className="timing-fields">
                  <label>
                    Letture per segmento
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
                <p className="start-hint">
                  {!segments.length
                    ? "Aggiungi il materiale per iniziare."
                    : !voice
                      ? "Scegli una voce disponibile per iniziare."
                      : `${sessionSize} ${preferences.mode === "list" ? (sessionSize === 1 ? "parola" : "parole") : sessionSize === 1 ? "segmento" : "segmenti"} · ${preferences.repetitions} letture · tutto pronto`}
                </p>
              </section>
            </div>
          </>
        ) : (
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
        )}
        <footer>
          <span>
            <strong>Il testo non viene salvato.</strong> Conserviamo solo le
            preferenze sul dispositivo.
          </span>
          <details>
            <summary>Voci, privacy e compatibilità</summary>
            <p>
              Le voci dipendono dal browser e dal sistema. Privilegiamo le voci
              locali; quelle indicate come «servizio remoto» possono inviare il
              testo al fornitore della voce e richiedere Internet. Anche il
              funzionamento offline dipende dal dispositivo. Non usiamo account,
              analytics, chiavi API o un backend.
            </p>
            <p>
              Pronuncia e velocità effettiva variano: prova l’anteprima, anche
              con parole isolate. Non viene generato un file audio scaricabile.
              Per le lingue senza anteprima dedicata vengono letti i numeri 1, 2
              e 3.
            </p>
            <p>
              Se metti in pausa durante la lettura, alla ripresa il segmento
              ricomincia. Se cambi scheda, la sessione viene messa in pausa. La
              segmentazione automatica può richiedere qualche aggiustamento per
              abbreviazioni particolari.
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
    idle: "Pronto per iniziare",
    speaking: "Ascolta con attenzione",
    waiting:
      state.waitKind === "repeat"
        ? "Tra poco, un’altra lettura"
        : "Il tempo per scrivere",
    paused: "Prenditi una pausa",
    completed: "Dettato concluso.",
    error: "La voce si è interrotta",
  }[state.phase];
  return (
    <section className="session panel" aria-labelledby="session-title">
      <span className="eyebrow">
        {completed
          ? "UN PASSO IN PIÙ, UNA PAROLA ALLA VOLTA"
          : "IL TUO MOMENTO DI CONCENTRAZIONE"}
      </span>
      <h1 id="session-title" ref={heading} tabIndex={-1}>
        {completed ? "Ben fatto, ora confronta." : "Ascolta. Scrivi. Respira."}
      </h1>
      <p className="session-status" role="status">
        {status}
      </p>
      <div className={`session-orb ${state.phase}`} aria-hidden="true">
        {completed ? (
          "✓"
        ) : state.phase === "waiting" ? (
          state.remaining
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
          {state.phase === "waiting" && (
            <p
              className="countdown"
              role="timer"
              aria-label="Secondi alla prossima lettura"
            >
              {state.remaining} {state.remaining === 1 ? "secondo" : "secondi"}{" "}
              rimanenti
            </p>
          )}
          {state.phase === "paused" && (
            <p className="countdown">
              Alla ripresa, una lettura interrotta ricomincia dall’inizio.
            </p>
          )}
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
          <p>
            Prenditi un momento per rileggere quello che hai scritto.
            <br />
            La soluzione è qui, quando sei pronto.
          </p>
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
