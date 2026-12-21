# mmc-gui

A desktop GUI application for the Premo Robotics MMC (Motion Control) system.
It is built with [Tauri 2](https://tauri.app/) + [SolidJS](https://www.solidjs.com/).
It connects to an MMC server over WebSocket (Protobuf) to monitor and control
lines, axes and carriers, and it can plot log (CSV) files for analysis.

- Product name: `MMC GUI` (`com.pmotionf.mmc-gui`)
- Packages: Linux (`.deb`, `.rpm`), Windows (`.msi`)

## Overview

Use the top bar to switch between the **Monitoring** and **Log Viewer** pages. At the top right
there is a light/dark theme toggle (saved in `localStorage`) and an info (ⓘ) button that shows
the GUI and MMC API versions. The app opens on the Monitoring page.

---

## Monitoring

Connect to an MMC server to watch line, driver, axis and carrier states in real time and send commands.

```
┌──────────────────────────────────────────────┐
│ System view (lines / drivers / axes / carriers) │  ← shown after connecting
├──────────────────────────────────────────────┤  ← drag to resize
│ Connect │ Status │ Control │ Carriers │ Scenario  [⌄] │  ← bottom tabs (⌄ to collapse/expand)
│ Tab content                                   │
└──────────────────────────────────────────────┘
```

### Communication

- The app opens **three** `ws://<IP>:<Port>` WebSockets to one server at the same time.

  | Socket      | Purpose                                                   |
  | ----------- | --------------------------------------------------------- |
  | Monitoring  | Line config and server name requests, status polling      |
  | Command     | Commands sent from the system view, Carriers and Scenario |
  | Clear Error | Automatic error clearing (Control tab)                    |

- Messages use the Protobuf format from [mmc-api](https://github.com/pmotionf/mmc-api).
  Each request times out after **1 second**.
- Each socket handles only one request at a time. Sending another request while one is pending
  fails with `Already sending command`.
- After a command is accepted by the server, the GUI keeps checking its status until it is **COMPLETED**.
  Buttons therefore stay in the "sending" state until the server has finished the command.
- While connected, the app continuously polls axis and driver states, errors and carrier states for all lines.
- If polling fails (timeout or disconnect), all sockets are closed, the view is cleared and a
  **Server Connection Error** toast is shown.

### Connect tab

| Area                           | Description                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **IP / Port inputs + Connect** | Connect to a server entered manually. The button changes from `Connect` → `Connecting` (spinner) → `Disconnect`. If connecting takes longer than 3 seconds, a **Too long? Click to cancel** link appears.                                                                                                                             |
| **Scan Server → Scan**         | The Rust command `get_server_addrs` lists the **/24 subnet (254 addresses)** of the PC's IPv4 address, and the app tries **port 443** on every address in parallel. Servers that respond are listed as **Name / IP / Port**; if none are found, `Not found.` is shown. Scan results are not saved.                                    |
| **Recent (IP history)**        | Each successfully connected server is added to the top together with its name (duplicates by IP + port are removed). Remove an entry with the X that appears on hover; addresses that fail to connect are removed automatically. The list is saved under the `ipHistory` key in the Tauri `store.json` and loaded on the next launch. |

- Click a row in either list to connect to that server. If another server is connected, it is disconnected first.
- After connecting, the app fetches the track configuration (lines, number of axes, carrier/axis length, drivers)
  and sets the speed and acceleration of every line to **40% / 40%**.

### System view (top)

Each line is shown as an accordion (all expanded by default). Lines can be reordered by dragging, but this only changes the display order.

- **Line name**
  - Hover to see Axes, Carrier Length, Axis Length, Speed and Acceleration.
  - A red dot means the line has errors; hover it to see them.
- **Driver N badge**
  - Green when connected.
  - ⏸ icon = paused, ⚠ icon = stopped.
  - A red dot indicates driver errors: controlLoopTimeExceeded, inverterOverheat, undervoltage, overvoltage, commErrorPrev/Next.
- **Axis N badge**
  - Color: orange = waiting for pull (waitingPull), green = motor active (motorActive), grey = idle.
  - Thick green border: left = hallAlarmBack, right = hallAlarmFront.
  - Red dot: overcurrent.
  - If a carrier is on the axis, **Carrier N**, **Pos** (mm, hidden when 0) and **State** (e.g. `MOVE COMPLETED`) are shown.

**Line menu (`…`)**

| Item                                | Description                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Speed % / Acceleration % + Save** | Save is enabled once a value changes. These values are **stored in the GUI only** and are sent to the server with later Push / Pull / Move commands. |
| **Calibrate**                       | Calibrates the line. Enabled only when the line has no carriers and a hall alarm is active **on axis 1 only**.                                       |

**Axis menu (`…`)**

| Command          | Inputs                                                                   | Description                                                                                        |
| ---------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| **Push**         | Direction (default Forward)                                              | Pushes a carrier out from the axis.                                                                |
| **Pull**         | Carrier ID (empty = 0), Direction (default Backward)                     | Pulls a carrier in. While the axis is waiting for a pull, the button becomes **Stop** (Stop Pull). |
| **Initialize**   | Direction (default Forward), Carrier ID, Link Axis (None / Left / Right) | Initializes the carrier on the axis.                                                               |
| **Deinitialize** | -                                                                        | Replaces Initialize when a carrier is on the axis.                                                 |

While a command is being sent, its button shows a spinner, and Push / Pull on other axes and the line's Save / Calibrate are disabled.

### Status tab

- A two-column **Location / Error** table lists the current errors.
  - Location has the form `<line> driver N` or `<line> axis N`.
  - Error lists the names of the error fields that are true (e.g. `overcurrent`).
- `No errors.` is shown when there are none.
- Driver error rows are hidden while automatic clearing (Control tab) is on.

### Control tab

- **Clear Errors Automatically** switch (off by default): clears non-critical errors automatically.
- On every poll, for each line that _has driver errors but no axis error (overcurrent)_, the app sends
  `ClearErrors(line)` over the Clear Error socket. Axis errors are never cleared automatically.

### Carriers tab

Enabled when at least one carrier exists. Each line has an accordion with a move form for every carrier.

| Input                   | Description                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Target** value + kind | Choose `axis` (axis number), `distance` (relative to the current position) or `location` (absolute position). Default: axis. |
| **Control Mode**        | Position / Velocity                                                                                                          |
| **Move** (or Enter)     | Sends a Move command using the line's Speed / Acceleration.                                                                  |

### Scenario tab

Enabled only while connected to a server. Build a sequence by dragging command blocks, then run the sequence **in a loop**.

```
┌ Start/Stop ───────────────────────────────────┐
│ Scripts            │ 1. Initialize  Line[ ] Axis[ ] …  │
│  Initialize        │ 2. Wait Initialize Completed …    │
│  Deinitialize      │ 3. Move  Line[ ] Carrier[ ] …     │
│  Move / Push / Pull│ 4. Wait Move Completed …          │
│  Wait Initialize.. │                                    │
│  Wait Move ..      │   ← drag blocks from the left       │
└───────────────────────────────────────────────┘
```

**Blocks and their fields** (new blocks start with Line 1, Axis 1, Carrier 0, Direction FORWARD)

| Block                                           | Fields                                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Initialize                                      | Line, Axis, Direction, Carrier (no Link Axis option)                                          |
| Deinitialize                                    | Line, Axis                                                                                    |
| Push                                            | Line, Axis, Direction                                                                         |
| Pull                                            | Line, Axis, Direction, Carrier                                                                |
| Move                                            | Line, Carrier, Target (axis / location / distance), Value — control mode is fixed to Position |
| Wait Initialize Completed / Wait Move Completed | Line, Carrier (1 or higher), Time-out (ms; empty or 0 = wait forever)                         |

**Editing**

- Dropping a block onto an existing block inserts it at that position; otherwise it is appended to the end.
- Drag blocks to reorder them, and delete one with the X that appears on hover.
- Speed / Acceleration are copied from the line's settings when a block is created or its Line is changed.

**Running**

- **Start** runs the blocks from top to bottom, then starts again from the first block.
- The running block is highlighted with a border, and the sequence cannot be edited while running.
- A Wait block waits until the given carrier reaches the given state.
- **Stop** stops the scenario after the command currently running has finished.
- If a command fails, or a Wait block has Carrier 0, the scenario stops with a **Scenario Error** toast.
- Scenarios are not saved and are lost when you disconnect.
- Scenario commands use the same Command socket as the system view. Sending a manual command while a scenario
  is running may fail with `Already sending command`.

---

## Log Viewer

Open MMC log CSV files and analyze them as [uPlot](https://github.com/leeoniya/uPlot) graphs.

```
┌ [file_a] [file_b] [+] ───────────────────────────────────────┐
│ Graph 1  [Merge][Split][Save] │ [Zoom Reset][Pan|H|V|Lock]    │
│  ~~~~~~~~~ graph ~~~~~~~~~    │ [Search series      ][Select] │
│                               │ 👁 Cycle: 1234                │
│                               │ ━ axis1.position     12.3     │
│ Graph 2  …                    │ ┅ driver1.state  Idle(0)      │
└──────────────────────────────────────────────────────────────┘
```

### Opening files and tabs

- Click the **+** button at the right of the tab bar to choose a `.csv` file (drag and drop is not supported).
- Each file opens in its own tab, named after the file without its extension. Double-click a tab name to rename it.
- **Dragging tabs**
  - Drag within the tab bar to reorder tabs.
  - Drop near the left or right edge of a panel to **split the panel side by side** (when the panel has 2 or more tabs).
  - Drop onto another panel to move the tab there.
  - Press `Esc` while dragging to cancel.
- Tab state such as graph layout, colors and zoom range is kept when switching pages, but is reset when the app restarts.

### CSV format

```csv
axis1.position,axis1.velocity,driver1.connected,driver1.state
0.0,0.0,true,Idle(0),
0.1,1.2,true,Moving(2),
```

- **The first line is the header**, and every column becomes a series.
- **The x axis is the row number (`Cycle`)**. The first column is not used as the x axis.
- `true` / `false` are shown as 1 / 0.
- Strings of the form `Name(number)` are treated as **enum columns**. The number is plotted, and the legend
  and tooltip show `Name(number)`.
- A trailing comma at the end of a line is allowed.
- If the file is invalid, an **Invalid File** toast explains why and the tab is closed.
  Messages include `File is empty`, `Missing data.`, `Header and data length mismatch.` and `Data has invalid value.`

### Graphs (stacking several)

A new tab starts with a single **Graph 1** containing every column.
When split into several graphs, they are stacked vertically. **All graphs share the x range and the cursor**,
while each graph keeps its own y range.

Controls in each graph's header:

| Control                | Action                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Graph name             | Click to rename.                                                                                                     |
| **Split**              | Moves the series ticked in the legend's **Select** mode into a new graph directly below.                             |
| Checkbox + **Merge**   | Tick 2 or more graphs and click Merge to combine them. The y range becomes the overlap of the merged graphs' ranges. |
| **Reorder Graph** (⋮⋮) | Appears when there are 2 or more graphs; drag it to reorder.                                                         |
| **Reset**              | Only on the first graph. Puts all series back into a single graph (colors and visibility are kept).                  |
| **Save**               | See [Saving to CSV](#saving-to-csv) below.                                                                           |

### Mouse and keyboard

Choose a cursor mode in the toolbox above the legend. Shortcuts apply **only while the key is held down**.

| Mode                       | Shortcut | Left drag                                                                                       |
| -------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| **Plot Panning** (default) | -        | Moves the graph. X moves on all graphs, Y only on the current graph.                            |
| **Horizontal Zoom**        | `Shift`  | Zooms into the dragged x range (all graphs).                                                    |
| **Vertical Zoom**          | `Ctrl`   | Zooms into the dragged y range (current graph).                                                 |
| **Cursor Lock**            | `Alt`    | A click locks the cursor so legend values stop updating. A click in any other mode releases it. |

| Action                | Result                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Mouse wheel           | Zooms the x axis around the cursor (all graphs). In Vertical mode or with `Ctrl` held, zooms the current graph's y axis. |
| Double-click          | Restores the full x range (the y axis in Vertical mode).                                                                 |
| **Zoom Reset** button | Restores the full x range and the current graph's initial y range.                                                       |
| Tooltip               | Shows `name: value` for series passing near the pointer.                                                                 |

Zooming and panning never go beyond the original data range.

### Legend (right panel)

- Drag the divider to change its width (shared by all graphs), and use the arrow button at the graph edge to collapse or expand it.
- **Search series**: filters series names with fuzzy search.
- **Select**: shows a checkbox for each series (used by Split).
- The 👁 button hides or shows all listed series at once. Next to it is the `Cycle` (row number) at the cursor.
- **Series rows**
  - Click a name to show or hide the series. `Shift`+click toggles a whole range.
  - The value at the cursor is shown on the right.
  - Click the color icon on the left to open the **Configuration** dialog.
    - **Color**: HEX input, color picker, 20-color palette
    - **Style**: Line / Dash / Dot

### Saving to CSV

The **Save** button on each graph saves the data you are currently looking at to a new CSV file.

- What is saved
  - Only the **visible series** of that graph.
  - Only the **rows within the current x range**.
  - Columns whose name contains `acceleration` are excluded.
- Enum columns are written in their `Name(number)` form.
- The save dialog defaults to the original file's folder, with the tab name as the file name.
- If you saved to a different path, click the path button in the completion toast to open the saved file in a new tab.

---

## Tech stack

| Area          | Technology                                                                     |
| ------------- | ------------------------------------------------------------------------------ |
| Desktop shell | Tauri 2 (Rust) — plugins: dialog, fs, store, shell, os, tcp, pty, window-state |
| Frontend      | SolidJS, @solidjs/router, Vite                                                 |
| UI / styling  | Park UI (Ark UI), Panda CSS, Tabler Icons                                      |
| Communication | WebSocket + Protobuf (`@bufbuild/protobuf`, `buf`)                             |
| Graphs        | uPlot, udsv (CSV parser)                                                       |
| Testing       | Vitest (jsdom, vitest-canvas-mock)                                             |

## Project structure

```
mmc-gui/
├── src/                        # Frontend (SolidJS)
│   ├── index.tsx               # Router (/monitoring, /logviewer)
│   ├── app.tsx                 # Top navigation, theme, version info
│   ├── pages/
│   │   ├── monitoring.tsx      # Monitoring page
│   │   └── log-viewer.tsx      # Log Viewer page
│   ├── features/
│   │   ├── monitoring/
│   │   │   ├── monitoring-sidebar/  # Connect, Status, Control, Carriers, Scenario tabs
│   │   │   ├── system/              # Line/axis/driver view and control buttons
│   │   │   └── websocket/           # WebSocket manager, Protobuf encoding, command/monitoring clients
│   │   └── log-viewer/
│   │       ├── file-handler.ts      # CSV read/write, file dialogs
│   │       ├── log-viewer-tab-page-content.tsx
│   │       └── plot/                # uPlot wrapper and zoom/cursor/legend/search plugins
│   ├── components/
│   │   ├── workspace/          # Split panels (panel/) and draggable tabs (tab/)
│   │   ├── customize/          # Customized UI components
│   │   └── ui/                 # Park UI components
│   ├── stores/                 # Global state (theme, page, layout, monitoring)
│   ├── theme/                  # Panda CSS theme/recipes
│   ├── utils/                  # Calculation utilities and tests
│   └── proto/                  # (generated) mmc-api Protobuf TS code — not tracked by git
├── src-tauri/                  # Tauri (Rust) backend
│   ├── src/lib.rs              # Plugin registration, `version` / `get_server_addrs` commands
│   ├── tauri.conf.json
│   └── generated/api.json      # (generated) mmc-api release list — not tracked by git
├── buf.gen.yaml                # protoc-gen-es config
├── unpack-mmcApi.js            # Extracts .proto files from the mmc-api release zip
└── panda.config.ts
```

## Development

### Requirements

1. Node.js 24 (pinned in `.nvmrc`) and pnpm 12.3.3 (pinned in the `packageManager` field of `package.json`;
   pnpm switches to this version automatically). pnpm refuses to install or run scripts on any other Node
   major version (`devEngines.runtime` in `package.json`). A version manager that reads `.nvmrc`, such as
   [fnm](https://github.com/Schniz/fnm) with `--use-on-cd`, switches Node for you.
2. `rustc` & `cargo` (Rust 1.98.0 in CI)
3. [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) (on Linux, system libraries such as WebKitGTK)
4. [GitHub CLI](https://cli.github.com/) `gh`, logged in with access to the `pmotionf/mmc-api` repository

### Install

```sh
pnpm i
```

### Generating the MMC API (Protobuf) code

`src/proto` and `src-tauri/generated` are not tracked by git. Generate them with:

```sh
pnpm prep             # Generate Panda CSS code (styled-system/)
pnpm mmc-api-version  # mmc-api release list → src-tauri/generated/api.json
pnpm mmc-api          # Download latest mmc-api → extract .proto → buf generate (src/proto)
```

Running `pnpm tauri ...` performs these three steps automatically through the `pretauri` script.

### Run

```sh
pnpm tauri dev
```

The Vite dev server runs at `http://localhost:1420`.

### Build

```sh
pnpm tauri build
```

Bundles are written to `src-tauri/target/release/bundle/` (`deb`, `rpm`, `msi`).

### Lint and test

```sh
pnpm fmt         # Format with Prettier
pnpm fmt-check   # Check formatting
pnpm check       # ESLint + TypeScript type check
pnpm test        # Vitest
```

Rust (from `src-tauri/`):

```sh
cargo fmt --check
cargo clippy --no-deps -- -W clippy::pedantic
cargo test
```

## CI / Release

- **Test** (`.github/workflows/test.yml`): on push/PR to `main`, runs on self-hosted Windows and Linux runners:
  format check, Protobuf generation, lint/type check, Vitest, and Cargo fmt/build/test/clippy.
- **Release** (`.github/workflows/release.yml`): after Test succeeds on `main`, if no tag exists for the
  `version` in `src-tauri/Cargo.toml`, it creates a GitHub Release and uploads the Linux (`.deb`, `.rpm`)
  and Windows (`.msi`) installers.
  → To release, bump the version in `src-tauri/Cargo.toml`.

## License

Copyright © 2024-present PMF, Inc.
