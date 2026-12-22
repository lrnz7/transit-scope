<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, code comments, or a pixel clone from a reference, read these installed skill files directly (use these paths even if a same-named global skill exists):
- Core filter, UI, copy, or code comments: `antislop`: `.agents/skills/antislop/SKILL.md`
- UI / visual: `antislop-ui`: `.agents/skills/antislop-ui/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.agents/skills/antislop-layoutmobile/SKILL.md`
- People: `antislop-human`: `.agents/skills/antislop-human/SKILL.md`
- Code comments: `antislop-code`: `.agents/skills/antislop-code/SKILL.md`
- Copy & text: `antislop-copywriting`: `.agents/skills/antislop-copywriting/SKILL.md`
Before starting UI, web, copy, or code comment work, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice. For a task with no UI, copy, interface, or comment surface, do not load or apply antislop and do not ask the mode question.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->

---

# TransitScope — Project Architecture & Rules

## Product Overview
Offline-first PWA to measure rail transit accessibility in Jabodetabek.
- **v1.0 Scope:** Fixed rail networks only (KRL Commuter Line, MRT Jakarta, LRT Jabodebek, LRT Jakarta) covering Depok, DKI Jakarta, Bekasi Kota, Tangerang, and Tangerang Selatan.
- **Future Expansion:** Data schema must remain generic (`modes` and `corridors` arrays) so future additions (Bogor, Rangkasbitung, Cikarang, and later TransJakarta corridors) can be added purely via GeoJSON edits without rewriting UI or scoring logic.

## Tech Stack
- Vite + React + TypeScript + Tailwind CSS
- Leaflet.js (`preferCanvas: true` mandatory for 60fps zoom/pan)
- Turf.js (client-side distance & buffer computation; zero paid routing APIs)
- IndexedDB (local favorites & saved A vs B comparisons)
- `vite-plugin-pwa` (cache app shell + static GeoJSON for offline use)

## Core Features
1. **Tap Location → Access Report:** Drop Pin A to render 3 walking-distance buffers (400m, 800m, 1,500m), dashed spider-lines to the 3 nearest stations with distance & walking-time labels, and the **0–100 Transit Access Score** (60 pts nearest station distance, 25 pts mode diversity within 1.5 km, 15 pts hub/interchange bonus).
2. **Compare Mode (A vs B):** Two pins simultaneously on the same map (Pin A blue, Pin B orange) with side-by-side comparison metrics.
3. **Mini Transit Inspector:** Clicking a station opens a card showing its name, city/region, passing modes/corridors, hub status, and adjacent stations (`prev` / `next`) per corridor.

## Official Operator Rail Colors (`src/lib/railColors.ts`)
- KRL Bogor Line: `#EC2329`
- KRL Cikarang Line: `#26BAED`
- KRL Rangkasbitung Line: `#99CA3E`
- KRL Tangerang Line: `#C25F28`
- KRL Tanjung Priok Line: `#EF509A`
- MRT Jakarta North–South Line: `#CA2047`
- LRT Jabodebek Lin Cibubur: `#21409A`
- LRT Jabodebek Lin Bekasi: `#006838`
- LRT Jakarta: `#F97316` (temporary placeholder; keep configurable in one place)

## Core Architecture Rules
1. **Separate Math & UI:** Put all Turf.js calculations, nearest-station lookup, walking-time estimates, and the 0–100 Transit Access Score formula inside `src/lib/scoring.ts`. Never write scoring formulas inside React JSX components.
2. **Data Integrity:** Store rail data in `public/data/stations.geojson` (Point) and `public/data/lines.geojson` (LineString). Include a Node validation script `scripts/validate-geojson.mjs` checking:
   - No duplicate station `id`.
   - Valid `[longitude, latitude]` coordinate order inside the Jabodetabek bounding box.
   - Required fields: `id`, `name`, `modes`, `corridors`, `is_hub`, `city`, `region`, and neighbor references (`prev`/`next` per corridor) where applicable.
3. **Visual Design (Strict Light Mode):**
   - Clean, sharp light mode only. Full-viewport map (`100dvh`) as the primary focus.
   - Neutral light basemap so official operator rail line colors stand out.
   - Desktop: slim floating left panel. Mobile: draggable bottom sheet that does not cover the full map by default.
   - Use `tabular-nums` for all scores, distances, and walking times.
   - Keep main UI labels human-readable (put technical notes like "straight-line estimate, excludes rivers/tolls/barriers" inside a concise Methodology modal).
4. **Workflow:**
   - Every feature or architecture change must update both `ARCHITECTURE.md` and `CHANGELOG.md` in the same change.
   - Do not suggest or perform PR creation or pushing.
   - Always run `node scripts/validate-geojson.mjs` and `npm run build` to verify changes before finishing a task.
