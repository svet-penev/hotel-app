// Kept free of imports so both the database schema and client code can use it.
export const LOCALES = ["en", "bg", "ro"] as const;
export type Locale = (typeof LOCALES)[number];
