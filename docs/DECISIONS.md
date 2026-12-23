# Decisions

- **MapLibre draws everything, terrain included.** Later effects share its WebGL context instead of opening a second one, to stay within Safari's memory limits.
- **Light is baked into the map images.** It looks better than live hill shading and costs the phone nothing.
- **Below zoom 8 the ground is generated, not photographed.** NASA pixels are 500 m wide and show the modern world. Rivers come from the relief itself, so they always sit in their valleys.
- **Two height archives behind one source** (`map/relief.ts`). Where fine data ends, coarse data is enlarged, so there are no steps or holes.
- **Relief exaggerated 1.35 times.** Real proportions look flat on a phone.
- **Drawing resolution capped at 2x** (the phone has 3x) and lowered after a flight averaging under 40 fps.
- **The map stops at the panel edge** so hidden pixels are not drawn.
- **Italian border redrawn from the Carnic Alps to the lagoon of Grado.** The source put Tarvisio, Cormons and Cervignano in Italy.
- **OpenStreetMap not used.** Its share-alike licence would bind our derived data.
- **Processed maps live in the repository** (about 77 MB) and are rebuilt rarely, because each rebuild stays in the history.
- **Map reading and relief preparation run in a worker** (`map/worker.ts`), so they cannot delay a frame.
- **Offline maps are stored in 2 MB pieces in IndexedDB**, keyed by content version. Downloads resume, and a changed map replaces the old one. The app itself is kept by `platform/sw.js`.
- **The map download starts only on request**, so 74 MB never go through a mobile connection by surprise.
- **Clouds are simulated**, because the NASA cloud image could not be downloaded. Clouds, their shadows, sunlight on the sea and the night side share one drawing pass (`map/sky.ts`) that stops above zoom 5.5.
- **Clouds do not move while the globe is still**, to save battery.
- **Town positions come from GeoNames**, sizes are reduced for 1914. House layout is invented; Nova Gorica, founded after the war, is left out.
- **Names are in Italian, in the form used in 1914**; the modern name is stored next to it in `data/places.json` for the place sheets. Positions were checked against GeoNames and, for peaks, against the relief.
- **First arrow: the Italian climb to Monte Nero of June 1915.** Start point and route are schematic.
