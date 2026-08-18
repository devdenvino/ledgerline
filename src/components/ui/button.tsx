import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-display text-[13px] font-medium transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 active:scale-[0.97] select-none",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm",
        accent: "bg-primary-soft text-primary border border-primary/25 hover:bg-primary/15",
        chrome: "bg-chrome-3/60 text-chrome-foreground hover:bg-chrome-3 hover:text-white",
        chromeGhost: "text-chrome-foreground/70 hover:bg-chrome-3/70 hover:text-chrome-foreground",
        outline: "border border-border bg-surface hover:bg-muted/60 text-foreground",
        ghost: "hover:bg-muted/70 text-foreground",
        danger: "text-danger hover:bg-danger/10",
      },
      size: {
        default: "h-8 px-3",
        sm: "h-7 px-2.5 text-[12.5px]",
        xs: "h-6 px-2 text-[11.5px]",
        icon: "h-8 w-8",
        iconSm: "h-7 w-7",
      },
      radius: {
        default: "rounded-[5px]",
        none: "rounded-none",
      },
    },
    defaultVariants: { variant: "default", size: "default", radius: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, radius, type, ...props }, ref) => (
    <button type={type ?? "button"} className={cn(buttonVariants({ variant, size, radius }), className)} ref={ref} {...props} />
  )
);
Button.displayName = "Button";

export { Button, buttonVariants };
