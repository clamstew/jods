import React, { useCallback, useEffect, useState } from "react";
import { createDemo, show, type Request } from "./demo";
import DuckDesk from "./DuckDesk";
import DuckStage from "./DuckStage";
import { useStillPicture } from "./useStillPicture";
import styles from "./DuckDemo.module.css";

interface Props {
  announce: (text: string) => void;
}

export default function DuckDemo({ announce }: Props): React.ReactElement {
  const [demo] = useState(createDemo);
  const still = useStillPicture();
  const [asked, setAsked] = useState(false);

  useEffect(
    () =>
      demo.start({
        instant: still,
        idle: (code) => announce(`${code} pip ${show(demo.pip)}, duck ${show(demo.duck)}`),
      }),
    [demo, still, announce]
  );

  const ask = useCallback(
    (request: Request) => {
      setAsked(true);
      demo.ask(request);
    },
    [demo]
  );

  // The duck does one line by itself, so the header shows what it is for.
  useEffect(() => {
    if (asked || still) return undefined;
    const timer = setTimeout(() => ask("feed"), 2200);
    return () => clearTimeout(timer);
  }, [ask, asked, still]);

  return (
    <div className={styles.demo}>
      <DuckStage demo={demo} still={still} ask={ask} />
      <DuckDesk demo={demo} ask={ask} />
    </div>
  );
}
