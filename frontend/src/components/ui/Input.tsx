import type { InputHTMLAttributes } from "react";
import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input(
    { label, error, hint, id, className = "", type, disabled, ...props },
    ref
  ) {
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const inputId = id ?? props.name;
    const isPassword = type === "password";
    const inputType = isPassword && isPasswordVisible ? "text" : type;

    return (
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-brand-black-75"
        >
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            type={inputType}
            disabled={disabled}
            className={`block w-full rounded-lg border bg-white py-2.5 text-sm text-brand-black shadow-sm transition-colors placeholder:text-brand-black-50 focus:outline-none focus:ring-2 focus:ring-brand-blue/20 ${
              isPassword ? "pl-3.5 pr-11" : "px-3.5"
            } ${
              error
                ? "border-red-400 focus:border-red-500"
                : "border-brand-black-15 focus:border-brand-blue"
            } ${className}`}
            {...props}
          />
          {isPassword ? (
            <button
              type="button"
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-brand-black-50 transition-colors hover:text-brand-black focus:outline-none focus-visible:text-brand-blue disabled:pointer-events-none disabled:opacity-50"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setIsPasswordVisible((current) => !current)}
              disabled={disabled}
              aria-label={isPasswordVisible ? "Hide password" : "Show password"}
              aria-pressed={isPasswordVisible}
            >
              {isPasswordVisible ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {hint ? (
          <p className="text-xs leading-5 text-brand-black-50">{hint}</p>
        ) : null}
      </div>
    );
  }
);
