import React, { useEffect, useRef, useState } from "react";
import Translate, { translate } from "@docusaurus/Translate";
import type { Bubble, Demo, Request } from "./demo";
import FlatPicture from "./FlatPicture";
import { canShowScene } from "./canShowScene";
import { dropPrepared, rememberWarm, waitForWarm } from "./scene/ready";
import { useStore } from "./useStore";
import styles from "./DuckDemo.module.css";

interface Props {
  demo: Demo;
  still: boolean;
  ask: (request: Request) => void;
}

/** A flat picture first. The 3D scene takes its place when it has loaded. */
export default function DuckStage({ demo, still, ask }: Props): React.ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [turned, setTurned] = useState(false);
  const { bubble } = useStore(demo.screen);

  useEffect(() => {
    if (still || !canShowScene()) return undefined;
    let left = false;
    let stop: (() => void) | undefined;
    // Compile shaders on this canvas while the flat picture is still up.
    rememberWarm(
      import(/* webpackChunkName: "duck-warm" */ "./scene/warm").then(({ warmScene }) => {
        if (!left && host.current) warmScene(host.current);
      })
    );
    // Without its graphics card, the scene stops and the picture is back.
    function lost() {
      stop?.();
      stop = undefined;
      setLive(false);
    }
    async function load() {
      try {
        const loading = import(/* webpackChunkName: "duck-scene" */ "./scene");
        await waitForWarm();
        const { startScene } = await loading;
        if (left || !host.current) return;
        stop = startScene(host.current, demo, {
          ask,
          lost,
          shown: () => setLive(true),
          turned: () => setTurned(true),
        });
      } catch {
        // The picture stays, and it follows the same stores.
      }
    }
    // Text, buttons and picture come first: wait until the page has loaded.
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
    return () => {
      left = true;
      window.removeEventListener("load", load);
      stop?.();
      dropPrepared();
      setLive(false);
    };
  }, [demo, still, ask]);

  return (
    <div className={`${styles.stage} ${live ? styles.live : ""}`} data-scene={live ? "3d" : "flat"}>
      <FlatPicture demo={demo} covered={live} ask={ask} />
      <div ref={host} className={styles.canvas} aria-hidden="true" />
      {live && !turned && (
        <p className={styles.hint} aria-hidden="true">
          <Translate id="homepage.duck.drag" description="Small hint on the 3D mascots: pull or flick to spin them">
            Give us a spin
          </Translate>
        </p>
      )}
      {bubble && <SpeechBubble says={bubble} />}
    </div>
  );
}

function SpeechBubble({ says }: { says: Exclude<Bubble, ""> }) {
  const texts = {
    fed: translate({ id: "homepage.duck.says.fed", message: "One line. That was the whole update.", description: "The duck, after feeding the squirrel" }),
    full: translate({ id: "homepage.duck.says.full", message: "Mmmf.", description: "The squirrel, with far too many acorns in its cheeks" }),
    sorry: translate({ id: "homepage.duck.says.sorry", message: "Sorry. Winter came early.", description: "The squirrel, after sneezing out all its acorns" }),
    asleep: translate({ id: "homepage.duck.says.asleep", message: "Shh.", description: "The duck, when the squirrel falls asleep" }),
    awake: translate({ id: "homepage.duck.says.awake", message: "Is it spring yet?", description: "The squirrel, waking up" }),
    hoodOff: translate({ id: "homepage.duck.says.hoodOff", message: "Do not mention the hair.", description: "The duck, after taking the hood off" }),
    hoodOn: translate({ id: "homepage.duck.says.hoodOn", message: "Much better.", description: "The duck, after putting the hood back on" }),
    hoodie: translate({ id: "homepage.duck.says.hoodie", message: "Same duck. New hoodie.", description: "The duck, in a hoodie of another color" }),
  };
  const fromPip = says === "full" || says === "sorry" || says === "awake";
  return (
    <p className={`${styles.bubble} ${fromPip ? styles.fromPip : styles.fromDuck}`} aria-hidden="true">
      {texts[says]}
    </p>
  );
}
