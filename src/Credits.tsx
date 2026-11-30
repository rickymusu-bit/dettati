import InkBorder from "./InkBorder";
import { useEffect, useRef } from "react";
import art from "./content/art.json";
import { library } from "./lib/library";
export default function Credits({ onBack }: { onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel credits-page ink-surface">
      <InkBorder id="page:credits" />
      <button className="secondary" onClick={onBack}>
        Indietro
      </button>
      <h1 ref={heading} tabIndex={-1}>
        Crediti
      </h1>
      <h2>Immagini</h2>
      {art.map((a) => (
        <article key={a.id}>
          <h3>{a.title}</h3>
          <img
            src={`${import.meta.env.BASE_URL}${a.file}`}
            alt={a.title}
            width={a.width}
            height={a.height}
            loading="lazy"
          />
          <p>
            {a.artist}, {a.year}. {a.collection}.
          </p>
          <p>{a.photographer}</p>
          {"workRights" in a && <p>{String(a.workRights)}</p>}
          <p>
            {a.changes} Le miniature possono mostrare un ritaglio dell’immagine.
          </p>
          <p>
            <a href={a.original}>Immagine completa</a> ·{" "}
            <a href={a.source}>Fonte</a> ·{" "}
            <a href={a.licenseUrl}>{a.license}</a>
          </p>
        </article>
      ))}
      <h2>Testi</h2>
      {library.map((t) => (
        <article key={t.id}>
          <h3>
            {t.author} — {t.work}
          </h3>
          <p>
            {t.title}. {t.edition}; {t.location}.
          </p>
          <p>{t.rights}</p>
          <p>{t.attribution}</p>
          <p>{t.normalization}</p>
          <p>
            <a href={t.source}>Fonte del testo</a> ·{" "}
            <a href={t.history}>Cronologia e contributori</a> ·{" "}
            <a href={t.licenseUrl}>{t.license}</a>
          </p>
        </article>
      ))}
      <h2>Software</h2>
      <p>
        Grana della carta generata per Dettati. —{" "}
        <a href={`${import.meta.env.BASE_URL}licenses/paper-grain-CC0.txt`}>
          CC0
        </a>
        .
      </p>
      <p>
        React e React DOM — Meta Platforms, Inc. e collaboratori, licenza MIT.
      </p>
      <p>
        <a href={`${import.meta.env.BASE_URL}licenses/react-MIT.txt`}>
          Licenza React
        </a>
      </p>
      <p>
        Vite — Evan You e collaboratori, licenza MIT e licenze delle dipendenze
        distribuite.
      </p>
      <p>
        <a href={`${import.meta.env.BASE_URL}licenses/vite-LICENSE.txt`}>
          Licenze Vite
        </a>
      </p>
    </section>
  );
}
