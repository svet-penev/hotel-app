import { useEffect, useRef, useState } from "react";

/**
 * Real footage that plays like a GIF: muted, looping, inline. Videos are far
 * smaller and sharper than GIFs of the same clip. For visitors who ask for
 * reduced motion they stay on their first frame.
 *
 * Clips live in public/videos (see CREDITS.md there).
 */

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Several clips, one after another, with a slow cross-fade between them. */
export function VideoReel({
  clips,
  seconds = 8,
  className = "",
}: {
  clips: string[];
  seconds?: number;
  className?: string;
}) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    if (prefersReducedMotion()) {
      refs.current.forEach((video) => video?.pause());
      return;
    }
    const timer = window.setInterval(() => setActive((i) => (i + 1) % clips.length), seconds * 1000);
    return () => window.clearInterval(timer);
  }, [clips.length, seconds]);

  // Start the incoming clip from the top; pause the others once they have faded out
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const incoming = refs.current[active];
    if (incoming) {
      incoming.currentTime = 0;
      incoming.play().catch(() => {});
    }
    const pause = window.setTimeout(() => {
      refs.current.forEach((video, i) => i !== active && video?.pause());
    }, 2200);
    return () => window.clearTimeout(pause);
  }, [active]);

  return (
    // Position it with className (e.g. "absolute inset-0"); the clips fill it
    <div className={`overflow-hidden bg-night ${className || "relative"}`}>
      {clips.map((src, i) => (
        <video
          key={src}
          ref={(el) => {
            refs.current[i] = el;
          }}
          src={src}
          muted
          loop
          playsInline
          autoPlay={i === 0}
          preload={i === 0 ? "auto" : "metadata"}
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[2000ms] ease-in-out ${
            i === active ? "opacity-100" : "opacity-0"
          }`}
        />
      ))}
    </div>
  );
}

/** One short clip that plays while it is on screen. */
export function VideoClip({ src, className = "" }: { src: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || prefersReducedMotion()) return;
    const observer = new IntersectionObserver(
      ([entry]) => (entry.isIntersecting ? video.play().catch(() => {}) : video.pause()),
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      className={`bg-night object-cover ${className}`}
    />
  );
}
