"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HERO_MEDIA, HERO_PLAYED_KEY } from "@/lib/hero-media";

/*
 * The fly-by intro, and the jet float's off-screen pause.
 *
 *   data-hero="intro"   <video> plays over the sky <img> (same box, same crop).
 *                       Headline, jet and strip are hidden by CSS.
 *        │ ended                     → remove video, entrance at normal speed
 *        │ scroll / click / key      → stop + remove video, entrance at 2x speed
 *        │ play() rejected / error   → remove video, final state, no entrance
 *        ▼
 *   data-hero="final"   (+ data-hero-entrance="normal" | "fast" when it animates)
 *
 * The fly-by's first and last frames are the sky image, so removing the video at
 * either end shows no change. The head script (HERO_MODE_SCRIPT) decides "intro"
 * or "final" before first paint; in "final" this component never renders the
 * <video>, so no video file is requested. The intro never blocks scrolling: all
 * listeners are passive and only observe.
 *
 * The entrance itself is CSS (globals.css, "Hero").
 */

type Mode = "intro" | "final" | "server";
type Ending = "ended" | "fast" | "rejected";

/** If the clip stalls (slow network), stop waiting after this long. */
const STALL_MS = 12_000;

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-hero"] });
  return () => observer.disconnect();
};
const readMode = (): Mode => (document.documentElement.dataset.hero === "intro" ? "intro" : "final");

export function HeroIntro({ heroId }: { heroId: string }) {
  const mode = useSyncExternalStore<Mode>(subscribe, readMode, () => "server");
  const [gone, setGone] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const showVideo = mode === "intro" && !gone;

  // Pause the jet's float while the hero is off-screen.
  useEffect(() => {
    const hero = document.getElementById(heroId);
    if (!hero) return;
    const io = new IntersectionObserver(([entry]) => {
      hero.toggleAttribute("data-hero-offscreen", !entry.isIntersecting);
    });
    io.observe(hero);
    return () => io.disconnect();
  }, [heroId]);

  useEffect(() => {
    const video = ref.current;
    if (!showVideo || !video) return;
    const root = document.documentElement;
    let done = false;

    const finish = (how: Ending) => {
      if (done) return;
      done = true;
      cleanup();
      video.pause();
      if (how !== "rejected") {
        try {
          sessionStorage.setItem(HERO_PLAYED_KEY, "1");
        } catch {
          // Storage blocked: the intro may play again next visit. Harmless.
        }
        root.setAttribute("data-hero-entrance", how === "fast" ? "fast" : "normal");
      }
      root.setAttribute("data-hero", "final");
      setGone(true);
    };

    const onEnded = () => finish("ended");
    const onFailed = () => finish("rejected");
    const onInteract = () => finish("fast");
    const stall = window.setTimeout(() => finish("ended"), STALL_MS);
    const opts = { passive: true, capture: true } as const;
    const interactions = ["scroll", "wheel", "touchmove", "pointerdown", "keydown"] as const;

    video.addEventListener("ended", onEnded);
    video.addEventListener("error", onFailed);
    for (const t of interactions) window.addEventListener(t, onInteract, opts);

    function cleanup() {
      window.clearTimeout(stall);
      video!.removeEventListener("ended", onEnded);
      video!.removeEventListener("error", onFailed);
      for (const t of interactions) window.removeEventListener(t, onInteract, opts);
    }

    // autoPlay is set, but play() is what reports a refusal (e.g. iOS Low Power Mode).
    video.play().catch(onFailed);
    return cleanup;
  }, [showVideo]);

  if (!showVideo) return null;

  // One 1920 file for every size. The sky may be the 1280 one: the shared box and
  // cover crop keep the frames aligned whatever the resolution.
  return (
    <video
      ref={ref}
      data-hero-video
      muted
      playsInline
      autoPlay
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      disablePictureInPicture
      src={HERO_MEDIA.flyby}
    />
  );
}
