# VIVAHA 3D — Asset & Licence Register

Every external texture, HDRI, 3D model, font, library pattern, and self-made visual asset is tracked here per PRD 5.8, 11.1 (Rule 10), 13.5, and 14.4.

> **Note on reference image:** `docs/reference/reference.png` was used strictly as an internal visual design reference and is **never** shipped inside the built app (`apps/web/dist/`) (PRD 14.4).

## Shipped & Active Assets / Credits

| Asset / Pattern | Source | Licence | Status |
| --- | --- | --- | --- |
| Ceremonial red carpet texture (`apps/web/public/textures/carpet.png`, PRD 3.1 palette) | Self-made (`canvas-design`) | Project-owned | Used (`T-11`) |
| Hero WebP poster (`apps/web/public/posters/hero.webp`, 1280×720, `91.1 KB`, H1/H2) | Self-made (exported from Side angle `HallEngine` capture via canvas `toBlob`) | Project-owned | Used (`H1`, `H2`) |
| Home section WebP posters (`top-before.webp` `49.4 KB`, `top-after.webp` `33.4 KB`, `seat-t05-s01.webp` `38.8 KB`, `seat-t05-s06.webp` `28.4 KB`, `phone-seat.webp` `22.3 KB`, `late-before.webp` `22.7 KB`, `late-after.webp` `23.0 KB`, `view-mandap.webp` `26.7 KB`, `view-table.webp` `26.9 KB` in `apps/web/public/posters/`) | Self-made (`HallEngine` WebGL2 captures via canvas `toBlob`) | Project-owned | Used (`H2`) |
| Hero 2x Side Angle fallback capture (`apps/web/public/textures/hero-fallback.png`, DESIGN 10.3) | Self-made (`HallEngine` WebGL capture) | Project-owned | Used (`Task 30`) |
| Five Views 2x mobile captures (`view-mandap.png`, `view-guest.png`, `view-side.png`, `view-top.png`, `view-table.png` in `apps/web/public/textures/`) | Self-made (`HallEngine` WebGL captures) | Project-owned | Used (`Task 31`, README) |
| AWS architecture diagram (`docs/architecture.png`) | Self-made (`archify` skill) | Project-owned | Used (`T-28`, README) |
| 3D scene geometry (hall shell, tables, bow chairs, mandap, flowers, chandeliers, sconces, heaters) | Self-made procedural Tier A geometry (`apps/web/src/engine/hall/`) | Project-owned | Used (`T-11`–`T-13`) |
| Three.js (`three@0.187.0`) | `threejs.org` / npm | MIT | Used (`T-00`) |
| Architecture & UX reference patterns (camera rig, raycast proxies, store slices, quality presets, mobile layout) | `stadium-seat-view` (`github.com`) | MIT (licence notice & disclosure kept; **zero** ODbL venue data copied) | Studied / Credited (`PRD 5.8, 13.5, 14.4`) |
| Typography (`Young Serif`, `Hanken Grotesk`) | Google Fonts (`fonts.google.com`) | SIL Open Font License 1.1 | Used (`Task 2`) |
| Icons (`ChevronIcon`, `CompassIcon`, Lucide-style SVGs) | Self-authored inline SVGs matching Lucide 1.5 px stroke (`apps/web/src/ui/icons.tsx`) | Project-owned / ISC-compatible | Used (`T-20`) |

## External CC-BY Assets Audit

- **No external CC-BY 3D models or textures are bundled in v1** (the shipped scene runs completely on self-made Tier A procedural geometry and textures to meet load and draw-call budgets cleanly).

## Tier B Candidate Assets (Not Yet Bundled)

| Asset | Source | Licence | Status |
| --- | --- | --- | --- |
| Warm indoor banquet HDRI (1K PMREM environment) | Poly Haven (`polyhaven.com`) | CC0 | candidate |
| Cream marble floor PBR textures (albedo, roughness, normal) | ambientCG (`ambientcg.com`) / Poly Haven | CC0 | candidate |
| Ivory fabric / tablecloth & paneled wall plaster PBR textures | ambientCG (`ambientcg.com`) / Poly Haven | CC0 | candidate |
| Banquet chair (Tier B glTF upgrade) | Quaternius (`quaternius.com`) / Poly Pizza (`poly.pizza`) | CC0 / CC-BY (credit required in README + here if added) | candidate |
| Crystal chandelier (Tier B glTF upgrade) | Poly Pizza (`poly.pizza`) / Quaternius | CC0 / CC-BY (credit required if added) | candidate |
| Mandap carved loveseat sofa (Tier B glTF upgrade) | Poly Pizza (`poly.pizza`) / Quaternius | CC0 / CC-BY (credit required if added) | candidate |
| Potted palm plant (Tier B glTF upgrade) | Quaternius / Kenney (`kenney.nl`) / Poly Pizza | CC0 / CC-BY (credit required if added) | candidate |
| Floor-standing winter heater (Tier B glTF upgrade) | Poly Pizza (`poly.pizza`) / Kenney | CC0 / CC-BY (credit required if added) | candidate |
