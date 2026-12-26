import React from "react";
import Logo from "@theme-original/Navbar/Logo";
import type LogoType from "@theme/Navbar/Logo";
import type { WrapperProps } from "@docusaurus/types";
import styles from "../../../components/V5Celebration/NavbarBadge.module.css";

type Props = WrapperProps<typeof LogoType>;

/** Keeps the stock logo, and adds a Mockup C v5 celebration sticker. */
export default function LogoWrapper(props: Props): React.ReactElement {
  return (
    <>
      <Logo {...props} />
      <span className={styles.badge} data-v5-badge="" aria-label="jods version 5.0">
        <span className={styles.party} aria-hidden="true">
          🎉
        </span>
        v5.0
      </span>
    </>
  );
}
