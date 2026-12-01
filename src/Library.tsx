import InkBorder from "./InkBorder";
import { useEffect, useRef } from "react";
import SchoolCefr from "./SchoolCefr";
import ChoiceArt from "./ChoiceArt";
import {
  library,
  filterLibrary,
  facetNames,
  facetValues,
  linguisticLevels,
  type LibraryText,
  type LibraryFilters,
  type Facet,
} from "./lib/library";
export default function Library({
  language,
  query,
  filters,
  onQuery,
  onFilters,
  onSelect,
  onBack,
}: {
  language: string;
  query: string;
  filters: LibraryFilters;
  onQuery: (q: string) => void;
  onFilters: (f: LibraryFilters) => void;
  onSelect: (t: LibraryText) => void;
  onBack: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const texts = filterLibrary(language, query, filters);
  return (
    <section className="library">
      <button className="text-button" onClick={onBack}>
        Torna alle modalità
      </button>
      <h1 ref={heading} tabIndex={-1}>
        Biblioteca
      </h1>
      <SchoolCefr />
      <label className="library-search">
        <span>Titolo o autore</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
      </label>
      <details className="library-filters">
        <summary>Filtri</summary>
        <div className="facets">
          {(Object.keys(facetNames) as Facet[]).map((facet) => (
            <fieldset key={facet}>
              <legend>{facetNames[facet]}</legend>
              {[
                ...new Set(
                  library
                    .filter((t) => t.language === language)
                    .flatMap((t) => facetValues(t, facet)),
                ),
              ].map((value) => (
                <label key={value}>
                  <input
                    type="checkbox"
                    checked={filters[facet]?.includes(value) ?? false}
                    onChange={(e) =>
                      onFilters({
                        ...filters,
                        [facet]: e.target.checked
                          ? [...(filters[facet] ?? []), value]
                          : (filters[facet] ?? []).filter((v) => v !== value),
                      })
                    }
                  />
                  <span>{value}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </details>
      {(query || Object.values(filters).some((v) => v?.length)) && (
        <button
          className="text-button"
          onClick={() => {
            onQuery("");
            onFilters({});
          }}
        >
          Azzera ricerca e filtri
        </button>
      )}
      <p role="status">
        {texts.length} {texts.length === 1 ? "testo" : "testi"}
      </p>
      <div className="library-grid">
        {texts.map((t) => (
          <article className="art-card library-card" key={t.id}>
            <button
              className="choice-card ink-surface"
              onClick={() => onSelect(t)}
            >
              <InkBorder id={`library:${t.id}`} />
              <ChoiceArt kind={`text:${t.id}`} />
              <div className="card-copy">
                <h2 lang={t.language}>{t.title}</h2>
                <p>{t.author}</p>
                {t.work !== t.title && <p lang={t.language}>{t.work}</p>}
                <p className="card-meta">
                  {t.genre} · {t.cefr} · {t.wordCount} parole
                </p>
              </div>
            </button>
          </article>
        ))}
      </div>
      {!texts.length && <p>Nessun testo corrisponde alla ricerca.</p>}
    </section>
  );
}
export function TextDetails({ text: t }: { text: LibraryText }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [t.id]);
  return (
    <section className="panel text-details ink-surface">
      <InkBorder id={`text-detail:${t.id}`} />
      <div className="text-cover">
        <ChoiceArt kind={`text:${t.id}`} />
      </div>
      <h1 ref={heading} tabIndex={-1} lang={t.language}>
        {t.title}
      </h1>
      <p>{t.author}</p>
      <p>{t.description}</p>
      <p>
        {t.audience.join(" · ")} · {linguisticLevels[t.difficulty - 1]} ·{" "}
        {t.wordCount} parole
      </p>
      <details>
        <summary>Scheda</summary>
        <dl>
          <dt>Opera</dt>
          <dd lang={t.language}>{t.work}</dd>
          <dt>Edizione</dt>
          <dd>
            {t.edition}; {t.location}
          </dd>
          <dt>Livello indicativo</dt>
          <dd>{t.cefr}, stima editoriale</dd>
          <dt>Genere e argomenti</dt>
          <dd>
            {t.genre}; {t.tags.join(", ")}
          </dd>
          <dt>Epoca e provenienza</dt>
          <dd>
            {t.epoch}; {t.origin}
          </dd>
          <dt>Obiettivi</dt>
          <dd>{t.goals.join(", ")}</dd>
          <dt>Forma</dt>
          <dd>{t.form}</dd>
          <dt>Trascrizione</dt>
          <dd>{t.normalization}</dd>
        </dl>
      </details>
    </section>
  );
}
