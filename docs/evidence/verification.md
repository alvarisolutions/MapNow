# Local verification · 26 December 2026

Windows x64, Node 22.23.1, npm 10.9.8, embedded PostgreSQL with PostGIS 3.7, resvg print profile, test directory and local instruction parser. No Docker engine or hosted project was used. All inputs and timings are synthetic.

## Consultant exercise and guide revision

The [facilitator notes](../consultant-trial/README.md) describe how to run this exercise. The following checks used local test projects and browser automation. No consultant was scored. Keep the observation log blank until a human attempt.

| Check | Evidence |
|---|---|
| Local regression suite | All 28 tests passed with `npm test`. New coverage includes rejected revision and coordinate metadata, invalidated inventories, old and new survey evidence and title-only changes. |
| Production build and browser | TypeScript and Vite passed. The existing lazy geographic preview still triggers a chunk-size warning. All 11 Chromium tests passed, including a delayed project reload between returning a review and attaching S2. [Trial tests](../../tests/trial.spec.ts) cover both comparison directions, report choices, repeat downloads, changed evidence and the supplied replacements. |
| Download review | Each A, B and C archive was downloaded twice in two fresh projects named MN00. Repeated copies matched byte for byte. Across the browser suite, 20 ordinary draft bundles had distinct names matching their indexes and manifests. A separate file check verified the combined sheet counts and A3 dimensions, status fields, omitted files and blank overlap values across these bundles. |
| Automatic Studio scenarios | All 14 scenarios passed across 55 steps and 138 assertions. [Local adapter report](local.json) records the engine, renderer, source hashes and outcomes. |
| Guided Studio scenarios | A headless browser advanced the Guided controls and downloaded [S12](guided-S12.json) and [S04](guided-S04.json). Their 8 and 7 checks respectively matched the automatic results in separate projects. The first and revised S12 location sheets were inspected digitally. |
| Revision checks | [Replacement tests](../../tests/replacements.test.ts) use the supplied works files and a separate synthetic survey exercise. The smallest positive gap remains visible in square metres. Withheld, verified zero and unrequested results are checked separately. |
| Draft files | [Export tests](../../tests/exports.test.ts) check identity, sheet origins, file integrity, blank withheld fields, omission details and A3 page dimensions. Digital inspection covered the five MN00 sheets. Measuring a physical A3 print and reviewing a dense layout with a cartographer remain outstanding. |
| Guide and handout | All 13 A4 pages were rendered and inspected. The contents destinations, return links and printable self-check were checked. The [participant ZIP](../../output/MapNow-Consultant-Exercise.zip) contains six unchanged participant files. The key and log remain separate. |

The local checks establish behaviour on the supplied synthetic data. An unaided trial, authorised client pilot, live services, real drawing formats and independent professional review require separate evidence. No speed or client-readiness claim follows from these timings.

## Original build checks

These earlier checks used the original suite. The subsequent local run above used the default SQL test selection.

| Check | Outcome |
|---|---|
| Supplied archive | 37 SHA-256 checksums match the extracted files |
| `npm test` with `MAPNOW_ALL_SQL=1` | 25 passed, zero skipped. Includes 16 original kit checks and the SQL scenario suite |
| Migration and job controller | All 14 scripts passed through the four SQL operations, test identity and local queue. SQL rejects foreign scope, live kind, invalid order, deactivated operator and false finalisation |
| `npm run build` | TypeScript and Vite passed. The lazy MapLibre geographic preview emits a chunk-size warning |
| `npm run test:browser` | Six passed in headless Chromium. The first revision test had timed out on an ambiguous lookup. The selector now uses the accessible role. A separate broken image discovered during screenshot review was fixed and the test now requires successfully decoded pixels and a download |
| Manual screen review | Checked the workspace, geographic preview, Test Studio gap, comparison, sheet preview and narrow map. Rotated vertical road and parcel labels after spotting a collision on F01 |
| Native GIS probe | Blocked. This Python installation has no PyQGIS and GDAL bindings |
| Real Supabase, native DWG, live providers and client acceptance | Unrun. The required system, approvals, operator session, converter and authorised cases have not been supplied |

## Acceptance coverage

Passing part of a test does not sign off the full release criterion. S01–S14 are executable examples. Review [assertion evidence](local.json) and the [implementation register](../implementation.md) with this table.

| Test | Local evidence | Outstanding |
|---|---|---|
| T01–02 | Authenticated SQL operator checks, cross-firm denial, membership deactivation, composite scope | Full multi-role, storage and expiry matrix |
| T03–04 | S04, S07, S09, real browser candidate choice, PostGIS hole test | Licensed WA lookup, joined-parcel visual review |
| T05–06 | Invalid polygon, survey hole, missing CRS and affine check perturbation, S10–11 | Full corrupt input and operation matrix, sheet review |
| T07 | DXF inspected as unregistered | Approved DWG versions, curves, references, physical registration checks |
| T08–09 | Synthetic pagination, incomplete responses, empty responses and rights denial, S05/S13 | Live source, changing and revoked entitlements across all outputs |
| T10–11 | S01/S12/S14, withheld survey results and manual recovery | Optional external model and extra single-map variants |
| T12 | Inspected MN00 A3 output, scale bar and label placement | Other profiles, paper measurement and specialist sign-off |
| T13–15 | S02–04/S06 and SQL mutations for duplicates, tiny gaps, conflicts, unknown status, retention, exclusions and zero | Independent live accuracy and completeness evidence |
| T16–18 | S02/S08/S12, stale write denial, report tokens and highlighted occurrences | Broader dependency matrix, real survey changes, scanned inputs |
| T19 | Local comment, return, revised works or controlled S2, preserved old hold | Correction with an independently approved replacement survey |
| T20 | Partial bundle reopened. Four PDF pages at 420 × 297 mm, four PNGs, matching hashes, omission index and empty overlap field. Complete bundle downloaded in browser | Human review of every layout and print quality |
| T21–22 | Disabled | Approved handover rights, clean QGIS install, restore and disposal rehearsal |
| T23–24 | Duplicate SQL enqueue and state guards | Fault injection, concurrent load, cancellation and worker recovery under stress |
| T25 | Unrun | Five historical jobs, named reviewers and agreed metrics |
| T26 | Desktop and mobile Chromium views | 200% zoom, keyboard-only and colour-vision evaluation, physical print |
| T27 | Selected real test files read from disk | Wider format coverage and approved adapters |
| T28 | 55 steps across 14 scenarios evaluated through embedded SQL and local renderer | Connected Supabase and native QGIS verification |
| T29–30 | Foreign scope, synthetic-only checks, guided and automated browser actions | Connected isolation and reset across distinct users |
