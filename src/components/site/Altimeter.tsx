"use client";

import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import { focusRing } from "@/components/ui/Button";
import { glass, glassVertical } from "@/components/ui/glass";
import {
  altitudeAt,
  formatFeet,
  leadingDigits,
  measureAnchors,
  sameAnchors,
  type Anchor,
} from "@/lib/altitude";
import { scrollToSection } from "@/lib/scroll";

/* ---------- Tape geometry ---------- */

const MAX_FT = 40_000;
const PX_PER_FT = 72 / 1000; // 72px per 1,000 ft, so minor ticks are 36px apart
const PAD = 24; // tape overrun above 40,000 and below 0
const TAPE_H = MAX_FT * PX_PER_FT + PAD * 2;
const RAIL_W = 64;

/** translateY that puts `alt` on the rail's vertical centre (tape top sits at 50%). */
const tapeOffset = (alt: number) => -(PAD + (MAX_FT - alt) * PX_PER_FT);

// Section marks pin to the rail edges when their altitude is off-scale, like
// a PFD altitude bug. Top edge clears the 72px site nav.
// 24px square hit area and pitch: WCAG 2.2 target size, also when stacked.
const MARK_H = 24;
const EDGE_TOP = 80;
const EDGE_BOTTOM = 8;
const STACK = 24;

const SPRING = { stiffness: 120, damping: 24, mass: 0.6 };

/* ---------- Static tape: rendered once, moved by transform only ---------- */

function Tape() {
  const marks = [];
  for (let ft = 0; ft <= MAX_FT; ft += 500) {
    const y = PAD + (MAX_FT - ft) * PX_PER_FT + 0.5;
    const major = ft % 1000 === 0;
    marks.push(
      <g key={ft}>
        <line
          x1={10}
          x2={major ? 24 : 18}
          y1={y}
          y2={y}
          strokeWidth={1}
          className={major ? "stroke-cloud-deck" : "stroke-cloud-deck/50"}
        />
        {major && (
          <text x={56} y={y} textAnchor="end" dominantBaseline="central" className="fill-contrail/70">
            {ft / 1000}
          </text>
        )}
      </g>,
    );
  }
  return (
    <svg
      aria-hidden="true"
      width={RAIL_W}
      height={TAPE_H}
      viewBox={`0 0 ${RAIL_W} ${TAPE_H}`}
      className="block font-semibold w-condensed tabular-nums"
      style={{ fontSize: 11 }}
    >
      {marks}
    </svg>
  );
}

/* ---------- Rolling readout ---------- */

// Drum rows, top to bottom. Row r shows altitude (120 - 20r) mod 100.
const DRUM = ["20", "00", "80", "60", "40", "20", "00", "80"];

type ReadoutProps = {
  value: MotionValue<number>;
  reduceRef: RefObject<boolean>;
  initial: number;
  className?: string;
};

function Readout({ value, reduceRef, initial, className = "" }: ReadoutProps) {
  const root = useRef<HTMLDivElement>(null);
  const lead = useRef<HTMLSpanElement>(null);
  const raf = useRef(0);
  const latest = useRef(initial);

  const ROW = 16;
  const WIN = 32;
  // Continuous drum position from the (sprung) value; parked on "00" under reduced motion.
  const drumY = useTransform(() => {
    const v = value.get();
    const x = reduceRef.current ? 0 : ((v % 100) + 100) % 100;
    const row = (120 - x) / 20;
    return WIN / 2 - (row + 0.5) * ROW;
  });

  // Text changes go straight to the DOM, at most once per frame. No React state.
  useMotionValueEvent(value, "change", (v) => {
    latest.current = v;
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const step = reduceRef.current ? 100 : 20;
      const r = Math.max(0, Math.round(latest.current / step) * step);
      if (lead.current) lead.current.textContent = leadingDigits(r);
      if (root.current) root.current.dataset.value = String(r);
    });
  });
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <div
      ref={root}
      aria-hidden="true"
      data-readout
      data-value={initial}
      className={`flex items-center justify-end text-[15px] leading-none font-bold w-condensed tabular-nums ${className}`}
    >
      <span ref={lead} className="text-right">
        {leadingDigits(initial)}
      </span>
      <span
        className="relative block overflow-hidden [mask-image:linear-gradient(transparent,black_30%,black_70%,transparent)]"
        style={{ height: WIN }}
      >
        <motion.span className="block" style={{ y: drumY }}>
          {DRUM.map((d, i) => (
            <span key={i} className="block" style={{ height: ROW, lineHeight: `${ROW}px` }}>
              {d}
            </span>
          ))}
        </motion.span>
      </span>
    </div>
  );
}

/* ---------- Section mark ---------- */

type MarkProps = {
  anchor: Anchor;
  index: number;
  count: number;
  tapeAlt: MotionValue<number>;
  railH: MotionValue<number>;
};

function SectionMark({ anchor, index, count, tapeAlt, railH }: MarkProps) {
  const y = useTransform(() => {
    const h = railH.get();
    const natural = h / 2 + (tapeAlt.get() - anchor.altitude) * PX_PER_FT;
    const min = EDGE_TOP + index * STACK;
    const max = h - EDGE_BOTTOM - (count - 1 - index) * STACK;
    return Math.min(Math.max(natural, min), max) - MARK_H / 2;
  });

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    scrollToSection(anchor.id, anchor.y);
  }

  return (
    <li>
      <motion.a
        href={`#${anchor.id}`}
        onClick={onClick}
        aria-label={`${anchor.label}, ${formatFeet(anchor.altitude)} feet`}
        className={`group absolute top-0 left-0 z-10 flex w-6 items-center ${focusRing}`}
        style={{ y, height: MARK_H }}
      >
        {/* Chevron pointing into the tape */}
        <svg aria-hidden="true" width="8" height="12" viewBox="0 0 8 12" className="fill-taxiway">
          <path d="M0 0 L8 6 L0 12 L3 6 Z" />
        </svg>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-full mr-3 bg-squall px-2 py-1 text-sm whitespace-nowrap text-contrail opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {anchor.label}
        </span>
      </motion.a>
    </li>
  );
}

/* ---------- Altimeter ---------- */

type AltimeterProps = {
  /** Altitude of the first anchor, so the server render matches the top of the page. */
  initialAltitude: number;
  /** The mobile readout slides away while any of these is in view (keeps the form's submit button clear). */
  hideOverIds: string[];
};

export function Altimeter({ initialAltitude, hideOverIds }: AltimeterProps) {
  const { scrollY } = useScroll();
  const reduce = useReducedMotion() ?? false;
  const reduceRef = useRef(reduce);
  useEffect(() => {
    reduceRef.current = reduce;
  }, [reduce]);

  // Cached measurements: written on mount/resize, read on scroll.
  const map = useRef<{ anchors: Anchor[]; maxScroll: number }>({ anchors: [], maxScroll: 0 });
  const [anchors, setAnchors] = useState<Anchor[]>([]);

  const altitude = useMotionValue(initialAltitude);
  const railH = useMotionValue(800);

  const rounded = useTransform(altitude, (a) => Math.round(a / 20) * 20);
  const spring = useSpring(rounded, SPRING);
  // Reduced motion: no spring. Read both so either can drive updates.
  const display = useTransform(() => {
    const raw = altitude.get();
    const sprung = spring.get();
    return reduceRef.current ? raw : sprung;
  });
  const tapeY = useTransform(display, tapeOffset);

  function sync(y: number) {
    altitude.set(altitudeAt(y, map.current.anchors, initialAltitude));
  }

  useMotionValueEvent(scrollY, "change", sync);

  useEffect(() => {
    let frame = 0;
    let first = true;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        map.current = measureAnchors();
        railH.set(window.innerHeight);
        setAnchors((prev) => (sameAnchors(prev, map.current.anchors) ? prev : map.current.anchors));
        sync(window.scrollY);
        if (first) {
          // Arriving mid-page (reload, deep link): show the value, don't roll to it.
          spring.jump(rounded.get());
          first = false;
        }
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
    // sync/spring/rounded are stable for the component's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mobile readout hides over the contact section and the footer.
  const [hidden, setHidden] = useState(false);
  const hideKey = hideOverIds.join(" ");
  useEffect(() => {
    const els = hideKey
      .split(" ")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (!els.length) return;
    const showing = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) showing.add(e.target);
        else showing.delete(e.target);
      }
      setHidden(showing.size > 0);
    });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [hideKey]);

  return (
    <>
      {/* Desktop rail */}
      <nav
        aria-label="Page sections"
        data-altimeter="rail"
        className={`fixed inset-y-0 right-0 z-30 hidden w-16 border-l border-cloud-deck/25 ${glassVertical} [overflow-x:visible] [overflow-y:clip] lg:block`}
      >
        <motion.div aria-hidden="true" className="absolute inset-x-0 top-1/2" style={{ y: tapeY }}>
          <Tape />
        </motion.div>

        <Readout
          value={display}
          reduceRef={reduceRef}
          initial={initialAltitude}
          className="absolute top-1/2 right-0.5 left-2.5 z-20 h-8 -translate-y-1/2 bg-taxiway pr-1 text-tarmac"
        />

        <ul>
          {anchors.map((a, i) => (
            <SectionMark key={a.id} anchor={a} index={i} count={anchors.length} tapeAlt={display} railH={railH} />
          ))}
        </ul>
      </nav>

      {/* Mobile / tablet readout */}
      <div
        aria-hidden="true"
        data-altimeter="pill"
        data-hidden={hidden}
        className={`pointer-events-none fixed right-4 bottom-4 z-30 overflow-hidden rounded-control border border-cloud-deck/40 ${glass} transition-[translate,opacity] duration-300 lg:hidden ${
          hidden ? "translate-y-[calc(100%+1rem)] opacity-0" : "translate-y-0 opacity-100"
        }`}
      >
        <Readout value={display} reduceRef={reduceRef} initial={initialAltitude} className="h-8 px-3 text-contrail" />
      </div>
    </>
  );
}
