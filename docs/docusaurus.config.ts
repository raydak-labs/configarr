import type * as Preset from "@docusaurus/preset-classic";
import type { Config } from "@docusaurus/types";
import { default as lunrSearch } from "docusaurus-lunr-search";
import { themes as prismThemes } from "prism-react-renderer";

const config: Config = {
  title: "Configarr",
  tagline: "Simplified configuration management for your Arr applications like Sonarr, Radarr and more.",
  favicon: "img/favicon.ico",

  url: "https://configarr.de",
  baseUrl: "/",

  organizationName: "raydak-labs",
  projectName: "configarr",

  onBrokenLinks: "throw",
  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: "warn",
    },
  },
  themes: ["@docusaurus/theme-mermaid"],
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
  },

  presets: [
    [
      "classic",
      {
        docs: {
          sidebarPath: "./sidebars.ts",
          editUrl: "https://github.com/raydak-labs/configarr/tree/main/docs/",
        },
        blog: {
          showReadingTime: true,
          feedOptions: {
            type: ["rss", "atom"],
            xslt: true,
          },
          editUrl: "https://github.com/raydak-labs/configarr/tree/main/docs/",
          onInlineTags: "warn",
          onInlineAuthors: "warn",
          onUntruncatedBlogPosts: "warn",
        },
        theme: {
          customCss: "./src/css/custom.css",
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    lunrSearch,
    () => ({
      name: "inject-tag",
      injectHtmlTags() {
        return {
          headTags: [
            `<script defer data-domain="configarr.de" src="https://plausi.raydak.de/js/script.file-downloads.hash.outbound-links.tagged-events.js"></script>
<script>window.plausible = window.plausible || function() { (window.plausible.q = window.plausible.q || []).push(arguments) }</script>
`,
          ],
        };
      },
    }),
  ],

  themeConfig: {
    image: "img/docusaurus-social-card.jpg",
    colorMode: {
      defaultMode: "dark",
    },
    metadata: [
      {
        name: "description",
        content: "Configarr - Simplify your configuration management for Arr applications like Sonarr, Radarr, Readarr, Lidarr.",
      },
      { name: "keywords", content: "configarr, configuration, management, automation, sonarr, radarr, lidarr, recyclarr, notifiarr" },
      { name: "robots", content: "index, follow" },
      { property: "og:title", content: "Configarr - Configuration Management Simplified" },
      {
        property: "og:description",
        content: "Easily manage and automate your configurations in Arr (Sonarr,Radarr,Lidarr,Readarr) with Configarr.",
      },
    ],
    navbar: {
      title: "Configarr",
      logo: {
        alt: "Configarr Logo",
        src: "img/logo.svg",
      },
      items: [
        {
          type: "docSidebar",
          sidebarId: "tutorialSidebar",
          position: "left",
          label: "Documentation",
        },
        {
          href: "https://github.com/raydak-labs/configarr",
          label: "GitHub",
          position: "right",
        },
        {
          type: "html",
          position: "right",
          value:
            '<a href="https://github.com/raydak-labs/configarr" target="_blank"><img alt="GitHub Repo stars" src="https://img.shields.io/github/stars/raydak-labs/configarr"></a>',
        },
      ],
    },
    footer: {
      style: "dark",
      links: [
        {
          title: "Docs",
          items: [
            {
              label: "Intro",
              to: "/docs/intro",
            },
          ],
        },
        {
          title: "Community",
          items: [
            {
              label: "German Discord (UsenetDE)",
              href: "https://discord.gg/Z2wTmrmFgn",
            },
            {
              label: "TRaSH-Guides",
              href: "https://trash-guides.info/",
            },
          ],
        },
        {
          title: "More",
          items: [
            {
              label: "GitHub",
              href: "https://github.com/raydak-labs/configarr",
            },
            {
              label: "Stack Overflow",
              href: "https://stackoverflow.com/questions/tagged/configarr",
            },
            {
              label: "YouTube",
              href: "https://www.youtube.com/@raydak-labs",
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Configarr. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,

  // use trailing slashes as github pages uses them, this also fixes the sitemap.xml
  trailingSlash: true,
};

export default config;
