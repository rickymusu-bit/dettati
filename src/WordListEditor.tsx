import { useRef, useState } from "react";
import {
  collectionLanguages,
  themes,
  collectionLevels,
  type CollectionId,
  type CollectionLanguage,
  type VocabularyLevel,
} from "./lib/collections";
import { parseWords } from "./lib/segments";
import type { Preferences } from "./lib/preferences";

const names: Record<CollectionLanguage, string> = {
  it: "Italiano",
  en: "Inglese",
  fr: "Francese",
  de: "Tedesco",
  es: "Spagnolo",
  pt: "Portoghese",
};

export default function WordListEditor({
  preferences,
  value,
  preset,
  onChange,
  onSettings,
}: {
  preferences: Preferences;
  value: string;
  preset: string;
  onChange: (value: string) => void;
  onSettings: (patch: Partial<Preferences>) => void;
}) {
  const [addition, setAddition] = useState("");
  const listRef = useRef<HTMLUListElement>(null);
  const words = parseWords(value);
  const custom = preferences.collectionId === "custom";
  const changed = !custom && value !== preset;
  const levels = collectionLevels(preferences.collectionId);

  return (
    <div className="word-editor">
      <div className="collection-fields">
        <label>
          Raccolta di parole
          <select
            value={preferences.collectionId}
            onChange={(event) => {
              setAddition("");
              onSettings({ collectionId: event.target.value as CollectionId });
            }}
          >
            {themes.map((theme) => (
              <option key={theme.id} value={theme.id}>
                {theme.name}
              </option>
            ))}
            <option value="custom">Lista personalizzata</option>
          </select>
        </label>
        {!custom && (
          <>
            <label>
              Lingua della raccolta
              <select
                value={preferences.collectionLanguage}
                onChange={(event) => {
                  setAddition("");
                  onSettings({
                    collectionLanguage: event.target
                      .value as CollectionLanguage,
                  });
                }}
              >
                {collectionLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {names[lang]}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="vocabulary-level">
              <legend>Difficoltà delle parole</legend>
              <div className="difficulty-buttons">
                {levels.map((level) => (
                  <label
                    key={level.id}
                    className={
                      preferences.vocabularyLevel === level.id ? "selected" : ""
                    }
                  >
                    <input
                      type="radio"
                      name="vocabulary-level"
                      checked={preferences.vocabularyLevel === level.id}
                      onChange={() => {
                        setAddition("");
                        onSettings({
                          vocabularyLevel: level.id as VocabularyLevel,
                        });
                      }}
                    />
                    {level.name}
                    <span>{level.count} parole</span>
                  </label>
                ))}
              </div>
              <p className="field-hint">
                {
                  levels.find(
                    (level) => level.id === preferences.vocabularyLevel,
                  )?.description
                }{" "}
                La velocità della voce si regola separatamente.
              </p>
            </fieldset>
          </>
        )}
      </div>
      {custom && (
        <p className="field-hint">
          Crea una lista con le tue parole. Puoi incollarle qui sotto,
          aggiungerle o rimuoverle singolarmente.
        </p>
      )}
      <label className="input-label" htmlFor="material">
        Le parole da dettare
      </label>
      <p id="material-hint" className="field-hint">
        Una parola per riga, oppure separale con una virgola. Puoi modificare
        l’intera lista.
      </p>
      <textarea
        id="material"
        className="word-textarea"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby="material-hint"
        placeholder={"sole\nluna\ncittà\nperché"}
        spellCheck={false}
      />
      <div className="word-list-heading">
        <h3>
          Tutte le parole <span>({words.length})</span>
        </h3>
        {!custom && (
          <button
            className="text-button"
            disabled={!changed}
            onClick={() => onChange(preset)}
          >
            Ripristina raccolta
          </button>
        )}
      </div>
      {changed && (
        <p className="edited-note">Lista modificata in questa pagina.</p>
      )}
      {words.length ? (
        <ul
          className="word-chips"
          ref={listRef}
          tabIndex={-1}
          aria-label="Parole della lista"
        >
          {words.map((word, index) => (
            <li key={index}>
              <span>{word}</span>
              <button
                aria-label={`Rimuovi parola ${index + 1}: ${word}`}
                onClick={() => {
                  onChange(
                    words
                      .filter((_, position) => position !== index)
                      .join("\n"),
                  );
                  requestAnimationFrame(() => listRef.current?.focus());
                }}
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="field-hint">
          La lista è vuota. Aggiungi almeno una parola.
        </p>
      )}
      <form
        className="add-words"
        onSubmit={(event) => {
          event.preventDefault();
          const extra = parseWords(addition);
          if (!extra.length) return;
          onChange([...words, ...extra].join("\n"));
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
      <fieldset className="word-count">
        <legend>Quante parole dettare</legend>
        <label className="all-words">
          <input
            type="checkbox"
            checked={preferences.wordCount === 0}
            onChange={(event) =>
              onSettings({
                wordCount: event.target.checked
                  ? 0
                  : Math.min(10, words.length) || 1,
              })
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
            max={Math.max(1, words.length)}
            step="1"
            disabled={preferences.wordCount === 0 || !words.length}
            value={
              preferences.wordCount === 0
                ? words.length
                : Math.min(preferences.wordCount, words.length) || 1
            }
            onChange={(event) => {
              const count = event.target.valueAsNumber;
              if (Number.isFinite(count))
                onSettings({
                  wordCount: Math.max(
                    1,
                    Math.min(words.length, Math.floor(count)),
                  ),
                });
            }}
          />
        </label>
        <p className="field-hint">
          In ordine originale dettiamo le prime parole; con ordine casuale
          estraiamo dalla lista senza ripetere la stessa posizione.
        </p>
      </fieldset>
    </div>
  );
}
