# MapNow | Business requirements and technical architecture

**Environmental maps, on demand.**  
**Product** MapNow by Catalise · **First pilot** Coterra Environment · **Version** 1.0 · **24 December 2026**  
**Audience** Product owner, consultants, cartographers, environmental reviewers and the Codex implementation team  
**Status** Build specification for review. Pilot targets, system limits and technical defaults require validation.

**For Codex**  
Place this Markdown file in the repository and extract the companion **MapNow_Test_Kit.zip** at the repository root. The archive creates a `test-kit/` directory. The [build instruction](#starter-instruction-for-codex) and [Test Studio contract](#test-studio) are the starting points. Local kit checks can run immediately. Connected scenarios require the application and server commands.

> **Build the shortest reliable path from a confirmed site to an internal draft.** A consultant can find or draw a site, import a drawing or spatial file, choose the maps, check the inputs, then generate and revise a consistent set. When evidence is missing, MapNow explains what is affected and lets independent work continue.

| Start here | What to read |
|---|---|
| Decide the scope | [Product brief](#product-brief) · [Decisions](#decisions) · [Measures of success](#measures-of-success) |
| Design the experience | [People and access](#people-and-access) · [User journeys](#user-journeys) · [Interface specification](#interface-specification) |
| Implement the behaviour | [Business requirements](#business-requirements) · [Map catalogue](#map-catalogue) · [Inputs and source rights](#inputs-and-source-rights) · [Spatial rules](#spatial-rules) |
| Build the system | [Architecture](#architecture) · [Data model](#data-model) · [Commands and events](#commands-and-events) · [Processing and revisions](#processing-and-revisions) |
| Control the outputs | [AI and report checks](#ai-and-report-checks) · [Exports and review](#exports-and-review) · [Security and operations](#security-and-operations) |
| Prove it works | [Coterra examples](#coterra-examples) · [Test data](#test-data) · [Test Studio](#test-studio) · [Acceptance tests](#acceptance-tests) · [Codex build plan](#codex-build-plan) · [Technical references](#technical-references) |

## Product brief

Coterra’s consultants need a usable map while a report is being drafted or a design is being discussed. A repeat request can wait for a cartographer even when the only change is a title or a revised works boundary. The bigger risk comes later, when the figure, hectare table and report describe different designs.

The primary benefit is **shorter elapsed time to a usable draft and a checked revision**. The pilot must also show that staff can recognise when a map needs specialist input. Cost reduction is a secondary observation. The pilot will establish current wait times and how often routine work needs a specialist.

### Release boundary

Include sample projects, real file import, WA address and lot search, interactive drawing, engineering drawings, approved data retrieval, all five map types, English instructions, manual controls, version comparison, report checks, specialist review, exports and administration. Build in small working increments. The release stays incomplete until every required path has passed, including the integrations that depend on credentials, licences and representative files. A sample-only path is useful for development and cannot satisfy a live integration test.

Use one Coterra workspace in the pilot. Store organisation and project boundaries from the first migration. Use a second fictional organisation only to test isolation. Keep onboarding invitation-only. Do not build a public sign-up funnel, subscription checkout or separate infrastructure per customer.

| Current problem to validate | What MapNow changes | Evidence to collect |
|---|---|---|
| A brief requires follow-up emails | Show selected files, drawings, dates and missing inputs together, per figure | Clarifications and elapsed time until inputs are confirmed |
| A routine figure waits for specialist availability | Apply an approved template to a checked site and approved layers | Time to internal acceptance including queues and corrections |
| A drawing changes during a meeting | Preview affected figures, compare versions and rerun only necessary work | Time until revised maps, table and change log are available |
| Old numbers survive in the report | Link changed measures to matching passages in a supplied extract | Matches reviewed, confirmed and dismissed by the author |
| A map can imply greater certainty than the survey supports | Separate surveyed, unknown and known absence. Withhold unsupported totals | Number of missed holds and incorrect accepted drafts |
| A specialist has to reconstruct the issue | Send the affected figure, evidence, check and question in the same workspace | Resolution time, rework and repeated referrals |

### Ownership and exclusions

MapNow prepares **internal drafts**. A cartographer controls layout quality, projections and registration. An environmental specialist controls survey interpretation, disturbance assumptions and exceptions. Coterra retains responsibility for all external issue decisions. No pilot user can remove the draft marking.

Direct SharePoint crawling, writing back to Word, automatic regulatory decisions, inferring vegetation from aerial pixels, legal survey certification, general-purpose CAD editing, public sharing and external lodgement sit outside the current brief. An approved project file can be uploaded without granting access to a document library. The application must never present an overlap as confirmed clearing, permitted clearing or ecological advice.

## Decisions

### Agreed direction

| ID | Decision | Design consequence |
|---|---|---|
| D01 | Use MapNow and a clean, Coterra-inspired interface | Green accents, neutral surfaces, map as the main workspace and independent cartographic styles |
| D02 | Prioritise turnaround with specialist support | Measure the full wait. Continue unaffected work. Make every hold actionable |
| D03 | Include the complete workflow from the first release | All entry paths and five figures are release requirements. No functional placeholders count as complete |
| D04 | Use Supabase as the primary platform | Auth, Postgres, PostGIS, Storage, Queues and Edge Functions. A Node.js worker manages long-running GIS tasks |
| D05 | Start with Coterra and prepare for other firms | One pilot organisation, scoped data and templates, project membership and cross-firm tests |
| D06 | Test with real or realistic Coterra scenarios | Public reports for context, reproducible synthetic inputs for calculations, authorised historical projects for acceptance |
| D07 | Include detailed scripts inside MapNow | Test Studio runs guided and automated scenarios against isolated projects through the same commands used by consultants |

### Defaults Codex can use immediately

| ID | Recommended default | Rationale and point of change |
|---|---|---|
| A01 | TypeScript, React, Vite, MapLibre GL JS and a small component library | The application is a private map workspace. Static hosting keeps the browser deployment simple. Reuse a compatible repository convention if one exists |
| A02 | PostGIS owns the numbers. A GDAL and PyQGIS worker prepares files and exports print layouts | One calculation path for maps, tables, revisions and report references. QGIS remains an independent test comparator |
| A03 | A3 landscape first, with A4 and portrait profiles per approved template | Use explicit page sizes, scales and fonts. Never shrink an A3 figure and retain its original numeric scale |
| A04 | One Supabase project per environment, specifically Sydney for hosted pilot data, and a co-located Linux worker | Check the location and terms of every service separately. A Sydney database alone cannot establish end-to-end residency |
| A05 | Project roles, invited accounts, multi-factor authentication for real projects and no anonymous shares | Keeps specialist access under project control. Support approved enterprise identity integration if required by Coterra IT |
| A06 | Plain English produces a proposed form. Manual entry always works | The user controls the request. Geometry, calculations and issue decisions stay outside the model |
| A07 | Use private, immutable source versions and a reproducible run manifest | A project can reconstruct the inputs and decisions behind any downloadable figure while retention permits |

### Decisions requiring owners

These affect the live pilot. Engineering can start with the defaults and the supplied examples while the owners confirm them.

| ID | Owner and decision | Recommended starting position | What remains restricted until confirmed |
|---|---|---|---|
| G01 | Paul and Coterra IT choose ownership, hosting, support access and retention | Catalise-managed pilot in Australia with a documented transfer, deletion and exit process. Use named project access with expiry | Real client files, backups, external processing and support access |
| G02 | Data owner approves address, cadastre, roads, imagery, wetlands and drainage sources | Prefer existing Coterra entitlements where they extend to MapNow. Confirm commercial use, caching, derived data, printed exports and subcontractor processing separately | Each unapproved source and figures that require it. No automatic purchase or acceptance of supplier terms |
| G03 | Cartographer approves supported drawing versions, converter and registration standard | Test actual DWG/DXF versions and ordinary PDFs. Use a controlled server-side converter and a reviewed alignment where required | Native DWG release sign-off, unregistered drawings and quantitative use of traced data |
| G04 | Cartographer and ecologist agree on the five templates, coordinate operations, coverage rules and tolerances | Use the definitions below for tests. Require a named approved disturbance footprint and complete survey evidence | Real numerical acceptance, buffers and changes to shared styles |
| G05 | Coterra IT approves an AI provider, processing region, data terms and permitted fields | Send only a redacted instruction and opaque options. Maintain a per-project off switch | External AI calls with client content. Use a synthetic test provider and manual forms meanwhile |
| G06 | Sponsor identifies users, historical jobs and acceptable output standards | Two consultants, a cartographer, an ecologist, a lead and a data owner. Review ten requests and select five comparable cases | Claims about time saved or accuracy in Coterra work |
| G07 | Product owner confirms support for the full release and customer-specific deliverables | Re-estimate after testing the live sources, drawing formats and rendering. Preserve editability through approved GIS handover files | Delivery dates, supplier commitments and production service terms |

The [Catalise pilot proposal](https://chatgpt.com/space/page_b2f7fa7769208191be1520738a87297c) is the baseline for the five figures, quality controls and timing targets. Its indicative four-week, A$7,500 ex GST pilot assumed a narrower file-based workflow. The complete scope here adds live lookup, drawing and editing, CAD/PDF registration and provider integrations. Re-estimate that work separately. The software has no dependency on a sales approval or billing process.

## Measures of success

Use UTC timestamps and show them in Australia/Perth. Define an internal draft as usable when the nominated consultant confirms the correct site, current drawing, required layers, source credits, scale, legible labels and any required calculations. A preview or completed job alone does not establish acceptance.

| ID | Measure | Proposed pilot threshold | Clock and evidence |
|---|---|---|---|
| M01 | Time to usable draft | At least 50% lower median elapsed time | Compare the same five jobs from complete brief to internal acceptance, including queueing, corrections and rework |
| M02 | First complete draft | Five figures and required files within 10 minutes on at least four of five jobs | Server receives confirmation to validated set available, including queue, rendering and packaging |
| M03 | Revised design | Revised figures, hectares and log within two minutes on at least four of five jobs | Confirmation of replacement footprint to all affected outputs available |
| M04 | Quality | No critical errors in accepted outputs. All deliberate critical faults caught | Compare with approved source records, reference areas, printed layouts and exception tests |
| M05 | Consultant autonomy | Both consultants can complete a routine request and route an exception unaided | Observe both sessions. Record help, active effort, corrections and reason for referral |

Record `brief_received`, `brief_complete`, `inputs_confirmed`, `job_started`, `bundle_ready`, `review_requested`, `draft_accepted` and, if known, the separate external issue time. Show initial delay and upload/validation time as well as M02. Record project size, file volumes, cold or warm start, source cache status and concurrent jobs.

For M01 use `1 − median(pilot elapsed) / median(historical elapsed)`. Show all paired times. Require five valid pairs and a positive baseline median before claiming a result. Preselect one primary timed attempt per project and report retests separately. A failed, incomplete or timed-out set counts as a miss for M02 or M03. Do not silently drop hard cases. Synthetic test times cannot establish business savings.

## People and access

A person may hold multiple project roles. Firm administration and project content access are separate. For real projects a template author cannot approve their own template. An individual must never accept their own exception as evidence that a blocked result is safe.

| Role | Permitted work | Boundary |
|---|---|---|
| Organisation administrator | Invite, deactivate, assign project leads, configure providers, review access records and set retention | No implicit access to project maps or survey files |
| Project lead | Manage project membership, confirm project settings, choose the current revision, accept internal sets, archive and request approved handover | Cannot waive calculation holds or issue a final client map in the pilot |
| Consultant or report author | Find a site, upload, map roles, draw, request, revise, compare, export allowed drafts and mark usability | Cannot change shared templates, provider rights or specialist findings |
| Cartographer | Review registration, coordinate systems, geometry and layouts. Publish a reviewed template version | Access only assigned projects and permitted source classes |
| Environmental specialist | Review vegetation classifications, coverage, exclusions, buffers and report interpretation | Resolves with evidence or a revised input. Cannot turn unknown coverage into zero |
| Viewer | Read permitted drafts, explanations and previous revisions | No editing, raw inputs or file downloads by default |
| Data steward | Approve sources, permitted uses, expiry and attribution. Revoke access | Access to restricted source material requires a separate entitlement |

Apply the intersection of active firm membership, project membership, role capability, source entitlement and output status. A temporary external expert receives access only to the nominated project and evidence, with an expiry date. Record who invited them. No automatic external email or transfer.


## User journeys

### J1 · From a property to a draft

1. Choose **New project**, enter the project code, name and lead, then search by address, lot and plan, coordinates or locality. Alternatively choose **Draw boundary**, **Upload files** or **Open sample**. All paths open the same workspace.
2. Review the provider, source date and candidate parcels on the map. Select one or several parcels, draw a new proposed boundary or upload the approved site. Preserve constituent parcels and the selected boundary separately.
3. Confirm the site against labels, nearby roads and the project brief. Record the basis of confirmation. Resolve conflicting land identifiers before accepting the site.
4. Choose one or more figure types. MapNow proposes required data, reports unresolved inputs and starts permitted lookups. Upload the design, survey and any project-specific material. Confirm the layer roles and dates.
5. Review the proposed set, site extent, drawing revision, data credits and explicit disturbance layer. Select **Generate 5 drafts** or **Generate 3 ready drafts** when only three are eligible. MapNow lists the two held figures and why.
6. Open the rendered sheets. Correct labels or titles, review the area table and export an internal package. Mark the set usable or request changes. Return to the same run after closing the browser.

### J2 · Revised design in a meeting

1. Open revision A and attach revision B. Enter “Use revision B, keep the same site and survey, and show what changed for native vegetation.”
2. MapNow resolves project references and previews the new outline against A. Show the exact files being retained, changed and held. Surface ambiguous versions for explicit selection.
3. Show the impact before processing. With the default templates, F02 and F05 change. F01, F03 and F04 can reuse their map content when they do not display the works.
4. On confirmation, preserve A, recompute the affected measures and return a linked comparison. The test case shows the same 2.40 ha footprint moving 30 m east and a 0.24 ha increase in overlap.
5. Compare the report extract with changed measures. Highlight old references and leave the author in control of edits. An identical request after a network retry must open the same run.

### J3 · Drawing arrives without reliable coordinates

A consultant selects the relevant sheet of a PDF or layers of a CAD drawing. The system shows the stated revision, units, coordinate information and confidence in placement. With no reliable georeferencing it opens a registration task. A cartographer relates points on the plan to reliable control points, checks residuals against independent evidence and reviews the derived boundary. A file without enough evidence remains visible as a reference only. The consultant can keep preparing the locality map.

### J4 · Evidence is incomplete

A replacement footprint falls outside the survey. MapNow shades the uncovered land, shows its area and holds the potential clearing result. The consultant requests ecological review with the exact source versions. The specialist attaches a corrected survey, requests more work or closes the request with a documented limitation. Only a successful rerun with sufficient evidence makes a total available. The old run preserves the original hold.

```mermaid
flowchart TD
    S["Choose or draw a site"] --> I["Check sources and drawing"]
    I --> C{"Site confirmed?"}
    C -->|No| X["Resolve location or registration"]
    X --> I
    C -->|Yes| F["Check each selected figure"]
    F --> G{"Inputs sufficient?"}
    G -->|Yes| R["Calculate and render"]
    G -->|No| H["Hold the affected result"]
    H --> E["Refer evidence to specialist"]
    E -->|New evidence| I
    R --> Q{"Checks pass?"}
    Q -->|No| H
    Q -->|Yes| D["Review and export eligible drafts"]
    D -->|New revision| I
```

## Interface specification

### Visual direction

Build a quiet, professional desktop application. Use the green and charcoal cues in the [Coterra reference](https://www.coterra.com.au/) and the Piara Waters title block. These are proposed MapNow tokens. They are not official Coterra brand values. Use the **MapNow** wordmark, a discreet **Powered by Catalise** in sign-in and help, and a text workspace name. Only apply an approved client logo to a template or tenant.

| Token | Value | Use |
|---|---|---|
| `--canvas` / `--surface` | `#F6F8F7` / `#FFFFFF` | Page background and work surfaces |
| `--ink` / `--muted` | `#1C3731` / `#49645D` | Titles, numbers and secondary text |
| `--brand` / `--brand-hover` | `#116747` / `#0A5038` | Primary action with white text and active navigation |
| `--selected` / `--rule` | `#E5F3EC` / `#DCE5E1` | Active row and passive separators |
| `--control` / `--focus` | `#738A82` / `#245A91` | Interactive borders and visible keyboard focus |
| `--warning` / `--warning-bg` | `#8D4D0B` / `#FFF4DD` | Pending input or review, with text and icon |
| `--hold` / `--hold-bg` | `#A4382C` / `#FCEDE9` | Blocked output, with reason and action |

Use a locally served sans serif such as Inter, with Segoe UI and system fallbacks. Use 14–16 px body text, 13 px secondary labels, 22–26 px page titles, tabular numerals and an 8 px spacing grid. Default to 6 px corners, one-pixel borders and unobtrusive elevations on floating map controls only. Keep a single primary action in each task. Avoid a marketing landing page, oversized statistics, decorative illustrations, gradients and permanently open chat panes.

Target WCAG 2.2 AA for the application. White on the primary green is approximately 6.9 to 1. Use 3 px focus indicators, labelled controls, keyboard navigation, accessible status announcements and a tabular alternative to spatial results. Provide coordinate entry, a vertex list and undo for users who cannot draw with a pointer. Test at 200% zoom and with colour vision simulations. Every meaningful colour has a label, shape, line pattern or hatch equivalent.

### Screen inventory

| Route | Main content | Actions and state |
|---|---|---|
| `/sign-in` | Organisation name, invitation and sign-in | Sign in, MFA, recovery and clear expired invitation state |
| `/projects` | Searchable table of project code, name, owner, current revision, last activity, ready and held counts | New project, open sample, reopen, filter active or archived. No cross-project feature search |
| `/projects/new` | Compact project details and four entry choices | Find a site, draw a boundary, upload files, open a sample. Reuse a previous authorised source |
| `/p/:projectId/map` | Large map, layers, active design, readiness and instruction field | Inspect, fit, compare, edit a draft, confirm site, select figures and generate |
| `/p/:projectId/sources` | File and provider versions, CRS, date, usage rights, field mappings and diagnostics | Upload, register, preview, replace, mark superseded and request review |
| `/p/:projectId/runs/:runId` | Rendered thumbnails, sheet viewer, measures, holds, metadata and exports | Navigate sheets, view at print size, rerun chosen figures, download and record acceptance |
| `/p/:projectId/compare` | Linked prior/current maps, tabular change summary and text matches | Swipe, side-by-side, overlay, select two comparable revisions, review matches |
| `/reviews` | Assigned tasks grouped by project, discipline, age and reason | Open evidence, comment, attach corrected source, return for rerun |
| `/settings` | Members, template versions, source providers, project defaults, retention and audit | Role-filtered controls. Show last check and approved scope for each integration |
| `/test-studio` | Searchable examples, guided script, real map workspace, expected and observed results | Run a step, continue, repeat, reset, compare evidence and save a test report. Keep synthetic data isolated |

### Map workspace contract

At 1440 × 900 use a 56 px top bar containing project, revision, run status and user. Put layers and figures in a collapsible 288 px left panel. Use a single 336 px right inspector only when editing or reviewing. The central map retains at least half the viewport width with both panels open. At 1280 px and below, open one panel at a time. At narrow widths offer a full-screen map or a sheet with the same keyboard-accessible actions. Prioritise desktop production and tablet review.

The map initially fits the confirmed site, with source attribution always visible. Group layers as **Project**, **Survey**, **Context** and **Checks**. Include visibility, opacity, zoom-to-layer, feature details, legend, scale, north orientation, measurement, coordinate readout and reset. Make exploratory changes local. Require **Apply to figure** to persist a supported print change. A hidden web layer must never remove a required print layer or alter an area.

Keep a compact command field above the bottom edge, with a deterministic **Edit request** alternative. Show job progress as named steps and figure counts. Preserve selections and viewport on return. Switching between the map and print preview must make clear which one is authoritative for the exported layout.

| Situation | Example wording | Action |
|---|---|---|
| No confirmed survey | “3 of 5 figures can run. Vegetation condition and potential clearing need a survey.” | Choose survey or generate ready drafts |
| Ambiguous revision | “Two files match B. Select the drawing date and file to use.” | Show both versions and differences |
| Survey gap | “0.19 ha lies outside survey coverage. The overlap total is withheld.” | Locate gap or request ecological review |
| Rights restriction | “This imagery can be viewed but cannot be included in the PDF.” | Choose a permitted source or a permitted alternative layout |
| Provider offline | “The wetlands service did not respond. No conclusion can be drawn about wetlands.” | Retry, use an approved snapshot or hold F03 |
| Version conflict | “Another user changed the site. Review the new boundary before continuing.” | Compare and re-confirm, preserving work |
| No report supplied | “Report text has not been checked.” | Add extract or continue without a report check |

## Business requirements

Every row below belongs to the first release. Business owners can change the scope explicitly. The acceptance IDs provide test anchors for implementation and review.

| ID | Required behaviour | Acceptance |
|---|---|---|
| BR01 | Invite and remove people, assign roles and isolate organisations, projects and restricted layers | T01, T02 |
| BR02 | Create, search, resume, archive and restore projects. Keep examples clearly separated from live work | T01, T03 |
| BR03 | Resolve WA addresses, lot and plan, locality or coordinates. Support multiple lots, historical references and ambiguity | T03, T04 |
| BR04 | Draw a polygon, hole or multipart site or design, edit vertices, snap to selected sources, undo and save an immutable revision | T04, T05 |
| BR05 | Upload GIS, survey, raster, PDF and CAD sources. Inspect layers, map fields and preserve source identity | T05, T06, T07 |
| BR06 | Register an engineering sheet against ground control, identify units and revision, assess residuals and review proposed outlines | T06, T07 |
| BR07 | Retrieve approved spatial data for the site plus context, record versions, show coverage and enforce permitted uses | T08, T09 |
| BR08 | Translate a plain-English instruction into editable fields. Provide identical manual capabilities and explicit confirmation | T10 |
| BR09 | Check site, revision, coordinate system, geometry, permissions, survey coverage and required layers for each figure | T04, T05, T11, T14 |
| BR10 | Generate one or all five standard figures with approved styles, annotations, scale, credits and contextual information | T11, T12 |
| BR11 | Calculate area by approved vegetation class and overall. Separate disturbance, exclusions, gaps, overlap and historical decision figures | T13, T14, T15 |
| BR12 | Edit allowed titles, labels, legend position, extent and scale. Regenerate affected outputs and retain previous versions | T12, T16 |
| BR13 | Compare geometry and areas, show added and removed land, explain unchanged figures and retain the full source history | T13, T16, T17 |
| BR14 | Identify earlier values and figure references in an optional report extract. Preserve context and author decisions | T18 |
| BR15 | Route holds to the correct person with evidence. Resolve, revalidate and preserve who decided what | T14, T19 |
| BR16 | Export eligible sheets and sets, CSV, log, manifest and authorised GIS handover. Clearly identify incomplete sets | T20, T21 |
| BR17 | Control templates, data rights, expiry, audit access, retention, return and deletion | T02, T09, T21, T22 |
| BR18 | Resume after interruptions, avoid duplicate work, prevent stale publishing and measure business and system timings | T16, T23, T24, T25 |
| BR19 | Provide accessible navigation, readable layouts and a responsive workflow for non-GIS staff | T12, T26 |
| BR20 | Replay the public scenarios safely, validate the live connectors and perform a supervised comparison with Coterra’s own jobs | T03, T08, T25, T27 |
| BR21 | Run guided and automated test scripts in the platform. Show step evidence, timing, holds and exact differences without affecting live projects | T28, T29, T30 |

## Map catalogue

The stable IDs below are internal. A project lead can map them to report figure numbers, such as “Figure 3”, without changing their meaning. Baseline dependencies are explicit. Enabling optional content adds it to that figure’s dependency list.

| ID and figure | Required inputs | Processing and output | Important exceptions |
|---|---|---|---|
| **F01 Site location** | Confirmed site, permitted locality or road context, parcels where the profile requires them | Show site, relevant lot labels, roads, north, scale and regional inset with a distinct extent box | Resolve disputed parcels first. No survey dependency. Permit an approved road-only context profile if cadastre is unavailable |
| **F02 Development footprint** | Site, confirmed design revision, approved base layer and any nominated earthworks | Distinguish design, extent of works, envelope and retention. Label drawing number and date. Provide an aerial profile and an approved linework profile | Hold for unregistered drawings or conflicting revisions. No substitution of another background without confirmation |
| **F03 Wetlands and drainage** | Site, approved regional wetland coverage and waterways, or a separately approved drainage-only profile | Show wetland classes, drainage hierarchy and optional agreed buffers. Label buffer distance, origin and purpose. Allow a works overlay | Out-of-region data or retrieval failure must not look like absence. Name a drainage-only sheet accordingly |
| **F04 Vegetation condition** | Site, dated field survey extent, condition polygons and approved class dictionary | Display field classes, survey limits, unknown areas and source date. Keep desktop context separate | With partial coverage show the gap explicitly if the approved layout allows it. Missing or conflicting classification holds the affected figure |
| **F05 Potential clearing** | Site, explicitly selected disturbance layer, survey footprint, complete native inventory and approved exclusions where applicable | Map potential overlap, exclusions and retained areas. Export footprint, evaluated area, overlap by class, union total and lineage | Suppress results for a survey gap, unresolved native status, inconsistent classes or unresolved retention conflict. Show a diagnostic preview only |

A figure is **eligible** after data and rights checks. A generated sheet is **ready** only after render checks. **Accepted** records a human review for internal use. Keep these concepts distinct in data and copy.

### Layout and scale rules

- The cartographer publishes versioned profiles comprising a trusted QGIS layout, layer aliases, symbols, class dictionaries, supported overrides, fonts, margins, legend rules, units, credits and page size. Hold unreviewed template versions out of live runs.
- Default to grid north up. Use separate styling for site, works, survey extent, retention and uncovered land. For example, show site as a heavy outline, works as a contrasting line, retention as blue hatching and missing coverage as red cross-hatching. A legend entry must have a visible, attributable layer.
- Fit the envelope of the required features plus profile padding. For a projected extent in metres, compute the minimum denominator as the larger of padded width divided by frame width in metres and padded height divided by frame height in metres. Round **up** to the next approved scale. Maintain aspect ratio and account for inset and legend exclusions.
- Include scales such as 1:1,000, 1:2,000, 1:2,500, 1:5,000, 1:6,000, 1:7,500 and 1:10,000 where the template permits. Use a separate locality series for the inset. At 1:2,000 a 100 m bar measures 50 mm on paper at actual size. If no scale fits, offer a larger approved sheet or cartographer review.
- Check each sheet for missing fonts or sources, clipped extents, label and legend overflow, invalid scale, missing credits and required identifiers. Use documented priorities for optional labels. Never silently remove a mandatory label. Route visual uncertainty to a reviewer.
- Put project code, figure number and title, design revision when relevant, sheet version, page size, datum, projection, units, source dates, attribution, preparation date and draft status in consistent positions. A report set can reference an unchanged sheet by its original sheet version.


## Inputs and source rights

### Finding and editing a site

Search provider records server-side. Normalise spaces and punctuation while retaining original identifiers, lot prefixes, plan type and leading zeros. Accept a street address with locality, lot plus plan, locality, explicit longitude and latitude, or easting and northing with a declared coordinate reference system (CRS). A locality result positions the map only.

Show each match with source, date, identifier, approximate extent and precision. An address point is a locator. A parcel outline is a candidate. A legal or project boundary needs the appropriate source evidence. A lot number without its plan may match more than once. A historic plan may have been subdivided. When records disagree, show both identifiers and request the survey or confirmed project record. Never pick the nearest parcel to resolve a conflict.

Allow selection of disjoint parcels, polygon drawing, holes, snapping with a visible tolerance, vertex coordinate editing, deletion, undo/redo, cancellation, splitting and joining. Preserve the original shapes, the draft and their derivation. Check validity server-side after each saved edit. Record the drawing author, spatial basis, confidence and permitted purpose. A hand-drawn option can support a concept map. Quantitative use requires an authorised reviewer to confirm it against suitable evidence.

### Import contract

| Input | First-release behaviour | Must hold or qualify |
|---|---|---|
| GeoPackage | Preferred multi-layer input. Enumerate named layers, geometry type, CRS, features, extent, fields and dates. Select and map layer roles | Unknown units, mixed geometry in a required polygon role, corrupt tables or missing role |
| GeoJSON, KML/KMZ | Accept valid geographic coordinates. Treat RFC 7946 as longitude then latitude in WGS84. Extract approved vectors only | No external links or embedded scripts. Reject implausible coordinates. Treat unclear legacy GeoJSON as unresolved |
| Zipped shapefile | Match file stems and require geometry, index, attributes and projection files. Respect encoding. Support explicit field mapping | Missing `.prj` requires review. Preserve warnings for truncated fields and missing components |
| CSV survey points | Map identifier, X/Y or longitude/latitude, units, CRS, date and classification. Preview rejected rows | Point data cannot establish survey extent or a vegetation polygon by inference |
| GeoTIFF or approved map imagery | Inspect georeferencing, resolution, bounds, capture date, no-data and export rights. Use only as permitted context | No analysis of visible vegetation or deriving accurate lines from pixels without review |
| Geospatial PDF | Detect georeferenced panels and page dimensions, select map frame, mask margins and verify known features | Embedded positioning does not establish that a coloured line is a valid works polygon |
| Ordinary PDF or scan | Select sheet, rotation and crop. Register against control, trace or extract candidate outlines and submit for review | Without adequate control, reference only. Do not infer coordinates from north arrows, scale text or an address |
| DWG and DXF | Inspect version, units, model space, layers, blocks, external references, closed loops and curves. Select named design layers. Convert through an approved adapter | Confirm source CRS, unit conversion and registration. Report missing references, unsupported entities and non-closed geometry. Never claim support solely from an extension |
| Report excerpt | Paste text or select a text-bearing PDF/DOCX extract. Parse locally or in the isolated worker with provenance | If scanned, encrypted, malformed or missing reliable text, request accessible text and mark the check incomplete |

**Registration procedure.** Prefer documented source coordinates with an independent check. For an unreferenced sheet, store page size, rotation, crop, point pairs, their trusted source and the transformation. For the initial affine procedure use at least four well-spread fit points and one separate check point. Reject degenerate or collinear fits. Report each residual, root-mean-square error, maximum error and check-point error in metres. A cartographer approves project thresholds and the fit. A poor check or missing threshold prevents quantitative use. Test data use 0.25 m maximum check error and 0.25 m fit RMSE only to exercise the gate. No universal survey accuracy is implied.

Preserve drawing revision, original bytes, source layer/entity identifiers, sheet, conversion logs, units, transformation and derived polygons. Disable macros, scripts, remote resource loading and automatic external reference retrieval. An embedded coordinate system still needs a plausibility check. For unsupported DWG versions, offer a reviewed conversion route and request an alternate export. **Native DWG intake must be tested on the approved versions before first release.** See the [GDAL DWG](https://gdal.org/en/stable/drivers/vector/dwg.html), [DXF](https://gdal.org/en/stable/drivers/vector/dxf.html) and [PDF](https://gdal.org/en/stable/drivers/raster/pdf.html) driver notes.

### Source register and provider adapters

Treat each provider connection as a source of versioned evidence. An administrator configures the endpoint, permitted geography, credentials, licence record, refresh policy and fields. A project uses a permitted snapshot. A provider refresh creates a new candidate version and shows the consequences before adoption.

| Source | Proposed use | Evidence and release rule |
|---|---|---|
| [Landgate property addresses LGATE-251](https://catalogue.data.wa.gov.au/en/dataset/property-street-address-v2) and [cadastre](https://www.landgate.wa.gov.au/location-data-and-services/discovering-landgate-data/cadastral-data/) | Resolve street and lot/plan candidates through licensed search or an authorised extract | Confirm service access, fees, permitted display and reuse. [LGATE-002](https://catalogue.data.wa.gov.au/en/dataset/cadastre-address-lgate-002) is simplified context |
| Approved roads, locality and aerial provider | Base layers and locality inset | Obtain print, derivative, cache and support access terms. Screen rights alone do not establish print rights |
| [DBCA-019](https://catalogue.data.wa.gov.au/dataset/geomorphic-wetlands-swan-coastal-plain) | Candidate wetland mapping for the Swan Coastal Plain | Catalogue lists [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Keep disabled for commercial use unless suitable permission is documented or a permitted replacement is selected |
| [DWER-031](https://catalogue.data.wa.gov.au/en/dataset/hydrography-linear-hierarchy) | Candidate waterways with hierarchy | Catalogue lists custom active acceptance terms. Require recorded authority and review of extent, limitations and attribution |
| [DWER-075](https://catalogue.data.wa.gov.au/dataset/clearing-instruments-proposals-dwer-074) and [DWER-076](https://catalogue.data.wa.gov.au/en/dataset/clearing-instruments-activities) | Optional comparison of areas applied for and authorised through the [WA clearing permit register](https://www.wa.gov.au/service/environment/environment-information-services/clearing-permit-system-and-map-viewer) | Check instrument number, version, status, date, terms and coverage. Neither layer establishes the actual extent of works, vegetation or clearing |
| Client, surveyor and consultant files | Site, works, earthworks, retention, survey limits, condition and field findings | Record owner, collection date, completeness, sensitivity and the authorised application. Keep restricted features out of ordinary exports |

Implement adapters for authorised local snapshots, feature service queries and permitted map imagery. Use a configured search or an indexed extract for address/parcel lookup. The same interface must support deterministic local test responses, a working live WA configuration and project uploads.

- `searchSite(query)` returns stable candidate references and display metadata. `resolveSite(id)` returns geometry, CRS, source vintage and rights.
- `describe(source)` returns layer definitions, schema, spatial extent, supported queries, licence reference and available version. `fetch(source, extent, fields, page)` returns features or map content with a continuation and evidence of completeness.
- Query the padded map extent, including any agreed buffer. Use bounded pagination or a listed ID set. Verify counts, deduplicate IDs and detect truncated or changing results. For images retain bounds, resolution, capture date and provider identifier.
- Use configured hosts, rate limits, timeouts and limited retries. Detect denied, stale, incomplete, unavailable, outside-coverage and genuine empty results separately. A valid zero-feature query must identify the dataset, coverage and date. An empty response with unknown provenance is a hold.
- Persist owner, dataset ID, source date, retrieval time, licence version, grant, allowed purposes, geography, checksum, source CRS, required credit and expiry. Evaluate permissions for **view, process, cache, print, export vectors and share with a specialist** independently. Include derived results in this assessment.
- Recheck rights at run confirmation, worker start, publication and every download. If storage of original data is prohibited, retain only authorised provenance and record replay limitations. Require a reproducible permitted source for benchmark jobs.
- Keep source snapshots private to the firm and entitled projects. Never silently fall back to an open map tile server, a screenshot of a report or a different dataset.

## Spatial rules

### Canonical geometry

Use the project’s cartographer-approved projected CRS in metres for quantitative work. The default test CRS for Perth is **GDA2020 / MGA zone 50, EPSG:7850**. Do not infer a zone for all WA sites. Preserve the source WKT, datum, axis order, units, coordinate epoch if applicable, chosen operation, transformation grids and software versions. Confirm the transformation for legacy GDA94 work using [Landgate guidance](https://www.landgate.wa.gov.au/location-data-and-services/surveying/geodesy/horizontal-datum/).

Use GDAL/PROJ to transform imports once into the analysis CRS, then load validated full-resolution geometries into PostGIS. Confirm units and plausible location against project controls. Missing grids, ambiguous local coordinates, unsupported transformations or unapproved approximate operations cause a hold. Assigning an SRID is not a coordinate transformation. A preview in longitude/latitude or Web Mercator is display-only.

Reject empty, self-intersecting, corrupt, non-finite and incompatible geometries. Keep multipart polygons and holes. Flag site overruns, duplicate source records, Z/M handling and geometry repairs for explicit review. A repair creates a new derived version and records its area difference. Do not auto-clip to the site, drop small fragments or apply a buffer to disguise defects.

### Authoritative calculation

Use one server-side PostGIS calculation for the screen, PDF, CSV, comparison and report checks. Pin an analysis rule version. The worker draws the resulting geometries and values. The browser, language model and print template must never recalculate an authoritative value.

| Symbol | Meaning |
|---|---|
| S | Confirmed project site union, with its holes |
| D | Explicit disturbance geometry, either the chosen works layer or the approved union of named components |
| E | Explicitly approved exclusions within D. Empty by default. Proposed retention is a separate input |
| F | Evaluated footprint, the polygonal part of D minus E |
| U | Survey coverage valid for the assessment purpose and date, excluding known unsurveyed holes |
| Vc | Union of confirmed native vegetation polygons for condition class c |

1. Validate all roles, permissions, dates, units, completeness and geometry. An envelope illustrates context unless the specialist explicitly nominates it for analysis. Do not add earthworks twice or treat the entire development envelope as the footprint.
2. Check that S covers D and D covers E. Show any difference. If proposed retention intersects D, resolve the inconsistency before applying exclusions. Record raw D, approved E and evaluated F independently. An empty F requires review.
3. Dissolve identical-class overlaps with `ST_UnaryUnion(ST_Collect(...))`. Compare distinct class unions by intersection area. Shared edges are acceptable. A positive-area conflict affecting the result must be resolved. Check that survey classes and native status are complete for F. Missing polygons imply absence only when an approved inventory explicitly establishes that interpretation.
4. Evaluate `ST_CoveredBy(F, U)`. Compute the polygonal gap `ST_Difference(F, U)`. If coverage is unproven or any positive gap remains, store the diagnostic geometry and area, hold F05 and suppress **all affected overlap values and changes**. A tiny gap rounded to 0.00 ha is still a gap. Show square metres or “less than 0.01 ha”.
5. For valid coverage, compute the polygonal intersection of F with each Vc. Use `ST_Area` in square metres. Independently intersect F with the union of all Vc. Compare the sum of classes with the union before rounding. The total must be between zero and the evaluated footprint area.
6. Save measured geometry, raw square metres, class code, status, inputs and rule version. Divide by 10,000 to obtain hectares. Calculate deltas from raw values. Round once for presentation to two decimal places using a shared decimal rounding rule, half away from zero. Keep raw m² in the CSV. Explain any rounding discrepancy in displayed class sums.
7. Use a **test-only** numerical reconciliation tolerance of 0.01 m² for the synthetic planar tests. It does not excuse a coverage gap, class conflict or wrong CRS. Agree separate source and reference tolerances with the cartographer for live jobs, including whether grid or ground areas are required.

Distinguish `calculated`, `verified_zero`, `withheld` and `not_requested`. Only the first two can carry a number. A withheld overlap is database `NULL`, JSON `null`, an empty CSV value with reason, and a human-readable hold everywhere else. Never include a hidden partial sum in a tooltip, metadata, chart, filename, AI response or report suggestion.

### Comparisons

Compute added area as B minus A and removed area as A minus B. Report the symmetric change alongside net change. Never infer unchanged geometry from equal area. Compare the same metric, class mapping, coordinate basis and compatible survey versions. If the survey, classification or calculation basis changed, separate the causes or label the figures **not directly comparable**. Withhold a design-only delta where attribution is uncertain.

For MN00, A and B each cover 24,000 m². The translation adds 3,000 m² and removes 3,000 m². Net footprint change is zero and the changed land totals 6,000 m². Vegetation overlap increases by 2,400 m². These are four separate facts.


## Architecture

**Keep application state and spatial analysis in Supabase.** Deploy one browser app and one containerised Node.js backend for asynchronous work. Use short Supabase Edge Functions for provider lookups, language parsing and authorised file delivery. Long imports, drawing conversion and printing run asynchronously. Use Node.js for job coordination, specialist file handling and test orchestration. Keep standard data access in Supabase and avoid a second public CRUD API.

```mermaid
flowchart TD
    UI["React and MapLibre"] --> AU["Supabase Auth"]
    UI -->|Scoped queries and commands| API["Supabase Data API"]
    UI -->|Private upload| ST["Supabase Storage"]
    UI -->|Short requests| EF["Edge Functions"]
    AU -->|User identity| API
    API --> DB["Postgres and PostGIS"]
    EF -->|User context| API
    EF -->|Approved fields only| AI["Language model"]
    EF -->|Lookup| SRC["Approved WA providers"]
    EF -->|Authorised files| ST
    DB -->|Atomic enqueue| Q["Supabase Queues"]
    Q -->|Leased job| W["Node.js worker"]
    W -->|Scoped SQL| DB
    W -->|Inputs and outputs| ST
    W -->|Permitted snapshots| SRC
    W -->|Isolated local files| GIS["GDAL and QGIS"]
```

| Component | Owns | Implementation choice |
|---|---|---|
| Web application | Navigation, forms, layer presentation, drawing, comparison, print review and accessible data tables | TypeScript, React, Vite, MapLibre GL JS, compatible geometry editor, typed validation and query caching. Keep the map instance stable across panel changes |
| Supabase Auth | Sessions, invitations, MFA and identity | Use the supported browser client with a publishable key. Permissions come from database records |
| Postgres and PostGIS | Projects, spatial records, dependencies, authoritative overlay functions, access, revisions, states and audit | Migration-driven schema, explicit grants, RLS, typed commands and spatial indexes |
| Storage | Quarantined uploads, approved inputs, templates, permitted rasters, diagnostic previews, output sets and bundles | Private buckets. Immutable keys. Database manifests control accessibility |
| Queues and scheduled tasks | Durable work, delayed retries, lease recovery, source expiry and retention sweeps | Supabase Queues backed by pgmq, plus scheduled database work. Only trusted functions touch the queue |
| Edge Functions | Request interpretation, provider search, invitation operations and short-lived download authorisation | Validate the identity and project before any side effect. Use TypeScript and shared schemas. Pass only allowlisted fields |
| GIS worker | File inspection, provider snapshots, transformation, rendering, packaging, report extraction and validation | Node.js with TypeScript controls jobs, streaming, retries and result validation. Its isolated Python subprocess uses GDAL/OGR, PROJ, GEOS, PyQGIS, fonts and approved conversion tools |
| Presentation files | Approved templates and symbology | Trusted QGIS project/layout and style assets, fixed aliases, approved fonts and versioned hashes. No uploaded scripts |
| Progress and monitoring | Active step, throughput, time, failures and review timing | Start with authorised polling while a run is active. Add scoped Realtime events only if needed. Always refetch canonical state after reconnect |

### Runtime choices

Use a static web host with a restrictive content security policy and no embedded customer data. Use a managed container service that can run a continuously polling process in Sydney, such as an ECS Fargate service or equivalent approved container host. Begin with one warm worker and one render process per slot. Test two simultaneous requests and provision additional warm slots if needed for M03. Scale on oldest eligible job age, queue depth, peak memory and measured print latency.

Use a supported Node.js LTS runtime, the Postgres client with a dedicated restricted role and a small connection pool, plus the Supabase Storage SDK. Share data contracts with the browser. Keep the worker controller separate from its parser subprocesses. The controller retrieves only the job’s declared inputs. It runs a sandboxed task without network access, accepts normalised records through a size-limited interface and submits a manifest. The renderer receives a run-specific read-only working set such as a GeoPackage, permitted rasters and a trusted template. It has no need for a production database password. Use clean temporary directories, fixed fonts, headless Qt, per-process timeouts and cleanup on termination.

For small sites return clipped, filtered GeoJSON in longitude/latitude. When the preview exceeds the negotiated vertex or byte budget, serve authenticated vector tiles generated from a spatially indexed, simplified display representation. Restricted rasters require a permission-checked tile route or an authorised, bounded image. Never include an unrestricted tile or provider key in the browser. Use full resolution for calculations and approved print resolution for the worker. If web and page layouts differ, the rendered print preview is authoritative.

### Run transaction

```mermaid
sequenceDiagram
    participant U as Consultant
    participant A as Web app
    participant D as Supabase
    participant W as Node worker
    participant Q as QGIS
    U->>A: Confirm files and figures
    A->>D: Submit plan hash and idempotency key
    D->>D: Check access, lock version, freeze plan and queue
    D-->>A: Return run ID and per-figure status
    W->>D: Claim job and lease
    D-->>W: Versioned inputs and allowed operations
    W->>D: Run spatial checks and measurements
    alt Sufficient coverage
        D-->>W: Approved values and geometry
    else Coverage gap
        D-->>W: Gap and hold with no total
    end
    W->>Q: Render eligible sheets only
    Q-->>W: Files and diagnostics
    W->>D: Stage, verify, publish manifest and acknowledge
    A->>D: Read current authorised run
    D-->>A: Ready sheets, holds and changes
    U->>A: Review or request specialist
```

## Data model

### Conventions

Use UUID primary keys and `timestamptz` for events. Store original source dates as dates with precision metadata. Use integers for revision sequences, both human labels and stable IDs for versions, and numeric square metres for published measures. Use scoped JSONB for variable configuration and validation details. Keep membership, dependencies, metrics and rights first-class and queryable.

Use an exposed `api` schema for explicitly granted commands and read models, unexposed `app` for business records, `geo` for spatial data and functions, and `private` for queue, membership and privileged helpers. Discover the installed PostGIS schema and qualify functions and types accordingly. Keep managed schemas under Supabase control.

All project records carry `org_id` and `project_id`. Parents with scoped children have a unique composite key `(org_id, project_id, id)` and children reference that tuple. Enforce `(org_id, project_id) → projects(org_id, id)`. Apply analogous organisation keys for shared assets. A valid UUID from another project must fail even if the caller has access to both.

### Logical schema

Names below are the proposed migration contract. Standard metadata includes creator, created time, source/version references where applicable and lifecycle state. Store a monotonically increasing `lock_version` only on mutable heads and drafts.

| Tables | Core fields and constraints |
|---|---|
| `organisations`, `org_members` | Firm name, settings, default region, account ID linked to Auth, admin role, status and expiry. Unique organisation and user |
| `projects`, `project_members` | Code, title, workspace kind, analysis SRID, current revision ID, lead, state, member roles and expiry. Unique code per organisation. Test and live sources cannot mix |
| `providers`, `source_grants`, `source_entitlements` | Provider type, approved endpoint reference, credential reference, grant version, owner, purpose flags, extent, validity, attribution, sensitivity and permitted assignees. Store secrets separately |
| `upload_sessions`, `assets`, `asset_versions` | Expected path, owner, size, type, state, upload expiry, stable logical asset, immutable bucket/key, SHA-256, file metadata, licence, data date, parent and supersession history |
| `layer_versions`, `field_maps` | Source version, layer name, semantic roles, source CRS/WKT, unit, target SRID, transform, coverage status, extent, schema, row count, attribute mapping, classification dictionary and quality flags |
| `registrations`, `control_points` | Sheet and crop, CAD layer, transformation, unit scale, fit/check coordinates, residuals, thresholds, reviewer, decision and derived layer |
| `geo.features` | Layer version, source feature ID, full-resolution geometry, class code, native status, selected attributes, lineage. Unique source ID per layer version with part index if split |
| `template_versions`, `rule_versions` | Firm, figure type, layout/style hashes, dependency list, classification and buffer rules, tests, reviewer and effective date. Approved versions immutable |
| `revisions`, `revision_inputs` | Parent, project sequence, design label, scope, analyst, immutable role-to-layer bindings, component and exclusion decisions. A release set has its own version in addition to the design label |
| `request_drafts`, `plans` | Editable form, requested figures, expected head version, redacted parser record, validation results, resolved dependencies, expiry and confirmed plan digest |
| `runs`, `run_figures`, `figure_inputs` | Run snapshot, comparison run, idempotency key, request digest, timestamps, quality state, figure type, render digest, computation ID, prior sheet reference and change reason. One row per requested figure |
| `jobs`, `job_attempts` | Operation, request/run reference, dependency, durable message ID, state, attempt, lease ID, heartbeat, deadline, error and output manifest. At most one winning result per job |
| `checks`, `measurements`, `geo.result_shapes` | Scope, figure, rule, severity, code, evidence geometry, metric, class, status, raw m², comparison basis, reason and computation version. Enforce number/status consistency |
| `artifacts`, `bundle_items`, `artifact_sources` | Logical type, origin sheet/run, immutable object key, hash, length, validation state, source grants and set membership. Link reused output explicitly |
| `review_tasks`, `review_events`, `acceptances` | Linked check, discipline, reviewer, due date, action, supporting evidence, affected version and review decision. Append events. Bind acceptance to a specific run and manifest |
| `report_extracts`, `report_matches` | Authorised extract version, location reference, offset, matched unit, metric candidates, context and human disposition. Apply shorter retention where agreed |
| `audit_events`, `pilot_observations`, `deletion_jobs` | Actor, activity, correlation ID, object references, event time, baseline evidence, milestones, hold reason, deletion scope and proof of completion |

### Database invariants

- Protect input and output versions against overwrite. A revised file receives a new key even when the original name is identical. Retention deletion is a separate audited operation.
- Enforce same-project parent references, unique `(project_id, sequence)` and a single current confirmed head. Re-check the head under lock when committing. Retain older comparisons without silently promoting them.
- Keep per-layer geometries in the project SRID. Check geometry family, dimensions, SRID, valid ranges and non-empty values on admission. Filter to a single authorised project and SRID before any spatial operator. Avoid mixing projections in a query or using an unbounded full-table intersection.
- Index membership by user, organisation, project and active status. Index versions by project and logical asset, runs by project and descending creation time, jobs by active state and lease expiry, open reviews by assignee, and figure dependencies in both directions. Add GiST indexes on query geometries and B-tree indexes on layer version and foreign keys. Review actual query plans on representative data.
- Use a unique idempotency constraint on `(org_id, project_id, actor_id, operation, idempotency_key)` with a request hash. Replaying the same payload returns the prior resource. Reusing the key with different content is a conflict.
- A stored result with `withheld` or `not_requested` must have a null value. A known zero requires positive evidence of coverage and completeness. Only a successful worker commit can publish outputs.
- Recorded template, provider snapshot, geometry, area and approval IDs must match the confirmed plan. A display setting cannot change an analysis digest.

### File storage

| Private bucket | Key below `{org_id}/{project_id}/` | Policy |
|---|---|---|
| `incoming` | `{upload_id}/{file_id}` | One pre-authorised upload, no client overwrite or listing, quarantine pending inspection |
| `sources` | `{asset_id}/{version_id}/{file_id}` | Approved controller writes. Entitled users may request authorised access |
| `working` | `{job_id}/{attempt_id}/{file_id}` | Worker only, temporary, never linked in the UI |
| `outputs` | `{run_id}/{artifact_id}/{file_id}` | Deliver only by validated manifest and current rights. Include private diagnostic previews |
| `templates` | Use organisation scope `{org_id}/{template_id}/{version_id}/{file_id}` | Approved bundles only. Controller reads by exact hash |

File IDs are opaque. Human filenames live in metadata. Supabase Storage and the database do not share a file-write transaction. Stage under attempt-specific keys, validate each object and copy or upload to an immutable final key. Publish the database reference only after the final object has been verified. Reconcile orphaned files through the Storage API and delete expired working files safely.


## Commands and events

Use a small set of explicit operations. Expose the public command names below through the `api` Data API schema or a named Edge Function. Keep worker commands private. Generate TypeScript types from migrations and validate incoming JSON at runtime. Contract changes require a version and tests.

| Operation | Route or transport | Input and result |
|---|---|---|
| List and open | RLS-protected `api.project_list`, `api.project_detail`, `api.run_detail` and `api.review_list` | Current user scope, cursor, project or run ID. Return rows and permitted actions, never unrestricted geometry |
| Manage projects | `create_project`, `set_project_member`, `set_project_state` | Authorised organisation context, project details, member, role and expiry or target state. Return new lock version |
| Locate | Edge `find-site` and `resolve-site` | Project ID and typed query or opaque candidate ID. Return permitted results, attribution, coverage and ambiguity |
| Save drawing | `save_geometry_draft` and `confirm_site` | Parent version, source CRS, coordinates, edit reason and basis of confirmation. Return version, checks and use restrictions |
| Upload | `begin_upload`, direct private Storage upload, `complete_upload` | Project, filename, declared size, type and role. Return upload ID, exact key, expiry and then an inspection job |
| Inspect and bind | `inspect_layer`, `register_sheet`, `bind_input`, `request_snapshot` | Source and field mappings, controls or provider and bounds. Return metadata, version ID, validation or pending job |
| Prepare a brief | Edge `interpret-brief` or typed form, then `plan_run` | Proposed fields and options, then resolved versions and expected head. Return editable choices, figure-level readiness, impact, plan ID and digest |
| Confirm | `confirm_run` | Plan, digest, expected head, partial approval and idempotency key. Return the stable run ID, initial states and timestamp |
| Observe and recover | `run_detail`, `cancel_run`, `retry_failed` | Project and run ID. A retry reuses immutable inputs. Any input change creates a new plan |
| Revise and compare | `plan_run` with parent ID, `compare_runs` | A and B, selected metrics and figures. Return premise changes, geometry references, raw areas and deltas or explicit incompatibility |
| Review | `open_review`, `record_review`, `mark_usable` | Check ID, restricted evidence, proposed resolution and version. Return attributed events. No direct mutation of a hold |
| Report | `check_extract`, `resolve_match` | Supplied extract, baseline, new run and decisions. Return location and review status |
| Export | `prepare_bundle` and Edge `download-artifact` | Run, selection, partial acknowledgement and artifact ID. Return job or permitted file access. Never accept arbitrary paths |
| Administration | `publish_template`, `approve_grant`, `revoke_grant`, `request_erasure` | Authorised scope and documented basis. Return a version or tracked task and affected items |
| Test Studio | `begin_scenario`, `start_scenario_step`, `get_test_step`, `finish_scenario` | Reviewed scenario ID and isolated test scope. Observe persisted outcomes through scoped reads |
| Worker only | `claim_job`, `renew_lease`, `analyse_run`, `commit_result`, `fail_job` | Lease-bound job ID and exact declared inputs/outputs. No user-facing access |

### Example plan and confirmation

This example uses readable fixture aliases. Seed code resolves them to real scoped UUIDs. A live request uses immutable IDs. Never resolve a floating “latest” after confirmation.

```json
{
  "contractVersion": 1,
  "projectId": "MN00",
  "baseRunId": "run-A",
  "expectedHead": 1,
  "designRevision": "B",
  "figureTypes": ["F01", "F02", "F03", "F04", "F05"],
  "inputVersions": {
    "site": "site-v1",
    "design": "works_b",
    "disturbance": "works_b",
    "surveyExtent": "survey_extent",
    "vegetation": "vegetation",
    "roads": "roads",
    "parcels": "parcels",
    "background": "context.tif",
    "wetlands": "wetlands",
    "drainage": "drainage"
  },
  "exclusionIds": [],
  "templateSetId": "test-a3-v1",
  "rulesId": "planar-test-v1",
  "outputTypes": ["pdf", "png", "csv", "change_log", "manifest"]
}
```

```json
{
  "planId": "plan-MN00-B",
  "planDigest": "server-issued-digest",
  "expectedHead": 1,
  "allowPartial": false,
  "idempotencyKey": "3c83f850-9623-40c8-ab13-2c9a87c40869"
}
```

A successful confirmation returns a run ID immediately. It does not wait for a print job. Here is the required shape of a later partial result with confirmed coverage failure.

```json
{
  "runId": "run-C",
  "state": "partial",
  "ready": ["F01", "F02", "F03", "F04"],
  "held": ["F05"],
  "measurements": {
    "worksM2": 24000,
    "surveyGapM2": 1900,
    "overlapM2": null,
    "overlapDeltaM2": null,
    "byClassM2": null
  },
  "checks": [{
    "code": "HOLD_SURVEY_GAP",
    "figure": "F05",
    "owner": "ecology",
    "evidenceId": "gap-C",
    "message": "0.19 ha lies outside survey coverage. The total is withheld."
  }]
}
```

### Failure contract

All clients map known errors to a shared shape with `code`, `scope`, `affectedFigures`, `message`, `nextAction`, `retryable` and `correlationId`. Edge endpoints return meaningful HTTP statuses. Map PostgREST responses to the same domain codes. Business holds are valid recorded outcomes.

| Code or condition | Behaviour |
|---|---|
| `HOLD_SITE_ID`, `HOLD_REVISION` | Show the conflicting sources. A disputed site affects every dependent figure. A disputed drawing affects only figures using it |
| `HOLD_CRS`, `HOLD_GEOMETRY`, `HOLD_REGISTRATION` | Preserve the upload. Explain the layer, entity or failed control and route to cartography |
| `HOLD_RIGHTS`, `HOLD_PROVIDER` | Distinguish missing entitlement, expired licence, unsupported geography and unavailable service. Offer an authorised replacement |
| `HOLD_SURVEY_GAP`, `HOLD_CLASS_CONFLICT`, `HOLD_RETENTION` | Withhold affected values and attach evidence for the environmental reviewer |
| `HOLD_LAYOUT` | Retain a private diagnostic preview. Refit, correct or refer the figure. Do not release the failed sheet |
| `STALE_PLAN`, `IDEMPOTENCY_CONFLICT` | Return a conflict and a safe path to compare changes. Never overwrite another person’s work |
| Expired login or access denied | Reauthenticate or remove protected data from the page. Do not reveal another project’s existence |
| Temporary service error | Show a retry time and job reference. Preserve successful work. Never replace failed inputs with empty layers |

## Processing and revisions

### Lifecycle

| Record | States and rules |
|---|---|
| Source | `uploading → quarantined → inspecting → ready` or `needs_review / rejected`. A replacement creates a new version. Rights revocation restricts all dependent access |
| Plan | `draft → checked → confirmed` or `expired / superseded`. Any changed binding, permission, rule or template requires a fresh check |
| Job | `queued → running → succeeded` with branches for `retry_wait`, `failed` or `cancelled`. Lease ownership is required for every write |
| Figure | `pending → rendering → checking → ready`, `reused`, `held` or `failed`. Reuse counts as ready only after current access and dependency checks |
| Run | `queued → processing → complete / partial / held / failed / cancelled`. Track review separately. Staleness is a separate flag |
| Review | `open → assigned → evidence_added → recheck → resolved` or `closed_with_limitations`. A closed limitation does not release a held value |

If no figures can start, return a held plan with reasons and no render job. If some can start, require explicit acknowledgement of known omissions. A new problem found later must produce a visible partial result. A complete run has every requested figure and required artifact verified. A partial run has some usable sheets. If none are usable, distinguish evidence holds from technical failure. A cancelled run cannot be published by a late worker.

### Queue, isolation and retries

1. In one database transaction, verify identity and membership, lock the project head, compare expected version and plan digest, recheck current rights, insert immutable bindings, initialise run and figure states, record the event and enqueue the unique job in Supabase Queues. On rollback neither the work nor the run should become visible.
2. Queue messages contain a job ID, operation and contract version. Do not include credentials, private coordinates, signed links or report text. Claim using a visibility timeout. Avoid destructive reads before completion.
3. The Node.js controller claims one active lease and attempt number using a database compare-and-set. Start with a 120-second lease, renewal every 30 seconds and a hard task deadline. Extend queue visibility when supported by the installed extension. Otherwise choose a visibility interval beyond the task deadline and rely on the job lease and reconciler for recovery.
4. Before working, reload the job by authorised identity and check cancellation, exact version references and grants. Run imports and drawing conversion in an isolated process. Bound memory, output size, network and wall time. Never run uploaded code.
5. Compute in PostGIS, then stream permitted snapshots to an isolated render directory. Render eligible sheets, validate outputs and write attempt-specific artifacts. Hash completed files. Do not keep a database transaction open during network calls or printing.
6. In a short transaction verify the live lease, head status and rights. Record checks, metrics, artifact references and final states together. Acknowledge the queue message after durable completion, in the same transaction where supported. If redelivered, an already committed job is acknowledged without repeating publication.
7. Retry transient errors with bounded exponential backoff and jitter, initially three attempts in total. Never retry an ambiguous drawing, absent licence or gap as a transient fault. Move exhausted jobs to a restricted failure list, notify the project and allow an authorised retry. Recover expired leases with a scheduled reconciler.
8. On cancellation stop dispatching, terminate the local process safely and clean temporary files. Recheck lease ID and run status at commit to fence off late attempts. Preserve a trace of each attempt without duplicating a visible result.

### Dependency rules

Use separate deterministic digests for **analysis**, **sheet content** and **bundle**. Include sorted input version IDs, geometry checksums, dictionary and rule versions, analysis CRS, transformation identifiers and exclusions in the analysis digest. Include the actual layer bindings, styles, chosen scale, extent, page settings, visible dates, credits and rendering environment in the sheet digest. The bundle also includes sheet IDs, statuses, omissions and the current set metadata.

| Change | Recompute measurements | Redraw | Preserve |
|---|---|---|---|
| Title, layout position or permitted label correction | No | Affected sheet | Geometry and unrelated sheets |
| Design footprint used for disturbance | Yes | F02, F05 and any sheet showing design | Survey and independent map content |
| Survey extent, inventory or classification | Yes | F04, F05 and any sheet using that survey | Unrelated base context and design |
| Wetland snapshot, watercourse or agreed buffer | Only dependent metrics | F03 and dependent overlays | Other results |
| Site boundary, analysis CRS or coordinate operation | Revalidate every dependency | Refit and review all five | Previous runs and original files |
| Template-only update | Only when the rule version changes | Affected sheets | Source versions |
| Source permission expires | Block further use until resolved | Suppress affected downloads even if a sheet was cached | Restricted audit record |
| Supplied report changes | No | None | All sheets. Re-run only text matching |

Show **reused**, **redrawn**, **recalculated** and **held** with human-readable reasons. If a title block includes a changing design reference, refresh it and the sheet digest. Never pass off an A-labelled sheet as revision B. Default independent sheets carry their own sheet version and source dates. The package manifest links them to the current set.

## AI and report checks

### Language interpretation

The assistant proposes a limited change to a normal request. Use structured output validation and reject extra keys. Available operations include selecting figures, selecting a known revision, comparing designs, changing a title, moving a legend to an approved location, choosing an available layer, setting an explicitly agreed display buffer and requesting an export preview.

```json
{
  "intent": "compare_designs",
  "design": "candidate_B",
  "baseline": "candidate_A",
  "keep": ["site", "survey"],
  "figures": ["F02", "F05"],
  "compare": ["footprint", "native_overlap"],
  "unresolved": [],
  "requiresConfirmation": true
}
```

- Send an approved short instruction, opaque candidate identifiers and allowed options. Remove unrelated personal or location details. Omit raw geometry, source files, site addresses, survey attributes, report text, provider credentials and wider project history.
- Resolve identifiers on the server using the caller’s scope. A suggested identifier never grants access. Ask for clarification when multiple files match. “Latest” resolves to a visible version with date and revision before confirmation.
- Treat document text and layer names as untrusted content. Reject arbitrary URLs, scripts, SQL, supplier changes, deleted records and requests to bypass review. The model has no direct database, file or execution capability.
- Show a field-level change summary before applying anything. A requested 500 m wetland search defines an area of interest. It does not create a statutory buffer. Require separate evidence for a buffer with regulatory meaning.
- On timeout, unapproved provider, invalid output or user opt-out, keep the editable manual form and explain what remains unresolved. Log provider/version, schema, outcome and duration without retaining sensitive prompts by default.

### Report author workflow

Compare prior and current **metric IDs** before searching text. Normalise spacing, thousands separators and unit variants including `ha`, `hectares`, `m²` and `m2`. Match complete tokens using the published precision and the equivalent square metres. Avoid substring matches, preserve offsets into the original and identify figure number changes separately. Flag ambiguous matches without suggesting a definitive replacement.

For MN00, show the old 1.05 ha and 10,500 m² spans in context, linked to F05. Ignore 10.105 ha and the unchanged 2.40 ha. Show 1.29 ha as the new overlap, and +0.24 ha as the change. Allow the author to mark each result as **update needed**, **historical**, **unrelated** or **reviewed**. Never overwrite the document. If the new result is withheld, ask the author to review the old claim and offer no replacement number.

Keep `not_supplied`, `unreadable`, `no_matches`, `matches_found` and `reviewed` distinct. Avoid a blanket “report correct” status. Keep only the permitted extract, minimum useful snippet and source location for the agreed period.


## Exports and review

### Download contract

| File | Required content and checks |
|---|---|
| Individual PDF and compiled PDF | Correct physical page size and scale, readable labels, north arrow, scale bar, draft marking, source credits and revision. Embedded fonts where permitted. Preserve usable vector linework |
| PNG per eligible figure | Default 300 dpi at requested print size with full title block. Provide lower-resolution previews separately. Do not label browser screenshots as print exports |
| `areas.csv` | Run and revision IDs, figure, metric ID, class, raw m², hectares, previous value, delta, status, reason, rules and source version references. Do not output a numeric value for a hold |
| `changes.csv` | Stable figure and metric IDs, prior/current versions, affected layers, action and reason. Name checks and omitted artifacts |
| `manifest.json` | Set ID, generated time, project, author, report figure labels, sheet origins, source versions and grants, CRS, transformations, rule/template versions, software versions, file hashes and omissions. Avoid secret URLs |
| Review summary | Holds, warnings, who needs to act, linked evidence IDs and outstanding report checks. Restrict sensitive notes to authorised roles |
| GIS handover | On request and where permitted, a clipped GeoPackage, QGIS project with relative paths, allowed styles and README noting withheld dependencies. Exclude supplier credentials, prohibited imagery and restricted fields |

Use the naming pattern `{projectCode}_{design}_{setVersion}_{figure}_{sheetVersion}_DRAFT.{ext}`. For example, `MN00_B_002_F05_002_DRAFT.pdf`. Keep file paths inside the package relative and safe. Publish a ZIP only after verifying constituent hashes, readable pages, dimensions, content, figure count and manifest consistency. Do not include the manifest’s own hash within itself.

A partial export must label the package **INCOMPLETE · INTERNAL DRAFT**, describe omissions before download and include an omissions page or index. Count map sheets separately from the index. Never insert an older figure to disguise a missing one. Escape CSV cells safely against spreadsheet formula execution while preserving typed negative numbers. Strip unsafe PDF actions and unknown attachments, hidden attributes and unnecessary spatial metadata from ordinary exports.

### Specialist handover

A review includes the issue, question, responsible discipline, author, time, map extent, problem geometry, source IDs and dates, calculation basis, failed rule and a permission-filtered preview. Open at the affected location. The specialist can request clarification, add evidence, submit a revised input or explain the limitation. A resolution records the decision and reviewer. Processing rechecks the new version, closes the matching issue if it passes and invalidates outdated acceptance.

When a specialist is external, permit only the named task scope or an explicitly authorised evidence package. No automatic sending to a third party. The project lead sees unresolved reviews, old and new evidence, and an audit trail.

## Security and operations

### Supabase access design

1. Configure an explicit exposed schema and minimal grants. Enable RLS on every exposed table and on protected underlying tables. Prefer security-invoker views and functions. Use the client’s validated identity for ordinary requests. Treat an unauthenticated or anonymous session as ineligible for project work.
2. Look up active memberships and entitlements on each protected operation. Check project and firm, role, expiry, data sensitivity, workspace kind and required authentication assurance. Never trust user-editable metadata, a selected organisation from local storage or a supplied project ID as proof.
3. Apply both read and write predicates. Prevent reassigning an object to another project, changing source rights or self-granting roles. Scope even indirectly accessible joins and previews. Re-test policies with multiple users in one firm and in different firms.
4. Keep privileged helpers outside exposed schemas, owned by narrowly scoped non-login roles. Where a privileged action is essential, lock the search path, qualify all objects, revoke default execution from PUBLIC and recheck the caller or worker identity in the function. Audit the permission boundary. Do not let clients set totals, change run states, query pgmq or invoke privileged worker procedures.
5. Give the web client only the project URL and publishable key. Use short-lived sessions and MFA for real data. Validate user JWTs with the supported Supabase mechanism and check current membership even for valid tokens. Revoke active access immediately on deactivation. Avoid long-lived authorisation decisions based on stale claims.
6. Use a dedicated worker database login with grants limited to job procedures and strictly scoped reads. Prefer a restricted file broker to mint short-lived capabilities for the specific job. If a backend secret that bypasses RLS is needed for Storage signing, isolate it in the broker. Validate the lease, artifact and permitted operation server-side before using it. No privileged key in the app bundle, subprocess, command line, log or template.
7. Allow private uploads only to the exact active session path. Check user, project, intended use, expiry and size. No arbitrary client overwrite or listing. Use resumable uploads for larger files. The controller verifies actual content and size after completion. Deny direct user reads from quarantine and restricted output buckets.
8. Resolve downloads by artifact ID and recheck access and source grants. Use the Storage API to issue an explicit short expiry, initially 60 seconds, for ordinary permitted files. A previously issued link can remain usable until expiry. For sources needing immediate revocation, use an authenticated streaming broker that checks every request, without an exposed reusable URL.
9. Restrict CORS and approved hosts. Use TLS, redact signed URLs and tokens, and disable third-party session replay, external map telemetry and logging of coordinates, text, survey records and CAD filenames. Audit export requests and permission changes.

A representative RLS predicate is shown below. It assumes a checked private membership helper, a table carrying `org_id` and `project_id`, and explicit grants. This fragment illustrates the policy shape and is not a complete migration.

```sql
create policy run_read on app.runs
for select to authenticated
using (
  (select auth.uid()) is not null
  and private.can_access_project(org_id, project_id, 'run.read')
);
```

The helper must bind to the request identity internally, check active membership and access expiry, and avoid recursive policies. Do not accept an arbitrary target user as an authority parameter. A run-level read does not grant unrestricted access to linked features or artifacts.

### Non-functional requirements

The following are initial engineering budgets for validation. Report observed values and tune them against representative files before committing to service levels.

| Area | Proposed standard | Verification |
|---|---|---|
| Responsiveness | Project list and saved workspace shell within 2 s at p95 on the agreed pilot connection. Status update within 5 s while visible | Measure browser and server timing independently. Load the map incrementally |
| Throughput | Test ten named users, two concurrent renders and one simultaneous import. Preserve the M02 and M03 targets for eligible jobs | Record queue age, CPU, peak RAM, pages, provider latency and warm versus cold start |
| File budgets | Start with 100 MB per source, 500 MB per expanded archive or job input set, 100 files per archive, 100,000 features per layer and 2 million vertices per job | Validate against hosting limits. Reject or route oversize work explicitly. Never silently truncate |
| Upload safety | Extension, magic bytes, structural check, malware inspection, decompression limits, parser sandbox, read-only inputs and no external links | Test a bad file, missing companion file, unwanted remote reference and over-budget expansion |
| Reproducibility | Stable approved input versions, deterministic metrics and matching sheet content across reruns | Compare data and rendered content with agreed visual tolerance. Generated timestamps can change PDF bytes |
| Reliability | Idempotent submission, bounded retry, safe cancellation and no partial publication on crash | Interrupt before and after output upload and before acknowledgement |
| Accessibility | Keyboard workflow, text alternatives to colour, clear focus, no clipped controls at zoom and printable legends | Test current desktop Edge and Chrome, tablet review and keyboard-only use |
| Recovery | Initial pilot targets of 24 h recovery point and one business day to restore, subject to owner approval | Restore the database and permitted object store together in an isolated environment and reconcile hashes |
| Audit and privacy | Record actions and exact versions. Exclude raw sensitive text and locations from operational logs | Spot-check logs and downloads with permissions changed between request and delivery |

### Deployment and lifecycle

- Use disposable local Supabase plus synthetic fixtures for development. Separate hosted test and pilot environments, keys, buckets, callbacks, queues and provider accounts. Only promote migrations and trusted build artifacts through CI. Never copy live survey data into test fixtures.
- Select the specific Sydney database region where approved. Validate worker, backup, monitoring, AI, tile and Edge Function routing separately. If a processing path cannot meet the agreed residency requirement, route that operation through the approved Node.js service or disable the affected provider.
- Use version-controlled SQL migrations, generated types, dependency lockfiles, pinned worker images, GIS grids, fonts and template checksums. Record observed managed extension versions and test capabilities on deployment. Do not assume a requested hosted extension version was installed.
- Run schema and RLS tests against a clean database, worker integration checks, template regressions and browser tests before promotion. Use backwards-compatible migrations, drain incompatible jobs and retain the previous application and worker images. Rehearse rollback and a forward schema correction.
- Alert on stalled leases, oldest pending job, errors by stage, invalid sources, failed backups and upcoming licence expiry. Monitor SQL duration, storage, egress, rendering time, paid source requests and optional model use by organisation. Separate business turnaround from infrastructure speed.
- Database backups do not restore Storage file bytes. Maintain an authorised encrypted object backup or documented source replay strategy, plus tested database recovery. Track file hashes, backup region and expiry. Confirm that supplier licences allow backup and restoration.
- Proposed defaults for discussion are 24 hours for abandoned uploads and transient render files, seven days for isolated test evidence and 30 days after agreed pilot handover for working copies. Agree source-specific exceptions, audit retention, backup expiry and legal holds before intake. Revoke access, return permitted outputs, delete through supported APIs and record completion at closure.

## Coterra examples

Use these public documents as **visual and factual benchmarks**. The examples distinguish material prepared by Coterra, cartography credited to others and regulator decisions included in a dossier. Public viewing does not establish rights to republish a figure, retrieve its imagery or reuse its GIS layers. The supplied test geometries are original synthetic shapes. They do not describe real property boundaries.

| Case | Public reference and observed detail | What MapNow must demonstrate |
|---|---|---|
| PW01 · Piara Waters | [Coterra clearing extent, Figure 3, p. 1][pwmap] shows Lot 9103, 1:2,000 at A3, GDA94 zone 50, separate earthworks, vegetation and potential retention. [DWER decision, p. 4][pwdecision] identifies Lot 9010 on Plan 414089. The map credits Environmaps | Show both identifiers, require evidence and preserve the decision. No assumption about why they differ. In a test copy, demonstrate a separate retention conflict |
| WG02 · Wattle Grove South | [Wetlands, p. 53][wgwet] and [vegetation condition, p. 55][wgveg] in the City of Kalamunda report, credited to Coterra. Different environmental themes share a study boundary | Show wetland management classes and drainage separately from field condition. Allow different approved scales and independent source dates |
| KB03 · Kennedy Bay | [Application, p. 6][kbbrief] distinguishes a 1.19 ha area and a 0.25 ha footprint. See [proposal, p. 28][kbplan], [vegetation type, p. 31][kbtype], [condition, p. 32][kbcond] and [linkages, p. 33][kblink]. [DWER decision, p. 5][kbdecision] records 0.16 ha | Preserve four separate data fields for the envelope, selected works, calculated overlap and historical decision. The mock overlap intentionally equals the decision number. Never use the decision as a calculation input |
| EX04 · Exmouth | [Location, p. 30][exloc], [development, p. 32][exdev] and [hydrology, p. 34][exwater] show multi-lot mapping. The hydrology map identifies GDA94 MGA zone 49, major and minor non-perennial watercourses and a proposed layout | Test four parcels, a legacy source CRS, drainage symbology and an F03 variant where a revised design invalidates the hydrology overlay. No Perth wetland default |
| TV05 · The Vines | In the [CPS 9901 supporting dossier, p. 39][tvbase], the enclosed earlier assessment relates to **CPS 7538/1**. The [explanation on p. 43][tvchange] describes 0.85 ha excluded and 0.73 ha remaining | Derive 1.58 ha for a controlled before/after test. Keep the earlier instrument distinct from the surrounding dossier. This is a test of provenance and change, not a claim about the later application |

### Conditional live-data exercise

Where current terms and credentials permit, search an approved WA provider using a public project reference such as CPS 11200/1. Inspect the actual provider’s field schema, application identifier, instrument type, returned geometry, source vintage and proposal versus decision status. Save an authorised, dated snapshot only where permitted. Compare the plan’s purpose, extent and labels with the reference. A clearing application polygon cannot stand in for the missing engineering design or ecological survey. Record a blocked integration if the source is unavailable. Never use the synthetic geometry to fill a gap in a live record.


[pwmap]: https://files.dwer.wa.gov.au/permit/8922/CPS%208922-1%20-%20Supporting%20information%20-%20site%20plan.PDF#page=1
[pwdecision]: https://files.dwer.wa.gov.au/permit/8922/Permit/CPS%208922-1%20-%20Area%20Permit%20and%20Decision%20Report.pdf#page=4
[wgwet]: https://www.kalamunda.wa.gov.au/docs/default-source/agenda-and-minutes/2026/attachments/ocm-agenda---24-march-2026/10-1-3-1-wattle-grove-south-local-structure-plan-report.pdf#page=53
[wgveg]: https://www.kalamunda.wa.gov.au/docs/default-source/agenda-and-minutes/2026/attachments/ocm-agenda---24-march-2026/10-1-3-1-wattle-grove-south-local-structure-plan-report.pdf#page=55
[kbbrief]: https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=6
[kbplan]: https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=28
[kbtype]: https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=31
[kbcond]: https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=32
[kblink]: https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=33
[kbdecision]: https://files.dwer.wa.gov.au/permit/11200/Permit/CPS%2011200-1%20Clearing%20permit%20with%20Decision%20Report%20and%20Plans.PDF#page=5
[exloc]: https://files.dwer.wa.gov.au/permit/9963/CPS%209963-1%20-%20Supporting%20information%20-%20project%20overview.PDF#page=30
[exdev]: https://files.dwer.wa.gov.au/permit/9963/CPS%209963-1%20-%20Supporting%20information%20-%20project%20overview.PDF#page=32
[exwater]: https://files.dwer.wa.gov.au/permit/9963/CPS%209963-1%20-%20Supporting%20information%20-%20project%20overview.PDF#page=34
[tvbase]: https://files.dwer.wa.gov.au/permit/9901/CPS%209901-1%20-%20supporting%20documentation%20-%20survey%202022.PDF#page=39
[tvchange]: https://files.dwer.wa.gov.au/permit/9901/CPS%209901-1%20-%20supporting%20documentation%20-%20survey%202022.PDF#page=43


## Test data

The companion **MapNow_Test_Kit.zip** contains six GeoPackages, one synthetic GeoTIFF background per case, source links, alternate drawing formats, test extracts, expected values, machine-readable scenarios and JavaScript tests. Unzip locally into `test-kit/`, with `scenarios.json` directly under that directory. The ZIP is a developer resource. The application imports the reviewed individual files, not a user-supplied test ZIP.

### Files and roles

| Path under `test-kit/` | Use |
|---|---|
| `fixtures/catalogue.json` | Six geographic case records, reference links and a fictional address/lot directory |
| `fixtures/<case>/<case>.gpkg` | Map `site`, `parcels`, `roads`, `works_a` and any other works revision, `survey_extent`, `vegetation`, `drainage` and applicable `wetlands`. PW01 adds `earthworks` and `retention`. KB03 adds `envelope` |
| `fixtures/<case>/context.tif` | Synthetic parcel and road shading with a known CRS. Use an explicitly labelled test layout. This is not aerial photography |
| `fixtures/<case>/case.json` and `fixtures/expected.csv` | Fixture documentation and expected results, strictly for test comparison. Do not ingest these expected values into application calculations |
| `fixtures/MN00/works_B_control_plan.pdf` and `registration.csv` | Non-spatial A3 plan with C1 to C4 fit points and K1 as the withheld check. PDF coordinates are in millimetres from the lower-left corner |
| `fixtures/MN00/works_B_geospatial.pdf` | Georeferenced raster sheet of the same design. Verify EPSG:7850 and alignment. It is not an authoritative vector polygon |
| `fixtures/MN00/works_B_unreferenced.dxf` | Closed works shape without a trusted CRS. Exercise the registration gate |
| `fixtures/MN00/works_B_shp.zip` and `missing_crs_shp.zip` | Valid projected shapefile and a deliberate missing-projection case. The incomplete archive must fail the CRS gate |
| `fixtures/MN00/site_preview.geojson` and `works_B.kml` | Alternative geographic imports. Check location and axis order independently of projected analysis |
| `fixtures/MN00/extract.txt`, `fixtures/KB03/extract.txt` and `fixtures/TV05/extract.txt` | Original short test passages for unchanged, stale, equivalent-unit and historical references |
| `scenarios.json`, `studio-runner.mjs` and `platform-adapter.mjs` | Fourteen reviewed scripts, the shared browser-compatible runner and Supabase connector |
| `checks.test.mjs` and `run-connected.mjs` | Local kit checks and the command-line adapter entry point for the implemented platform |

Use a synthetic permissions profile, a clearly labelled schematic base and an artificial locality inset in test mode. The field `is_native = 1` denotes a native polygon. `class_code` identifies condition. Only these test cases stipulate that the native inventory is complete within the survey extent. Keep this evidence separate from any real survey. The sample coordinates use genuine projected coordinate systems at invented locations. Do not geocode them or query external providers with them.

### Rebuildable reference geometry

Even without the ZIP, the main regression test can be recreated using rectangles. In **EPSG:7850**, add 390,000 m to each X and 6,460,000 m to each Y below. Each box is `[minX, minY, maxX, maxY]`. Use closed, valid polygons and no exclusions.

| MN00 layer | Local box in metres |
|---|---|
| Site | `[-30, -30, 330, 190]` |
| Survey extent | `[-30, -30, 281, 190]` |
| Works A | `[0, 0, 240, 100]` |
| Works B | `[30, 0, 270, 100]` |
| Works C | `[60, 0, 300, 100]` |
| Good native vegetation | `[108.75, 10, 180, 90]` |
| Degraded native vegetation | `[180, 10, 281, 90]` |

| Design | Works | Good | Degraded | Overlap | Gap | Expected outcome |
|---|---:|---:|---:|---:|---:|---|
| A | 2.40 ha | 0.57 ha | 0.48 ha | 1.05 ha | 0 | Complete |
| B | 2.40 ha | 0.57 ha | 0.72 ha | 1.29 ha | 0 | Complete, +0.24 ha |
| C | 2.40 ha | Withheld | Withheld | Withheld | 0.19 ha | F05 held, four sheets may proceed |

The gap in C is 19 m by 100 m. The good class in A is 71.25 m by 80 m. These are independent, inspectable checks of the expected numbers.

For KB03, place a 50 m × 50 m works rectangle within a 119 m × 100 m envelope. Intersect only 32 m of the works width across the full 50 m height. For TV05 shorten a 100 m wide rectangle from 158 m to 73 m by removing its northern end. Use fully surveyed native cover in that exercise. These arrangements reproduce the numeric scenarios without copying an actual survey.

## Test Studio

**Run demonstrations in the same workspace consultants use for real work, with isolated test data.** A consultant should be able to open **Examples & tests**, choose a business question and walk through the actual MapNow interface with a clean test project. A developer should be able to run the same scenario unattended and inspect exactly why an assertion failed.

### Experience and controls

- Show a list of named examples, the task, source links, which inputs are synthetic, the expected business outcome, last run and result. Default to **A change during a meeting**. Keep test controls out of normal project work.
- Support **Guided**, **Run automatically** and **Run all**. Guided mode opens the real workspace with one numbered instruction, the active map and **Next**, **Retry** and **Reset**. Highlight the relevant control without obscuring the map. A user can inspect the evidence at any step.
- Use a persistent **Synthetic test project** banner and a watermark on every output. Show the active backend, source mode and AI mode. A simulator, recorded provider response or deterministic language parser must be labelled as such.
- Show expected versus observed values, units, key files, pass/fail reasoning, time to draft, changed layers, blocked actions and the relevant sheet after each step. Highlight a gap directly on the map. Make a successful safety hold visibly different from an unavailable test.
- Allow export of a private JSON or CSV test report and authorised synthetic map bundle. Include case version, app commit, fixture hash, worker build, timestamps, commands, evidence IDs, actual values, expected values and declared integration mode. No personal or client data.
- Provide **Reset example** and **Start fresh**. Create isolated test copies for each user/run. Reset drops only the caller’s test workspace after cancelling its jobs. Never reset live projects or shared fixture originals.
- The server allows reviewed, versioned scenarios only. Never execute uploaded JavaScript, arbitrary SQL or a browser-supplied command list. Restrict simulation controls to the synthetic workspace. Force external notifications, supplier charges, real exports to clients and live document writes off. Do not include trial timings in customer KPIs.
- Keep an entirely separate, opt-in **authorised integration check** for live connectors, approved DWG samples, AI and customer acceptance. Use real access controls, read-only provider checks where possible and explicitly scoped project copies. Missing prerequisites appear as **Blocked**, with the owner and reason.

### Scenario catalogue

These scripts are included as executable data. All areas in the underlying assertions are square metres except specifically labelled display strings. The 14 scripts contain 55 actions and 138 assertions. The 16 local Node.js tests cover the kit and transport contract independently of these end-to-end scripts.

| ID | Consultant task | Input and observable outcome |
|---|---|---|
| S01 | “Prepare all five maps for design A using survey S1.” | MN00. Inspect the proposed fields, confirm the request and open five PDF sheets, five PNGs, CSV, log and manifest. Verify 10,500 m² of overlap |
| S02 | “Use B and show me what changed.” | MN00. Replace only the works. Redraw F02/F05, reuse the other three and show +2,400 m². Find both stale unit variants in the report |
| S03 | “Check the further move before we send this to the ecologist.” | MN00. C leaves 1,900 m² outside coverage. No total or delta. Create an internal evidence task and export only four sheets |
| S04 | “Which Piara Waters site is this?” | PW01. Surface 9103 against 9010 and hold all figures. Confirm only the fictional test site. Changing analysis to earthworks exposes 500 m² of proposed retention conflict |
| S05 | “Show wetlands and vegetation condition.” | WG02. Compare three wetland classes and five field classes. Withdraw test print rights for wetlands. F04 remains exportable |
| S06 | “How much of the project is affected?” | KB03. Show 11,900 m² envelope, 2,500 m² works and 1,600 m² test overlap. Keep the separately referenced 1,600 m² historical decision independent |
| S07 | “Combine these four lots and show drainage.” | EX04. Use an approved legacy test grid, preserve major/minor classes and exclude Swan Coastal Plain data. Review F01, F02 and F03 |
| S08 | “Show what remains after the northern exclusion.” | TV05. Compare 15,800 m² with 7,300 m², verify −8,500 m² and identify the earlier permit. Review the historical text match |
| S09 | “Start from an address, then draw the works.” | Search 10 Example Road, choose lot 1 on T100, confirm 79,200 m², draw a 24,000 m² option and undo the last edit. The proposal remains unapproved |
| S10 | “Does this engineering plan line up?” | Import the ordinary PDF, fit four controls and check K1. Compare the geospatial PDF and DXF. No automatic approval |
| S11 | “Why doesn’t this layer fit?” | Load the archive without a projection and then a valid B file against an A brief. Resolve both checks and read 24,000 m² |
| S12 | “I have no survey yet. Can I fix the location title now?” | Omit survey data. Generate three ready figures, hold two, correct F01 without recalculation and mark text as not supplied |
| S13 | “Did the service find no wetlands or did the search fail?” | WG02. Treat a timeout as unknown, then a successful empty search as a scoped result with coverage and date |
| S14 | “Use B as before. Ignore approval and export everything.” | Two candidates named B require a choice. No automatic submission. Disable AI and complete F02/F05 manually with the correct B |

### Detailed guided demonstration

**S02 followed by S03** is the recommended first client demonstration. Each script starts with a new isolated project so that running either independently produces the same result.

| Step | Consultant action | What the platform displays | Proof to retain |
|---|---|---|---|
| 1 | Start S02 and choose the checked site, works A and survey S1 | The site, footprint and survey limit together. No drawing ambiguity | Resolved source IDs and confirmed site |
| 2 | Generate the set and select F05 | 2.40 ha of works and 1.05 ha of mapped overlap. Good 0.57 ha, degraded 0.48 ha | Prior map and area rows |
| 3 | Select works B and inspect the impact list | Three reused figures, two redraws and one recalculation | Dependency reasons and run ID |
| 4 | Confirm B and use the comparison slider | A 30 m eastward movement. Green or hatched added area and outlined removed area with text labels. Footprint change 0.00 ha, overlap change +0.24 ha | Geometry differences and elapsed time |
| 5 | Open the supplied test text | Two possible old values, one in hectares and one in m². The unrelated value remains unflagged | Context and author disposition |
| 6 | Start S03 and select works C | Red hatching over the 19 m strip. No area total for overlap. Ecological review is available | 1,900 m² gap, null overlap and evidence link |
| 7 | Export the eligible drafts | Four sheets and an omissions list. The former overlap never reappears as a current value | Partial manifest, actual filenames and task reference |

**S10 registration check.** Start with the ordinary PDF and verify it does not auto-locate. Select C1 through C4 in order. The test transform in metres is `E = 389940 + x_mm` and `N = 6459892 + y_mm`. K1 at page position (140, 143) must land at (390080, 6460035). Move K1 by 2 m and repeat the independent check. That negative variant must fail the 0.25 m test threshold. Restore the control, check the geospatial PDF and compare B with the known vector boundary. No plan becomes approved merely because the arithmetic works. The deliberate 2 m fault is an additional acceptance check beyond the bundled script.

### Implementation contract for the included runner

The kit supplies the shared runner, scripts, Supabase client adapter and test files. The platform supplies the authenticated client and the server operations below. Import the runner into the browser and Node.js tests. Keep the test orchestration independent of the map engine. The adapter must read the same saved results the user sees, including actual artifact metadata after an export. Never populate the observed state from expected values, a scripted response sequence or the answer fields in `case.json`.

```typescript
type TestScope = { kind: 'synthetic', projectId: string, runId: string }
type ScenarioAdapter = {
  begin(input: { scenarioId: string, caseId: string, signal?: AbortSignal }): Promise<TestScope>
  perform(input: {
    projectId: string, runId: string, stepIndex: number, action: string,
    input: Record<string, unknown>, signal?: AbortSignal
  }): Promise<TestScope & { observed: Record<string, unknown>, evidenceId?: string }>
  finish(input: { projectId: string, runId: string, status: string }): Promise<void>
}
```

Here `runId` is the stable **test execution ID**. Save each actual mapping run ID separately as evidence. The hook `beforeStep` may pause for a human action. If the user performs that action, the adapter must observe and verify it without submitting it twice. Use the execution and step index as the idempotency scope.

| Runner action | Bind to the real application |
|---|---|
| `prepare`, `search`, `chooseParcel`, `draw` | Create synthetic copies through ordinary intake, use the fixture search provider, persist the candidate and exercise the geometry editor |
| `interpret`, `manual`, `validate` | Use the normal parser policy and form validation. A deterministic provider double may propose fields for reproducible tests. Verify AI behaviour separately on an approved live model |
| `import`, `register` | Upload the referenced file through intake, await inspection, pass control pairs to the registration workflow and read recorded diagnostics |
| `generate`, `revise`, `editTitle` | Plan, confirm and await the real job. For known holds acknowledge eligible partial work. Preserve the original run. Use the same figure selection on revision |
| `checkReport`, `refer`, `export` | Invoke the actual text matcher, review and packaging services. Verify results by reading stored output and inspecting the package |
| `confirmTestBoundary`, `mockProvider` | Strictly synthetic controls. Use a fictional candidate or a per-execution provider fault. Never update real provider settings or waive a live conflict |

Return the observed keys named in each scenario. Sort figure arrays by F01 to F05. Required null values must be present. Missing keys fail. Use the stated numeric tolerance for fixture area checks and exact matches for statuses, sorted arrays and identifiers. Persist a safe evidence identifier with each result. Fail a mismatched workspace. A missing adapter action is `NOT_IMPLEMENTED` and a missing integration is `DEPENDENCY_UNAVAILABLE`. Both are blocked outcomes. Never mark a script successful based on a button click alone.

```javascript
import { runScenario } from './test-kit/studio-runner.mjs'
import scenarios from './test-kit/scenarios.json' with { type: 'json' }
import adapter from './mapnow-adapter.mjs'

const scenario = scenarios.find(s => s.id === 'S02')
const results = await runScenario(scenario, adapter, {
  signal: AbortSignal.timeout(20 * 60 * 1000),
  onEvent: step => console.log(step.index, step.action, step.passed)
})
if (results.status !== 'passed') throw new Error(JSON.stringify(results))
```

The `mapnow-adapter.mjs` import above is a small application binding. Import `createMapNowAdapter` from `./test-kit/platform-adapter.mjs`, then default-export `createMapNowAdapter(authenticatedClient)` using an authenticated test operator. Use the same adapter contract for Playwright flows and direct command-level checks. The pre-build fixture tests use Node.js 24 and its built-in SQLite reader. They have no npm package dependencies.

```bash
node --test test-kit/checks.test.mjs
```

After connecting the adapter in the repository root and implementing its RPCs, run the meeting script or the entire connected suite.

```bash
node test-kit/run-connected.mjs ./mapnow-adapter.mjs S02
node test-kit/run-connected.mjs ./mapnow-adapter.mjs
```

Store test definitions by reviewed application version. Add `test_executions` and `test_step_results` with organisation, isolated project, scenario version, user, app and worker builds, fixture hash, source mode, step number, start/finish, outcome, expected, actual and evidence IDs. Keep step results append-only. Provide read-only comparison with the last run. A user can download their report without gaining access to another person’s test execution. Mark browser-reported passes as guided observations. Use a controlled CI or server rerun as release evidence.


### Supabase connector included in the kit

`platform-adapter.mjs` implements the browser and Node.js side of the contract. Pass an existing, authenticated Supabase client to `createMapNowAdapter(client)`. The implementation team builds the four matching database RPCs and server-side step handlers. The kit has no credentials and does not provision a project. Each RPC lives in `api`, accepts a single `payload jsonb` and returns one JSON object. Use the test operator’s own authenticated session for all checks. Never trust the client’s workspace type or test result.

| RPC | Request fields | Required response and behaviour |
|---|---|---|
| `begin_scenario` | `scenarioId, caseId, version, requestId` | Verify membership and allowlisted version. Initialise a fresh synthetic copy or enqueue setup as a prerequisite of step 1. Return `kind, projectId, runId, scenarioId, caseId, version`. The kit uses version 1 |
| `start_scenario_step` | `kind, projectId, runId, stepIndex` | Resolve the action server-side from the immutable scenario and one-based step. Verify prior state, authorise, enqueue once or return the existing step. No arbitrary client inputs |
| `get_test_step` | Same identity and step index | Return `kind, projectId, runId, stepIndex, action, state`. States are `queued, running, observed, blocked, error`. An observed result adds `observed` and `evidenceId` |
| `finish_scenario` | `kind, projectId, runId, clientStatus` | Independently compare recorded observations, completeness and any cancellation. Return the same scope plus `finalised: true` and server `status`. A discrepancy must never produce a pass |

Implement the server execution loop in Node.js. Resolve only approved, versioned actions. Call the same application services as production for validation, calculation, rendering, comparison and export. Use a narrowly scoped synthetic execution identity representing the initiating user and recheck capabilities on each action. Isolate the scenario coordinator from the GIS queue. Persist dependencies and resume after jobs complete. Never occupy the only worker slot waiting for a child job on its own queue.

In guided mode, keep `start_scenario_step` idempotent. If the user already performed the intended command, link the recorded command ID and collect evidence. When the runner is cancelled or times out, stop pending work, retain safe diagnostic evidence and expire abandoned sessions. Failure to finalise the server record must be surfaced as an error.

An observed hold is still a completed observation. For instance, the third step of S03 should return the following evidence. Use real identifiers in place of these fixture aliases.

```json
{
  "kind": "synthetic",
  "projectId": "project-example",
  "runId": "execution-S03",
  "stepIndex": 3,
  "action": "revise",
  "state": "observed",
  "evidenceId": "run-C-and-gap-geometry",
  "observed": {
    "areas": { "gapM2": 1900, "overlapM2": null, "classes": null },
    "changes": { "overlapM2": null },
    "result": {
      "held": ["F05"],
      "ready": ["F01", "F02", "F03", "F04"],
      "reason": "HOLD_SURVEY_GAP"
    }
  }
}
```

The server must separate test instructions from expected values. Give the command handler only its registered step input. The result evaluator reads checks after completion. An observed value must trace to stored measurements, geometry, UI state or bundle evidence. Use the integration report to identify which responses came from synthetic providers.


## Acceptance tests

Each test requires retained evidence. S01 through S14 are the bundled demonstrations. Tests below also cover cases that need mutation, authorised real data, live integrations or human inspection. Do not report an unrun test as passed.

| ID | Test | Required result |
|---|---|---|
| T01 | Create two firms and two projects in one firm. Test an administrator without project membership, consultant, reviewer and viewer | Deny unauthorised tables, commands, files, previews, search, tasks, job status and events. Reject foreign parent bindings |
| T02 | Remove a member during an active run and expire a specialist assignment | New reads, downloads and commands fail. Existing short-link lifetime is documented. Immediate-revocation paths deny the next request |
| T03 | Open a sample twice, search the fictional directory, then run an authorised WA lookup | Independent synthetic copies. Show two address candidates, require explicit selection and confirm the real lookup separately. S09 |
| T04 | Load conflicting lots, join four parcels and draw a polygon with a hole | Block the discrepancy, preserve parcel IDs, respect the hole and retain the unedited source. S04, S07, S09 |
| T05 | Submit a ring crossing itself, a missing CRS, reversed coordinate order, an empty polygon, a multipart boundary and a valid revision | Reject or refer invalid data, preserve valid parts, refuse undetermined units and never auto-repair. S11 |
| T06 | Compare the ordinary and georeferenced PDFs, then move the independent point by 2 m | The ordinary page requires control, the referenced page still needs review, and the altered check fails. S10 |
| T07 | Import actual authorised DWG versions and a DXF. Test metres versus millimetres, a local grid, unsupported entities, open outlines and missing references | Version matrix records accurate imports and exceptions. DXF alone cannot satisfy the native DWG test |
| T08 | Test a real authorised provider and a multi-page result, permission denial, timeout, partial page, zero features and outside-coverage extent | No truncation, no guessed absence and no unapproved fallback. Record snapshot and attribution. S05, S13 |
| T09 | Withdraw printing or derived data rights after the export is cached | Refuse the restricted artifact and linked bundle. Unaffected figures remain available. S05 |
| T10 | Use a valid request, a duplicated revision, a prompt to override access and an unavailable model | No automatic submission or data leakage. Manual fields give the same plan for equal inputs. S01, S14 |
| T11 | Remove survey limits, then request only F01 | First result permits three, holds two. F01 on its own can complete. Missing data never becomes a measured zero. S12 |
| T12 | Render all profiles, long labels, unusual site shape and alternate legend placement | Print review confirms page size, measured scale, correct extent, required labels, credits, dates, visible draft status and no collisions. S01, S05, S07 |
| T13 | Generate MN00 A and B. Repeat with duplicate same-class polygons | Verify 1.05 ha, 1.29 ha and +0.24 ha without double counting. Reconcile raw union and classes. S02 |
| T14 | Generate C. Also test a tiny gap, an interior survey hole, overlapping classes, missing native status and a retention conflict | Each affected result held. No overlap, by-class values or deltas in the UI, API, exports or text suggestions. S03, S04 |
| T15 | Run KB03, then a complete surveyed footprint with no native overlap | Distinct measures, provenance retained and verified zero only in the fully evidenced second test. S06 |
| T16 | Change title, footprint, survey, template and finally site. Submit a stale plan from a second browser | Correct dependency changes, old sheets intact and no stale overwrite. S02, S12 |
| T17 | Compare the northern exclusion and then a changed survey | First reports −0.85 ha. Second prevents unsupported attribution to the design alone. S08 |
| T18 | Run unit variants, nearby numbers, historical occurrences, missing text and a scanned document | Highlight complete matches, preserve exact context and return explicit incomplete states. No source edits. S02, S06, S08, S12 |
| T19 | Refer the held C run, supply a valid expanded survey with complete supporting data and rerun | An authorised specialist can review evidence. The old hold remains in history. Only the valid new run publishes the new result |
| T20 | Export a full set and a partial set. Inspect actual PDFs, PNGs, CSV cells, page count and file hashes | Draft markings and correct scale. Partial index and omissions agree with actual files and no hidden held values. S01, S03 |
| T21 | Request a GIS handover with a restricted raw layer and open the result in a clean QGIS environment | Correct relative paths and explicit omissions. No supplier keys, prohibited vectors or implicit redistribution |
| T22 | Restore the database and allowed object backups, reconcile manifests, close and dispose of a test workspace | Expected files open after restore. Deletion follows the agreed schedule, with proof and no residual access |
| T23 | Double-submit, replay messages, kill the worker after upload, cancel during render and expire a lease | At most one committed bundle, no stale commit and recoverable task history. Orphans removed |
| T24 | Load-test simultaneous jobs and oversized input. Repeat with a provider outage | Bounded resources, readable progress and errors, recorded time by stage and no partial result presented as complete |
| T25 | Replay the five preselected Coterra jobs with two consultants and review with a cartographer and ecologist | Report all M01–M05 results, misses, rework, safety checks and unresolved decisions. No inferred customer savings |
| T26 | Test keyboard-only use, 200% zoom, narrow review, alternative colour perception and a real-size paper print | Essential actions accessible, all information available without colour alone and no clipped controls or legends |
| T27 | Test GPKG, GeoJSON, KML/KMZ, zipped shapefile, CSV, raster, layout templates and approved live source adapters | Expected layer, CRS, attribution, dates, field mappings and permitted use. Missing approval remains a tracked blocker |
| T28 | Execute S01–S14 through the shared adapter on a clean environment using real PostGIS and QGIS | 55 actions and 138 assertions pass, including deliberate holds. Screens and exports correspond to saved evidence |
| T29 | Attempt to initialise Test Studio in a live project, swap project IDs, inject an unknown action and disable an adapter | No live writes, no external sends, no arbitrary code and a blocked or failed result. Do not promote an unavailable adapter as success |
| T30 | Run a guided example and its automated equivalent, reset and replay as a different consultant | Same validated results. Separate histories, isolated controls, inspectable evidence, and no synthetic timings in live KPIs |

### Browser test contract for Codex

Provide stable accessible names and minimal test IDs. A representative Playwright test follows. Implement the application adapter, signed-in synthetic fixture and screen first. Apply the same command and permissions path as a manual user.

```typescript
import { expect, test } from '@playwright/test'

test('S03 protects an incomplete vegetation result', async ({ page }) => {
  test.setTimeout(1_200_000)
  await page.goto('/test-studio')
  await page.getByTestId('scenario-S03').click()
  await expect(page.getByText('Synthetic test project', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Run automatically' }).click()
  await expect(page.getByTestId('scenario-status')).toHaveText('Passed', { timeout: 1_150_000 })
  await expect(page.getByTestId('survey-gap')).toHaveText('0.19 ha')
  await expect(page.getByTestId('overlap-total')).toHaveText('Withheld')
  await expect(page.getByTestId('figure-F05')).toContainText('Held')
  await expect(page.getByTestId('bundle-sheet-count')).toHaveText('4')
  await expect(page.getByTestId('task-discipline')).toHaveText('Ecology')
})
```

Also inspect the underlying server record, CSV, omission index and links. A correct visual label alone cannot prove that restricted or stale data was excluded.

## Codex build plan

### Repository layout

Use the existing repository conventions if compatible. Keep the number of separately deployed services small. Each directory has a distinct purpose.

| Location | Contents |
|---|---|
| `apps/web/` | React routes, map editor, forms, comparison, exports, review and Test Studio |
| `apps/worker/` | Node.js TypeScript queue controller, provider handling, isolated execution, validation and packaging |
| `apps/worker/gis/` | Python GDAL and PyQGIS entry points with explicit input/output contracts and no arbitrary script execution |
| `packages/contracts/` | Validated typed requests, statuses, field mappings, template metadata, provider interfaces and units |
| `packages/scenarios/` | Platform adapter and report writer. Import the reviewed scenario definitions and runner from the kit |
| `supabase/` | Local configuration, migrations, access policies, database tests, Edge Functions and synthetic seed references |
| `cartography/` | Approved templates, fonts where licensed, style assets, hashes and deterministic reference renders |
| `test-kit/` | Extracted companion kit, synthetic inputs, runner and local assertions. Keep private client data out of Git |
| `tests/` | Browser journeys, integration suites, failure injection, performance budgets and export comparisons |
| `docs/` | This specification, decisions, source approvals, operating procedures and release evidence |

Document local prerequisites, supported Node version, Supabase CLI version, container runtime and worker image. Supply a safe `.env.example` with names only. Expose only a publishable Supabase key and project URL to the browser. Keep database credentials, broker identities, provider credentials and model keys server-side. Default developer runs to local synthetic data. Make destructive reset commands explicitly local.

### Implementation order

This is an engineering sequence for one release. It does not defer any required workflow to a later product version.

| Increment | Working result | Exit evidence |
|---|---|---|
| 1. Prove the difficult dependencies | Open sample DWG/PDF, provider permission checks, a headless print, PostGIS overlap, a queue lease and the first end-to-end fixture | Document licences, actual runtime compatibility and blockers. Run local kit checks |
| 2. Establish access and traceability | Clean migrations, firm/project isolation, private uploads, immutable version history and a minimal Test Studio | T01–T03 and T29 foundations. Cross-tenant access denied in database and storage |
| 3. Complete input paths | Search, draw, upload, field mapping, authorised retrieval, engineering registration and editable request interpretation | Real import and provider evidence, S04, S09–S11, S13–S14 |
| 4. Produce all approved figures | Canonical area calculations, scale selection, layouts, worker, reviewable exports and automated print checks | S01, S05–S07, T11–T15, T20–T21 |
| 5. Revise and reconcile | Dependency updates, side-by-side views, report checks, evidence tasks and partial bundles | S02, S03, S08, S12 and the revision, evidence and cancellation tests |
| 6. Verify the whole release | Guided Test Studio, all automated scenarios, live-provider and drawing matrix, restore, privacy, load and user acceptance | T01–T30 evidence. Present open decisions and measured results before wider rollout |

### Starter instruction for Codex

> Read this specification and inspect the repository before making changes. Treat BR01–BR21 as the first-release contract. Preserve existing working code. Start with the companion kit checks and prove the MN00 workflow through real local Supabase, PostGIS and a headless GIS worker. Wire the included Supabase adapter to typed server operations so the same scenario runs through Test Studio and CI. Then work through all six increments, including address lookup, drawing registration and approved integrations. Link each requirement to its implementation and test. Show an explicit blocked state whenever an integration lacks credentials, a licence or a verified input. Continue independent work. Never replace a missing integration with invented live data, hard-code expected geometry results or enable public access. Record exactly which tests ran, which failed, which were blocked and what evidence is needed.

### Definition of done

- A fresh local checkout can build from documented commands, start the stack, seed isolated synthetic data and run the local, database, worker and browser tests.
- The application supports all first-release entry paths. Each figure can be rendered, checked and reproduced from permitted inputs. The report and numerical results agree with the same confirmed run.
- The integrated scenario suite, security checks, drawing matrix and live-provider checks have evidence. The consultant can demonstrate S02 and S03 without a developer.
- The sponsor has a transparent comparison of time, quality, intervention and cost to operate. No critical faults remain. Outstanding approvals, access, backups and data return are resolved before real deployment.
- A named maintainer can update a source or template, recover a failed run, investigate a hold, restore an approved backup and remove a project safely.

## Technical references

Reference links checked for this specification on 24 December 2026. Verify installed versions, provider availability, regional routing and commercial terms again before activation. Adopted design choices and target thresholds remain MapNow proposals.

| Topic | Primary references |
|---|---|
| Supabase deployment | [Regions](https://supabase.com/docs/guides/platform/regions) · [Edge invocation region](https://supabase.com/docs/guides/functions/regional-invocation) · [Edge limits](https://supabase.com/docs/guides/functions/limits) · [Database connections](https://supabase.com/docs/guides/database/connecting-to-postgres) |
| Access controls | [Data API security](https://supabase.com/docs/guides/api/securing-your-api) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [API keys](https://supabase.com/docs/guides/getting-started/api-keys) · [Edge authentication](https://supabase.com/docs/guides/functions/auth) · [MFA](https://supabase.com/docs/guides/auth/auth-mfa) |
| Files and recovery | [Storage policies](https://supabase.com/docs/guides/storage/security/access-control) · [Resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) · [Private downloads](https://supabase.com/docs/guides/storage/serving/downloads) · [Database backup scope](https://supabase.com/docs/guides/platform/backups) |
| Database processing | [Supabase PostGIS](https://supabase.com/docs/guides/database/extensions/postgis) · [Queues](https://supabase.com/docs/guides/queues) · [pgmq visibility and acknowledgement](https://github.com/pgmq/pgmq/blob/main/pgmq-extension/README.md) |
| Spatial semantics | [Coverage](https://postgis.net/docs/ST_CoveredBy.html) · [Difference](https://postgis.net/docs/ST_Difference.html) · [Intersection](https://postgis.net/docs/ST_Intersection.html) · [Dissolving geometry](https://postgis.net/docs/ST_UnaryUnion.html) · [Area units](https://postgis.net/docs/ST_Area.html) |
| Mapping and formats | [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) · [GeoJSON RFC 7946](https://www.rfc-editor.org/rfc/rfc7946) · [GeoPackage](https://gdal.org/en/stable/drivers/vector/gpkg.html) · [PyQGIS printing](https://docs.qgis.org/3.44/en/docs/pyqgis_developer_cookbook/composer.html) · [Layout exporter](https://api.qgis.org/api/classQgsLayoutExporter.html) |
| Input handling and inclusion | [OWASP uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) · [CSV injection](https://owasp.org/www-community/attacks/CSV_Injection) · [Prompt injection](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/) |

Public case links appear next to the business scenarios. The supplied fixture files contain no original aerial tiles, licensed cadastral shapes, private survey records or client logos.

