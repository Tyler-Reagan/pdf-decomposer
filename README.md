# PDF Decomposer

A desktop app for splitting PDFs into multiple smaller PDFs by visually selecting and grouping pages.

Built with Electron, React, and pdf-lib.

## Features

- Drag-and-drop PDF loading
- Visual page thumbnails with lazy rendering via Web Worker
- Flexible page selection: click, shift-click, ctrl-click, or drag to lasso
- Rotate and delete pages, with undo/redo, and save the edits back to the PDF
- Group pages with custom labels and colors
- Configure output filenames and destination folders
- Outputs one PDF per group, preserving original page content

## Installation

Download the latest release from the [Releases](../../releases) page:

| Platform | Artifact                                                                                |
| -------- | --------------------------------------------------------------------------------------- |
| Windows  | `PDFDecomposer-Setup-x.x.x.exe` — NSIS installer (per-user, no admin required)          |
| macOS    | `PDFDecomposer-x.x.x-x64.dmg` (Intel) / `PDFDecomposer-x.x.x-arm64.dmg` (Apple silicon) |
| Linux    | `PDFDecomposer-x.x.x.AppImage` (x64)                                                    |

## Development

**Prerequisites:** Node.js 22+ and [pnpm](https://pnpm.io/installation) (the exact version is pinned in `packageManager`; recent pnpm installs it automatically)

```bash
pnpm install
pnpm dev
```

### Scripts

| Script              | What it does                                                       |
| ------------------- | ------------------------------------------------------------------ |
| `pnpm dev`          | Start the app in development mode with hot reload                  |
| `pnpm build`        | Build the demo PDF and transpile main/preload/renderer into `out/` |
| `pnpm dist`         | Build and package for the current platform into `dist/`            |
| `pnpm dist:win`     | Build and package the Windows NSIS installer                       |
| `pnpm test`         | Run the unit tests (Vitest)                                        |
| `pnpm lint`         | Lint with ESLint                                                   |
| `pnpm typecheck`    | Type-check the main/preload and renderer projects                  |
| `pnpm knip`         | Report unused files, exports, and dependencies                     |
| `pnpm format`       | Format the repo with Prettier                                      |
| `pnpm format:check` | Check formatting without writing                                   |

## CI / Releases

- **Checks** (`.github/workflows/ci.yml`) run on every pull request and every push to `master`: lint, typecheck, tests, knip, and format check.
- **Release builds** (`.github/workflows/build.yml`) run on every push to a `v*` tag (and on manual dispatch). They run the same checks first, then build Windows, macOS, and Linux artifacts, and attach them to the GitHub Release.

To publish a release:

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Tech Stack

| Layer         | Library                     |
| ------------- | --------------------------- |
| Shell         | Electron 41                 |
| Bundler       | electron-vite 5 / Vite 7    |
| UI            | React 19 + Tailwind v4      |
| State         | Zustand 5 + Immer           |
| Animation     | Framer Motion 11            |
| PDF rendering | pdfjs-dist 4 (Web Worker)   |
| PDF writing   | pdf-lib 1.17 (main process) |

## License

MIT
