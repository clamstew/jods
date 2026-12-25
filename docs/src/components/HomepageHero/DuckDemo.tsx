import React, { useCallback, useEffect, useRef, useState } from "react";
import { useAnimationState } from "../AnimationPauseControl";
import { createDemo, show, type Request } from "./demo";
import PartyAccents from "../V5Celebration/PartyAccents";
import DuckDesk from "./DuckDesk";
import DuckStage from "./DuckStage";
import styles from "./DuckDemo.module.css";

interface Props {
  announce: (text: string) => void;
}

export default function DuckDemo({ announce }: Props): React.ReactElement {
  const [demo] = useState(createDemo);
  const { isPaused: still } = useAnimationState();
  /** The visitor asked for something. Until then, a screen reader hears nothing. */
  const asked = useRef(false);
  const [begun, setBegun] = useState(false);
  const line = useRef<HTMLParagraphElement>(null);

  useEffect(
    () =>
      demo.set({
        instant: still,
        idle: (code) => {
          if (asked.current) announce(`${code} pip ${show(demo.pip)}, duck ${show(demo.duck)}`);
        },
      }),
    [demo, still, announce]
  );
  useEffect(() => demo.stop, [demo]);

  const ask = useCallback(
    (request: Request) => {
      asked.current = true;
      setBegun(true);
      demo.ask(request);
    },
    [demo]
  );

  // Taps from before React was there. plugins/before-paint.ts kept them.
  useEffect(() => {
    const page = window as { earlyTaps?: Event[] };
    const taps = page.earlyTaps ?? [];
    page.earlyTaps = undefined;
    // A tap still on its way (its phase is not 0) woke React up, and React handles that one itself.
    for (const tap of taps) if (tap.eventPhase === 0) tap.target!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }, []);

  // The duck does one line by itself, so the header shows what it is for. On a phone the line
  // is below the first screen, so the duck waits until it can be seen.
  useEffect(() => {
    if (begun || still || !line.current) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The bar at the bottom of a phone's browser lies over the page.
    const bar = window.matchMedia("(pointer: coarse)").matches ? 90 : 0;
    const observer = new IntersectionObserver((entries) => {
      clearTimeout(timer);
      if (!entries[entries.length - 1].isIntersecting) return;
      timer = setTimeout(() => {
        setBegun(true);
        demo.ask("feed");
      }, 2200);
    }, { rootMargin: `0px 0px -${bar}px 0px`, threshold: 1 });
    observer.observe(line.current);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [demo, begun, still]);

  return (
    <div className={styles.demo}>
      {/* Sibling of [data-scene]: handover tests screenshot the stage node alone. */}
      <PartyAccents />
      <DuckStage demo={demo} still={still} ask={ask} />
      <DuckDesk demo={demo} ask={ask} line={line} />
    </div>
  );
}
