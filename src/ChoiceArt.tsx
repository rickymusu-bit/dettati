export type ArtKind =
  | "words"
  | "text"
  | "weather"
  | "colors"
  | "home"
  | "calendar"
  | "custom"
  | "combine"
  | "en-GB"
  | "fr"
  | "es-ES"
  | "de-DE";

export default function ChoiceArt({ kind }: { kind: ArtKind }) {
  return (
    <svg
      className={`choice-art art-${kind}`}
      viewBox="0 0 120 100"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        cx="60"
        cy="89"
        rx="35"
        ry="5"
        fill="currentColor"
        opacity=".12"
      />
      {kind === "en-GB" ? (
        <>
          <rect x="15" y="19" width="90" height="59" rx="9" fill="#2855a2" />
          <path d="m20 24 80 49m0-49L20 73" stroke="white" strokeWidth="12" />
          <path d="m20 24 80 49m0-49L20 73" stroke="#e45760" strokeWidth="4" />
          <path d="M60 19v59M15 49h90" stroke="white" strokeWidth="20" />
          <path d="M60 19v59M15 49h90" stroke="#e45760" strokeWidth="10" />
        </>
      ) : kind === "fr" ? (
        <>
          <rect
            x="15"
            y="19"
            width="90"
            height="59"
            rx="9"
            fill="white"
            stroke="#dce4ec"
            strokeWidth="2"
          />
          <path
            d="M24 19h21v59H24a9 9 0 0 1-9-9V28a9 9 0 0 1 9-9"
            fill="#4269c5"
          />
          <path
            d="M75 19h21a9 9 0 0 1 9 9v41a9 9 0 0 1-9 9H75"
            fill="#ed6871"
          />
        </>
      ) : kind === "es-ES" ? (
        <>
          <rect x="15" y="19" width="90" height="59" rx="9" fill="#bc343a" />
          <path d="M15 34h90v29H15Z" fill="#f8cd49" />
        </>
      ) : kind === "de-DE" ? (
        <>
          <rect x="15" y="19" width="90" height="59" rx="9" fill="#343434" />
          <path d="M15 39h90v20H15Z" fill="#d44b4b" />
          <path
            d="M15 59h90v10a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9Z"
            fill="#f8cd49"
          />
        </>
      ) : kind === "weather" ? (
        <>
          <circle cx="72" cy="34" r="19" fill="#ffcf44" />
          <path
            d="M72 7v-3m27 30h5M49 12l-4-4m52 4 4-4"
            stroke="#e4a82a"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M29 73a17 17 0 0 1-2-34 23 23 0 0 1 43 3 16 16 0 1 1 8 31Z"
            fill="#b4ddff"
            stroke="#4c9bd4"
            strokeWidth="3"
          />
        </>
      ) : kind === "colors" ? (
        <>
          <path
            d="M61 16C32 16 17 33 17 53c0 23 20 30 35 30 17 0 4-15 17-15h11c28 0 27-52-19-52Z"
            fill="#ffe1b3"
            stroke="#d69a52"
            strokeWidth="3"
          />
          <circle cx="35" cy="47" r="7" fill="#fa6f7c" />
          <circle cx="49" cy="32" r="7" fill="#79c848" />
          <circle cx="71" cy="33" r="7" fill="#6f95f0" />
          <circle cx="86" cy="48" r="7" fill="#aa7be5" />
          <circle cx="38" cy="67" r="5" fill="#fff9ed" />
        </>
      ) : kind === "home" ? (
        <>
          <path
            d="M24 43 60 14l36 29v37H24V43Z"
            fill="#bce8dc"
            stroke="#43a78b"
            strokeWidth="3"
          />
          <path
            d="m16 47 44-35 44 35"
            stroke="#43a78b"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="51" y="53" width="20" height="27" rx="3" fill="#fcbd61" />
          <rect x="34" y="48" width="11" height="12" rx="2" fill="white" />
          <rect x="77" y="48" width="11" height="12" rx="2" fill="white" />
        </>
      ) : kind === "calendar" ? (
        <>
          <rect
            x="24"
            y="20"
            width="72"
            height="62"
            rx="10"
            fill="#fff"
            stroke="#a6b5df"
            strokeWidth="3"
          />
          <path
            d="M24 31a11 11 0 0 1 11-11h50a11 11 0 0 1 11 11v8H24v-8Z"
            fill="#a591ee"
          />
          <path
            d="M43 14v15m34-15v15"
            stroke="#7d64d2"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M41 52h9m17 0h9M41 66h9m17 0h9"
            stroke="#aaa0d5"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </>
      ) : kind === "combine" ? (
        <>
          <rect
            x="19"
            y="27"
            width="47"
            height="47"
            rx="9"
            fill="#9edcc9"
            transform="rotate(-9 19 27)"
          />
          <rect
            x="61"
            y="33"
            width="43"
            height="47"
            rx="9"
            fill="#c1b0f2"
            transform="rotate(9 61 33)"
          />
          <circle
            cx="61"
            cy="49"
            r="17"
            fill="white"
            stroke="#6fae9a"
            strokeWidth="3"
          />
          <path
            d="M61 40v18m-9-9h18"
            stroke="#55a58b"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      ) : kind === "words" ? (
        <>
          <path
            d="M60 27C43 16 24 19 18 23v56c15-5 29-3 42 5 13-8 27-10 42-5V23c-6-4-25-7-42 4Z"
            fill="#b8e6cb"
            stroke="#48a878"
            strokeWidth="3"
          />
          <path
            d="M60 28v56M30 38l18 2m-18 11 18 2m24-13 18-2M72 53l18-2"
            stroke="#48a878"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path d="m95 9 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Z" fill="#f8bd45" />
        </>
      ) : (
        <>
          <rect
            x="25"
            y="14"
            width="60"
            height="69"
            rx="9"
            fill={kind === "custom" ? "#fff0bd" : "#e3d9fa"}
            stroke={kind === "custom" ? "#d8ad43" : "#9a7fcf"}
            strokeWidth="3"
          />
          <path
            d="M37 32h25M37 44h30M37 56h16"
            stroke={kind === "custom" ? "#d8ad43" : "#9a7fcf"}
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="m65 72 6-19 23-24 11 10-24 25-16 8Z"
            fill="#73b6dc"
            stroke="#4b8eb5"
            strokeWidth="3"
          />
          <path d="m65 72 6-19 10 11-16 8Z" fill="#ffe3b1" />
        </>
      )}
    </svg>
  );
}
