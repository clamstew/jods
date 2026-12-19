import React, { CSSProperties, useEffect, useRef } from "react";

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

/**
 * Official Remix R logomark (Simple Icons / remix.run).
 * Uses currentColor so light mode is ink and dark mode is light.
 */
export const RemixLogo: React.FC<LogoProps> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    className={`${className || ""} remixLogoMark`.trim()}
    role="img"
    aria-label="Remix"
    style={{ width: "24px", height: "24px", color: "var(--ink, #2b2118)" }}
  >
    <title>Remix</title>
    <path
      fill="currentColor"
      d="M21.511 18.508c.216 2.773.216 4.073.216 5.492H15.31c0-.309.006-.592.011-.878.018-.892.036-1.821-.109-3.698-.19-2.747-1.374-3.358-3.55-3.358H1.574v-5h10.396c2.748 0 4.122-.835 4.122-3.049 0-1.946-1.374-3.125-4.122-3.125H1.573V0h11.541c6.221 0 9.313 2.938 9.313 7.632 0 3.511-2.176 5.8-5.114 6.182 2.48.497 3.93 1.909 4.198 4.694ZM1.573 24v-3.727h6.784c1.133 0 1.379.84 1.379 1.342V24Z"
    />
  </svg>
);

// A container for framework logos with animated effect
export const FrameworkLogos: React.FC<{ className?: string }> = ({
  className,
}) => {
  const styleRef = useRef<HTMLStyleElement | null>(null);

  useEffect(() => {
    if (!styleRef.current && typeof document !== "undefined") {
      const styleElement = document.createElement("style");
      styleElement.textContent = `
        @keyframes pulse-glow {
          0% { box-shadow: 0 0 5px currentColor; opacity: 0.7; }
          50% { box-shadow: 0 0 12px currentColor; opacity: 1; }
          100% { box-shadow: 0 0 5px currentColor; opacity: 0.7; }
        }

        @keyframes rotate-logo {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        .framework-logos {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          transition: all 0.3s ease;
        }

        .framework-logos .logo-container {
          transition: transform 0.3s ease;
          transform: translateY(0);
        }

        .framework-logos .logo-container:hover {
          transform: translateY(-3px);
        }

        .framework-logos .logo-container.react-logo {
          animation: pulse-glow 3s infinite ease-in-out;
          color: #61DAFB;
        }

        .framework-logos .logo-container.preact-logo {
          animation: pulse-glow 3s infinite 1s ease-in-out;
          color: #673AB8;
        }

        .framework-logos .logo-container.remix-logo {
          animation: pulse-glow 3s infinite 2s ease-in-out;
          color: var(--ink, #2b2118);
        }

        html[data-theme="dark"] .framework-logos .logo-container.remix-logo {
          color: #f8efe4;
        }

        html[data-theme="dark"] .framework-logos .remixLogoMark {
          color: #f8efe4;
        }

        .framework-logos .logo-inner {
          animation: rotate-logo 15s linear infinite;
          animation-play-state: paused;
        }

        .framework-logos .logo-container:hover .logo-inner {
          animation-play-state: running;
        }

        @media (prefers-reduced-motion: reduce) {
          .framework-logos .logo-container,
          .framework-logos .logo-inner {
            animation: none !important;
          }
          .framework-logos .logo-container:hover {
            transform: none;
          }
        }
      `;
      document.head.appendChild(styleElement);
      styleRef.current = styleElement;
    }

    return () => {
      if (styleRef.current && typeof document !== "undefined") {
        document.head.removeChild(styleRef.current);
        styleRef.current = null;
      }
    };
  }, []);

  return (
    <div
      className={`framework-logos ${className || ""}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "14px",
        marginTop: "10px",
      }}
    >
      <div className="logo-container react-logo" style={reactLogoStyle}>
        <div className="logo-inner">
          <ReactLogo />
        </div>
      </div>
      <div className="logo-container preact-logo" style={preactLogoStyle}>
        <div className="logo-inner">
          <PreactLogo />
        </div>
      </div>
      <div className="logo-container remix-logo" style={remixLogoStyle}>
        <div className="logo-inner">
          <RemixLogo />
        </div>
      </div>
    </div>
  );
};

const baseLogoStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  width: "36px",
  height: "36px",
  borderRadius: "50%",
  background: "rgba(255, 255, 255, 0.1)",
  padding: "5px",
  position: "relative",
  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.1)",
  transition: "transform 0.3s ease",
  cursor: "pointer",
  backdropFilter: "blur(4px)",
};

const reactLogoStyle: CSSProperties = {
  ...baseLogoStyle,
  border: "1px solid rgba(97, 218, 251, 0.5)",
};

const preactLogoStyle: CSSProperties = {
  ...baseLogoStyle,
  border: "1px solid rgba(103, 58, 184, 0.5)",
};

const remixLogoStyle: CSSProperties = {
  ...baseLogoStyle,
  border: "1px solid rgba(43, 33, 24, 0.45)",
};

export default FrameworkLogos;
