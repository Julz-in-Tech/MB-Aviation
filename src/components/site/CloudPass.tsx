"use client";

import { motion, useInView, useMotionValue, useScroll, useTransform, type MotionValue } from "framer-motion";
import { getImageProps } from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { hudPane } from "@/components/ui/glass";

/* ---------- Cloud sheet image ---------- */

type SheetName = "top-1" | "top-2" | "top-3" | "top-4" | "base-1";

/**
 * One pre-tinted cloud sheet (see scripts/generate-clouds.mjs). Art-directed:
 * 2400px sheet from 768px up, 1200px sheet on phones. The files are already
 * sized and encoded at build time, so the optimiser is skipped.
 */
function Sheet({ name }: { name: SheetName }) {
  const common = { alt: "", unoptimized: true, sizes: "(min-width: 768px) 140vw, 200svh" } as const;
  const desktop = getImageProps({ ...common, src: `/clouds/${name}.webp`, width: 2400, height: 1200 }).props;
  const { src, ...mobile } = getImageProps({
    ...common,
    src: `/clouds/${name}-sm.webp`,
    width: 1200,
    height: 600,
    loading: "lazy",
  }).props;
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={desktop.src} />
      <img {...mobile} src={src} alt="" className="block h-auto w-full select-none" draggable={false} />
    </picture>
  );
}

/**
 * The sheets (up to ~400 KB on desktop) are not part of the first load: they are
 * requested on the visitor's first scroll, touch or key press, a screen before
 * the pass can be on screen. Opened mid-page (reload, deep link): at once.
 */
function useArmed() {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const events = ["scroll", "wheel", "touchstart", "keydown", "pointerdown"] as const;
    const opts = { passive: true, capture: true } as const;
    const arm = () => {
      setArmed(true);
      for (const t of events) window.removeEventListener(t, arm, opts);
    };
    const frame = window.scrollY > 0 || location.hash ? requestAnimationFrame(arm) : 0;
    for (const t of events) window.addEventListener(t, arm, opts);
    return () => {
      cancelAnimationFrame(frame);
      for (const t of events) window.removeEventListener(t, arm, opts);
    };
  }, []);
  return armed;
}

// Sheets are wider than the stage so edges never show while scaled and drifting.
const SHEET_BOX = "absolute left-1/2 w-[max(140%,200svh)] -translate-x-1/2";

/* ---------- Layers ---------- */

type LayerProps = {
  y: MotionValue<string>;
  scale?: MotionValue<number>;
  x?: MotionValue<string>;
  opacity: MotionValue<number>;
  live: boolean;
  className?: string;
  children: ReactNode;
};

/** Full-stage layer moved by transform/opacity only. will-change only while in view. */
function Layer({ y, scale, x, opacity, live, className = "", children }: LayerProps) {
  return (
    <motion.div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${live ? "will-change-transform" : ""} ${className}`}
      style={{ y, scale, x, opacity, originY: 0.3 }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Phones get gentler scale ranges: big scaled layers are what costs frames on a
 * slow GPU, so scale is reduced before anything else. k = share of the desktop
 * growth kept on phones.
 */
function useCompactScale(scale: MotionValue<number>, compact: MotionValue<number>, k: number) {
  return useTransform(() => {
    const s = scale.get();
    return compact.get() ? 1 + (s - 1) * k : s;
  });
}

/* ---------- Cloud pass ---------- */

type CloudPassProps = {
  id: string;
  altitude: number;
  altitudeLabel: string;
  statement: string;
};

const STATEMENT =
  "max-w-[58ch] text-left text-contrail w-normal";
const STATEMENT_LEAD =
  "block max-w-[20ch] text-[clamp(var(--text-2xl),5vw,var(--text-4xl))] leading-[0.98] font-extrabold text-balance text-sunset w-registration";
const STATEMENT_DETAIL =
  "mt-5 block max-w-[52ch] text-[clamp(var(--text-base),2vw,var(--text-xl))] leading-[1.45] font-medium text-contrail/95";

export function CloudPass({ id, altitude, altitudeLabel, statement }: CloudPassProps) {
  const section = useRef<HTMLElement>(null);
  const live = useInView(section, { margin: "200px 0px" });
  const armed = useArmed();
  const { scrollYProgress: p } = useScroll({ target: section, offset: ["start start", "end end"] });

  const compact = useMotionValue(0);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const set = () => compact.set(mq.matches ? 1 : 0);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, [compact]);

  // a. Backdrop: --pass-start → cloud-deck → altostratus, as opacity crossfades.
  const deckOpacity = useTransform(p, [0.04, 0.3], [0, 1]);
  const belowOpacity = useTransform(p, [0.55, 0.75], [0, 1]);

  // Slow lateral drift while inside (±1.5%), tied to scroll so it can't shake.
  const drift = useTransform(p, [0.2, 0.375, 0.55], ["-1.5%", "1.5%", "0%"]);

  // b. Cloud tops. ENTRY 0–0.2: rise and grow at different rates; we sink in.
  const t1y = useTransform(p, [0, 0.2, 0.5], ["30%", "-10%", "-45%"]);
  const t1s = useCompactScale(useTransform(p, [0, 0.2, 0.5], [1, 1.6, 2.1]), compact, 0.6);
  const t1o = useTransform(p, [0, 0.42, 0.55], [1, 1, 0]);

  const t2y = useTransform(p, [0, 0.2, 0.45], ["48%", "0%", "-70%"]);
  const t2s = useTransform(p, [0, 0.2, 0.45], [1.05, 1.75, 2.6]);
  const t2o = useTransform(p, [0, 0.38, 0.5], [1, 1, 0]);

  // INSIDE 0.12–0.44: wisps stream past, large and fast, offset sideways, and
  // are gone as the statement holds. The softened cloud deck stays visible
  // behind the HUD without dark wisps crossing the text field.
  const w1y = useTransform(p, [0.12, 0.42], ["70%", "-150%"]);
  // Desktop 2 → 3; phones 1.4 → 1.8.
  const w1s = useCompactScale(useTransform(p, [0.12, 0.42], [2, 3]), compact, 0.4);
  const w1x = useTransform(p, [0.12, 0.42], ["-8%", "6%"]);
  const w1o = useTransform(p, [0.12, 0.2, 0.35, 0.41], [0, 0.85, 0.85, 0]);

  const w2y = useTransform(p, [0.18, 0.44], ["90%", "-170%"]);
  const w2s = useTransform(p, [0.18, 0.44], [2.4, 3]);
  const w2x = useTransform(p, [0.18, 0.44], ["10%", "-4%"]);
  const w2o = useTransform(p, [0.18, 0.26, 0.37, 0.43], [0, 1, 1, 0]);

  // c. Haze: softens the clouds behind the display while leaving their texture
  // visible. It clears at break-out.
  const haze = useTransform(p, [0.1, 0.34, 0.55, 0.68], [0, 0.62, 0.62, 0]);

  // d. Statement: 0.35–0.55.
  const said = useTransform(p, [0.35, 0.41, 0.49, 0.55], [0, 1, 1, 0]);
  const statementParts = statement.split(" that ");
  const statementLead = statementParts[0];
  const statementDetail = statementParts.length > 1 ? `that ${statementParts.slice(1).join(" that ")}` : null;

  // e. Undersides. BREAK-OUT 0.55–0.8: slide in from above, settle in the top
  // 30%. HANDOFF 0.72–1: hold, so the cloud base is still overhead when the
  // stage unpins and scrolls away with the page into Services. (Drifting it
  // out left a screen of empty sky mid-descent; the sheet only fills the top
  // 30%, so any drift past that hides it.)
  const b1y = useTransform(p, [0.55, 0.72], ["-100%", "0%"]);
  const b1o = useTransform(p, [0.55, 0.63], [0, 1]);

  return (
    <section
      ref={section}
      id={id}
      data-altitude={altitude}
      data-altitude-label={altitudeLabel}
      className="relative h-screen motion-safe:h-[180vh] motion-safe:md:h-[240vh]"
    >
      {/* ---------- Animated stage ---------- */}
      <div className="sticky top-0 h-svh overflow-hidden motion-reduce:hidden" data-cloud-stage>
        <div aria-hidden="true" className="absolute inset-0 bg-(--pass-start)" />
        <motion.div aria-hidden="true" className="absolute inset-0 bg-cloud-deck" style={{ opacity: deckOpacity }} />
        <motion.div aria-hidden="true" className="absolute inset-0 bg-altostratus" style={{ opacity: belowOpacity }} />

        <motion.div className="absolute inset-0" style={{ x: drift }}>
          <Layer y={t1y} scale={t1s} opacity={t1o} live={live}>
            <div className={`${SHEET_BOX} top-0`}>
              {armed && <Sheet name="top-1" />}
            </div>
          </Layer>
          <Layer y={t2y} scale={t2s} opacity={t2o} live={live} className="hidden md:block">
            <div className={`${SHEET_BOX} top-0`}>
              {armed && <Sheet name="top-2" />}
            </div>
          </Layer>
        </motion.div>

        <motion.div aria-hidden="true" className="absolute inset-0 bg-cloud-deck" style={{ opacity: haze }} />

        {/* Wisps sit in front of the haze: behind 92% haze they would vanish. */}
        <motion.div className="absolute inset-0" style={{ x: drift }}>
          <Layer y={w1y} scale={w1s} x={w1x} opacity={w1o} live={live}>
            <div className={`${SHEET_BOX} top-0`}>
              {armed && <Sheet name="top-3" />}
            </div>
          </Layer>
          <Layer y={w2y} scale={w2s} x={w2x} opacity={w2o} live={live} className="hidden md:block">
            <div className={`${SHEET_BOX} top-0`}>
              {armed && <Sheet name="top-4" />}
            </div>
          </Layer>
        </motion.div>

        <motion.div className="absolute inset-0 flex items-center justify-center px-6" style={{ opacity: said }}>
          {/* The instrument frame keeps the statement clear while the clouds move. */}
          <div className={hudPane}>
            <p className={STATEMENT}>
              <span className={STATEMENT_LEAD}>{statementLead}</span>
              {statementDetail && <span className={STATEMENT_DETAIL}>{statementDetail}</span>}
            </p>
          </div>
        </motion.div>

        <Layer y={b1y} opacity={b1o} live={live}>
          <div className={`${SHEET_BOX} bottom-[70%]`}>
            {armed && <Sheet name="base-1" />}
          </div>
        </Layer>
      </div>

      {/* ---------- Reduced motion: one static frame ---------- */}
      <div className="relative hidden h-screen items-center justify-center overflow-hidden bg-linear-to-b from-cloud-deck from-55% to-altostratus px-6 motion-reduce:flex">
        {/* Faded in section coordinates so the join with the hero stays pure cloud-deck. */}
        <div aria-hidden="true" className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,black_22%)]">
          <div className={`${SHEET_BOX} bottom-[70%]`}>
            {armed && <Sheet name="base-1" />}
          </div>
        </div>
        <div className={hudPane}>
          <p className={STATEMENT}>
            <span className={STATEMENT_LEAD}>{statementLead}</span>
            {statementDetail && <span className={STATEMENT_DETAIL}>{statementDetail}</span>}
          </p>
        </div>
      </div>
    </section>
  );
}
