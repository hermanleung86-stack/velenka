import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "ghost" | "outline" | "icon";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

const styles: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-fg hover:bg-accent/90 disabled:bg-accent/40",
  ghost:
    "bg-transparent text-fg hover:bg-elevated disabled:text-subtle",
  outline:
    "border border-border bg-transparent text-fg hover:bg-elevated disabled:text-subtle",
  icon: "bg-elevated text-fg hover:bg-elevated/80 disabled:text-subtle",
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { className, variant = "primary", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-sm font-medium transition-[transform,opacity,background-color] duration-150 ease-out active:not-disabled:scale-[0.96] disabled:cursor-not-allowed",
        styles[variant],
        className,
      )}
      {...props}
    />
  );
});
