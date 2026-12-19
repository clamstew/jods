import React from "react";
import styles from "./DJTurntable.module.css";

interface DJTurntableProps {
  className?: string;
  width?: number | string;
  height?: number | string;
  color?: string;
  secondaryColor?: string;
  isSpinning?: boolean;
  recordColor?: string;
  /** When true, omit the mixer console (vinyl + tonearm only) for circular frames */
  vinylOnly?: boolean;
}

/**
 * Inline SVG turntable (flat fills, no gradients).
 * Vinyl spin uses a dedicated HTML wrapper centered on the platter so
 * WebKit/Safari get a reliable CSS rotate. A flat highlight + label notch
 * make the spin visible (concentric grooves alone look static).
 */
const DJTurntable: React.FC<DJTurntableProps> = ({
  className = "",
  width = 60,
  height = 60,
  color = "#c2410c",
  secondaryColor = "#0f5f73",
  isSpinning = true,
  recordColor = "#3d3228",
  vinylOnly = false,
}) => {
  const sizeStyle = {
    width: typeof width === "number" ? `${width}px` : width,
    height: typeof height === "number" ? `${height}px` : height,
  };

  // Vinyl-only: tight square crop centered on the platter (r=40 at 60,45)
  const viewBox = vinylOnly ? "16 2 88 88" : "0 0 120 120";

  return (
    <span
      className={`${styles.root} ${isSpinning ? styles.spinning : ""} ${
        vinylOnly ? styles.vinylOnly : ""
      } ${className}`.trim()}
      style={sizeStyle}
      data-testid="dj-turntable"
      data-spinning={isSpinning ? "true" : "false"}
      data-vinyl-only={vinylOnly ? "true" : "false"}
    >
      <svg
        className={styles.layer}
        viewBox={viewBox}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {!vinylOnly && (
          <>
            <rect x="5" y="85" width="110" height="30" rx="5" fill="#2b2118" />
            <rect x="10" y="90" width="100" height="20" rx="3" fill="#3d3228" />
            <rect x="15" y="95" width="4" height="10" rx="2" fill={color} />
            <rect
              x="25"
              y="95"
              width="4"
              height="10"
              rx="2"
              fill={secondaryColor}
            />
            <rect x="35" y="92" width="4" height="16" rx="2" fill={color} />
            <rect
              x="45"
              y="95"
              width="4"
              height="10"
              rx="2"
              fill={secondaryColor}
            />
            <circle cx="60" cy="100" r="3" fill="#ffd166" />
            <rect
              x="75"
              y="92"
              width="4"
              height="16"
              rx="2"
              fill={secondaryColor}
            />
            <rect x="85" y="95" width="4" height="10" rx="2" fill={color} />
            <rect
              x="95"
              y="92"
              width="4"
              height="16"
              rx="2"
              fill={secondaryColor}
            />
            <rect x="105" y="95" width="4" height="10" rx="2" fill={color} />
          </>
        )}

        <circle
          cx="60"
          cy="45"
          r="40"
          fill="#2b2118"
          stroke="#2b2118"
          strokeWidth="2"
        />
      </svg>

      <span className={styles.vinylWrap} data-testid="dj-vinyl">
        <svg
          viewBox="0 0 70 70"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <circle cx="35" cy="35" r="35" fill={recordColor} />
          <circle
            cx="35"
            cy="35"
            r="30"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="35"
            cy="35"
            r="25"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="35"
            cy="35"
            r="20"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="35"
            cy="35"
            r="15"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="35"
            cy="35"
            r="10"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />

          <path d="M35 2 L41 35 L29 35 Z" fill="#ffd166" opacity="0.28" />
          <rect
            x="43"
            y="31"
            width="6"
            height="8"
            rx="1"
            fill="#ffd166"
            opacity="0.9"
          />

          <circle
            cx="35"
            cy="35"
            r="8"
            fill="#1b1714"
            stroke={secondaryColor}
            strokeWidth="1.5"
          />
          <circle cx="35" cy="35" r="4" fill={secondaryColor} />
          <circle cx="35" cy="35" r="2" fill="#ffd166" />
        </svg>
      </span>

      <svg
        className={`${styles.layer} ${styles.tonearmLayer}`}
        viewBox={viewBox}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g className={styles.tonearm}>
          <path
            d="M85 20 L95 45 L90 47 L80 25 Z"
            fill="#2b2118"
            stroke={color}
            strokeWidth="1.5"
          />
          <circle cx="90" cy="47" r="2" fill={secondaryColor} />
        </g>
      </svg>
    </span>
  );
};

export default DJTurntable;
