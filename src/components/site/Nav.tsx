"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { NavItem } from "@/content/interface";
import { focusRing } from "@/components/ui/Button";
import { glass } from "@/components/ui/glass";
import { scrollToSection } from "@/lib/scroll";

type NavProps = {
  items: NavItem[];
  /** Rendered <Logo />, passed from a server component. */
  logo: ReactNode;
  /** id of the hero section: the nav turns solid once it has scrolled past. */
  heroId: string;
  /**
   * false on other pages (e.g. /privacy): links go to "/#section", the bar is
   * solid from the start, and panel links navigate instead of scrolling.
   */
  home?: boolean;
};

const NAV_HEIGHT = 72;

// 2px contrail underline that grows from the left on hover, focus and when active.
const underline =
  "relative after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:origin-left after:scale-x-0 " +
  "after:bg-contrail after:transition-transform after:duration-200 after:ease-out " +
  "hover:after:scale-x-100 focus-visible:after:scale-x-100 aria-[current=location]:after:scale-x-100";

export function Nav({ items, logo, heroId, home = true }: NavProps) {
  const [solid, setSolid] = useState(!home);
  const href = (h: string) => (home ? h : `/${h}`);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Solid background once the hero has scrolled out from under the nav.
  useEffect(() => {
    const hero = document.getElementById(heroId);
    if (!hero) return;
    const io = new IntersectionObserver(([entry]) => setSolid(!entry.isIntersecting), {
      rootMargin: `-${NAV_HEIGHT}px 0px 0px 0px`,
    });
    io.observe(hero);
    return () => io.disconnect();
  }, [heroId]);

  // Scroll spy: mark the section in the middle of the viewport as active.
  useEffect(() => {
    const sections = items
      .map((i) => document.getElementById(i.href.slice(1)))
      .filter((el): el is HTMLElement => el !== null);
    if (!sections.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(`#${e.target.id}`);
          else setActive((cur) => (cur === `#${e.target.id}` ? null : cur));
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [items]);

  const close = useCallback(() => {
    setOpen(false);
    menuButton.current?.focus();
  }, []);

  // Mobile panel: lock scroll, trap focus, close on Esc.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";

    const focusables = () =>
      Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button") ?? []);
    focusables()[0]?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const els = focusables();
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      root.style.overflow = previousOverflow;
    };
  }, [open, close]);

  // Panel links: close first (releasing the scroll lock), then scroll and move focus.
  function onPanelLinkClick(e: MouseEvent<HTMLAnchorElement>, target: string) {
    setOpen(false);
    if (!home) return; // a real navigation to /#section
    e.preventDefault();
    requestAnimationFrame(() => scrollToSection(target.slice(1)));
  }

  return (
    <>
    <header
      className={`fixed inset-x-0 top-0 z-40 border-b transition-colors duration-200 ${
        solid ? `border-cloud-deck/30 ${glass}` : "border-transparent bg-transparent"
      }`}
    >
      <nav aria-label="Main" className="mx-auto flex h-18 max-w-site items-center justify-between px-site">
        <a href={href(`#${heroId}`)} className={`rounded-control ${focusRing}`}>
          {logo}
        </a>

        <ul className="hidden items-center gap-10 md:flex">
          {items.map((item) => (
            <li key={item.href}>
              <a
                href={href(item.href)}
                aria-current={active === item.href ? "location" : undefined}
                className={`font-medium text-contrail w-normal ${underline} rounded-control ${focusRing}`}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        <button
          ref={menuButton}
          type="button"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(true)}
          className={`min-h-11 px-1 font-medium text-contrail md:hidden ${underline} rounded-control ${focusRing}`}
        >
          Menu
        </button>
      </nav>
    </header>

      {/* Sibling of <header>: its backdrop-filter would otherwise contain this fixed panel. */}
      {open && (
        <div
          ref={panel}
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-50 flex h-dvh flex-col bg-tarmac text-contrail md:hidden"
        >
          <div className="flex h-18 items-center justify-between px-4 sm:px-6">
            <a href={href(`#${heroId}`)} onClick={(e) => onPanelLinkClick(e, `#${heroId}`)} className={`rounded-control ${focusRing}`}>
              {logo}
            </a>
            <button
              type="button"
              onClick={close}
              className={`min-h-11 px-1 font-medium ${underline} rounded-control ${focusRing}`}
            >
              Close
            </button>
          </div>
          <ul className="flex flex-1 flex-col justify-center gap-8 px-4 sm:px-6">
            {items.map((item) => (
              <li key={item.href}>
                <a
                  href={href(item.href)}
                  onClick={(e) => onPanelLinkClick(e, item.href)}
                  aria-current={active === item.href ? "location" : undefined}
                  className={`text-2xl font-extrabold w-wide ${underline} rounded-control ${focusRing}`}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
