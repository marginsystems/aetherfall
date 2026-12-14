# Aetherfall

The game source is in `src/`. Kestrel uses `main.js`, `index.html` and `style.css` as entry points. The portable build uses the same files, resolves the scene import with `browser-scene.js`, and writes `dist/index.html`. See the [build instructions](../README.md).

## Controls

Fly with WASD, accelerate with Shift, rise with Space and dive with C. Right-drag or use the arrow keys to orbit the wizard. Stop dragging to keep the view. Fly or cast to turn him toward your aim. A quick left drag also turns the camera with any spell except Prism Laser. Choose spells with 1–0, Q, E, L, the wheel or the spell bar. B opens the travel map, H opens the spellbook, M toggles sound and R restores the entire valley. Hold V to face the camera or Z to bring it closer.

Tap to cast. Hold left click or F to charge, aim and release. On touch screens, hold still briefly before sliding your finger to aim. The five charge stages take three seconds each. Full power takes fifteen seconds and you can hold it until you are ready. Escape cancels. Prism Laser fires immediately, grows wider and detonates at the last surface it touched when released after about 0.65 seconds. Cancelling stops the beam but leaves its trench. Full charge triggers a unique finale, shown in the spellbook. Last Hour shatters the surrounding land before restoring it. Winter Crown shatters the raised ice and the terrain below.

## Simulation

The valley spans 960 by 960 metres on a 7680 × 768 × 7680 grid with 12.5 cm voxels. The generator lays out quarter-metre footprints shared by four adjacent columns. The worker refines their surfaces and allocates separate edit pages on demand. Vertical runs store occupied regions. Rewind restores original columns. Edits invalidate adjacent mesh chunks, shaded heights and the window light list. Distant scenery renders at reduced detail. Nearby hit tests and all destruction use the full grid. At a distance, picking samples columns at 25 cm spacing. World edits last until reset or reload.

main.js measures hold time separately from the frame step. magic.js and arts.js capture each cast's power for delayed effects. ascension.js schedules the thirteen ultimate sequences. charging.js reuses a ribbon mesh, instanced sparks and animated sigils. wizard.js blends the casting pose with flight. resonance.js synthesizes the stereo mix, including the sustained channel, release, impacts and reflections.


## Travel and destruction

Start at Highcourt. The map opens with B or the folded map button. The original valley is at Moonrise. Flying and map travel both preserve damage. R restores the entire realm and returns to Highcourt.

districts.js adds the observatory, the Sunsteps temple, windmill farms and Glowcap, plus roads, outposts and city gardens. geology.js runs in a dedicated Web Worker. It generates the kingdom, frontier and outer realms, simulates structural support, prepares geometry and updates shadow data. valley.js streams chunks and exact column intervals to the renderer. During play, it installs at most 15 updated meshes per frame with a 1.8 ms time budget. A blast can take several frames to finish changing the scenery. The worker processes edits in order. A reset invalidates pending impact reports.

The page works as a standalone file. The hosting environment must allow WebGL 2 and blob workers. Only the bundled page is needed to deploy.
