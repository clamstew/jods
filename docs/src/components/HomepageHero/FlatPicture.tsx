import React, { useRef } from "react";
import { translate } from "@docusaurus/Translate";
import { CHEEKS, type Demo } from "./demo";
import { useStore } from "./useStore";
import squirrel from "./img/squirrel.webp";
import duckPicture from "./img/duck.webp";
import styles from "./DuckDemo.module.css";

/** The parts of the duck picture that can change color. */
const HOOD =
  "M192,7 231,11 254,18 270,26 288,38 304,53 322,81 326,92 326,115 324,118 317,119 321,147 320,176 312,196 295,214 261,214 261,208 271,196 279,180 279,139 268,108 249,84 223,62 190,48 172,44 152,44 132,48 119,54 104,66 99,67 95,77 88,77 89,65 94,54 118,30 155,13Z";
const HOODIE =
  "M306,208 318,209 345,237 361,265 374,304 377,346 374,362 368,371 368,379 373,381 373,392 365,408 347,422 332,422 332,399 323,398 322,380 317,370 307,359 292,352 269,349 261,349 246,357 238,357 223,282 216,272 209,270 88,266 89,255 97,242 107,233 122,232 123,225 143,225 177,252 187,252 243,224 256,213 259,213 261,209 303,210Z";
const COLORS: Record<string, string> = { teal: "#0fa3b8", violet: "#8b3df0" };
const FEATHERS = "#8f6350";

/** The mascots as a picture. It follows the same stores as the 3D scene. */
export default function FlatPicture({ demo }: { demo: Demo }): React.ReactElement {
  const pip = useStore(demo.pip);
  const duck = useStore(demo.duck);
  const cloth = COLORS[duck.hoodie];
  const hood = duck.hood ? cloth : FEATHERS;

  return (
    <svg
      className={styles.picture}
      viewBox="0 0 880 470"
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label={translate({
        id: "homepage.duck.picture",
        message: "Pip the squirrel holds a block with curly braces. Dewey the duck types on a laptop.",
        description: "Description of the homepage mascots for screen readers",
      })}
    >
      <Hop when={`${pip.mood} ${pip.acorns}`}>
        <image href={squirrel} x="0" y="32" width="398" height="434" />
        {pip.mood === "sleepy" && <ClosedEyes />}
        {Array.from({ length: Math.min(pip.acorns, CHEEKS + 1) }, (_, i) => (
          <g key={i} transform={`translate(${26 + i * 52} 404)`}>
            <Acorn />
          </g>
        ))}
      </Hop>
      {/* The place has its own element: while an animation moves an element, it ignores its transform attribute. */}
      <g transform="translate(391 8)">
        <Hop when={`${duck.hoodie} ${duck.hood}`}>
          <image href={duckPicture} width="489" height="458" />
          {hood && <path className={styles.tint} d={HOOD} fill={hood} />}
          {cloth && <path className={styles.tint} d={HOODIE} fill={cloth} />}
        </Hop>
      </g>
    </svg>
  );
}

/** Hops each time `when` changes, but not when the page opens. */
function Hop({ when, children }: { when: string; children: React.ReactNode }) {
  const first = useRef(when);
  const changed = useRef(false);
  if (when !== first.current) changed.current = true;
  return (
    <g key={when} className={changed.current ? styles.zoom : undefined}>
      {children}
    </g>
  );
}

function ClosedEyes() {
  return (
    <g transform="translate(0 32)" stroke="#1f1916" strokeWidth="7" strokeLinecap="round">
      <g fill="#c25322" stroke="none">
        <ellipse cx="272" cy="132" rx="16" ry="23" />
        <ellipse cx="349" cy="126" rx="15" ry="22" />
      </g>
      <path d="M257 134q15 13 30 0M335 128q14 13 28 0" fill="none" />
      <g fill="#1f1916" stroke="none" fontFamily="var(--jods-font-display)" fontWeight="800">
        <text x="400" y="52" fontSize="44">z</text>
        <text x="428" y="14" fontSize="60">z</text>
      </g>
    </g>
  );
}

function Acorn() {
  return (
    <g stroke="#1f1916" strokeWidth="5" strokeLinejoin="round">
      <path d="M5 20c0 20 10 30 17 34 7-4 17-14 17-34z" fill="#d98b3a" />
      <path d="M22 6V-3" strokeLinecap="round" />
      <path d="M1 22C1 10 11 5 22 5s21 5 21 17z" fill="#7a4a2b" />
    </g>
  );
}
