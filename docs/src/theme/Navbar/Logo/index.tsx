import React from "react";
import Logo from "@theme-original/Navbar/Logo";
import type LogoType from "@theme/Navbar/Logo";
import type { WrapperProps } from "@docusaurus/types";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import styles from "../../../components/V5Celebration/NavbarBadge.module.css";

type Props = WrapperProps<typeof LogoType>;

/** Keeps the stock logo, and adds a Mockup C v5 celebration sticker. */
export default function LogoWrapper(props: Props): React.ReactElement {
  const version = String(useDocusaurusContext().siteConfig.customFields?.jodsVersion ?? "");
  const major = version.split(".")[0] || "0";
  const label = `v${major}.0`;
  return (
    <>
      <Logo {...props} />
      <span className={styles.badge} data-v5-badge="" aria-label={`jods version ${major}.0`}>
        <span className={styles.party} aria-hidden="true">
          🎉
        </span>
        {label}
      </span>
    </>
  );
}
