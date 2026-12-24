import React, { useEffect, useMemo, useRef } from "react";
import clsx from "clsx";
import { useLocation } from "@docusaurus/router";
import { translate } from "@docusaurus/Translate";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import { usePluginData } from "@docusaurus/useGlobalData";
import { ThemeClassNames, useThemeConfig } from "@docusaurus/theme-common";
import {
  useAlternatePageUtils,
  useNavbarMobileSidebar,
  useNavbarSecondaryMenu,
} from "@docusaurus/theme-common/internal";
import type { PropSidebarItem } from "@docusaurus/plugin-content-docs";
import DocSidebarItems from "@theme/DocSidebarItems";
import NavbarItem from "@theme/NavbarItem";
import MobileSidebarHeader from "@theme/Navbar/MobileSidebar/Header";
import type { DocsList } from "../../../../plugins/docs-list";
import styles from "./styles.module.css";

/**
 * The phone menu: one drawer, in place of Docusaurus's two panels. The docs
 * list is the main part on every page, and the site links and languages stay
 * in a bar below it.
 */

/** Categories are headings here: open, and not buttons. */
function openCategories(items: PropSidebarItem[]): PropSidebarItem[] {
  return items.map((item) =>
    item.type === "category"
      ? {
          ...item,
          collapsible: false,
          collapsed: false,
          items: openCategories(item.items),
        }
      : item
  );
}

function DocsMenu() {
  const { items } = usePluginData("docs-list") as DocsList;
  const { pathname } = useLocation();
  const openItems = useMemo(() => openCategories(items), [items]);
  return (
    <nav
      aria-label={translate({
        id: "theme.docs.sidebar.navAriaLabel",
        message: "Docs sidebar",
      })}
    >
      <ul className={clsx(ThemeClassNames.docs.docSidebarMenu, "menu__list")}>
        <DocSidebarItems items={openItems} activePath={pathname} level={1} />
      </ul>
    </nav>
  );
}

/** What a page adds to the menu, such as the recent posts of the blog. */
function PageMenu() {
  const { content } = useNavbarSecondaryMenu();
  const sidebar = (
    content as React.ReactElement<{ sidebar?: { title?: string } }> | undefined
  )?.props.sidebar;
  // On a docs page this is the docs sidebar (an array), which DocsMenu shows.
  if (!content || Array.isArray(sidebar)) return null;
  return (
    <section className={styles.pageMenu}>
      {sidebar?.title && <p className={styles.heading}>{sidebar.title}</p>}
      {content}
    </section>
  );
}

function SiteLinks() {
  const { items } = useThemeConfig().navbar;
  return (
    <ul className={styles.siteLinks}>
      {items
        .filter((item) => item.type !== "localeDropdown")
        .map((item, i) => (
          <NavbarItem
            key={i}
            mobile
            {...(item as object)}
            // "Docs" is active on every docs page, so it is not always the
            // current "page". Links to other sites are never current.
            {...(!item.href && { "aria-current": "true" })}
          />
        ))}
    </ul>
  );
}

function Languages() {
  const {
    i18n: { currentLocale, locales, localeConfigs },
  } = useDocusaurusContext();
  const { createUrl } = useAlternatePageUtils();
  const { search, hash } = useLocation();
  if (locales.length < 2) return null;
  return (
    <ul
      className={styles.languages}
      aria-label={translate({
        id: "theme.navbar.mobileLanguageDropdown.label",
        message: "Languages",
      })}
    >
      {locales.map((locale) => (
        <li key={locale}>
          {/* A plain link: each language is a separate build. */}
          <a
            href={createUrl({ locale, fullyQualified: false }) + search + hash}
            lang={localeConfigs[locale].htmlLang}
            hrefLang={localeConfigs[locale].htmlLang}
            aria-current={locale === currentLocale ? "true" : undefined}
          >
            {localeConfigs[locale].label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Focus goes in, stays in, and goes back to the menu button. Escape closes. */
function useDialogFocus(
  ref: React.RefObject<HTMLDivElement | null>,
  shown: boolean,
  close: () => void
) {
  useEffect(() => {
    const dialog = ref.current;
    if (!shown || !dialog) return undefined;
    dialog.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const stops = dialog.querySelectorAll<HTMLElement>("a[href], button");
      const first = stops[0];
      const last = stops[stops.length - 1];
      const current = document.activeElement;
      const outside = current === dialog || !dialog.contains(current);
      if (event.shiftKey && (outside || current === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || current === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document
        .querySelector<HTMLElement>(".navbar__toggle")
        ?.focus({ preventScroll: true });
    };
  }, [ref, shown, close]);
}

export default function MobileSidebar(): React.ReactElement | null {
  const { shown, shouldRender, toggle } = useNavbarMobileSidebar();
  const dialogRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, shown, toggle);

  // Open with the current page in the middle of the list.
  useEffect(() => {
    if (!shown) return;
    const list = listRef.current;
    const current = list?.querySelector('[aria-current="page"]');
    if (current) current.scrollIntoView({ block: "center", behavior: "instant" });
    else list?.scrollTo({ top: 0, behavior: "instant" });
  }, [shown]);

  if (!shouldRender) return null;
  return (
    // The click handler only sees clicks on the links inside, which work with
    // a keyboard too: every link closes the menu.
    <div
      ref={dialogRef}
      className={clsx("navbar-sidebar", styles.drawer)}
      role="dialog"
      aria-modal="true"
      aria-label={translate({ id: "theme.NavBar.navAriaLabel", message: "Main" })}
      tabIndex={-1}
      onClick={(event) => {
        if (shown && (event.target as Element).closest("a[href]")) toggle();
      }}
    >
      <MobileSidebarHeader />
      <div ref={listRef} className={clsx("menu", styles.list)}>
        <PageMenu />
        <DocsMenu />
      </div>
      <div className={styles.bar}>
        <SiteLinks />
        <Languages />
      </div>
    </div>
  );
}
