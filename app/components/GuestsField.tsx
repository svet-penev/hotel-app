import { useEffect, useId, useState } from "react";
import { Icon } from "~/components/Icon";

/**
 * A guest counter with − and + buttons, limited to `max`. Trying to go past
 * the limit shows a small pop-up explaining it. The value is sent with the
 * surrounding form as `name`.
 */
export function GuestsField({
  name = "guests",
  label,
  defaultValue,
  max,
  messages,
}: {
  name?: string;
  label: string;
  defaultValue: number;
  max: number;
  messages: { limitTitle: string; limitText: string; maxNote: string; fewer: string; more: string; close: string };
}) {
  const clamp = (n: number) => Math.min(max, Math.max(1, Math.round(n) || 1));
  const [value, setValue] = useState(() => clamp(defaultValue));
  const [showLimit, setShowLimit] = useState(false);
  const id = useId();

  // A new search or page can bring a new default
  useEffect(() => setValue(clamp(defaultValue)), [defaultValue, max]);

  // The pop-up closes by itself after a few seconds
  useEffect(() => {
    if (!showLimit) return;
    const timer = window.setTimeout(() => setShowLimit(false), 4000);
    return () => window.clearTimeout(timer);
  }, [showLimit]);

  // Reaching the limit, or pressing + at it, shows the warning
  const more = () => {
    const next = Math.min(max, value + 1);
    setValue(next);
    if (next >= max) setShowLimit(true);
  };
  const atMax = value >= max;
  const fewer = () => {
    setShowLimit(false);
    setValue(clamp(value - 1));
  };

  const stepButton =
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/20 text-lg leading-none text-ink transition hover:bg-mustard-soft disabled:opacity-35 disabled:hover:bg-transparent";

  return (
    <div className="relative">
      <span className="label px-1" id={`${id}-label`}>{label}</span>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        className="input flex items-center justify-between gap-1 px-1.5 py-[5px]"
      >
        <button type="button" onClick={fewer} disabled={value <= 1} aria-label={messages.fewer} className={stepButton}>
          −
        </button>
        <output aria-live="polite" className="min-w-6 text-center font-sans text-base font-semibold text-ink">
          {value}
        </output>
        <button
          type="button"
          onClick={more}
          aria-label={messages.more}
          aria-disabled={atMax}
          className={`${stepButton} ${atMax ? "cursor-not-allowed opacity-35 hover:bg-transparent" : ""}`}
        >
          +
        </button>
      </div>
      <input type="hidden" name={name} value={value} />
      {atMax && (
        <p className="absolute left-1 top-full mt-1 whitespace-nowrap font-sans text-[11px] font-semibold text-brand-600">
          {messages.maxNote}
        </p>
      )}

      {showLimit && (
        <div
          role="alert"
          className="a-rise absolute bottom-full right-0 z-50 mb-3 w-64 rounded-2xl border border-mustard/50 bg-night p-4 pr-9 text-left text-paper shadow-lift"
        >
          <p className="flex items-center gap-2 font-sans text-sm font-semibold text-ember">
            <Icon name="users" className="h-4.5 w-4.5" />
            {messages.limitTitle}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-paper/85">{messages.limitText}</p>
          <button
            type="button"
            onClick={() => setShowLimit(false)}
            aria-label={messages.close}
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-paper/70 transition hover:bg-white/10 hover:text-paper"
          >
            ×
          </button>
          {/* Little arrow pointing at the field */}
          <span className="absolute -bottom-1.5 right-6 h-3 w-3 rotate-45 border-b border-r border-mustard/50 bg-night" />
        </div>
      )}
    </div>
  );
}
