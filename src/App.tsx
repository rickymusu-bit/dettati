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
import SpellingReview from "./SpellingReview";
import { createSpellChecker, type SpellChecker } from "./lib/spelling";
import { useSpellingReview } from "./lib/use-spelling-review";
import { replaceSpelling } from "./lib/spelling-core";
import { analyzeGeneration } from "./lib/generation-analysis";
import {
  createReview,
  editReview,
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
import {
  BrowserSpeechEngine,
  type SpeechEngine,
  type Voice,
} from "./lib/speech";
import { DictationSession, type PlaybackSession } from "./lib/session";
import { hasAudioRenderer } from "./lib/audio-speech";
import { RecordedSpeechEngine } from "./lib/recorded-speech";
import { hasStaticAudio } from "./lib/static-audio";
import { predefinedTexts, previewText } from "./lib/predefined-material";
import { AudioSession } from "./lib/audio-session";
import { useNavigationHistory } from "./lib/use-navigation-history";
import { prepareAudio, type PreparedAudio } from "./lib/prepared-audio";
import {
  loadPreferences,
  savePreferences,
  type Preferences,
} from "./lib/preferences";

const defaultEngine =
  import.meta.env.VITE_TTS_URL || hasStaticAudio
    ? new RecordedSpeechEngine(import.meta.env.VITE_TTS_URL)
    : new BrowserSpeechEngine();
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
  spellChecker,
}: {
  engine?: SpeechEngine;
  spellChecker?: SpellChecker;
}) {
  const [checker] = useState(() => spellChecker ?? createSpellChecker());
  useEffect(
    () => () => {
      if (!spellChecker) checker.dispose?.();
    },
    [checker, spellChecker],
  );
  const [, refreshAnalysis] = useState(0);
  const [preferences, setPreferences] = useState(loadPreferences);
  const [texts, setTexts] = useState<Partial<Record<WizardLanguage, string>>>(
    {},
  );
  const [view, setView] = useState<"home" | "mode" | "words" | "text">("home");
  const [wizard, setWizard] = useState(() =>
    createWizardState(
      wizardLanguages.find(
        (item) => item.contentLanguage === languageOf(preferences.lang),
      )?.id ?? "en-GB",
    ),
  );
  const selectedLanguage = wizardLanguage(wizard.language);
  const text = texts[wizard.language] ?? "";
  function setText(value: string) {
    setTexts((current) => ({ ...current, [wizard.language]: value }));
  }
  const topics = useMemo(
    () => wizardTopics(wizard.language, wizard.themeIds),
    [wizard.language, wizard.themeIds],
  );
  const draft =
    wizard.drafts[wizardKey(wizard)] ?? createReview(topics, wizard.kind);
  const [voices, setVoices] = useState<Voice[]>(() => engine.voices());
  const [session, setSession] = useState<PlaybackSession | null>(null);
  const [preparation, setPreparation] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const preparationController = useRef<AbortController | null>(null);
  const preparedClip = useRef<PreparedAudio | null>(null);
  const [solution, setSolution] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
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
      playback: preparation !== null || session !== null,
    },
    (target) => {
      cancelPreparation();
      cancelPreview();
      session?.dispose();
      setSession(null);
      preparedClip.current = null;
      setRevealed(false);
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
            target.kind === "custom"
              ? (saved?.themeIds ?? target.themeIds)
              : target.themeIds,
        };
      });
      setPreferences((current) => ({
        ...current,
        contentLanguage: wizardLanguage(target.language).contentLanguage,
        mode:
          target.view === "text"
            ? "text"
            : target.view === "words"
              ? "list"
              : current.mode,
      }));
      setView(target.view);
      requestAnimationFrame(() => configHeading.current?.focus());
    },
  );
  const materialLanguage = selectedLanguage.contentLanguage;
  const requiredLocale =
    selectedLanguage.requiredLocale ??
    (hasAudioRenderer(engine) ? "fr-FR" : undefined);
  useEffect(() => {
    configHeading.current?.focus();
  }, [view, preparation !== null]);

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
    setView("text");
  }
  function returnTo(destination: "home" | "mode") {
    cancelPreparation();
    cancelPreview();
    session?.dispose();
    setSession(null);
    setRevealed(false);
    setError("");
    preparedClip.current = null;
    setView(destination);
  }
  function goHome() {
    returnTo("home");
  }
  function goModes() {
    returnTo("mode");
  }
  const segments = useMemo(
    () =>
      preferences.mode === "list"
        ? parseWords(draft.text)
        : segmentText(text, voiceSelection.lang),
    [text, draft.text, preferences.mode, voiceSelection.lang],
  );
  const planned = useMemo(
    () =>
      preferences.mode === "list"
        ? selectDictationWords(
            segments,
            preferences.wordCount,
            preferences.random,
          )
        : [...segments],
    [segments, preferences.mode, preferences.wordCount, preferences.random],
  );
  const sessionSize = planned.length;
  const configurationVisible =
    view === "text" || (view === "words" && wizard.step === 3);
  const locale = selectedLanguage.requiredLocale ?? "fr-FR";
  const analysis =
    voice && hasAudioRenderer(engine) && engine.analyze
      ? engine.analyze(planned, voice)
      : analyzeGeneration(planned, locale);
  const spelling = useSpellingReview(
    analysis.pending,
    locale,
    `${wizard.language}:${preferences.mode === "text" ? "text" : wizardKey(wizard)}`,
    checker,
    configurationVisible && !analysis.error && !!voice && engine.supported,
  );
  const canStart =
    !!voice &&
    sessionSize > 0 &&
    engine.supported &&
    configurationVisible &&
    !analysis.error &&
    spelling.ready;
  function correctSpelling(word: string, suggestion: string) {
    cancelPreview();
    setError("");
    if (preferences.mode === "text")
      setText(replaceSpelling(text, locale, word, suggestion));
    else
      updateDraft((current) =>
        editReview(
          current,
          topics,
          replaceSpelling(current.text, locale, word, suggestion),
        ),
      );
  }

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
    setPreparation(null);
  }
  async function begin(reuse = false) {
    if (!voice || (!reuse && !canStart)) return;
    cancelPreparation();
    cancelPreview();
    session?.dispose();
    setSession(null);
    const ordered = reuse ? solution : planned;
    const latest =
      hasAudioRenderer(engine) && engine.analyze
        ? engine.analyze(ordered, voice)
        : analyzeGeneration(ordered, locale);
    if (
      !reuse &&
      (latest.error ||
        JSON.stringify(latest.pending) !== JSON.stringify(analysis.pending))
    ) {
      refreshAnalysis((n) => n + 1);
      return;
    }
    const settings = { ...preferences, voice };
    setSolution(ordered);
    setRevealed(false);
    setError("");
    if (hasAudioRenderer(engine)) {
      if (reuse && preparedClip.current) {
        const next = new AudioSession(preparedClip.current);
        setSession(next);
        next.start();
        return;
      }
      preparedClip.current = null;
      const controller = new AbortController();
      preparationController.current = controller;
      setPreparation({ done: 0, total: ordered.length });
      try {
        const progress = (done: number) => {
          if (preparationController.current === controller)
            setPreparation({ done, total: ordered.length });
        };
        const clip = engine.prepare
          ? await engine.prepare(ordered, settings, controller.signal, progress)
          : await prepareAudio(
              engine.render,
              ordered,
              settings,
              controller.signal,
              progress,
            );
        if (controller.signal.aborted) return;
        preparedClip.current = clip;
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
          setPreparation(null);
        }
      }
    } else {
      const next = new DictationSession(engine, ordered, settings);
      setSession(next);
      next.start();
    }
  }
  function back() {
    session?.dispose();
    preparedClip.current = null;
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
                {item.name} · {item.local ? "locale" : "servizio remoto"}
              </option>
            ))}
          </select>
        </label>
      ) : voice ? (
        <p className="field-hint">
          {voice.name} · {voice.local ? "locale" : "servizio remoto"}
        </p>
      ) : null}
      {!voice && engine.supported && (requiredLocale || voices.length > 0) && (
        <p className="notice" role="status">
          {requiredLocale === "en-GB"
            ? "Serve una voce britannica (en-GB). Ricarica le voci o installane una sul dispositivo."
            : `Nessuna voce per ${requiredLocale ?? materialLanguage}. Ricarica le voci o installane una sul dispositivo.`}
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
        {!hasAudioRenderer(engine) && (
          <button
            className="text-button"
            onClick={() => setVoices(engine.voices())}
          >
            Ricarica voci
          </button>
        )}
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
      <p className="generation-counter" role="status">
        Caratteri da generare: {analysis.characters.toLocaleString("it-IT")}
        /5.000
      </p>
      {analysis.error && (
        <p className="notice" role="alert">
          {analysis.error}
        </p>
      )}
      <SpellingReview review={spelling} onCorrect={correctSpelling} />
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
        <Icon name="play" />{" "}
        {hasAudioRenderer(engine) ? "Prepara il dettato" : "Avvia il dettato"}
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
        {preparation ? (
          <PreparationView
            done={preparation.done}
            total={preparation.total}
            onCancel={cancelPreparation}
          />
        ) : session ? (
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
          <section
            className="word-wizard wizard-card"
            aria-labelledby="home-title"
          >
            <h1 id="home-title" tabIndex={-1} ref={configHeading}>
              Lingua
            </h1>
            <div className="choice-grid languages-grid">
              {wizardLanguages.map((language) => (
                <button
                  key={language.id}
                  className="choice-card"
                  onClick={() => selectLanguage(language.id)}
                >
                  <ChoiceArt kind={language.id} />
                  <strong>{language.name}</strong>
                </button>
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
            onBack={goModes}
          />
        ) : (
          <>
            <section className="intro text-intro">
              <button className="text-button" onClick={goModes}>
                Torna alle modalità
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
                <button
                  className="text-button"
                  onClick={() =>
                    setText(predefinedTexts[selectedLanguage.contentLanguage])
                  }
                >
                  Testo di esempio
                </button>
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
              Il materiale e l’audio restano in memoria. Sul dispositivo
              conserviamo solo le preferenze.
            </p>
            <p>
              {hasAudioRenderer(engine)
                ? "I contenuti predefiniti usano audio già pronti. Solo il materiale nuovo viene inviato a Google Cloud. Il dettato è un unico audio e può continuare a schermo bloccato. La chiusura del browser o il risparmio energetico possono interromperlo."
                : "La lettura usa le voci del dispositivo. La continuità a schermo bloccato dipende dal browser."}
            </p>
            <p>Il testo resta nascosto finché scegli «Mostra soluzione».</p>
            <p>
              Il controllo ortografico avviene sul dispositivo.{" "}
              <a href={`${import.meta.env.BASE_URL}vendor/spelling/NOTICE.txt`}>
                Licenze dei dizionari
              </a>
            </p>
          </details>
        </footer>
      </main>
    </>
  );
}

function PreparationView({
  done,
  total,
  onCancel,
}: {
  done: number;
  total: number;
  onCancel: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="session panel" aria-labelledby="preparation-title">
      <h1 id="preparation-title" ref={heading} tabIndex={-1}>
        Preparazione audio
      </h1>
      <p role="status">
        {done}/{total}
      </p>
      <progress max={total} value={done} aria-label="Audio preparato" />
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
  session: PlaybackSession;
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
    idle: "Audio pronto",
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
      {state.phase === "idle" && (
        <button className="primary" onClick={() => session.start()}>
          Avvia il dettato
        </button>
      )}
      {!completed && state.phase !== "idle" && (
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
