import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import sizes from "../../bench/sizes.json";
import { formatSize } from "../../scripts/sizes/text.mjs";

/** Measured sizes in bytes. `node scripts/sizes/write.mjs` writes them. */
export { sizes };

/** Writes bytes as "4.95 kB", in Spanish "4,95 kB", in French "4,95 ko". */
export function useFormatSize(): (bytes: number) => string {
  const { currentLocale } = useDocusaurusContext().i18n;
  return (bytes) => formatSize(bytes, currentLocale);
}
