# MapNow test kit

**Version 1 · 24 December 2026**

Use this kit with the MapNow business requirements and architecture specification. It includes inputs, a browser-compatible scenario runner and a Supabase transport adapter for the proposed Test Studio. It does not contain a deployed application, a database or credentials.

## Quick start

Extract the archive into a working directory. The top-level directory is `test-kit/`. From its parent folder, use Node.js 24 to check the fixtures and JavaScript contracts. The tests run locally without an npm install, network connection or Supabase project.

```bash
node --test test-kit/checks.test.mjs
```

The 16 tests verify GeoPackage structure, reference arithmetic, document control points, search data, assertion semantics, scope checks and transport behaviour. The polygon and rectangle checks are deliberately limited to these synthetic files. Use PostGIS in the actual product. The connector tests use a local transport double.

## How to inspect the inputs in QGIS

1. Open `fixtures/MN00/MN00.gpkg` and add the site, vegetation, survey extent and works layers. Use the stored projected CRS, EPSG:7850. Add `context.tif` as the bottom layer.
2. Display each works revision separately. Use an outline with a transparent interior and colour the vegetation by `class_code`. Give the survey boundary a dashed line.
3. Intersect A and B separately with the vegetation and sum projected square metres. Expect 10,500 and 12,900. The underlying footprint stays at 24,000 m².
4. Subtract the survey extent from C. Expect 1,900 m² uncovered. The total vegetation overlap must be withheld, including the class breakdown.
5. Open the ordinary and georeferenced PDF sheets in the MN00 folder to compare registration. The CSV coordinates are millimetres from the lower-left corner. Reserve K1 as an independent check.
6. Treat the intentionally incomplete shapefile and the DXF as unreferenced. A missing CRS is an expected hold. The projected B shapefile has a valid projection file.

## What the scenarios cover

| Case | Scripts | Goal |
|---|---|---|
| MN00 | S01–S03, S09–S12, S14 | Initial set, revision, incomplete coverage, report checking, address lookup, drawing, registration, CRS, layout changes and ambiguity |
| PW01 | S04 | Resolve a conflicting lot reference and identify a retention conflict |
| WG02 | S05, S13 | Separate field condition from wetland mapping, enforce rights and distinguish empty results from outages |
| KB03 | S06 | Preserve the difference between a project area, works, measured overlap and a prior decision |
| EX04 | S07 | Four parcels, non-perennial drainage classes and a different projected grid |
| TV05 | S08 | Reproduce a northern exclusion and a historical document reference |

See `fixtures/catalogue.json` for the five public project references, local paths and fictional address directory. All geospatial inputs, plans, background rasters and extracts are synthetic. No client-held geometry, original map, imagery or live parcel data is included. Areas used in the Kennedy Bay and The Vines scenarios illustrate publicly reported figures with new, invented shapes. The fixtures must never be used in an environmental assessment.

The expected values are separate from the data imported into MapNow. Do not pass `case.json`, `expected.csv` or scenario checks to the calculation service. Use only the relevant asset files, role mappings and deliberately supplied test inputs. The search directory is a test provider. The georeferenced PDF is a raster test sheet. The DXF does not establish DWG support. Native DWG requires an approved converter and verified customer samples.

## Connect the platform

1. Use `scenarios.json` for the 14 reviewed guided and automated scripts. Register the same version server-side. Isolate the test-only workspace.
2. Implement the four Test Studio database RPCs and trusted job handlers defined in the Markdown specification. Never run user-submitted code or trust expected answers from the browser.
3. Create a root `mapnow-adapter.mjs` which imports `createMapNowAdapter` from `./test-kit/platform-adapter.mjs` and exports a default instance built with the app’s authenticated test Supabase client. No service key belongs in a web client.
4. Use `runScenario` in the web interface. Pause for manual actions with `beforeStep`. Display the observed step with `onEvent`. A hold that exactly matches the expected safety outcome is a pass. An unavailable integration remains blocked.
5. Run the connected scripts from the parent of `test-kit/` once the backend is implemented.

```bash
node test-kit/run-connected.mjs ./mapnow-adapter.mjs S02
node test-kit/run-connected.mjs ./mapnow-adapter.mjs
```

The connected command outputs one JSON result per scenario and returns a non-zero exit status on a failure, error, cancellation or blocked integration. The 55 operations and 138 assertions are a specification for testing the future platform. Successful kit checks alone cannot establish a working product.

## Integrity

`SHA256SUMS` records each packaged file except the checksum list itself. On a system with SHA-256 core utilities, change into `test-kit/` and run `sha256sum --check SHA256SUMS`. External reference documents stay on their original websites.

