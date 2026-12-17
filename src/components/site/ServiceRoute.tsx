"use client";

import { motion, useMotionValue, useMotionValueEvent, useScroll } from "framer-motion";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

type Service = { name: string; description: string };

/*
 * The services as waypoints on a flight route (navigation display).
 *
 *   ✧──── name          ≥1024: each row starts further right (evenly, the last
 *   │      description         at column 6), so the column of rows descends.
 *   │                          <1024: no indent; the route is a vertical line
 *    ╲                         24px in from the content edge.
 *      ✧──── name
 *
 * The route is measured from the real marker positions (ResizeObserver), never
 * assumed, so it passes exactly through every marker at any width.
 *
 * Geometry per leg, marker i to marker i+1:
 *   - If the next marker is close enough horizontally, one straight leg.
 *   - Otherwise a straight leg would cut through row i's text, so the route
 *     tracks straight down past the row's text first, then turns (rounded) onto
 *     the steepest straight leg that clears it, into the next waypoint. The turn
 *     point is a fly-by turn, not a waypoint.
 * Waypoints themselves are sharp vertices, hidden under the marker discs, so the
 * path is exactly at each marker's centre.
 *
 * Scroll only moves stroke-dashoffset and flips marker state; layout is read once
 * per resize. Path lengths at each waypoint are cached then.
 */

const MARKER = 22;
/** Gap kept between the route and any row text. */
const CLEAR = 16;
/** Radius of the fly-by turns. */
const TURN_R = 14;

/** Route samples are taken every this many px of path length. */
const SAMPLE = 4;
/** The reading line: the flown route's tip sits this far down the viewport. */
const READ_AT = 0.6;

type Geometry = {
  d: string;
  total: number;
  /** Path length at each waypoint. */
  at: number[];
  /** y of the path every SAMPLE px of length (never decreases: the route only descends). */
  ys: Float32Array;
  /** The list's top within the section, the section's height, the viewport height. */
  listTop: number;
  sectionH: number;
  vh: number;
};

/** Path length at which the route reaches height y (list coordinates). */
function lengthAtY(g: Geometry, y: number) {
  const { ys } = g;
  if (y <= ys[0]) return 0;
  if (y >= ys[ys.length - 1]) return g.total;
  let lo = 0;
  let hi = ys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ys[mid] < y) lo = mid;
    else hi = mid;
  }
  const t = ys[hi] === ys[lo] ? 0 : (y - ys[lo]) / (ys[hi] - ys[lo]);
  return Math.min(g.total, (lo + t) * SAMPLE);
}

function buildRoute(
  section: HTMLElement,
  list: HTMLElement,
  markers: HTMLElement[],
  rows: HTMLElement[],
  texts: HTMLElement[],
): Geometry | null {
  if (markers.length === 0) return null;
  const box = list.getBoundingClientRect();
  const sectionBox = section.getBoundingClientRect();
  const centre = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
  };
  const p = markers.map(centre);
  const rowBottom = rows.map((el) => el.getBoundingClientRect().bottom - box.top);
  const textLeft = texts.map((el) => el.getBoundingClientRect().left - box.left);

  const f = (n: number) => Math.round(n * 100) / 100;
  let d = `M${f(p[0].x)} ${f(p[0].y)}`;
  const vertexAt: string[] = [d]; // path prefix ending at each waypoint

  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i];
    const b = p[i + 1];
    const step = b.x - a.x;
    const clear = textLeft[i] - a.x - CLEAR; // room left of row i's text
    if (step > clear && clear > 0) {
      // Turn point T straight below a, low enough that T→b clears row i's text
      // at its bottom edge.
      const D = b.y - rowBottom[i];
      const ty = Math.max(a.y + TURN_R, Math.min(b.y - TURN_R, rowBottom[i] - (clear * D) / (step - clear)));
      // Rounded fly-by turn at T: stop r before it, curve, leave r after it.
      const len = Math.hypot(step, b.y - ty);
      const r = Math.min(TURN_R, (ty - a.y) / 2, len / 2);
      const ux = step / len;
      const uy = (b.y - ty) / len;
      d += ` L${f(a.x)} ${f(ty - r)} Q${f(a.x)} ${f(ty)} ${f(a.x + ux * r)} ${f(ty + uy * r)}`;
    }
    d += ` L${f(b.x)} ${f(b.y)}`;
    vertexAt.push(d);
  }
  // Carry on down past the last row: the descent continues into the next section.
  const last = p[p.length - 1];
  d += ` L${f(last.x)} ${f(Math.max(last.y, rowBottom[rowBottom.length - 1]))}`;

  // Lengths via the browser's own path measurement, cached per resize.
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const measure = (s: string) => {
    probe.setAttribute("d", s);
    return probe.getTotalLength();
  };
  const svg = list.querySelector("svg");
  svg?.appendChild(probe);
  const at = vertexAt.map(measure);
  const total = measure(d);
  const ys = new Float32Array(Math.ceil(total / SAMPLE) + 1);
  for (let k = 0; k < ys.length; k++) ys[k] = probe.getPointAtLength(Math.min(total, k * SAMPLE)).y;
  probe.remove();
  return {
    d,
    total,
    at,
    ys,
    listTop: box.top - sectionBox.top,
    sectionH: sectionBox.height,
    vh: window.innerHeight,
  };
}

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (cb: () => void) => {
  const mq = matchMedia(REDUCE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** prefers-reduced-motion, live. Server render assumes motion (CSS covers the first paint). */
function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeReduce, () => matchMedia(REDUCE).matches, () => false);
}

/** Aeronautical-chart waypoint: four-pointed star with concave sides, in a circle. */
function Waypoint({ reached }: { reached: boolean }) {
  return (
    <svg
      data-waypoint
      data-reached={reached || undefined}
      aria-hidden="true"
      width={MARKER}
      height={MARKER}
      viewBox="0 0 22 22"
      className="group/wp relative block shrink-0"
    >
      {/* Disc in the section colour hides the route vertex under the marker. */}
      <circle
        cx="11"
        cy="11"
        r="10.25"
        strokeWidth="1"
        className="fill-altostratus stroke-cloud-deck transition-[stroke] duration-200 group-data-reached/wp:stroke-contrail motion-reduce:stroke-contrail"
      />
      <path
        d="M11 3.5 Q12.3 9.7 18.5 11 Q12.3 12.3 11 18.5 Q9.7 12.3 3.5 11 Q9.7 9.7 11 3.5Z"
        strokeWidth="1"
        strokeLinejoin="round"
        className="fill-transparent stroke-cloud-deck transition-[fill,stroke] duration-200 group-data-reached/wp:fill-contrail group-data-reached/wp:stroke-contrail motion-reduce:fill-contrail motion-reduce:stroke-contrail"
      />
    </svg>
  );
}

type ServiceRouteProps = {
  items: Service[];
  /** The section: scroll progress through it draws the route. */
  sectionId: string;
  className?: string;
};

export function ServiceRoute({ items, sectionId, className = "" }: ServiceRouteProps) {
  const list = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement | null>(null);
  const route = useRef<Geometry | null>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const [reached, setReached] = useState(0);
  const reduce = usePrefersReducedMotion();
  const offset = useMotionValue(0);

  useLayoutEffect(() => {
    section.current = document.getElementById(sectionId);
  }, [sectionId]);

  const { scrollYProgress } = useScroll({ target: section, offset: ["start 70%", "end 60%"] });

  // Scroll progress → flown distance → dash offset and marker state. No layout
  // reads here: everything comes from the geometry cached per resize.
  // Progress runs from the section's top at 70% of the viewport to its end at
  // 60%, so at progress p the viewport's 60% line is p * (H + 0.1vh) - 0.1vh into
  // the section. The route is flown down to that line: the solid tip stays level
  // with the reader instead of drifting ahead or behind on long or short lists.
  const apply = useCallback(
    (g: Geometry | null, progress: number) => {
      if (!g) return;
      const lead = (0.7 - READ_AT) * g.vh;
      const lineY = progress * (g.sectionH + lead) - lead - g.listTop;
      const flown = reduce ? g.total : lengthAtY(g, lineY);
      offset.set(g.total - flown);
      const n = reduce ? g.at.length : g.at.filter((l) => flown > 0 && l <= flown).length;
      setReached((prev) => (prev === n ? prev : n));
    },
    [reduce, offset],
  );
  useMotionValueEvent(scrollYProgress, "change", (p) => apply(route.current, p));

  // Measure the markers on mount, on any resize of the list, and once web fonts
  // have settled; rebuild the route and re-apply the current scroll position.
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const q = (sel: string) => Array.from(el.querySelectorAll<HTMLElement>(sel));
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const sec = section.current;
        if (!sec) return;
        const g = buildRoute(sec, el, q("[data-waypoint]"), q("[data-route-row]"), q("[data-route-text]"));
        route.current = g;
        // Re-render only when the drawn route changed (fonts.ready and resizes
        // often measure the same geometry again).
        setGeo((prev) => (prev && g && prev.d === g.d ? prev : g));
        apply(g, scrollYProgress.get());
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    // The viewport height feeds the scroll mapping (and vh paddings) without
    // necessarily resizing the list.
    window.addEventListener("resize", update);
    document.fonts?.ready.then(update);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [apply, scrollYProgress]);

  const last = Math.max(1, items.length - 1);

  return (
    <div ref={list} className={`relative ${className}`}>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none">
        {geo && (
          <>
            {/* Route ahead */}
            <path d={geo.d} strokeWidth="1.5" strokeDasharray="8 6" className="stroke-cloud-deck/45" />
            {/* Route flown */}
            <motion.path
              data-route-flown
              data-waypoint-lengths={geo.at.map((l) => l.toFixed(2)).join(" ")}
              d={geo.d}
              strokeWidth="2"
              strokeLinejoin="round"
              className="stroke-contrail"
              style={{ strokeDasharray: `${geo.total} ${geo.total}`, strokeDashoffset: offset }}
            />
          </>
        )}
      </svg>

      <ul className="relative flex flex-col gap-[clamp(4rem,9vh,7rem)]">
        {items.map((s, i) => (
          <li
            key={s.name + i}
            data-route-row
            style={{ "--step": i / last } as CSSProperties}
            className="flex lg:ml-[calc(var(--step)_*_5_*_((100%_-_11_*_1.5rem)_/_12_+_1.5rem))]"
          >
            {/* Marker and leader, centred on the first line of the name. */}
            <div
              aria-hidden="true"
              className="ml-[13px] flex h-[1.15em] shrink-0 items-center text-[clamp(var(--text-lg),2.6vw,var(--text-xl))] lg:ml-0"
            >
              <Waypoint reached={reduce === true || i < reached} />
              <span className="block h-px w-5 bg-cloud-deck/60 lg:w-10" />
            </div>
            <div data-route-text className="min-w-0 flex-1 pl-3">
              <h3 className="text-[clamp(var(--text-lg),2.6vw,var(--text-xl))] leading-[1.15] font-semibold text-balance text-display-cyan">
                {s.name}
              </h3>
              {s.description.trim() !== "" && <p className="mt-3 max-w-[52ch] text-contrail/85">{s.description}</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
