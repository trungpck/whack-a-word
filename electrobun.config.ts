import type { ElectrobunConfig } from "electrobun/bun";

export default {
  app: {
    name: "Whack A Word",
    identifier: "dev.trungpck.whack-a-word",
    version: "0.1.0",
  },
  build: {
    buildFolder: "build",
    artifactFolder: "artifacts",
    useAsar: true,
    bun: {
      entrypoint: "src/bun/index.ts",
      external: [],
    },
    views: {},
    copy: {
      "dist/index.html": "views/mainview/index.html",
      "dist/assets": "views/mainview/assets",
      "src/mainview/index.html": "views/mainview/index.html",
      //   "src/mainview/fonts.css": "views/mainview/fonts.css",
      "src/mainview/fonts": "views/mainview/fonts",
    },
    watchIgnore: ["dist/**"],
    mac: {
      codesign: false,
      notarize: false,
      bundleCEF: false,
      entitlements: {},
    },
    linux: {
      bundleCEF: false,
    },
    win: {
      bundleCEF: false,
    },
  },
  release: {
    baseUrl: "",
  },
} satisfies ElectrobunConfig;
