import type { ReactNode } from "react";

type HeadingProps = {
  level: 1 | 2 | 3;
  /** Render a different element than the level implies (keeps the styling). */
  as?: "h1" | "h2" | "h3" | "h4" | "p";
  id?: string;
  className?: string;
  children: ReactNode;
};

// Display styling per CLAUDE.md: serif display face, sentence case.
// Text is never transformed; write headings in sentence case in content.
const sizes = {
  1: "text-2xl sm:text-3xl lg:text-4xl",
  2: "text-xl sm:text-2xl lg:text-3xl",
  3: "text-lg lg:text-xl",
} as const;

export function Heading({ level, as, id, className = "", children }: HeadingProps) {
  const Tag = as ?? (`h${level}` as const);
  return (
    <Tag id={id} className={`font-semibold text-balance ${sizes[level]} ${className}`}>
      {children}
    </Tag>
  );
}
