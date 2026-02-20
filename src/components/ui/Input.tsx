"use client";

import { forwardRef, InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, "-");

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-medium text-zinc-600 uppercase tracking-wider"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "h-8 px-2.5 w-full rounded-md text-sm",
            "bg-white border border-zinc-200",
            "text-zinc-900 placeholder:text-zinc-400",
            "transition-colors duration-100",
            "hover:border-zinc-300",
            "focus:outline-none focus:border-zinc-400 focus:ring-1 focus:ring-zinc-300",
            error && "border-red-300 focus:border-red-400 focus:ring-red-200",
            className
          )}
          {...props}
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
        {hint && !error && <p className="text-xs text-zinc-400">{hint}</p>}
      </div>
    );
  }
);

Input.displayName = "Input";

// ─── Numeric Input (for pip counts) ──────────────────────────────────────────

interface NumericInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  value: number | "";
  onChange: (value: number | "") => void;
  min?: number;
  max?: number;
}

export const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(
  ({ value, onChange, min = 0, max = 300, className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type="number"
        inputMode="numeric"
        pattern="[0-9]*"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange("");
            return;
          }
          const n = parseInt(raw, 10);
          if (!isNaN(n)) onChange(n);
        }}
        onFocus={(e) => e.target.select()}
        className={cn(
          "h-10 w-20 px-2 rounded-md text-center text-base font-medium tabular-nums",
          "bg-white border border-zinc-200",
          "text-zinc-900",
          "transition-colors duration-100",
          "hover:border-zinc-300",
          "focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-200",
          className
        )}
        {...props}
      />
    );
  }
);

NumericInput.displayName = "NumericInput";
