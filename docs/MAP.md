# Map

| File | Content | Zoom |
|---|---|---|
| `world.pmtiles` | NASA Blue Marble, August | 0-5 |
| `europe.pmtiles` | NASA Blue Marble, August, 500 m | 6-7 |
| `ground.pmtiles` | generated ground, eastern Alps to the Adriatic | 8-10 |
| `ground-isonzo.pmtiles` | generated ground, Isonzo | 11-12 |
| `ground-valley.pmtiles` | generated ground, Tolmino to Plezzo | 13 |
| `sky.webp` | clouds above, sea mask below | 0-5 |
| `relief.pmtiles` | Copernicus GLO-90, Europe | 4-7 |
| `relief-isonzo.pmtiles` | Copernicus GLO-30 | 8-11 |
| `borders.json` | 1914 borders | all |
| `regions.json` | the 67 game regions and the edges they share | in game |

## Rebuild
Scripts are in `tools/maps/` (`pip install -r requirements.txt`). Set `MAP_RAW` to a folder outside the repository with:
- `nasa/`: `world.topo.bathy.200408.3x21600x10800.jpg` and the `21600x21600` squares `B1` and `C1`, from `assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/august/`
- `glo30/`: tiles saved as `N45E12.tif` to `N46E14.tif`, from the `copernicus-dem-30m` bucket
- `ne/`: `ne_50m_land.geojson`, from Natural Earth
- `geo/`: `cities500.json`, from the `geonamescache` Python package
- `umn/`: the unpacked `Year_1914` shapefile, from DOI 10.13020/146x-1412

Then run `build_color.py`, `build_relief.py`, `build_ground.py`, `build_borders.py`, `build_sky.py`, `build_regions.py`. GLO-90 is read online.

## The Italian border
The source is up to 8 km off here. `build_borders.py` replaces it with a hand-placed line that follows the crests, the Judrio and the known ownership of towns; the script stops if any of 21 towns falls on the wrong side. The points were placed from general knowledge, not traced from a period map: expect errors of about 1 km. Checking against a public domain 1914 map is still to do. The Cadore and Trentino stretches are untouched.

## Game regions
`build_regions.py` grows each region of `data/regions.json` from its centre over the real relief, inside its 1914 country. Rivers and steep ground are costly to cross, so region borders tend to follow them. They are game shapes, not historical districts. `neighbours` must match the edges that touch on the map, except sea links from Britain: a test checks it.

## Battle sites
63 places with years in `data/places.json`. Towns were checked against GeoNames; rivers, mountains and sea battles are placed by hand at the centre of the fighting. Years come from general knowledge; most were confirmed by web search and none was contradicted. Not confirmed by a source yet: Kraśnik, Baranoviči, Antwerp, Sarıkamış, Monte San Michele, Tanga. Only the Isonzo has fine ground: the other battlefields get theirs when their front becomes playable.
