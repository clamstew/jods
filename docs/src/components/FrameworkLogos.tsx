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

/** React Router mark (Simple Icons). Uses currentColor, like the Remix mark. */
export const ReactRouterLogo: React.FC<LogoProps> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    className={`${className || ""} remixLogoMark`.trim()}
    role="img"
    aria-label="React Router"
    style={{ width: "24px", height: "24px", color: "var(--ink, #2b2118)" }}
  >
    <title>React Router</title>
    <path
      fill="currentColor"
      d="M12.118 5.466a2.306 2.306 0 00-.623.08c-.278.067-.702.332-.953.583-.41.423-.49.609-.662 1.469-.08.423.41 1.43.847 1.734.45.317 1.085.502 2.065.608 1.429.16 1.84.636 1.84 2.197 0 1.377-.385 1.747-1.96 1.906-1.707.172-2.58.834-2.765 2.117-.106.781.41 1.76 1.125 2.091 1.627.768 3.15-.198 3.467-2.196.211-1.284.622-1.642 1.998-1.747 1.588-.133 2.409-.675 2.713-1.787.278-1.02-.304-2.157-1.297-2.554-.264-.106-.873-.238-1.35-.291-1.495-.16-1.879-.424-2.038-1.39-.225-1.337-.317-1.562-.794-2.09a2.174 2.174 0 00-1.613-.73zm-4.785 4.36a2.145 2.145 0 00-.497.048c-1.469.318-2.17 2.051-1.35 3.295 1.178 1.774 3.944.953 3.97-1.177.012-1.193-.98-2.143-2.123-2.166zM2.089 14.19a2.22 2.22 0 00-.427.052c-2.158.476-2.237 3.626-.106 4.182.53.145.582.145 1.111.013 1.191-.318 1.866-1.456 1.549-2.607-.278-1.02-1.144-1.664-2.127-1.64zm19.824.008c-.233.002-.477.058-.784.162-1.39.477-1.866 2.092-.98 3.336.557.794 1.96 1.058 2.82.516 1.416-.874 1.363-3.057-.093-3.746-.38-.186-.663-.271-.963-.268z"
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
