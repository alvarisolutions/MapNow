# How close are MapNow drafts to a published Coterra figure?

Reviewed 29 December 2026 for environmental report authors and GIS reviewers. The [source register](sheets.md) contains 77 examples. This closer comparison covers eight PDF pages from four public reports. The reports are independent examples. There is no claimed customer relationship, approval or endorsement.

**Verdict.** The five Redwood Road maps now show the features a reviewer expects to inspect on a routine A3 draft. At page size, you can relate the design to the street and parcels. At high zoom, the boundaries and type remain sharp. The fictional site cannot establish parity with a specialist’s final deliverable. The input data, map density and professional decisions are different.

[Inspect the current five sheets](../../../apps/site/public/example/Redwood-Road-B.pdf) or [view the clearing sheet online](https://mapnow-five.vercel.app/example/Redwood-Road-B.pdf#page=5). Print at actual size on A3. Check the scale bar with a ruler after printing.

## What we examined

| Published comparison | What a reviewer can see | What to check in MapNow |
| --- | --- | --- |
| [Piara Waters, PDF 1](https://files.dwer.wa.gov.au/permit/8922/CPS%208922-1%20-%20Supporting%20information%20-%20site%20plan.PDF#page=1) | A detailed subdivision plan against muted aerial imagery, nearby roads and lots, plan information and a keyed drawing | F01 and F02. Can a reader locate the site and distinguish the project boundary from the works? |
| Kennedy Bay, [28](https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=28), [31](https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=31) and [32](https://files.dwer.wa.gov.au/permit/11200/CPS%2011200-1%20-%20Supporting%20information%20-%20findings%20of%20flora%20surveys%20and%20suppoting%20info.PDF#page=32) | Repeated development context with distinct ecology and clearing information. The drawings combine aerial context, detailed linework, field evidence and legible keys. | F04 and F05. Can a reviewer trace coverage and overlap to the same survey and distinguish impact screening from an ecological conclusion? |
| [Wattle Grove, PDF 67](https://hdp-au-prod-app-klmnd-engage-files.s3.ap-southeast-2.amazonaws.com/3717/6180/7720/Appendix_B_Conservation_Area_Management_Plan_HESWAT02_CAMS_Rev_0_Full_Part1.pdf#page=67) | Water context beyond one site, identifiers, a dense legend and source information | F03. Can a reviewer follow a watercourse across the boundary and tell which category a polygon represents? |
| Exmouth, [30](https://files.dwer.wa.gov.au/permit/9963/CPS%209963-1%20-%20Supporting%20information%20-%20project%20overview.PDF#page=30), [31](https://files.dwer.wa.gov.au/permit/9963/CPS%209963-1%20-%20Supporting%20information%20-%20project%20overview.PDF#page=31) and [34](https://files.dwer.wa.gov.au/permit/9963/CPS%209963-1%20-%20Supporting%20information%20-%20project%20overview.PDF#page=34) | Different location and project scales, portrait layouts and coastal context | The EX04 exercise preserves its supplied MGA zone 49 grid, identifies four parcels and uses the drainage variant. The demonstration does not reproduce regional data. |

We compared pages at their intended size, zoomed into linework, and inspected PDF text, fonts, images and drawing paths with PyMuPDF. The Piara Waters page contains 10 raster resources and 925 drawing paths. Kennedy Bay page 28 contains 10 and 1,306 respectively. Both include searchable labels. Object counts reflect the complexity of the source drawing and the exporter. They are not a measure of accuracy or a target score.

## What changed

The earlier F05 filled an A3 page with one 150 dpi image. Its PDF contained no vector linework, embedded fonts or searchable words. The revised sheet combines a fictional aerial and logo with PDF paths and two embedded Inter faces. The PNG export is 4,961 × 3,508 pixels at 300 dpi. Screen thumbnails and the background illustration have their own resolutions. Enlarging a PDF sharpens its vector content only.

- **Location and design.** The first sheet gives street context and a parcel reference. The second shows the orange works outline and the subdivision sketch. Thin internal lines explain the fictional design. Only the supplied footprint determines its area.
- **Environment.** The wetland sheet distinguishes the water classes and omits the works. The condition sheet distinguishes mapped grades from the part of the site outside survey S1. The clearing sheet keys the hatch to the measured intersection, with 0.57 ha Good and 0.72 ha Degraded in design B.
- **Traceability.** Check the sheet number and source date, design or survey where relevant, scale, CRS, grid north and draft marking. Unchanged figures keep their original issue number. F02 and F05 were redrawn for B.
- **Limits.** The subdivision, coastal town and reserve use separate AI aerial illustrations, identified on the sheets and excluded from calculations. They cannot confirm tenure, vegetation, drainage, road position or source accuracy. Survey coverage and all areas come from exercise geometries. The index is schematic. Source permissions, a current licensed base and confirmed design registration remain project-specific checks.

## Print and calculation checks

| Design B sheet | A3 ratio | Site dimensions in PDF (mm) | Site dimensions in PNG at 300 dpi (mm) |
| --- | --- | --- | --- |
| F01 location | 1:2,000 | 180.00 × 110.00 | 180.04 × 110.02 |
| F02 works | 1:1,500 | 240.00 × 146.67 | 240.03 × 146.64 |
| F03 water | 1:1,500 | 240.00 × 146.67 | 240.03 × 146.64 |
| F04 condition | 1:1,500 | 240.00 × 146.67 | 240.03 × 146.64 |
| F05 clearing | 1:1,500 | 240.00 × 146.67 | 240.03 × 146.64 |

The source site measures 360 × 220 m. The 240 × 100 m works outline measured 160.00 × 66.67 mm in the F02 and F05 PDFs. Measurements are digital. No physical print or client acceptance is implied. The comparison tested the five-sheet PDF with SHA-256 `f4b949b4afccebe15136d6e0e68bfe9f7ec63ed86d62ee8ec52b3f716688456d`.

Run `python docs/research/coterra-mapping/check_sheets.py` from the checkout with PyMuPDF installed. Add `--archive` and the path to the matching local Design B ZIP to compare the PNG boundaries independently with Pillow and NumPy. The script measures vector drawing paths and raster edges. The release workstation retains the exact 17-file export at `output/internal/MapNow-Redwood-Road-B.zip` (SHA-256 `55f523ede20b6ff3c36a9952212a5ae7c86518c3e815663fa40160617449d768`). Its `maps.pdf` must match the public file byte for byte. The companion [independent QGIS check](../../evidence/mn00-qgis.json) tests the mapped area, change and hold. A matching area alone cannot verify a layout.

### Road labels, print margins and scale bars

The original MN00 GeoPackage places the south edge of the site at 6,459,970 N and the east edge at 390,330 E. Its road centrelines are at 6,459,961 N and 390,344 E respectively. Renaming the roads leaves those positions intact.

All ten map panels across A3 landscape and A4 portrait reproduce the original offsets. The Redwood Road centreline is 9 m south of the site. Smith Street runs 14 m east. Their labels follow the corresponding lines and stay outside the site boundary. Main street type measures 10.2 pt on the A3 overview, 12.05 pt on the four A3 detail maps and 8.28 pt on A4. The smaller inset has its own labels.

The ten sheets contain 558 text spans. Their bounding boxes do not intersect and the smallest distance from a text box to a paper edge is 7.77 mm. The scale bars have alternating divisions, with each label centred above the correct division. On A3 the 80 m overview and 60 m detail bars both measure 40.00 mm. The A4 overview bar represents 100 m over 33.33 mm. Its detail bars represent 90 m over 36.00 mm. Each north arrow points up the grid and aligns with the N label.

These checks use the final PDF objects. They can catch shifted roads, overlapping type and a mislabelled scale bar. They cannot judge how a print reads under field conditions, distinguish real-world land cover or prove that a complex third-party drawing will fit. Inspect the paper proof in colour and greyscale with the author and cartographer before a client issue decision.

### Portrait figures for an A4 report

Choose **A4 portrait** before generating. MapNow moves the legend and inset below the map and recalculates the scale. A3 and A4 drawings have different denominators. Fitting the landscape A3 sheet to the width of a portrait A4 report would halve the size of the lettering and invalidate the printed scale. Even a 71% reduction to landscape A4 would reduce the smallest 7.6 pt text to about 5.4 pt. In the new portrait edition the street labels on the main map are 8.3 pt, the street inset is 7.6 pt and the smallest metadata is 6.9 pt.

| Sheet | Scale at actual size | PDF site width × height | 300 dpi PNG site width × height |
| --- | --- | --- | --- |
| F01 | 1:3,000 | 120.00 × 73.33 mm | 120.06 × 73.28 mm |
| F02–F05 | 1:2,500 | 144.00 × 88.00 mm | 143.93 × 87.97 mm |

F02 and F05 draw the 240 × 100 m design at 96 × 40 mm. The five PDF pages are 210 × 297 mm. The PNGs are 2,480 × 3,507 px. Each retains its own 300 dpi metadata. Print the PDF at **100%**. The map key and the road names should be readable without zooming. Confirm physical measurements on the intended printer.

The optional internal proof is stored separately from the public A3 pack. To check both its map geometry and raster exports on the release workstation, run the following command from the MapNow root.

```sh
python docs/research/coterra-mapping/check_sheets.py --a4 --pdf output/internal/MapNow-Redwood-Road-B-A4.pdf --archive output/internal/MapNow-Redwood-Road-B-A4.zip
```

The five-page PDF has SHA-256 `a90fa3f2a2a506a01e78fc41f94d65f6a0f542a76412b24651c1602cbf627565`. The 17-file A4 archive has SHA-256 `db0940a00465a9bb0f2bc9cecaf7a7e666d2b01213f3ac7c423b5ec629fe0ae7`.

### Desktop and invited workspace

For the same fictional Design B we also ran the deployed workspace module in an isolated test using the packaged input files, fonts and artwork, an embedded PostGIS database and simulated authentication. All five pages matched the desktop set for vector drawing paths, words and their positions. Each pair of full-page renders at 144 dpi was pixel-identical. The PDF files themselves have different metadata, including run titles and times. Keep each run’s own checksum.

Both PNG sets measured 4,961 × 3,508 with the same site extents. The workspace PNG uses a smaller background illustration to fit the 4,200,000-byte archive limit. The tested workspace archive was 3,663,068 bytes and the desktop one was 14,010,906 bytes. For fine drawing review, use the PDF. This comparison exercises the renderer and packaging. It does not test a customer’s connection, field accuracy or an actual printer.

## What it would take to claim comparable quality

1. Have a consultant and cartographer choose an authorised, representative site with real source permissions, current aerial imagery, verified cadastral and design layers, and agreed issue requirements.
2. Compare a manually prepared set and a MapNow set at actual size. Inspect the hardest intersections, annotation conflicts, colour distinctions, clipping, legibility at report size, coordinate references, drawing control and the ability to reproduce the numbers. Record every correction and the reviewer’s decision.
3. Keep specialist work with the appropriate reviewer. Register engineering drawings and resolve projection problems with a GIS specialist. Refer uncertain survey evidence, habitat conclusions and approval interpretation to qualified practitioners.
4. Measure lead time from a complete brief through internal acceptance. Count preparation, wait time, redraws and review. Compare staff hours and external charges separately. A faster rendering time alone cannot establish client savings.
