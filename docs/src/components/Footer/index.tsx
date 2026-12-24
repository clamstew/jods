import React, { useEffect, useRef, useState } from "react";
import { FooterLinks } from "./FooterLinks";
import { FooterMascots } from "./FooterMascots";
import { FooterCopyright } from "./FooterCopyright";
import { FooterBackground } from "./FooterBackground";
import styles from "./Footer.module.css";

export default function Footer(): React.ReactElement {
  const footer = useRef<HTMLElement>(null);
  // Nothing moves until somebody can see it.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setSeen(entries[entries.length - 1].isIntersecting));
    observer.observe(footer.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <footer ref={footer} className={`${styles.footer} ${seen ? "" : styles.resting}`} data-testid="jods-footer">
      {/* Background effects */}
      <FooterBackground />

      {/* Main content */}
      <FooterLinks />

      {/* Signature section */}
      <div className={styles.signature}>
        <FooterMascots />
        <FooterCopyright />
      </div>
    </footer>
  );
}
