import type { LibraryFilters } from "./library";
import type { WizardState } from "./word-wizard";

export interface NavigationView
  extends Pick<WizardState, "language" | "step" | "kind" | "themeIds"> {
  view: "home" | "mode" | "words" | "text" | "library" | "credits";
  textId?: string;
  libraryQuery?: string;
  libraryFilters?: LibraryFilters;
  playback: boolean;
}
const stateKey = "dettatiNavigation";
function key(route: NavigationView) {
  if (route.view === "home") return "home";
  const page =
    route.view === "words"
      ? `${route.step}`
      : route.view === "text"
        ? route.textId
        : "";
  return `${route.view}:${route.language}:${page}:${route.playback}`;
}
function copy(route: NavigationView): NavigationView {
  return { ...route, themeIds: [...route.themeIds] };
}

/** Browser history contains opaque IDs, never words, text or audio. */
export class NavigationHistory {
  private scope = `${Date.now()}-${Math.random()}`;
  private entries: { id: number; route: NavigationView }[];
  private position = 0;
  private sequence = 0;
  private pending?: number;
  private queued: NavigationView[] = [];
  constructor(
    private initial: NavigationView,
    private restore: (route: NavigationView) => void,
  ) {
    this.initial =
      initial.view === "credits" ? { ...initial, view: "home" } : initial;
    this.entries = [{ id: 0, route: copy(this.initial) }];
    this.write("replaceState", 0);
    if (initial.view === "credits") this.record(initial);
  }
  start() {
    window.addEventListener("popstate", this.onPop);
  }
  stop() {
    window.removeEventListener("popstate", this.onPop);
  }
  private write(method: "pushState" | "replaceState", id: number) {
    const existing = window.history.state;
    const url = new URL(window.location.href);
    url.hash =
      this.entries.find((entry) => entry.id === id)?.route.view === "credits"
        ? "crediti"
        : "";
    window.history[method](
      {
        ...(typeof existing === "object" ? existing : {}),
        [stateKey]: { scope: this.scope, id },
      },
      "",
      url,
    );
  }
  record(route: NavigationView) {
    const current = this.entries[this.position];
    if (this.pending !== undefined) {
      const previous = this.queued.at(-1) ?? current.route;
      if (key(previous) === key(route)) {
        if (this.queued.length)
          this.queued[this.queued.length - 1] = copy(route);
        else current.route = copy(route);
      } else this.queued.push(copy(route));
      return;
    }
    if (key(current.route) === key(route)) {
      current.route = copy(route);
      return;
    }
    // In-app Back buttons consume their existing entries instead of adding duplicates.
    const target = route.playback
      ? -1
      : this.entries
          .slice(0, this.position)
          .map((entry) => key(entry.route))
          .lastIndexOf(key(route));
    if (target >= 0) {
      this.entries[target].route = copy(route);
      const delta = target - this.position;
      this.position = target;
      this.pending = this.entries[target].id;
      window.history.go(delta);
    } else {
      this.entries.splice(this.position + 1);
      const id = ++this.sequence;
      this.entries.push({ id, route: copy(route) });
      this.position++;
      this.write("pushState", id);
    }
  }
  private onPop = (event: PopStateEvent) => {
    const entry = event.state?.[stateKey];
    const index =
      entry?.scope === this.scope
        ? this.entries.findIndex((item) => item.id === entry.id)
        : -1;
    if (index < 0) {
      this.pending = undefined;
      this.queued = [];
      this.entries = [{ id: ++this.sequence, route: copy(this.initial) }];
      this.position = 0;
      this.write("replaceState", this.sequence);
      this.restore(copy(this.initial));
      return;
    }
    this.position = index;
    if (this.pending === entry.id) {
      this.pending = undefined;
      const queued = this.queued;
      this.queued = [];
      for (const route of queued) this.record(route);
      return;
    }
    this.pending = undefined;
    this.queued = [];
    // Forward navigation must never resume a stopped session or restart synthesis.
    const route = { ...this.entries[index].route, playback: false };
    this.entries[index].route = copy(route);
    this.restore(copy(route));
  };
}
