import React from "react";

type LogoProps = {
  className?: string;
};

/** Official React atom mark — flat cyan, crisp in light and dark. */
export const ReactLogo: React.FC<LogoProps> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="-11.5 -10.23174 23 20.46348"
    className={className}
    role="img"
    aria-label="React"
    style={{ width: "24px", height: "24px" }}
  >
    <title>React</title>
    <circle r="2.05" fill="#61DAFB" />
    <g stroke="#61DAFB" strokeWidth="1" fill="none">
      <ellipse rx="11" ry="4.2" />
      <ellipse rx="11" ry="4.2" transform="rotate(60)" />
      <ellipse rx="11" ry="4.2" transform="rotate(120)" />
    </g>
  </svg>
);

/**
 * Official Preact hexagon symbol (preactjs branding):
 * purple #673AB8 hexagon, white orbital ellipses, white center dot.
 */
export const PreactLogo: React.FC<LogoProps> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="-256 -256 512 512"
    className={className}
    role="img"
    aria-label="Preact"
    style={{ width: "24px", height: "24px" }}
  >
    <title>Preact</title>
    <path
      d="M0,-256 221.7025033688164,-128 221.7025033688164,128 0,256 -221.7025033688164,128 -221.7025033688164,-128z"
      fill="#673AB8"
    />
    <ellipse
      cx="0"
      cy="0"
      rx="75"
      ry="196"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="16"
      transform="rotate(52.5)"
    />
    <ellipse
      cx="0"
      cy="0"
      rx="75"
      ry="196"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="16"
      transform="rotate(-52.5)"
    />
    <circle cx="0" cy="0" r="34" fill="#FFFFFF" />
  </svg>
);
