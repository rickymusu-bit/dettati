import { useLayoutEffect, useRef, type ReactNode } from "react";

const surfaces = ".ink-surface:not(.notebook-paper):not(dialog),.update-notice";
const writing = "h1,h2,h3,p,summary,legend,dt,dd,.text-button,.wizard-step-name,.wizard-topline>span,.site-credits>a,.library-search>span,.facets label>span";

/** Align the actual font baseline, rather than assuming identical font metrics on every device. */
export default function NotebookSheet({ children }: { children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = sheet.current;
    if (!page) return;
    let disposed = false, frame = 0;
    const observed = new Set<Element>();
    const schedule = () => {
      if (!disposed && !frame) frame = requestAnimationFrame(align);
    };
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    const mutations = new MutationObserver(schedule);
    const observeMutations = () => mutations.observe(page, {
      subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["open"],
    });
    const visible = (element: HTMLElement) => element.getBoundingClientRect().width > 0 &&
      element.getBoundingClientRect().height > 0 && !element.closest(".sr-only,dialog,[hidden]");
    function align() {
      frame = 0;
      if (disposed || !page) return;
      // Temporary baseline markers must not schedule another layout themselves.
      mutations.disconnect();
      const measure = document.createElement("span");
      measure.setAttribute("aria-hidden", "true");
      measure.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;width:var(--notebook-spacing);height:var(--notebook-first-rule)";
      page.append(measure);
      const step = measure.getBoundingClientRect().width;
      const origin = measure.getBoundingClientRect().height + page.getBoundingClientRect().top + scrollY;
      measure.remove();
      try {
        if (!step) return; // Layout is unavailable in nonvisual renderers.
        const nextLine = (position: number) => {
          const remainder = ((origin - position) % step + step) % step;
          return remainder < 0.5 || step - remainder < 0.5 ? 0 : remainder;
        };
        const blocks = [...page.querySelectorAll<HTMLElement>(surfaces)].filter(element =>
          visible(element) && !element.matches(".word-wizard .settings"),
        );
        const text = [...page.querySelectorAll<HTMLElement>(writing)].filter(element =>
          visible(element) && !element.closest(surfaces) && element.textContent?.trim() &&
          !element.parentElement?.closest(".notebook-writing"),
        );
        for (const element of blocks) {
          element.classList.add("notebook-block");
          element.style.setProperty("--notebook-block-shift", "0px");
          element.style.setProperty("--notebook-block-size", "0px");
        }
        for (const element of text) {
          element.classList.add("notebook-writing");
          element.style.setProperty("--notebook-writing-shift", "0px");
        }
        const sizeBlocks = () => {
          // A child is rounded first, so its parent's natural content remains measurable.
          for (const element of [...blocks].reverse()) {
            const box = element.getBoundingClientRect(), style = getComputedStyle(element);
            let bottom = 0;
            for (const child of element.children) {
              const childStyle = getComputedStyle(child);
              if (childStyle.position === "absolute" || childStyle.position === "fixed" || !child.getClientRects().length) continue;
              bottom = Math.max(bottom, child.getBoundingClientRect().bottom - box.top + parseFloat(childStyle.marginBottom || "0"));
            }
            const natural = bottom + parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth);
            const height = Math.ceil((natural - 0.5) / step) * step;
            element.style.setProperty("--notebook-block-size", `${Math.max(step, height)}px`);
          }
        };
        sizeBlocks();
        // Parents move before children, so nested cards share the same page coordinates.
        for (const element of blocks)
          element.style.setProperty("--notebook-block-shift", `${nextLine(element.getBoundingClientRect().top + scrollY)}px`);
        sizeBlocks();
        for (const element of text) {
          const marker = document.createElement("span");
          marker.setAttribute("aria-hidden", "true");
          marker.style.cssText = "display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline";
          element.append(marker);
          const baseline = marker.getBoundingClientRect().top + scrollY;
          marker.remove();
          element.style.setProperty("--notebook-writing-shift", `${nextLine(baseline)}px`);
        }
        const targets = new Set<Element>([page, ...blocks, ...text]);
        for (const element of observed) if (!targets.has(element)) { resize?.unobserve(element); observed.delete(element); }
        for (const element of targets) if (!observed.has(element)) { resize?.observe(element); observed.add(element); }
      } finally { observeMutations(); }
    }
    const fontSettings = new MutationObserver(schedule);
    fontSettings.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    window.addEventListener("resize", schedule);
    document.fonts?.addEventListener("loadingdone", schedule);
    void document.fonts?.ready.then(schedule);
    align();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize?.disconnect();
      mutations.disconnect();
      fontSettings.disconnect();
      window.removeEventListener("resize", schedule);
      document.fonts?.removeEventListener("loadingdone", schedule);
    };
  }, []);
  return <div className="notebook-page" ref={sheet}>{children}</div>;
}
