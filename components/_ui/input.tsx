import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-9 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-[14px] leading-none text-foreground  outline-none transition-[border-color,box-shadow] duration-150 ease-power3-out placeholder:text-faint hover:border-line-strong focus-visible:border-ring focus-visible:outline-0 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
