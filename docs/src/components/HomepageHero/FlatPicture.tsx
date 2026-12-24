import React, { useEffect, useState } from "react";
import Head from "@docusaurus/Head";
import { translate } from "@docusaurus/Translate";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { CHEEKS, type Demo, type Request } from "./demo";
import places from "./places.json";
import { useStore } from "./useStore";
import styles from "./DuckDemo.module.css";

interface Props {
  demo: Demo;
  /** The 3D scene is in front of it. */
  covered: boolean;
  ask: (request: Request) => void;
}

/**
 * Pictures of the 3D scene in its first pose, so nothing jumps when the scene takes over.
 * They follow the same stores. `node scripts/duck-pictures/make.mjs` makes them again.
 */
export default function FlatPicture({ demo, covered, ask }: Props): React.ReactElement {
  const pip = useStore(demo.pip);
  const duck = useStore(demo.duck);
  const folder = useBaseUrl("/img/duck/");
  const full = pip.acorns > CHEEKS;
  const stump = `${folder}stump.webp`;
  const squirrel = useLoaded(`${folder}pip-${full ? "full" : `${pip.mood}-${pip.acorns}`}.webp`, covered);
  const dewey = useLoaded(`${folder}duck-${duck.hoodie}-${duck.hood ? "hood" : "bare"}.webp`, covered);

  return (
    <div className={styles.picture}>
      <Head>
        {[stump, `${folder}pip-happy-2.webp`, `${folder}duck-slate-hood.webp`].map((href) => (
          <link key={href} rel="preload" as="image" type="image/webp" href={href} />
        ))}
      </Head>
      <svg
        viewBox={`0 0 ${places.view.width} ${places.view.height}`}
        preserveAspectRatio="xMidYMid meet"
        overflow="visible"
        role="img"
        aria-label={translate({
          id: "homepage.duck.picture",
          message: "Pip the squirrel holds a block with curly braces. Dewey the duck types on a laptop.",
          description: "Description of the homepage mascots for screen readers",
        })}
      >
        <image href={stump} {...places.stump} />
        {/* The same taps as in 3D. The buttons do this too, so a keyboard needs nothing here. */}
        <image href={squirrel} {...places.pip} data-early onClick={() => ask("feed")} />
        <image href={dewey} {...places.duck} data-early onClick={() => ask("hoodie")} />
      </svg>
    </div>
  );
}

/** The newest address whose picture has arrived, so there is never a gap. */
function useLoaded(address: string, covered: boolean): string {
  const [shown, setShown] = useState(address);
  useEffect(() => {
    if (covered || address === shown) return undefined;
    const image = new Image();
    image.onload = () => setShown(address);
    image.src = address;
    return () => {
      image.onload = null;
    };
  }, [address, shown, covered]);
  return shown;
}
