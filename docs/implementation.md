# MapNow implementation and pilot gates

This is a local synthetic build. It can be demonstrated without Docker or a cloud account. Live rollout remains gated by G01–G07 in the [specification](../MapNow_Requirements_and_Architecture.md).

## Running model

- **Browser.** React and Vite serve the local workflow. The main editor draws the project's metre coordinates directly with SVG. The labelled schematic context around Example Road is fictional decoration for this example. It never enters a measurement or a print. Sources also has a lazy-loaded MapLibre geographic preview. Its display transformation has no quantitative authority.
- **Local server.** Node serves a loopback-only application and runs the synthetic commands. Plans and uploaded copies are private to the local installation in `.mapnow/projects`. A saved plan version prevents stale writes. Commands run in one controller with a file-backed queue. Restarting reloads unfinished local jobs. Keep a single writer per workspace directory.
- **Spatial work.** The default process starts PGlite with the experimental PostGIS extension. The SQL in `apps/worker/spatial.sql` runs server-side in PostgreSQL. Only the supplied synthetic inventories qualify for calculations. The area routine validates projected inputs, dissolves polygons per class, tests conflicts, records survey gaps and checks class sums against the union. The controller further suppresses unsupported results. Measurement, revision and print share the saved result.
- **Printed drafts.** The local profile builds projected sheets with resvg at 150 dpi and embeds the PNG in a PDF with an explicit physical page size. This is a raster print profile. Maps include a draft marking, synthetic attribution, scale and grid north. Independent figures can be referenced from the prior run. A held map has no PDF or PNG. Only manifest-listed and checksum-verified files are served. The headless PyQGIS probe is separate from these exports.
- **Studio.** Both the local browser and CLI run the kit's `runScenario` and `createMapNowAdapter`. The default transport routes to a local single-user implementation of the four calls. It resolves the registered action and input from the server copy, never from client instructions. The SQL variant uses the same application handlers and migration functions with a lease worker. Test expectations stay outside the calculation, renderer and ordinary project flow.

## Local revision workflow

Use the [consultant trial](consultant-trial/README.md) for a supervised exercise. Give the participant only the Consultant folder. Keep the [corrected survey exercise](training/inputs/README.md) separate.

1. Start with the verified MN00 sample or confirm a site from the unchanged kit package. In **Sources**, inspect an individual works GeoPackage before selecting **Use as Revision**. The local path checks a single synthetic MN00 works polygon, its file and layer identity, revision, date, projected grid, units, geometry and the existing site and inventory. A new revision retains the old drawings. An inspected file alone does not change the selected works.
2. Use the supplied S2 exercise to replace the survey and inventory together. This narrowly supported option checks the package digest. A survey change redraws the affected vegetation sheets. The comparison and report check suppress an overlap delta and replacement suggestion across surveys. An F01 title-only edit redraws the location sheet and retains valid measurements.
3. Check coverage before rounding. A positive survey gap prevents an F05 total, classes and overlap change. The remaining sheets can be generated after acknowledging the omission. A deliberate exclusion of F05 records `not_requested`. A confirmed absence of overlap with complete coverage and inventory records `verified_zero`.
4. A review comment leaves the original hold intact. Return a task for a rerun, then generate a new set with the reviewed figure selected. The task keeps links to the original evidence and rerun. An unresolved hold still requires review. A successful recheck does not accept a draft or transfer a prior acceptance.
5. Match the ZIP to its project code, design, set number, full run ID and draft status. Repeated downloads of a run return the stored bytes. Check `index.txt` and `manifest.json` for identity and sheet origins. Use `areas.csv` for measurements, `changes.csv` and `change-log.txt` for changes, and `review-summary.txt` for the state at generation. Later comments stay in the local workspace.

## Requirement map

| ID | Local implementation and evidence | Further release work |
|---|---|---|
| BR01 | Private membership tables, scoped foreign keys, grants, RLS and negative RPC tests in `tests/sql.test.ts` | Invited users, MFA, restricted layer permissions, full live account and Storage tests |
| BR02 | Projects, filtering, archived state, restore and independent examples in `main.tsx` | Hosted organisation-scoped lifecycle and immutable live revision heads |
| BR03 | Fictional directory, multi-selection and confirmation, S04/S07/S09 | Approved WA search, historic lots, coordinate and locality service |
| BR04 | Pointer and keyboard drawing, holes, multipart polygons, undo/redo, snapping, PostGIS validity checks | Full split/join tooling and specialist quantitative approval |
| BR05 | GeoPackage, zipped shapefile, GeoJSON, polygon KML/KMZ, raster metadata, CSV and drawing inspection in `data.ts`, S10/S11 | Hardened isolated parsers, broad field mapping, point/raster workflows, validated transformations and version matrix |
| BR06 | Affine fit, residuals and independent check for the kit CSV, S10 | Sheet controls, tracing, native DWG and signed registration decisions |
| BR07 | Snapshot contract, page and rights checks in `providers.ts`, S05/S13 and provider tests | Actual supplier adapters, licensed data, entitlement rechecks across all source types |
| BR08 | Local rule-based proposal with manual choices, S01/S14 | Wider instruction coverage, approved optional AI and redaction review |
| BR09 | Per-figure readiness, survey and rights holds in `service.ts`, S03/S04/S05/S12/S13 | Independent source sign-off and full error matrix |
| BR10 | Five local print profiles in `render.ts`, S01/S05/S07 | Cartographer-reviewed QGIS templates, layout QA and actual-size paper inspection |
| BR11 | PostGIS measurement and null semantics, S02/S03/S06/S08, geometry tests | Live inventory rules, editable approved exclusions and independent QGIS comparison |
| BR12 | Title, legend, orientation, scale and page controls in `Workspace.tsx`, S12 | Per-label editing, approved extent overrides and collision tests |
| BR13 | Patterned changes, shared footprint, comparable class deltas, synthetic survey switch and S02/S08 | Full version graph, approved live survey changes and swipe view |
| BR14 | Sentence context, exact unit matching, author decisions and recheck, S02/S06/S08/S12 | PDF/DOCX extraction, figure renumbering and retention policy |
| BR15 | Local comment, return, rerun and linked original evidence, S03 and trial tests | Assignee access, separation of duties and independently approved replacement evidence |
| BR16 | Per-run ZIP, PDF and PNG sheets, area and change tables, omission index, review snapshot, log and hashes | Authorised vector handover and clean-machine QGIS checks |
| BR17 | Provider gates and project event history in Settings | Actual administration, invitations, rights management, backups and retention |
| BR18 | Persisted queue, same-ID retries, version fencing, leased SQL scenario jobs | Multi-worker cancellation, fault injection, resource budgets and real pilot metrics |
| BR19 | Responsive views, semantic controls, keyboard coordinates, mobile browser test | Assistive technology, colour simulation and physical print evaluation |
| BR20 | Six reproducible projects and the public reference links | Authorised supplier and historical Coterra comparisons |
| BR21 | Guided, automatic and batch execution with stored evidence and downloads | Real Supabase session, PyQGIS, replay under independent users, test environment expiry |

## Database and integration notes

Use `supabase/assemble.mjs` to reconstruct the initial local migration from the reviewed scenario action list, the canonical calculation SQL and `supabase/studio.sql`. The kit files are protected from Git line-ending conversion. Use a subsequent migration after first deployment. The SQL tests prepare an ephemeral database, scoped test users and minimal substitutes for `auth.uid()` and the bucket catalogue. They exercise the SQL procedures under the authenticated role. They cannot establish the security of a deployed Auth, Storage or API gateway.

The project pins Supabase CLI 3.8.0 for schema tooling. The standard web path never starts the CLI. No remote project has been provisioned. Only use the optional coordinator against an isolated local PostgreSQL installation or an approved loopback connection to a dedicated test database with the migration installed. `MAPNOW_DATABASE_URL` is server-only. The SQL identity needs the test coordinator tables, execution rights for the spatial function and permission to initialise the SQL routine. Connected tests require an authenticated, unexpired operator with exactly one active test organisation, the exposed `api` schema, and the three server environment variables in `.env.example` for the Supabase URL, publishable key and operator JWT. Pass variables in the process environment, never in source control. Use `npm run worker` for the SQL loop and `npm run test:connected` for the connected adapter. This path is unverified against an actual Supabase service.

No live provider, processing entitlement, external AI, external notification, native DWG conversion or GIS handover is enabled. A timeout or a withheld value must never be interpreted as verified absence. No live job savings, accuracy, regulatory or release claim follows from the synthetic tests.

## Local operations

1. To investigate a hold, open the affected run and figure, check the source revision and use the review task to record the question. Recheck new evidence in a new run. A comment cannot clear a numerical hold.
2. To investigate an interruption, reopen the same project. Inspect the job record in `.mapnow/jobs` and the saved run manifest. The local queue resumes unfinished work on startup. Keep failed outputs isolated until hashes and run identity agree.
3. Stop the local process before copying a workspace for recovery. Include all project folders, jobs, Studio records and the exact fixture set. Verify each artifact against its recorded SHA-256 before relying on the copy. Automated backup, restoration and disposal have not been certified.
4. Use a separate `MAPNOW_HOME` for disposable experiments. Archive only hides a project from active work. There is no automatic purge, remote backup or transfer. The local server has no live-user access control. Keep all inputs synthetic.
