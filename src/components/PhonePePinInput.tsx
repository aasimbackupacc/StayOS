"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Delete,
  Eye,
  EyeOff,
  Grid3X3,
  Loader2,
  X,
} from "lucide-react";

function sanitizePin(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 4);
}

/**
 * Shared 4 underline slots rendered in the authentic PhonePe UPI PIN style.
 * Backed by a real numeric input so physical keyboards and paste work naturally.
 */
function PinSlots({
  value,
  show,
  disabled,
  autoFocus,
  size = "md",
  onChange,
  onEnter,
  ariaLabel,
}: {
  value: string;
  show: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  size?: "sm" | "md" | "lg";
  onChange: (next: string) => void;
  onEnter?: () => void;
  ariaLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRef.current?.focus();
    }
  }, [autoFocus, disabled]);

  const slotDims =
    size === "lg"
      ? "h-13 w-11 rounded-t-lg bg-stone-50/90 border-b-[3px]"
      : size === "sm"
        ? "h-7 w-6 rounded-t-sm bg-stone-50/70 border-b-2"
        : "h-11 w-9 rounded-t-md bg-stone-50/80 border-b-[3px]";

  const slotGap =
    size === "lg" ? "gap-3.5" : size === "sm" ? "gap-1.5" : "gap-2.5";

  const digitSize =
    size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-xl";

  const dotSize =
    size === "lg" ? "h-3.5 w-3.5" : size === "sm" ? "h-2 w-2" : "h-3 w-3";

  const activeIndex = Math.min(value.length, 3);

  return (
    <div
      className={`relative inline-flex shrink-0 cursor-text items-center justify-center ${slotGap}`}
      onClick={() => inputRef.current?.focus()}
    >
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        autoComplete="off"
        data-lpignore="true"
        data-form-type="other"
        aria-label={ariaLabel ?? "4-digit PIN"}
        disabled={disabled}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(sanitizePin(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter && value.length === 4) {
            e.preventDefault();
            onEnter();
          }
        }}
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />

      {[0, 1, 2, 3].map((idx) => {
        const char = value[idx];
        const isActive =
          focused && !disabled && (idx === activeIndex || (idx === 3 && value.length === 4));

        return (
          <div
            key={idx}
            aria-hidden="true"
            className={`relative flex ${slotDims} items-center justify-center transition-colors ${
              isActive
                ? "border-[#7c9a4d] bg-[#f2f6ea]/70"
                : char
                  ? "border-[#121312]"
                  : "border-stone-300"
            }`}
          >
            {char ? (
              show ? (
                <span
                  className={`font-mono ${digitSize} font-bold tracking-tight text-[#121312]`}
                >
                  {char}
                </span>
              ) : (
                <span className={`${dotSize} rounded-full bg-[#121312]`} />
              )
            ) : isActive ? (
              <span
                className={`${
                  size === "sm" ? "h-3.5" : "h-5"
                } w-[2px] animate-pulse rounded-full bg-[#7c9a4d]`}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

const KEYPAD_DIGITS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];

/**
 * Full PhonePe-style 4-digit PIN entry panel with Back button, Eye show/hide toggle,
 * underline digit slots, and 3x4 touch numeric keypad with Backspace and Confirm.
 */
export function PhonePePinPad({
  value,
  onChange,
  onSubmit,
  onBack,
  title = "Enter 4-Digit PIN",
  subtitle,
  submitting = false,
  error,
  submitLabel,
  backLabel = "Back",
  autoFocus = true,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onBack?: () => void;
  title?: string;
  subtitle?: string;
  submitting?: boolean;
  error?: string | null;
  submitLabel?: string;
  backLabel?: string;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);

  const handleDigit = (digit: string) => {
    if (submitting) return;
    if (value.length >= 4) return;
    onChange(sanitizePin(value + digit));
  };

  const handleBackspace = () => {
    if (submitting || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  const canSubmit = value.length === 4 && !submitting;

  return (
    <div className="space-y-5">
      {/* Top header with Back button */}
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
        {onBack ? (
          <button
            type="button"
            disabled={submitting}
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-stone-600 transition hover:bg-stone-100 hover:text-[#121312] disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            {backLabel}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setShow((prev) => !prev)}
          aria-label={show ? "Hide PIN" : "Show PIN"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#fafaf8] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-stone-700 transition hover:border-[#cde0ad] hover:bg-[#f2f6ea] hover:text-[#536c2c]"
        >
          {show ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              Hide
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              Show
            </>
          )}
        </button>
      </div>

      {/* Title & PIN slots */}
      <div className="flex flex-col items-center text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5a5f58]">
          {title}
        </p>
        {subtitle && (
          <p className="mt-1 max-w-xs truncate text-xs font-medium text-stone-500">
            {subtitle}
          </p>
        )}

        <div className="mt-4">
          <PinSlots
            value={value}
            show={show}
            disabled={submitting}
            autoFocus={autoFocus}
            size="lg"
            onChange={onChange}
            onEnter={() => {
              if (canSubmit) onSubmit();
            }}
            ariaLabel={title}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* 3x4 PhonePe-style Numeric Keypad */}
      <div className="rounded-2xl border border-stone-200 bg-[#fafaf8] p-2.5">
        <div className="grid grid-cols-3 gap-2">
          {KEYPAD_DIGITS.flat().map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={submitting}
              onClick={() => handleDigit(digit)}
              className="flex h-12 items-center justify-center rounded-xl bg-white font-mono text-xl font-bold text-[#121312] shadow-2xs transition hover:bg-stone-100 active:scale-95 disabled:opacity-50"
            >
              {digit}
            </button>
          ))}

          {/* Backspace button */}
          <button
            type="button"
            disabled={submitting || value.length === 0}
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="flex h-12 items-center justify-center rounded-xl bg-stone-100 text-stone-700 transition hover:bg-stone-200 active:scale-95 disabled:opacity-40"
          >
            <Delete className="h-5 w-5" />
          </button>

          {/* Digit 0 */}
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDigit("0")}
            className="flex h-12 items-center justify-center rounded-xl bg-white font-mono text-xl font-bold text-[#121312] shadow-2xs transition hover:bg-stone-100 active:scale-95 disabled:opacity-50"
          >
            0
          </button>

          {/* Confirm / Check button */}
          <button
            type="button"
            disabled={!canSubmit}
            onClick={onSubmit}
            aria-label={submitLabel ?? "Confirm PIN"}
            className={`flex h-12 items-center justify-center rounded-xl font-bold text-white transition active:scale-95 disabled:cursor-not-allowed ${
              canSubmit
                ? "bg-[#7c9a4d] shadow-xs hover:bg-[#648237]"
                : "bg-stone-300 text-stone-100"
            }`}
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Check className="h-5 w-5 stroke-[2.75]" />
            )}
          </button>
        </div>
      </div>

      {submitLabel && (
        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmit}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121312] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Compact inline PhonePe-style 4-digit PIN field for forms (Signup, Profile, Team).
 * Features 4 underline slots, Eye toggle, Backspace button, and a Keypad popup trigger.
 */
export function PhonePePinField({
  value,
  onChange,
  label,
  required = false,
  disabled = false,
  helperText,
  modalTitle = "Enter 4-Digit PIN",
  modalSubtitle,
}: {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
  modalTitle?: string;
  modalSubtitle?: string;
}) {
  const [show, setShow] = useState(false);
  const [padOpen, setPadOpen] = useState(false);

  return (
    <div>
      {label && (
        <label className="mb-1.5 block text-xs font-semibold text-stone-700">
          {label} {required ? "*" : ""}
        </label>
      )}

      <div className="flex h-10.5 items-center justify-between gap-1.5 overflow-hidden rounded-lg border border-stone-300 bg-white px-2.5 transition focus-within:border-[#7c9a4d] focus-within:ring-2 focus-within:ring-[#7c9a4d]/15">
        <PinSlots
          value={value}
          show={show}
          disabled={disabled}
          size="sm"
          onChange={onChange}
          ariaLabel={label ?? "4-digit PIN"}
        />

        <div className="flex shrink-0 items-center gap-0.5 border-l border-stone-200 pl-1.5">
          <button
            type="button"
            disabled={disabled || value.length === 0}
            onClick={() => onChange(value.slice(0, -1))}
            title="Backspace"
            aria-label="Delete last digit"
            className="rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 disabled:opacity-35"
          >
            <Delete className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => setShow((prev) => !prev)}
            title={show ? "Hide PIN" : "Show PIN"}
            aria-label={show ? "Hide PIN" : "Show PIN"}
            className="rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 disabled:opacity-40"
          >
            {show ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => setPadOpen(true)}
            title="Open PIN keypad"
            aria-label="Open PIN keypad"
            className="rounded-md p-1 text-[#648237] transition hover:bg-[#f2f6ea] disabled:opacity-40"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {helperText && (
        <p className="mt-1 text-[11px] text-stone-500">{helperText}</p>
      )}

      {padOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setPadOpen(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPadOpen(false)}
              aria-label="Close PIN keypad"
              className="sr-only"
            >
              <X className="h-4 w-4" />
            </button>
            <PhonePePinPad
              value={value}
              onChange={onChange}
              onBack={() => setPadOpen(false)}
              onSubmit={() => setPadOpen(false)}
              title={modalTitle}
              subtitle={modalSubtitle}
              backLabel="Back"
              submitLabel="Done"
            />
          </div>
        </div>
      )}
    </div>
  );
}
