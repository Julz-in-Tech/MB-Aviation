import type { ElementType, ReactNode } from "react";

type ContainerProps = {
  as?: ElementType;
  className?: string;
  children: ReactNode;
};

/**
 * 12-column grid wrapper. Max width 1360px, gutters grow with the viewport.
 * Children place themselves with col-span-* / col-start-*.
 */
export function Container({ as: Tag = "div", className = "", children }: ContainerProps) {
  return (
    <Tag
      className={`mx-auto grid w-full max-w-site grid-cols-12 gap-x-4 px-site md:gap-x-6 ${className}`}
    >
      {children}
    </Tag>
  );
}
