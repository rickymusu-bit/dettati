import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { inkBorder, inkStyle } from "./lib/ink-border";
/** Place inside an existing .ink-surface. The SVG has no box in the content flow. */
export default function InkBorder({
  id,
  selected = false,
}: {
  id: string;
  selected?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null),
    [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const measure = () => {
      const width = host.clientWidth + inkStyle.outset * 2,
        height = host.clientHeight + inkStyle.outset * 2;
      setSize((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const paths = useMemo(
    () => inkBorder(id, size.width, size.height),
    [id, size.width, size.height],
  );
  return (
    <svg
      ref={ref}
      className={`ink-border${selected ? " ink-border--selected" : ""}`}
      data-ink-id={id}
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${Math.max(1, size.width)} ${Math.max(1, size.height)}`}
      preserveAspectRatio="none"
      style={{
        inset: -inkStyle.outset,
        width: `calc(100% + ${inkStyle.outset * 2}px)`,
        height: `calc(100% + ${inkStyle.outset * 2}px)`,
      }}
    >
      <g className="ink-border__primary">
        {paths.primary.map((stroke, edge) => (
          <path
            key={edge}
            d={stroke.path}
            strokeWidth={stroke.width}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
      <g className="ink-border__retrace">
        {paths.retrace.map((stroke, edge) => (
          <path
            key={edge}
            d={stroke.path}
            strokeWidth={stroke.width}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  );
}
