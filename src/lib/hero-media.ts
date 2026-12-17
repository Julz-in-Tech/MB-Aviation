/*
 * Hero files (supplied pre-encoded in public/hero; never re-encoded here) and the
 * rules for when the fly-by intro plays. Shared by the head script (layout.tsx),
 * Hero and HeroIntro.
 */

/**
 * object-position for the sky and the fly-by video. They share one box and this
 * one value, so their frames line up pixel for pixel. Tune here only.
 */
export const SKY_POSITION = "50% 45%";

/** At or below this viewport width the 1280px sky is used. */
export const HERO_SMALL_MAX = 1280;
export const HERO_SMALL_QUERY = `(max-width: ${HERO_SMALL_MAX}px)`;

/** Below this width the 600px jet is used. */
export const JET_SMALL_QUERY = "(max-width: 767px)";

export const HERO_MEDIA = {
  sky: { large: "/hero/sky-1920.webp", small: "/hero/sky-1280.webp" },
  /** One file for every screen size (300 KB). */
  flyby: "/hero/flyby-1920.mp4",
  jet: { large: "/hero/jet.webp", small: "/hero/jet-600.webp", width: 1207, height: 353 },
} as const;

/** sessionStorage flag: the intro has played (or been fast-forwarded) this session. */
export const HERO_PLAYED_KEY = "mb-hero-played";

/**
 * Runs in <head> before first paint, on the home page only. Sets
 * <html data-hero="intro" | "final">:
 *   intro  headline, jet and strip start hidden; HeroIntro plays the fly-by
 *   final  everything shows at once, and no <video> is ever rendered, so no
 *          video file is requested
 * "final" when: reduced motion, the intro already played this session, Save-Data,
 * or a 2g / slow-2g connection. A rejected play() can only be known later;
 * HeroIntro handles that.
 *
 * Without this script (no JS, or the fly-by files missing) there is no data-hero
 * attribute and nothing is hidden.
 *
 * Static code built from the constants above, never from user input. React writes
 * <script> text unescaped, so no dangerouslySetInnerHTML is needed.
 */
export const HERO_MODE_SCRIPT = `(function () {
  try {
    if (location.pathname !== "/") return;
    var c = navigator.connection;
    var slow = !!c && (c.saveData === true || /(^|-)2g$/.test(c.effectiveType || ""));
    var seen = false;
    try { seen = sessionStorage.getItem(${JSON.stringify(HERO_PLAYED_KEY)}) === "1"; } catch (e) {}
    var skip = slow || seen || matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.setAttribute("data-hero", skip ? "final" : "intro");
  } catch (e) {}
})();`;
