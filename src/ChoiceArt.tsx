import { useRef, useId } from "react";
import art from "./content/art.json";
export type ArtKind = string;
const artByKind: Record<string, string> = {
  "en-GB": "hay",
  fr: "city",
  "es-ES": "beach",
  "de-DE": "horses",
  words: "school",
  text: "letter",
  mix: "fruit",
  combine: "fruit",
  calendar: "magpie",
  weather: "magpie",
  colors: "horses",
  home: "bedroom",
  numbers: "astronomer",
  family: "bath",
  body: "bath",
  clothes: "city",
  food: "fruit",
  animals: "horses",
  school: "school",
  professions: "gleaners",
  city: "city",
  transport: "station",
  geography: "hay",
  nature: "flowers",
  sports: "sports",
  leisure: "swing",
  technology: "station",
  health: "bath",
  emotions: "scream",
  actions: "gleaners",
  descriptions: "swing",
  position: "city",
  communication: "letter",
  orthography: "school",
};
export function artFor(kind: string) {
  return art.find((a) => a.id === (artByKind[kind] ?? kind)) ?? art[0];
}
export default function ChoiceArt({ kind }: { kind: ArtKind }) {
  const a = artFor(kind);
  return (
    <img
      className="choice-art"
      src={`${import.meta.env.BASE_URL}${a.file}`}
      width={a.width}
      height={a.height}
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}
export function ArtCredit({ kind }: { kind: ArtKind }) {
  const a = artFor(kind);
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="art-credit"
        aria-label={`Informazioni sull’opera: ${a.title}`}
        onClick={() => dialog.current?.showModal()}
      >
        Opera e crediti
      </button>
      <dialog
        ref={dialog}
        className="art-dialog"
        aria-labelledby={id}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <button
          className="secondary"
          onClick={() => dialog.current?.close()}
          autoFocus
        >
          Chiudi
        </button>
        <h2 id={id}>{a.title}</h2>
        <img
          src={`${import.meta.env.BASE_URL}${a.file}`}
          alt={a.title}
          width={a.width}
          height={a.height}
        />
        <p>
          {a.artist}, {a.year}. {a.collection}.
        </p>
        <p>{a.photographer}</p>
        <p>{a.changes}</p>
        <p>
          <a href={a.original} target="_blank" rel="noreferrer">
            Opera completa
          </a>{" "}
          ·{" "}
          <a href={a.source} target="_blank" rel="noreferrer">
            Fonte Commons
          </a>{" "}
          ·{" "}
          <a href={a.licenseUrl} target="_blank" rel="noreferrer">
            {a.license}
          </a>
        </p>
      </dialog>
    </>
  );
}
export function ArtCredits() {
  return (
    <details className="site-credits">
      <summary>Crediti</summary>
      <p>
        Opere d’arte in pubblico dominio. Testi, trascrizioni e audio: licenze
        indicate nelle schede. Nessun account richiesto.
      </p>
      <ul>
        {art.map((a) => (
          <li key={a.id}>
            {a.artist}, <a href={a.source}>{a.title}</a>, {a.year}.{" "}
            {a.collection}. <a href={a.licenseUrl}>{a.license}</a>
          </li>
        ))}
      </ul>
      <p>
        <a href={`${import.meta.env.BASE_URL}vendor/NOTICE.txt`}>
          Licenze del software audio
        </a>
      </p>
    </details>
  );
}
