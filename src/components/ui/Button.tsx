import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "quiet";

const base =
  "inline-flex min-h-12 items-center justify-center rounded-control px-6 py-3 text-base font-semibold w-normal leading-tight " +
  "underline-offset-4 decoration-2 hover:underline " +
  "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:no-underline";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-taxiway text-tarmac border border-taxiway",
  quiet: "bg-transparent text-contrail border border-cloud-deck hover:border-contrail",
};

/** Focus ring: 3px mb-navy band, then a 3px taxiway outline outside it. */
export const focusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-mb-navy " +
  "focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-taxiway";

/** The same ring, always on. Styleguide use only. */
export const focusRingStatic =
  "ring-3 ring-mb-navy outline-3 outline-offset-3 outline-solid outline-taxiway";

export function buttonClasses(variant: ButtonVariant = "primary", extra = "") {
  return `${base} ${variants[variant]} ${focusRing} ${extra}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };

export function Button({ variant = "primary", className = "", type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, className)} {...props} />;
}
