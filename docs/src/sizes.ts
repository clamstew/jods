import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import sizes from "../../bench/sizes.json";
import { formatSize } from "../../scripts/sizes/text.mjs";

/** Measured sizes in bytes. `node scripts/sizes/write.mjs` writes them. */
export { sizes };

/** Writes bytes as "3.32 kB", in Spanish "3,32 kB", in French "3,32 ko". */
export function useFormatSize(): (bytes: number) => string {
  const { currentLocale } = useDocusaurusContext().i18n;
  return (bytes) => formatSize(bytes, currentLocale);
}
