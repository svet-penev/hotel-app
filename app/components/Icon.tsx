// Small line icons (24×24, stroke = currentColor), so the site needs no icon library.
const PATHS = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  wifi: "M2.5 9a14 14 0 0119 0M5.5 12.5a9.5 9.5 0 0113 0M8.7 16a5 5 0 016.6 0M12 19.5h.01",
  kitchen: "M7 3v8M4.5 3v5a2.5 2.5 0 005 0V3M7 11v10M17 21V3c-2.2 0-3.5 2.5-3.5 6.5V14H17",
  snowflake: "M12 2v20M4.3 7l15.4 10M4.3 17L19.7 7M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5",
  parking: "M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zM9.5 17V7h3.5a3 3 0 010 6H9.5",
  balcony: "M3 12h18M5 12v9M9.5 12v9M14.5 12v9M19 12v9M3 21h18M7 12V5a2 2 0 012-2h6a2 2 0 012 2v7",
  users: "M16 20v-1.5a3.5 3.5 0 00-3.5-3.5h-5A3.5 3.5 0 004 18.5V20M10 11.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM20 20v-1.5a3.5 3.5 0 00-2.5-3.35M15.5 4.65a3.5 3.5 0 010 6.7",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  shield: "M12 21s7.5-3.2 7.5-9.5V5.5L12 3 4.5 5.5v6C4.5 17.8 12 21 12 21zM9 12l2 2 4-4",
  tag: "M3 12V4a1 1 0 011-1h8l9 9-9 9-9-9zM7.5 7.5h.01",
  key: "M8 12.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM11.2 11.2L20.5 20.5M15.5 15.5l2.5-2.5M18 18l2.5-2.5",
  calendar: "M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 10h18M8 3v4M16 3v4M9 15l2 2 4-4",
  arrowLeft:"M19 12H5M11 18l-6-6 6-6",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

// Amenities are free text in three languages; pick an icon by keyword.
const AMENITY_ICONS: [RegExp, IconName][] = [
  [/wi-?fi|интернет|internet/i, "wifi"],
  [/kitchen|кухн|bucătări|bucatari/i, "kitchen"],
  [/air|климат|aer condi/i, "snowflake"],
  [/parking|паркинг|parcare/i, "parking"],
  [/balcon|балкон/i, "balcony"],
];

export function amenityIcon(text: string): IconName {
  return AMENITY_ICONS.find(([re]) => re.test(text))?.[1] ?? "check";
}
