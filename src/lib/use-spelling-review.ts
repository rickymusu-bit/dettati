import { useEffect, useMemo, useRef, useState } from "react";
import type { SpellChecker } from "./spelling";
import { wordsToCheck, type SpellingIssue } from "./spelling-core";
export function useSpellingReview(
  segments: readonly string[],
  locale: string,
  scope: string,
  checker: SpellChecker,
  enabled: boolean,
) {
  const confirmed = useRef(new Map<string, Set<string>>());
  const [revision, revise] = useState(0);
  const serialized = JSON.stringify(segments);
  const candidates = useMemo(
    () => wordsToCheck(JSON.parse(serialized), locale),
    [serialized, locale],
  );
  const words = candidates.filter(
    (word) => !confirmed.current.get(scope)?.has(word),
  );
  const key = JSON.stringify([scope, locale, words]);
  const [result, setResult] = useState<{
    key: string;
    issues: SpellingIssue[];
    error: string;
  } | null>(null);
  useEffect(() => {
    if (!enabled || !words.length || result?.key === key) return;
    const controller = new AbortController();
    const done = (issues: SpellingIssue[], error = "") => {
      if (!controller.signal.aborted) setResult({ key, issues, error });
    };
    try {
      const output = checker.check(locale, words, controller.signal);
      if (Array.isArray(output)) done(output);
      else
        void output.then(
          (issues) => done(issues),
          () => done([], "Controllo ortografico non disponibile. Riprova."),
        );
    } catch {
      done([], "Controllo ortografico non disponibile. Riprova.");
    }
    return () => controller.abort();
    // `key` contains the complete word list, locale and draft scope.
  }, [key, checker, enabled, revision]);
  const pending = enabled && words.length > 0 && result?.key !== key;
  const error = enabled && result?.key === key ? result.error : "";
  const issues =
    enabled && result?.key === key
      ? result.issues.filter((issue) => words.includes(issue.word))
      : [];
  return {
    pending,
    error,
    issues,
    ready: enabled && !pending && !error && !issues.length,
    confirm(word: string) {
      const set = confirmed.current.get(scope) ?? new Set();
      set.add(word);
      confirmed.current.set(scope, set);
      if (result?.key === key)
        setResult({
          ...result,
          key: JSON.stringify([
            scope,
            locale,
            words.filter((item) => item !== word),
          ]),
          issues: result.issues.filter((issue) => issue.word !== word),
        });
      revise((n) => n + 1);
    },
    retry() {
      setResult(null);
      revise((n) => n + 1);
    },
  };
}
