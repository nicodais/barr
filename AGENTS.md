# Shamal Desert Tour

This is a browser driving game using Three.js r180 with WebGPU and WebGL 2. It ships as a static website, a standalone HTML file and a Windows preview.

## Build and verification

- Install dependencies with `npm ci`. Run `npm run build` before `npm test`. Tests use the generated release in `dist/` and `out/`.
- Run `npm run dev` to build and serve the static game on localhost. See README.md and QA-0.32.md for browser and collision tests.
- Keep generated output and local dependencies out of commits. Preserve asset credits and license files.

## Game structure

- `base/` holds the pinned 0.7 runtime and input assets. Keep these intact for the release hash check. Implement new gameplay and rendering in `src/`. Wire runtime hooks through the checked edits in `scripts/build.mjs`.
- `index.html` and `public/` provide the web shell and install icons. The standalone edition uses the HTML template in `base/bundle.json`. Test both paths for changes that affect them.
- Keep one physics clock. Only the base game's simulation loop steps the live Rapier world. Preserve the existing settings and progress storage keys. Use a unique prefix for new local records.

## Known pitfalls

- Rapier's `setWheelBrake` takes an impulse, not a force (unlike
  `setWheelEngineForce`, which Rapier scales by the timestep internally) — passing
  newtons straight in applies them ~60x over and dumps angular momentum into a
  nose-over.
- CSS `columns: 2` inside a `max-height` scroll container fragments content into
  columns placed off-screen to the side rather than reflowing — use CSS Grid for
  multi-column panels instead.
- `THREE.InstancedMesh.instanceColor` is RGB only and cannot carry alpha — scaling
  color under normal blending to fake transparency renders solid dark shapes instead
  of fading; use a real per-instance alpha attribute.
