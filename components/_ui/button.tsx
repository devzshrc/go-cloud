import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap font-bold leading-none outline-none select-none transition-[background-color,color,box-shadow,border-color] duration-150 ease-power3-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-black active:bg-black",
        accent:
          "bg-brand-accent text-on-brand-accent hover:bg-brand-accent-hover",
        secondary:
          "bg-secondary text-secondary-foreground shadow-control hover:bg-muted active:bg-accent",
        muted: "bg-muted text-foreground hover:bg-accent",
        subtle:
          "bg-muted text-foreground shadow-card hover:bg-accent",
        ghost: "text-subtle hover:bg-muted hover:text-foreground",
        destructive:
          "bg-destructive text-white hover:bg-[#b91c1c]",
        nav: "w-full justify-start font-medium text-sidebar-foreground hover:bg-black/5 hover:text-foreground data-[active=true]:bg-foreground data-[active=true]:text-white data-[active=true]:shadow-[inset_3px_0_0_0_var(--brand-accent)]",
        item: "w-full items-start justify-start gap-3 text-left font-medium whitespace-normal text-foreground hover:bg-muted",
        link: "rounded-none text-brand-accent-text underline decoration-from-font underline-offset-2 hover:text-foreground",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-9 px-3.5 text-[14px]",
        icon: "size-8 p-0",
        "icon-sm": "size-7 p-0",
        none: "p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "sm",
    },
  },
);

type ButtonProps = VariantProps<typeof buttonVariants> &
  ComponentProps<"button"> & {
    href?: ComponentProps<typeof Link>["href"];
  };

export default function Button({
  variant,
  size,
  className,
  href,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);

  if (href) {
    return (
      <Link
        href={href}
        className={classes}
        {...(props as Omit<ComponentProps<typeof Link>, "href" | "className">)}
      >
        {children}
      </Link>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
