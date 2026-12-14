# Aetherfall

Fly over a moonlit kingdom, charge a meteor for 15 seconds, and watch a town fall into a crater. Aetherfall is a single-player wizard sandbox with 13 spells, 17 destinations and a destructible 12.5 cm voxel grid. The wizard, scenery, effects and Web Audio sounds are generated in code.

[Play in your browser](https://aetherfall-iota.vercel.app/) · [Download the playable ZIP](https://github.com/Brinehero7/aetherfall/releases/latest/download/Aetherfall-Web.zip) · [Controls and engine notes](docs/tech.md)

![The wizard overlooking Highcourt](docs/highcourt.png)

## Play or host

Extract **Aetherfall-Web.zip** and open **index.html** in a WebGL 2 browser. For a game host that accepts HTML5 ZIPs, upload the ZIP unchanged and select `index.html` as the entry point. For a static website, copy the extracted file into the directory you want to serve.

The game runs offline. Hosts must allow inline JavaScript and CSS, WebGL 2, and workers loaded from `blob:` URLs. The first load generates the world locally. Damage persists during travel and clears when you reload or restore the realm.

## Controls

| Action | Input |
| --- | --- |
| Fly, accelerate, rise, dive | WASD, Shift, Space, C |
| Orbit, face the camera, zoom | Right-drag or arrows, V, Z |
| Cast, charge, cancel | Click or F, hold and release, Escape |
| Select a spell | Wheel, spell bar, 1–0, Q, E, L |
| Map, spellbook, sound, reset | B, H, M, R |

Try **B → Windmills** and aim at a windmill. Hold **F** until the charge meter reaches maximum and release it. Press **R** to return to Highcourt with the world restored.

## Build from source

Use Node.js 22 or newer and npm. The build bundles everything into one page.

```sh
npm ci
npm test
npm run build
```

Open `dist/index.html`. To package a new version, zip just that file with `index.html` at the archive root. The HTML in `src/` is a template used by the build.

The game was authored in Kestrel. Its original game modules live in `src/`. The standalone build resolves `@kestrel/app` to [a small browser adapter](browser-scene.js) that provides scene startup, resource cleanup and events. You can edit and build the game without the editor. Inside a Kestrel bundled code project, use the files in `src/` with Kestrel's own scene module.

## License

Aetherfall is released under the [MIT License](LICENSE). The bundled Three.js library retains its [own MIT notice](THIRD_PARTY_NOTICES.txt). Both notices are included in the playable HTML.
