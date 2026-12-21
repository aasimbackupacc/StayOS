"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "Select...",
  icon,
  size = "md",
  variant = "default",
  searchable,
  disabled = false,
  id,
  ariaLabel,
  className = "",
  menuClassName = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  icon?: ReactNode;
  size?: "sm" | "md" | "lg";
  variant?: "default" | "embedded";
  searchable?: boolean;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    placeAbove: boolean;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const showSearch = searchable ?? options.length > 10;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const estimatedHeight = Math.min(280, options.length * 36 + 56);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const minWidth = Math.max(rect.width, 190);
    const maxLeft = Math.max(8, window.innerWidth - minWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    setMenuPos({
      top: placeAbove ? rect.top - 6 : rect.bottom + 6,
      left,
      width: minWidth,
      placeAbove,
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    function handleViewportChange() {
      updatePosition();
    }

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updatePosition]);

  const sizeClass =
    size === "sm"
      ? "h-8 px-2.5 text-xs"
      : size === "lg"
      ? "h-10 px-3.5 text-sm"
      : "h-9 px-3 text-xs";

  const triggerStyle =
    variant === "embedded"
      ? "h-full bg-[#fafaf8] px-2.5 text-xs font-semibold text-[#121312] hover:bg-stone-100/80"
      : `${sizeClass} rounded-xl border bg-white font-semibold shadow-2xs ${
          open
            ? "border-[#648237] ring-1 ring-[#648237]/20 text-[#121312]"
            : "border-stone-300 text-[#121312] hover:border-stone-400"
        }`;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          if (disabled) return;
          setQuery("");
          setOpen((o) => !o);
        }}
        className={`inline-flex items-center justify-between gap-2 text-left transition outline-none disabled:cursor-not-allowed disabled:opacity-50 ${triggerStyle} ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0">{icon}</span>}
          <span
            className={`truncate ${
              selectedOption ? "text-[#121312]" : "text-stone-400"
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-stone-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: "fixed",
              top: menuPos.placeAbove ? undefined : menuPos.top,
              bottom: menuPos.placeAbove
                ? window.innerHeight - menuPos.top
                : undefined,
              left: menuPos.left,
              minWidth: menuPos.width,
              maxWidth: "min(92vw, 340px)",
            }}
            className={`z-[9999] rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl ${menuClassName}`}
          >
            {showSearch && (
              <div className="mb-1.5 border-b border-stone-100 pb-1.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search..."
                    autoFocus
                    className="h-8 w-full rounded-xl border border-stone-200 bg-[#fafaf8] pr-2.5 pl-8 text-xs font-medium text-[#121312] outline-none focus:border-[#648237] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div className="max-h-60 space-y-0.5 overflow-y-auto">
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-2 text-center text-xs text-stone-400">
                  No options found
                </p>
              ) : (
                filteredOptions.map((opt) => {
                  const isActive = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      disabled={opt.disabled}
                      onClick={() => {
                        if (opt.disabled) return;
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        isActive
                          ? "bg-[#f2f6ea] font-bold text-[#496027]"
                          : "font-medium text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isActive && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#496027]" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
