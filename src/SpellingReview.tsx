import type { SpellingIssue } from "./lib/spelling-core";
export default function SpellingReview({
  review,
  onCorrect,
}: {
  review: {
    pending: boolean;
    error: string;
    issues: SpellingIssue[];
    confirm(word: string): void;
    retry(): void;
  };
  onCorrect(word: string, suggestion: string): void;
}) {
  if (review.pending) return <p role="status">Controllo ortografico…</p>;
  if (review.error)
    return (
      <div className="notice">
        <p role="alert">{review.error}</p>
        <button className="secondary" onClick={review.retry}>
          Riprova il controllo
        </button>
      </div>
    );
  if (!review.issues.length) return null;
  return (
    <fieldset className="spelling-review">
      <legend>Controllo ortografico</legend>
      {review.issues.map((issue) => (
        <div className="spelling-issue" key={issue.word}>
          <strong>{issue.word}</strong>
          <div>
            {issue.suggestions.map((suggestion) => (
              <button
                className="secondary small"
                key={suggestion}
                aria-label={`Correggi ${issue.word} in ${suggestion}`}
                onClick={() => onCorrect(issue.word, suggestion)}
              >
                {suggestion}
              </button>
            ))}
            <button
              className="text-button"
              aria-label={`Mantieni questa parola: ${issue.word}`}
              onClick={() => review.confirm(issue.word)}
            >
              Mantieni questa parola
            </button>
          </div>
        </div>
      ))}
    </fieldset>
  );
}
