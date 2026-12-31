# Dead Zone 3D + Shibuya Fog — two separate games

Separate games, separate links (no selector, not merged):

- **Dead Zone 3D** (original, source in `deadzone/`): https://b4gu3ttehkhyd-cmd.github.io/dead-zone-itztathim/
- **Shibuya Fog — Tokyo Zombie Base Defense** (source at repo root): https://b4gu3ttehkhyd-cmd.github.io/dead-zone-itztathim/shibuya-fog/

Shibuya Fog: foggy night Tokyo, up to 4-player co-op base defense: barricades, turrets, katana melee, 17 realistic guns, weather with rain puddles and reflections, cartoon/realistic theme switch, mobile + Chromebook + PC Max modes. Built on itztathim's Dead Zone 3D engine/co-op.

`npm run build` (scripts/build-two-games.mjs) builds Dead Zone to `dist/` and Shibuya Fog to `dist/shibuya-fog/`. Binary assets are stored base64-encoded (`*.b64`) and decoded during the build.

Credits: Polyfork Tokyo CC BY 4.0, Kenney/KayKit/Quaternius/Mint/Poly Haven CC0, RETROFLESHED Arsenal (embed-only), AllWeatherJS MIT, Three.js MIT. See public/assets/tokyo/CREDITS.md and in-game Settings.
