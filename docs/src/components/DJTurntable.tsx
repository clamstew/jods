import React from "react";
import styles from "./DJTurntable.module.css";

interface DJTurntableProps {
  className?: string;
  width?: number;
  height?: number;
  color?: string;
  secondaryColor?: string;
  isSpinning?: boolean;
  recordColor?: string;
}

const DJTurntable: React.FC<DJTurntableProps> = ({
  className = "",
  width = 60,
  height = 60,
  color = "#c2410c",
  secondaryColor = "#0f5f73",
  isSpinning = true,
  recordColor = "#3d3228",
}) => {
  return (
    <span
      className={`${styles.root} ${isSpinning ? styles.spinning : ""} ${className}`.trim()}
    >
      <svg
        width={width}
        height={height}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Flat sticker palette — no gradients */}

        {/* DJ Console Base */}
        <rect x="5" y="85" width="110" height="30" rx="5" fill="#2b2118" />
        <rect x="10" y="90" width="100" height="20" rx="3" fill="#3d3228" />

        {/* Knobs and Sliders */}
        <rect x="15" y="95" width="4" height="10" rx="2" fill={color} />
        <rect x="25" y="95" width="4" height="10" rx="2" fill={secondaryColor} />
        <rect x="35" y="92" width="4" height="16" rx="2" fill={color} />
        <rect x="45" y="95" width="4" height="10" rx="2" fill={secondaryColor} />

        <circle cx="60" cy="100" r="3" fill="#ffd166" />

        <rect x="75" y="92" width="4" height="16" rx="2" fill={secondaryColor} />
        <rect x="85" y="95" width="4" height="10" rx="2" fill={color} />
        <rect x="95" y="92" width="4" height="16" rx="2" fill={secondaryColor} />
        <rect x="105" y="95" width="4" height="10" rx="2" fill={color} />

        {/* Turntable Platter */}
        <circle
          cx="60"
          cy="45"
          r="40"
          fill="#2b2118"
          stroke="#2b2118"
          strokeWidth="2"
        />
        <g className={styles.record}>
          <circle cx="60" cy="45" r="35" fill={recordColor} />
          <circle
            cx="60"
            cy="45"
            r="30"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="60"
            cy="45"
            r="25"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="60"
            cy="45"
            r="20"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="60"
            cy="45"
            r="15"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
          <circle
            cx="60"
            cy="45"
            r="10"
            stroke="#5b4a3c"
            strokeWidth="0.5"
            fill="none"
          />
        </g>

        {/* Record Label */}
        <g className={styles.label}>
          <circle
            cx="60"
            cy="45"
            r="8"
            fill="#1b1714"
            stroke={secondaryColor}
            strokeWidth="1.5"
          />
          <circle cx="60" cy="45" r="4" fill={secondaryColor} />
          <circle cx="60" cy="45" r="2" fill="#ffd166" />
        </g>

        {/* Tonearm */}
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
