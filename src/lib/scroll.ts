/**
 * Scrolls a section's top edge to the top of the viewport (smooth, or instant
 * under reduced motion), updates the URL hash and moves focus to the section
 * so keyboard and screen-reader users land where sighted users do.
 */
export function scrollToSection(id: string, top?: number) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const y = top ?? target.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: y, behavior: reduce ? "auto" : "smooth" });
  history.pushState(null, "", `#${id}`);
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}
