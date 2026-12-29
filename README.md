# Rishi Rana · Portfolio 4

[Live portfolio](https://rishirana.vercel.app/) · [Project content](src/data.js) · [Anatomy and sources](NOTES.md)

## Run

Use a modern Node installation. This project was tested with Node 26.11.1 on Windows. Run `npm.cmd ci` once on a fresh checkout.

```powershell
npm.cmd run dev
```

Open [the development site](http://localhost:5184/). For a production preview, run `npm.cmd run build` and then `npm.cmd run preview`. The preview listens on [port 4184](http://localhost:4184/).

## Controls

- Drag horizontally to rotate. A mouse also supports vertical rotation. On a phone a vertical swipe scrolls the document.
- Hover to speed up the reels. Hover a project name or focus it with the keyboard to move the orange index on the cassette label. Scroll through the opening to separate the shell and mechanism. Choose any project directly from the index.
- Activate a project step by click, tap, Space or Enter. The text explains the operation independently of the model. These visualizations do not send real files or write tickets.
- Open the screenshot viewer and use the zoom button. Escape closes the viewer and restores focus.
- Pause stops ambient motion and saves the choice on this device. Scroll, drag, project steps and resizing still update the canvas. The initial theme follows the system until a choice is saved.
- GitHub activity filters public push events by exact owner and retains the source portfolio’s excluded repository ID. If there are no matching pushes or GitHub is unavailable, the page identifies its saved snapshot. The campus link opens the setup instructions.

## Runtime

React renders the page before importing the scene. The main thread measures chapter slots and sends inputs to an OffscreenCanvas worker. The worker runs Three.js, React Three Fiber and a drei PerspectiveCamera. Framer Motion handles in-page navigation. The model uses a procedural, linear half-float studio environment, ACES filmic tone mapping, sRGB output and a soft projected CSS shadow. Wear and brushed metal maps load after the mesh.

The compact mesh uses a 1.5 pixel-ratio ceiling. Neither size uses postprocessing. Reduced motion always starts with ambient animation paused and keeps the shorter scroll sweep. The Pause control leaves scroll, drag and the project controls active. On phones a second canvas draws the adjacent chapter during handoffs, then idles when hidden. The Pause or Play button stays accessible during the mobile header transition. Low battery, Data Saver and limited hardware defer automatic loading until the visitor taps Play. Phones without worker canvas support run the same Three.js scene on the main thread. The poster stays still until a 3D frame is ready. If WebGL 2 is unavailable or rendering fails, the page keeps the still image and explains the problem. Browser battery, memory, processor and data-saver APIs vary by device. The motion settings are in [src/motion.js](src/motion.js).

## Regenerate assets

- Install Chromium with `npx.cmd playwright install chromium`.
- After changing project screenshots, run `node checks/previews.mjs` before building. The page uses these small WebP previews until the viewer opens the full-size originals.
- `node checks/print.mjs` draws the tracklist, wear and brushed maps and encodes WebP files.
- `node checks/make.mjs` creates the two GLBs in [public](public) and their gzip streams with a .bin suffix. Only the appropriate stream is requested by the page. The glTF files embed the printed label. The web runtime adds the animated tape leads and interactive project mechanisms.
- `node checks/model-test.mjs` decodes each stream, checks equivalent GLB data, world-space dimensions, triangle counts, six teeth per hub and required parts.
- With a fresh preview running, `node checks/posters.mjs` renders the five static poses. Build again to include those files in dist.

## Verify

Leave the production preview running. From a second terminal run the commands in order.

```powershell
npm.cmd test
npm.cmd run test:scrub
npm.cmd run walkthrough
node checks/scene-fps.mjs
node checks/detail.mjs
node checks/mechanics.mjs
npm.cmd run audit
npm.cmd run proof
```

The scripts write browser captures and audit reports to the local `proof/` folder. Detail renders use a 2× device scale with page text hidden to inspect the model. The page captures use 1440 × 900 and 390 × 844 at device scale 1. The phone viewport emulates touch in Chromium on the same PC. Lighthouse uses its separate mobile simulation and desktop preset.

The mechanics check records the tape gauge, project index, screw lift, reassembly, transfer receipt and lesson sync in `proof/mechanics`. It checks the index position, roller and gauge motion, and that the screws return to their seats.

The scene regression checks projected geometry in 180 positions and both motion modes. The scene FPS script measures page callbacks and worker renders separately during an 8.5-second scroll, without video encoding.

The scrub test compares WebGL pixels after 100 px and 300 px moves. Run `node checks/poses.mjs` to sample worker transforms. The walkthrough records two 15.6-second passes with idle motion enabled and then paused in `proof/scrub`. The separate `proof` command records a 17.5-second timed scroll. The JSON logs distinguish the page animation callbacks from the worker animation callbacks during that window. Neither measures the encoded video frame rate or guarantees physical display presentation. The Long Tasks API samples the main thread. Scene bytes sum the scene wrapper, worker, compressed model stream, first poster and delayed surface maps before HTTP compression. They exclude the shared page shell and unrelated screenshots.