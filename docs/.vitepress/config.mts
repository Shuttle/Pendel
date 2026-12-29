import { default as access } from "../shuttle-access/sidebar";
import { default as archive } from "../archive/sidebar";
import { default as core } from "../shuttle/sidebar";
import { default as extensions } from "../shuttle-extensions/sidebar";
import { default as hopper } from "../shuttle-hopper/sidebar";
import { default as pigeon } from "../shuttle-pigeon/sidebar";
import { default as recall } from "../shuttle-recall/sidebar";
import { default as scheduling } from "../shuttle-scheduling/sidebar";
import { defineConfig } from "vitepress";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

// Snapshots of previous versions, built by build-snapshots.sh into the build output (not served by `docs:dev`).
// `target` forces a full page load, since a snapshot is a separate site and client-side routing would give a 404.
const snapshots = [
  { text: "2026.12", link: "/2026.12/", target: "_self" },
  { text: "2026.1", link: "/2026.1/", target: "_self" },
  { text: "v-previous", link: "/pre-v21/", target: "_self" },
];

// Navigation item text is rendered as HTML, so a description can be shown below the name (styled in theme/pendel.css).
const describedText = (name: string, description: string) =>
  `${name}<span class="nav-description">${description}</span>`;

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "Shuttle",
  description: "Shuttle Documentation",
  base: "/",
  lang: "en-US",
  head: [["link", { rel: "shortcut icon", href: "/favicon.ico" }]],
  ignoreDeadLinks: "localhostLinks",
  themeConfig: {
    siteTitle: "Shuttle Documentation",
    search: {
      provider: "local",
    },
    editLink: {
      pattern: "https://github.com/Shuttle/Pendel/edit/master/docs/:path",
    },
    socialLinks: [
      { icon: "github", link: "https://github.com/Shuttle/Pendel" },
      { icon: "discord", link: "https://discord.gg/J2suHcy2x8" },
    ],
    logo: "/logo.svg",
    footer: {
      copyright: `Copyright © 2013-${new Date().getFullYear()} Eben Roux`,
    },
    nav: [
      {
        text: "Solutions",
        items: [
          {
            text: describedText("Access", "Identity and access management"),
            activeMatch: `^/shuttle-access/`,
            link: "/shuttle-access/home",
          },
          {
            text: describedText("Pigeon", "E-mail and notification delivery"),
            activeMatch: `^/shuttle-pigeon/`,
            link: "/shuttle-pigeon/home",
          },
          {
            text: describedText("Scheduling", "Cron-based message scheduling"),
            activeMatch: `^/shuttle-scheduling/`,
            link: "/shuttle-scheduling/home",
          },
        ],
      },
      {
        text: "Shuttle",
        activeMatch: `^/shuttle`,
        items: [
          {
            items: [
              {
                text: "Hopper",
                link: "/shuttle-hopper/home",
              },
            ],
          },
          {
            items: [
              {
                text: "Mediator",
                link: "/shuttle/shuttle-mediator",
              },
            ],
          },
          {
            items: [
              {
                text: "Recall",
                link: "/shuttle-recall/home",
              },
            ],
          },
          {
            items: [
              {
                text: "Cli",
                link: "/shuttle/shuttle-cli",
              },
              {
                text: "Contract",
                link: "/shuttle/shuttle-contract",
              },
              {
                text: "Cron",
                link: "/shuttle/shuttle-cron",
              },
              {
                text: "Middleware",
                link: "/shuttle/shuttle-middleware",
              },
              {
                text: "Platform",
                link: "/shuttle/shuttle-platform",
              },
              {
                text: "Reflection",
                link: "/shuttle/shuttle-reflection",
              },
              {
                text: "Serialization",
                link: "/shuttle/shuttle-serialization",
              },
              {
                text: "Specification",
                link: "/shuttle/shuttle-specification",
              },
              {
                text: "Streams",
                link: "/shuttle/shuttle-streams",
              },
              {
                text: "Threading",
                link: "/shuttle/shuttle-threading",
              },
            ],
          },
        ],
      },
      {
        text: "2027.1",
        items: [
          {
            text: "Upgrade guide",
            activeMatch: `^/upgrade-v21`,
            link: "/upgrade-v21",
          },
          {
            text: "Change log",
            activeMatch: `^/changelog`,
            link: "/changelog",
          },
          {
            text: "Archive",
            activeMatch: `^/archive/`,
            link: "/archive/",
          },
          // a group is rendered after a divider
          {
            text: "Previous versions",
            items: snapshots,
          },
        ],
      },
    ],
    sidebar: {
      ...access,
      ...archive,
      ...core,
      ...extensions,
      ...hopper,
      ...pigeon,
      ...recall,
      ...scheduling,
    },
  },
  vite: {
    resolve: {
      alias: [
        {
          find: "@",
          replacement: fileURLToPath(new URL("../", import.meta.url)),
        },
      ],
    },
    plugins: [tailwindcss()],
  },
});
