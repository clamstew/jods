import React from "react";
import Layout from "@theme/Layout";
import { translate } from "@docusaurus/Translate";
import HomepageHero from "@site/src/components/HomepageHero";
import FeatureHighlights from "@site/src/components/FeatureHighlights";
import InteractiveDemo from "@site/src/components/InteractiveDemo";
import FrameworkShowcase from "@site/src/components/FrameworkShowcase";
import JodsElement from "@site/src/components/JodsElement";
import RemixIntegration from "@site/src/components/RemixIntegration";
import ComparisonTable from "@site/src/components/ComparisonTable";

export default function Home(): React.ReactElement {
  const layoutTitle = translate({
    id: "homepage.layout.title",
    message: "JSON Dynamics System",
    description: "Homepage document and Open Graph title",
  });
  const layoutDescription = translate({
    id: "homepage.layout.description",
    message: "Set it and forget it!",
    description: "Homepage meta description and Open Graph description",
  });

  return (
    <Layout title={layoutTitle} description={layoutDescription}>
      <HomepageHero />
      <FeatureHighlights />
      <InteractiveDemo />
      <FrameworkShowcase />
      <JodsElement />
      <RemixIntegration />
      <ComparisonTable />
    </Layout>
  );
}
