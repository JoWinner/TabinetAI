These Terms shall be governed by and construed in accordance
with the laws of our jurisdiction, the United Kingdom.


-Tabinet. (tabinetbrowser.com)

-Open multiple browser tabs side by side

-Transform your browsing experience with powerful split-screen capabilities—search the entire web in 1 Tab. A cost-effective alternative to split browsing. Easily manage multiple online accounts on 1 simple interface, Multiple Viewports
View multiple tabs simultaneously in customizable layouts. Have them side by side even incognito, Customize and control your workspace—drag, resize, and manage your tasks effortlessly with a built-in Kanban tracker, Set user agents. Customize your own useragent. Mimic browsers and devices with ease

-For everyone

-To open multiple window tabs instead of switching and confusing grouping, emulate or mimic devices, mimic a particular browser, open/signin multiple accounts (facebook, youtube, X, instagram, tiktok, reddit, google...any online accounts)

-signin multiple accounts of the same app in thw same browser. And also browse multiple websites side by side all simultaneously

User Experience: It can be accessed by activating a year license, single payment.

Download from the tabinetbrowser.com site.

This is all I think is relevant and could provide.

{
  "name": "tabinet",
  "private": true,
  "author": "Jo Winner",
  "version": "1.0.0",
  "description": "Effortlessly open multiple browser windows in a columnar layout within a single window",
  "main": "dist-electron/main.js",
  "repository": "https://github.com/JoWinner/tabinetbrowser",
  "publish": {
    "provider": "github",
    "owner": "JoWinner",
    "repo": "tabinetbrowser",
    "private": false,
    "releaseType": "release"
  },
  "scripts": {
    "format": "prettier --write .",
    "dev": "vite && npm run watch-tailwind",
    "watch-tailwind": "npx tailwindcss -i ./src/index.css -o ./dist/output.css --watch",
    "lint": "eslint src --ext ts,tsx --report-unused-disable-directives --max-warnings 0",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit && tsc --noEmit -p tsconfig.node.json",
    "start": "electron-vite preview",
    "postinstall": "electron-builder install-app-deps",
    "build": "npm run typecheck && vite build && electron-builder",
    "build:win": "npm run typecheck && vite build && electron-builder --win",
    "build:mac": "npm run typecheck && vite build && electron-builder --mac",
    "build:linux": "npm run typecheck && vite build && electron-builder --linux",
    "package": "electron-builder"
  },
  "dependencies": {
    "@dnd-kit/core": "^6.1.0",
    "@dnd-kit/sortable": "^8.0.0",
    "@headlessui/react": "^1.7.18",
    "@radix-ui/react-avatar": "^1.0.4",
    "@radix-ui/react-dialog": "^1.0.5",
    "@radix-ui/react-dropdown-menu": "^2.0.6",
    "@radix-ui/react-label": "^2.0.2",
    "@radix-ui/react-select": "^2.0.0",
    "@radix-ui/react-separator": "^1.0.3",
    "@radix-ui/react-slot": "^1.0.2",
    "@radix-ui/react-switch": "^1.0.3",
    "@radix-ui/react-toast": "^1.1.5",
    "class-variance-authority": "^0.7.0",
    "clsx": "^2.1.0",
    "electron-log": "^5.2.0",
    "electron-store": "^8.1.0",
    "electron-updater": "^6.3.9",
    "lucide-react": "^0.367.0",
    "re-resizable": "^6.9.11",
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "react-router-dom": "^6.16.0",
    "tailwind-merge": "^2.2.2",
    "tailwindcss-animate": "^1.0.7",
    "uuid": "^9.0.1",
    "zustand": "^4.5.0"
  },
  "devDependencies": {
    "@types/node": "^20.12.7",
    "@types/react": "^18.2.21",
    "@types/react-dom": "^18.2.7",
    "@types/uuid": "^10.0.0",
    "@typescript-eslint/eslint-plugin": "^6.6.0",
    "@typescript-eslint/parser": "^6.6.0",
    "@vitejs/plugin-react": "^4.0.4",
    "autoprefixer": "^10.4.19",
    "electron": "^26.1.0",
    "electron-builder": "^24.6.4",
    "eslint": "^8.48.0",
    "eslint-plugin-react-hooks": "^4.6.0",
    "eslint-plugin-react-refresh": "^0.4.3",
    "postcss": "^8.4.38",
    "tailwindcss": "^3.4.3",
    "typescript": "^5.6.2",
    "vite": "^4.4.9",
    "vite-plugin-electron": "^0.14.0",
    "vite-plugin-electron-renderer": "^0.14.5"
  },
  "build": {
    "appId": "com.jowinner.tabinet",
    "productName": "Tabinet",
    "copyright": "Copyright © 2024 Tabinet",
    "asar": true,
    "directories": {
      "output": "release/${version}"
    },
    "files": [
      "dist/**/*",
      "dist-electron/**/*",
      "!node_modules/**/*"
    ],
    "compression": "maximum",
    "win": {
      "target": [
        {
          "target": "nsis",
          "arch": [
            "x64"
          ]
        }
      ],
      "artifactName": "${productName}-Windows-${version}-Setup.${ext}",
      "icon": "build/icon.ico",
      "compression": "maximum"
    },
    "nsis": {
      "oneClick": false,
      "perMachine": false,
      "allowToChangeInstallationDirectory": true,
      "deleteAppDataOnUninstall": false,
      "createDesktopShortcut": true,
      "shortcutName": "${productName}",
      "installerIcon": "build/icon.ico",
      "uninstallerIcon": "build/icon.ico",
      "installerHeader": "build/icon.ico"
    },
    "mac": {
      "target": [
        "dmg"
      ],
      "artifactName": "${productName}-Mac-${version}-Installer.${ext}",
      "icon": "build/icon.icns"
    },
    "linux": {
      "target": [
        "AppImage"
      ],
      "artifactName": "${productName}-Linux-${version}.${ext}",
      "icon": "build/icon.png"
    }
  }
}