import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/**
 * A section that folds away behind a bar and drops down when clicked.
 * Built on <details>, so it opens and closes without JavaScript too.
 * Links to `#id` (e.g. "Check free dates") open it.
 */
export function DropPanel({
  id,
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  id: string;
  title: string;
  /** A short line under the title, e.g. the chosen dates */
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const openIt = () => {
      if (details.current) details.current.open = true;
    };
    if (location.hash === `#${id}`) openIt();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.(`a[href$="#${id}"]`);
      if (link) openIt();
    };
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", () => location.hash === `#${id}` && openIt());
    return () => document.removeEventListener("click", onClick);
  }, [id]);

  return (
    <details ref={details} id={id} open={defaultOpen} className="drop group scroll-mt-24">
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-brand-700/40 text-brand-700">
          <Icon name="calendar" className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="heading block text-2xl">{title}</span>
          {summary && <span className="mt-0.5 block font-print text-[15px] italic text-ink/65">{summary}</span>}
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/20 text-ink/70 transition group-open:rotate-180">
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <div className="border-t border-ink/15 px-4 pb-5 pt-4 sm:px-6">{children}</div>
    </details>
  );
}
