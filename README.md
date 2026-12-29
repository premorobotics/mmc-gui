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
┌─────────────────────────────────────────────────────────────┐
│ Legend   [Emergency stop] [Topview] [Scenario] [Server]     │  ← toolbar
├───────────────────────────────────────────┬─────────────────┤
│ Control Mode or Top view                  │ Scenario        │
│ (lines / drivers / axes / carriers)       │ (hidden by      │
├───────────────────────────────────────────┤  default)       │
│ Errors │ Carriers                     [⌄] │                 │
│ Tab content                               │                 │
└───────────────────────────────────────────┴─────────────────┘
```

Until a server is connected, only the [connect page](#connect-page) is shown. Drag the dividers to resize the
areas, and use ⌄ to collapse or expand the bottom tabs.

### Communication

- The app opens **three** `ws://<IP>:<Port>` WebSockets to one server at the same time.

  | Socket         | Purpose                                                                     |
  | -------------- | --------------------------------------------------------------------------- |
  | Monitoring     | Line config, server name and layout requests, status polling                |
  | Command        | Commands sent from Control Mode, the Carriers tab and Scenario, and Resume  |
  | Emergency stop | Only the emergency stop, so it can be sent while another command is running |

- Messages use the Protobuf format from [mmc-api](https://github.com/pmotionf/mmc-api).
  Each request times out after **1 second**.
- Each socket handles only one request at a time. Sending another request while one is pending
  fails with `Already sending command`.
- After a command is accepted by the server, the GUI keeps checking its status until it is **COMPLETED**.
  Buttons therefore stay in the "sending" state until the server has finished the command.
- While connected, the app continuously polls axis and driver states, errors and carrier states for all lines.
  The layout is polled only while the top view is shown.
- If polling fails (timeout or disconnect), all sockets are closed, the app returns to the connect page and a
  **Server Connection Error** toast is shown.

### Connect page

| Area                           | Description                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **IP / Port inputs + Connect** | Connect to a server entered manually. Press `Enter` or the button to connect. If connecting takes longer than 3 seconds, a **Too long? Click to cancel** link appears.                                                                                                                                                                |
| **Scan Server → Scan**         | The Rust command `get_server_addrs` lists the **/24 subnet (254 addresses)** of the PC's IPv4 address, and the app tries **port 443** on every address in parallel. Servers that respond are listed as **Name / IP / Port**; scan results are not saved.                                                                              |
| **Recent (IP history)**        | Each successfully connected server is added to the top together with its name (duplicates by IP + port are removed). Remove an entry with the X that appears on hover; addresses that fail to connect are removed automatically. The list is saved under the `ipHistory` key in the Tauri `store.json` and loaded on the next launch. |

- Click a row in either list to connect to that server.
- After connecting, the app fetches the track configuration (lines, number of axes, carrier/axis length, drivers)
  and sets the speed and acceleration of every line to **40% / 40%**.

### Toolbar

| Item                                                | Description                                                                                                            |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Emergency stop**                                  | Stops all lines, removes the commands queued in the server and stops the running scenario. No confirmation is asked.   |
| **Resume**                                          | Shown only while a driver is stopped. Resumes all lines after a confirmation. The scenario does not restart by itself. |
| **Change to Topview Mode / Change to Control Mode** | Switches the main area between [Control Mode](#control-mode) (default) and [Top view](#top-view).                      |
| **Scenario**                                        | Shows or hides the [Scenario panel](#scenario-panel) on the right.                                                     |
| **Server name**                                     | Shows the name, address and number of lines of the connected server, and **Disconnect**.                               |

> **Warning:** **Emergency stop** is sent over the network and does not work when the connection is lost.
> It does not replace the physical emergency stop button.

### Control Mode

Each line is shown as an accordion (all expanded by default). Lines can be reordered by dragging, but this only changes the display order.

- **Line header**
  - Shows the number of drivers, axes and carriers, and the line's Speed and Acceleration.
  - Hover the line name to see Axes, Carrier Length, Axis Length, Speed and Acceleration.
  - A red badge shows the number of errors on the line; hover it to see them.
- **Driver N badge**
  - Green when connected.
  - ⏸ icon = paused, ⚠ icon = stopped.
  - A red border and dot indicate driver errors; hover the dot to see them: controlLoopTimeExceeded, inverterOverheat, undervoltage, overvoltage, commErrorPrev/Next.
- **Axis N badge**
  - Color: orange = waiting for pull (waitingPull), green = motor active (motorActive), grey = idle.
  - Thick green border: left = hallAlarmBack, right = hallAlarmFront.
  - Red border and dot: overcurrent.
  - If a carrier is on the axis, **Carrier N**, **Pos** (mm) and **State** (e.g. `Move completed`) are shown.

**Line menu (`…`)**

| Item                                | Description                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Speed % / Acceleration % + Save** | Save is enabled once a value changes. These values are **stored in the GUI only** and are sent to the server with later Push / Pull / Move commands. |
| **Clear Error**                     | Clears the errors of the line.                                                                                                                       |
| **Calibrate**                       | Calibrates the line. Enabled only when the line has no carriers and a hall alarm is active **on axis 1 only**.                                       |

**Axis menu (`…`)**

| Command          | Inputs                                                                   | Description                                                                                        |
| ---------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| **Push**         | Direction (default Forward)                                              | Pushes a carrier out from the axis.                                                                |
| **Pull**         | Carrier ID (empty = 0), Direction (default Backward)                     | Pulls a carrier in. While the axis is waiting for a pull, the button becomes **Stop** (Stop Pull). |
| **Initialize**   | Direction (default Forward), Carrier ID, Link Axis (None / Left / Right) | Initializes the carrier on the axis.                                                               |
| **Deinitialize** | -                                                                        | Replaces Initialize when a carrier is on the axis.                                                 |

While a command is being sent, its button shows a spinner, and Push / Pull on other axes and the line's Save / Clear Error / Calibrate are disabled.

### Top view

Draws the lines and carriers as seen from above, at the position and angle given by the server. The drawing is
scaled to fit the area. Scroll to zoom in and out at the pointer, and drag to move the zoomed drawing. Zooming all
the way out fits the whole drawing again. The top view is for watching only; switch back to Control Mode to send commands.

| Drawing            | Meaning                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| Gray track         | A line with its name. The upper half shows the drivers (`D1`, `D2`, …) and the lower half the axis numbers.    |
| Box with a number  | A carrier and its ID. Hover it to see the line it is on.                                                       |
| Text below the box | The carrier state, e.g. `Move completed`, one word per line.                                                   |
| Green box          | The motor of an axis under the carrier is active. The box is blue otherwise.                                   |
| Red box            | The carrier state is `OVERCURRENT` or `NONE`, or no state was received for the carrier.                        |
| Orange axis        | The axis is waiting for a pull.                                                                                |
| Small bars         | The back / front hall sensors of each axis: green = magnet detected, faded gray = not detected.                |
| Red area           | A driver error (upper half) or an axis error (lower half). Hover it to see the error names.                    |
| Faded, dashed line | A line carried by a shuttle whose carrier is not detected. Its position is an estimate on the shuttle's track. |

- Driver and axis numbers, carrier states and hall sensors are hidden when the drawing is too small to read them.
  Zoom in or enlarge the area to show them. A red box stays red even when its state is hidden.
- The server must have a layout (`layout.json5`). **Without one, opening the top view closes the server connection.**
- The hall sensor bars only tell the side of the axis (back or front), not the real sensor position.
  They are hidden on a line whose shuttle carrier is not detected.
- Motor active is shown on carriers only. An active axis without a carrier and paused / stopped drivers
  are shown in Control Mode only.

### Errors tab

- A log of current and past errors. Active errors are at the top, then the newest first.
  The tab shows the number of errors that are active now.

  | Column       | Description                                                                                                 |
  | ------------ | ----------------------------------------------------------------------------------------------------------- |
  | **Occurred** | When the first error of the driver or axis appeared, or `Error occurred before connecting to server`.       |
  | **Cleared**  | When all errors of the driver or axis were gone. `Active` until then.                                       |
  | **Location** | `<line name> · Driver N` or `<line name> · Axis N`.                                                         |
  | **Error**    | Names of all error fields that were true between Occurred and Cleared (e.g. `undervoltage, commErrorPrev`). |

- Times are when the GUI saw the change, not when it happened on the driver. An error that comes and goes between
  two polls is missed.
- Errors that are already there when the GUI connects have no time. A new error on the same driver or axis gets its own
  row with a time.
- When the connection is lost, active rows show `Disconnected` instead of a cleared time. An error that is still there
  after reconnecting gets a new row, without a time.
- The latest 500 rows are kept in memory. They are lost when the app is closed or another server is connected.
- To clear errors, use **Clear Error** in the line menu of Control Mode.

### Carriers tab

Enabled when at least one carrier exists. The tab shows the number of carriers. Each line has an accordion with a move form for every carrier.

| Input                   | Description                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Target** value + kind | Choose `axis` (axis number), `distance` (relative to the current position) or `location` (absolute position). Default: axis. |
| **Control Mode**        | Position / Velocity                                                                                                          |
| **Move** (or Enter)     | Sends a Move command using the line's Speed / Acceleration.                                                                  |

### Scenario panel

Open it with **Scenario** in the toolbar. Hiding the panel keeps the sequence. Build a sequence by dragging command blocks, then run the sequence **in a loop**.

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
- The running block is highlighted with a border, and the blocks cannot be moved, deleted or changed while running.
- A Wait block waits until the given carrier reaches the given state. It only looks at states requested from the server
  after the previous block has finished.
- **Stop** stops the scenario after the command currently running has finished. Until then the button shows
  **Stopping...** and the scenario cannot be started again. To stop the carriers
  immediately, use **Emergency stop** in the [toolbar](#toolbar).
- The scenario stops with a **Scenario Error** toast if a command fails, a Wait block times out, its carrier is not on
  the line, or it has Carrier 0.
- Scenarios are not saved and are lost when you disconnect.
- Scenario commands use the same Command socket as Control Mode. Sending a manual command while a scenario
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
  - Drop near the left, right, top or bottom edge of a panel to **split the panel** in that direction (when the panel
    has 2 or more tabs). See [Split panels](#split-panels).
  - Drop onto another panel to move the tab there.
  - Press `Esc` while dragging to cancel.
- Tab state such as graph layout, colors and zoom range is kept when switching pages, but is reset when the app restarts.

### Split panels

Panels can be split again inside a split panel, so side-by-side and stacked panels can be combined freely.

```
┌ [file_a] ─────────┬ [file_b] ─────────┐
│                   │                   │
│                   ├ [file_c] ─────────┤  ← file_c dropped at the bottom edge
│                   │                   │
└───────────────────┴───────────────────┘
```

- While dragging a tab, the area where it will be placed is highlighted.
- Drag the divider between panels to resize them.
- A panel closes when its last tab is moved or closed, and the panel next to it takes its space.

### CSV format

```csv
axis1.position,axis1.velocity,driver1.connected,driver1.state
0.0,0.0,true,Idle(0),
0.1,1.2,true,Moving(2),
```

- **The first line is the header**, and every column becomes a series.
- **The x axis is the row number (`Cycle`)**, unless the file has a column named exactly `timestamp`.
- **A `timestamp` column becomes the x axis** and is not shown as a series.
  - It holds Unix time. Seconds, milliseconds, microseconds and nanoseconds are detected from the size of the first value.
  - The axis shows the local time, and the legend shows the date and time at the cursor with microseconds.
- `true` / `false` are shown as 1 / 0.
- Strings of the form `Name(number)` are treated as **enum columns**. The number is plotted, and the legend
  and tooltip show `Name(number)`.
- One trailing comma at the end of a line is allowed. Both LF and CRLF line endings are supported.
- Every row must have as many values as the header, and neither names nor values may be blank.
- Every value must be a finite number, `true` / `false` or an enum. A single `NaN` or other text rejects the whole file.
- If the file is invalid, an **Invalid File** toast explains why and the tab is closed.
  Messages include `File is empty`, `Missing data.`, `Header and data length mismatch.`, `Data has invalid value.`,
  `Invalid value "…" in column "…"` and `Invalid CSV data at …`.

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
- The 👁 button hides or shows all listed series at once. Next to it is the `Cycle` (row number) or `timestamp` at the cursor.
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
- **Files with a `timestamp` column cannot be saved correctly yet.** The rows are selected by row number, not by time,
  and the `timestamp` column is left out. Do not overwrite the original file.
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
| Validation    | Zod                                                                            |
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
│   │   │   ├── error-log/           # Errors tab: error log and its table
│   │   │   ├── monitoring-sidebar/  # Connect page, Carriers tab, Scenario panel
│   │   │   ├── system/              # Control Mode: line/axis/driver view and control buttons
│   │   │   ├── top-view/            # Top view: SVG drawing of lines, carriers and errors
│   │   │   └── websocket/           # WebSocket manager, Protobuf encoding, command/monitoring clients
│   │   └── log-viewer/
│   │       ├── file-handler.ts      # CSV read/write, file dialogs
│   │       ├── log-viewer-tab-page-content.tsx
│   │       └── plot/                # uPlot wrapper and zoom/cursor/legend/search plugins
│   ├── components/
│   │   ├── workspace/          # Nested split panels (panel/) and draggable tabs (tab/)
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

Copyright © 2024-present Premo Robotics, Inc. All rights reserved.
