# Regional hydrology check | WA

29 December 2026 · Separate source assessment · Internal use

## Decision

The extract can be drawn as regional context at 1:250,000. It cannot define
a project boundary, identify a regulated wetland, justify a setback or
replace local survey data. Keep it out of both sample projects, their exports,
commercial claims, the public application and the scoring of a consultant trial.

## Source and method

[Geoscience Australia, Surface Hydrology](https://services.ga.gov.au/gis/rest/services/Surface_Hydrology/MapServer)
· [lines](https://services.ga.gov.au/gis/rest/services/Surface_Hydrology/MapServer/2)
· [polygons](https://services.ga.gov.au/gis/rest/services/Surface_Hydrology/MapServer/4)

© Commonwealth of Australia (Geoscience Australia) 2016. AusHydro contributors
include Western Australian Land Information Authority (Landgate).
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
We selected features intersecting a Perth regional window, transformed them
to GDA2020 / MGA zone 50 and clipped and styled a review drawing. No association
with a client or endorsement by the provider is implied.

At 14:13 UTC the request used longitude 115.56 to 116.16 and latitude −32.22
to −31.70 in EPSG:4326. The displayed frame spans 372000–416000 m east and
6440000–6485750 m north in EPSG:7850. QGIS 3.44.14 checked the source digests,
feature counts and geometry. It drew the subset intersecting the frame.

| Layer | Retrieved | In frame | Recorded planimetric accuracy values |
| --- | ---: | ---: | --- |
| 2 · Hydro lines | 169 | 93 | 30, 140 |
| 4 · Water polygons | 88 | 69 | 30, 100, 9999 |

**9999 remains unresolved.** Do not treat it as a known accuracy or a missing
value equal to zero. The largest numeric coordinate difference after a round
trip through the projection was 2.57 × 10⁻¹⁴ degrees or less. This tests the
calculation. It says nothing about positional accuracy on the ground.

## Reproduction

1. Preserve the original `output/internal/public-water` directory. In a fresh
   checkout run `python scripts/check-public-water.py fetch`. It refuses to
   replace an earlier snapshot. A later query may return different records.
2. With a configured QGIS Python environment and assertions enabled, run
   `python scripts/check-public-water.py verify`. Compare the full URLs,
   digests and counts under `sources.json` and `checks.json`.
3. On the private release workstation, run `python docs/sales/public_water.py`
   after the sales fonts are available. Inspect the attribution and limits on
   `output/internal/MapNow-Public-Water-Check.pdf`.

Original GeoJSON SHA-256 checksums

- Layer 2 `3c3cc2aae375761ca12db979c5db94a42d18a3877b4b7ba1859e74415802ec54`
- Layer 4 `31684bc70adabd269ad2b34a881d1ceed6a741602aaa5667865036151545ed8e`

For a future local layer, check the authoritative custodian, version, licence,
attribution, currency, accuracy and permitted redistribution individually.
No local environmental data licence or client file permission was assumed.
