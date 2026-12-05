'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export type ThemedSelectOption<T extends string | number = string> = {
  value: T;
  label: string;
};

interface ThemedSelectProps<T extends string | number = string> {
  value: T;
  onChange: (value: T) => void;
  options: ThemedSelectOption<T>[];
  variant?: 'dark' | 'light';
  accent?: 'default' | 'pink';
  size?: 'sm' | 'md';
  rounded?: 'lg' | 'xl' | 'full';
  ariaLabel?: string;
  className?: string;
  menuAlign?: 'left' | 'right';
}

export default function ThemedSelect<T extends string | number = string>({
  value,
  onChange,
  options,
  variant = 'dark',
  accent = 'default',
  size = 'md',
  rounded = 'xl',
  ariaLabel,
  className = '',
  menuAlign = 'left',
}: ThemedSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const computeDirection = useCallback(() => {
    if (!rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow);
  }, []);

  const toggleOpen = () => {
    if (!isOpen) {
      computeDirection();
      setHighlightedIdx(selectedIndex >= 0 ? selectedIndex : 0);
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (highlightedIdx >= 0 && options[highlightedIdx]) {
          e.preventDefault();
          onChange(options[highlightedIdx].value);
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, highlightedIdx, options, onChange]);

  // Scroll active item into view when opened
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector('[data-selected="true"]') as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen]);

  const roundedCls =
    rounded === 'full' ? 'rounded-full' : rounded === 'lg' ? 'rounded-lg' : 'rounded-xl';

  const sizeCls =
    size === 'sm' ? 'px-2.5 py-1.5 text-xs gap-1.5' : 'px-3.5 py-2.5 text-sm gap-2';

  const triggerTheme =
    variant === 'dark'
      ? accent === 'pink'
        ? `bg-brand-pink/15 text-white border ${
            isOpen
              ? 'border-brand-pink ring-2 ring-brand-pink/30'
              : 'border-brand-pink/40 hover:border-brand-pink'
          }`
        : `bg-black/50 text-white border ${
            isOpen
              ? 'border-brand-pink ring-2 ring-brand-pink/25'
              : 'border-white/20 hover:border-brand-pink/60'
          }`
      : `bg-white text-brand-dark border ${
          isOpen
            ? 'border-brand-pink ring-2 ring-brand-pink/20'
            : 'border-gray-200 hover:border-brand-pink/50'
        }`;

  const menuTheme =
    variant === 'dark'
      ? 'bg-[#160f15] border border-brand-pink/30 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_0_1px_rgba(254,4,198,0.15)]'
      : 'bg-white border border-gray-200 shadow-[0_20px_45px_rgba(20,16,19,0.14)]';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={`w-full flex items-center justify-between font-black transition-all outline-none cursor-pointer ${roundedCls} ${sizeCls} ${triggerTheme}`}
      >
        <span className="truncate">{selectedOption?.label ?? String(value)}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-brand-pink' : variant === 'dark' ? 'text-white/60' : 'text-gray-400'
          }`}
        />
      </button>

      {isOpen && (
        <div
          ref={listRef}
          role="listbox"
          className={`absolute ${menuAlign === 'right' ? 'right-0' : 'left-0'} ${
            openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
          } min-w-full w-max max-w-[min(280px,85vw)] max-h-64 overflow-y-auto rounded-2xl p-1.5 z-[90] ${menuTheme}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIdx;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected ? 'true' : undefined}
                onMouseEnter={() => setHighlightedIdx(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                  size === 'sm' ? 'text-xs' : 'text-sm'
                } ${
                  isSelected
                    ? 'bg-brand-pink text-white font-black shadow-sm shadow-brand-pink/30'
                    : variant === 'dark'
                      ? isHighlighted
                        ? 'bg-white/10 text-white font-bold'
                        : 'text-white/80 hover:bg-white/10 hover:text-white font-bold'
                      : isHighlighted
                        ? 'bg-brand-pink/10 text-brand-dark font-bold'
                        : 'text-brand-dark/80 hover:bg-gray-100 hover:text-brand-dark font-bold'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0 stroke-[3]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
