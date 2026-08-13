<div align="center">
  <img src="etf.svg" alt="ETF Logo" width="120" height="120" />
  <h1>ETF & ETe Mod Launcher</h1>
  <p><b>A modern, fast, and lightweight launcher and server browser for Enemy Territory Fortress (ETF) and ETe.</b></p>
  <p><b>Built with assistance from Google's Gemini Pro.</b></p>
</div>

---

## Features

* **Advanced Server Browser:** Real-time polling for server rules, ping, and player counts with keyboard accessibility and focus traps.
* **Unified Map & Mode Display:** Automatically parses `.mapinfo` files from game archives to show clean, human-readable map names and game modes.
* **In-Memory Map Previews:** Dynamically extracts and transcodes `.tga`, `.jpg`, and `.png` levelshots directly from `.pk3` archives on the fly with automatic fallback support and 4:1 banner scaling.
* **Virtual File System (VFS) Compliance:** Perfectly mimics id Tech 3 alphabetical/reverse-order loading rules so mod overrides and custom patches are always prioritized.

---

## Tech Stack

* **Frontend:** React, TypeScript, Modern CSS / Flexbox
* **Backend:** Rust, Tauri v2
* **Parsing & Assets:** `zip`, `image` (with TGA support), `regex`, `serde`

---

## Getting Started

### Prerequisites

Ensure you have the following installed on your system:
* [Node.js](https://nodejs.org/) (LTS recommended)
* [Rust toolchain](https://www.rust-lang.org/tools/install)
* [Tauri CLI prerequisites](https://v2.tauri.app/start/prerequisites/)

### Installation & Development

1. Clone the repository:
  ```bash
  git clone [https://github.com/etfdevs/etf-launcher.git](https://github.com/etfdevs/etf-launcher.git)
  cd etf-launcher
  ```

2. Install frontend dependencies:
  ```bash
  npm install
  ```


3. Run the application in development mode:
```bash
npm run tauri dev
```



### Building for Production

To build an optimized production executable for your platform, run:

```bash
npm run tauri build
```

---

## Project Structure

```text
etf-launcher/
├── src/
│   ├── components/       # React UI components (Browser, Modals, Settings)
│   ├── styles/           # Global theme dictionaries
│   ├── utils/            # Tauri command wrappers & helper hooks
│   └── types/            # TypeScript interfaces
└── src-tauri/
    ├── src/
    │   ├── main.rs       # Tauri application entry & handler configuration
    │   └── maps.rs       # Rust mapindex parser & VFS archive management
    └── Cargo.toml        # Rust backend dependencies

```

---

## License

This project is free software licensed under the **GNU General Public License v2.0 or later (GPLv2+)**. See the [LICENSE](LICENSE) file for more details.

---