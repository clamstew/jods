import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import sizes from "../../bench/sizes.json";

/** Measured sizes in bytes. `node scripts/sizes/write.mjs` writes them. */
export { sizes };

/** Writes bytes as "4.95 kB", in Spanish "4,95 kB", in French "4,95 ko". */
export function useFormatSize(): (bytes: number) => string {
  const { currentLocale } = useDocusaurusContext().i18n;
  const byte = currentLocale === "fr" ? "o" : "B";
  return (bytes) => {
    if (bytes < 1000) return `${bytes} ${byte}`;
    const number = (bytes / 1000).toFixed(2);
    return `${currentLocale === "en" ? number : number.replace(".", ",")} k${byte}`;
  };
}
