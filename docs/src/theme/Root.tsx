import React from "react";
import Head from "@docusaurus/Head";
import baloo from "@fontsource-variable/baloo-2/files/baloo-2-latin-wght-normal.woff2";
import nunito from "@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2";
import { AnimationProvider } from "../components/AnimationPauseControl";

// Default implementation, that you can customize
export default function Root({ children }) {
  return (
    <AnimationProvider>
      {/* The fonts of the first text on each page. src/css/fonts.css has the same files. */}
      <Head>
        {[nunito, baloo].map((href) => (
          <link key={href} rel="preload" as="font" type="font/woff2" href={href} crossOrigin="anonymous" />
        ))}
      </Head>
      {children}
    </AnimationProvider>
  );
}
