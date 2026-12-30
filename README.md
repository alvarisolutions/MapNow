# MapNow

MapNow is an environmental mapping workspace for internal drafts. This checkout runs as a **single-user synthetic development environment** on the local machine. It includes the six original test projects plus Wattlebend, the five figure types and Test Studio. It has no live data connection, user account requirement or Docker dependency for the local workflow.

## Release entry points

- [MapNow](https://mapnow-five.vercel.app) shows consultants how to automate routine cartography and prepare the maps alongside the report. See the [print comparison](docs/research/coterra-mapping/sheet-quality.md) before assessing draft quality. [Watch the 59-second overview](https://mapnow-five.vercel.app/overview) or [see the 4:22 demo](https://mapnow-five.vercel.app/watch) for one fictional project from brief to design meeting. [Try the training exercise](https://mapnow-five.vercel.app/practice) or open the [example sheets](https://mapnow-five.vercel.app/example/Redwood-Road-B.pdf).
- [Watch Wattlebend](https://mapnow-five.vercel.app/wattlebend) for the 2:24 subdivision revision. [Inspect the A3 plan](https://mapnow-five.vercel.app/example/Wattlebend-B.pdf#page=2), [try the cost estimate](https://mapnow-five.vercel.app/#savings) or follow the [WB07 exercise](docs/training/wattlebend.md).
- The hosted training profile uses invitation-only Supabase authentication and the supplied Redwood Road and Wattlebend examples. The desktop edition adds the other training cases, local upload and Test Studio. Keep client material out of both.
- Read the [product brief](PRODUCT.md), [current status](STATUS.md), [release operations](docs/launch/README.md) and [private pilot operations](docs/launch/pilot.md). A public page does not authorise real projects.

The private launch kit on the release workstation opens at `output/launch/MapNow/Start here.html`. It separates the editable presentation and facilitator resources from the prospect materials. Extract `MapNow-Redwood-Road.zip` and open `Start here.html` for the film, 59-second introduction, captions, overview and example sheets. `MapNow-Share.zip` includes a three-page A4 comparison of the two designs, their original clearing sheets and the training material. `MapNow-Films.zip` holds the separate follow-up clips. See [STATUS](STATUS.md) for the unlisted narrated tour and meeting materials. Present the exercise only after any unaided baseline.

## Training guide

Start with the [illustrated training guide (PDF)](output/pdf/MapNow-Training-Guide.pdf) or open the [browser edition](docs/training/index.html) locally for full-size screenshots. Follow the fictional site at Redwood Road and Smith Street from the first five maps through a design change and an ecological review. Page 13 is a quick reference for expected results and common holds.

The guide opens without an app server. To follow the exercises, start MapNow below. After editing the HTML or replacing screenshots, run `node docs/training/print.mjs` with the project dependencies and Playwright Chromium installed to rebuild the PDF.

For an independent attempt, give the participant the Redwood Road exercise ZIP from the launch kit’s 04 Participant folder. The [original exercise ZIP](output/MapNow-Consultant-Exercise.zip) remains available for reproducibility. Extract it locally before choosing individual files. The [original participant files](docs/consultant-trial/Consultant/) are also in this repository. The [facilitator notes](docs/consultant-trial/README.md) cover a 12-minute demonstration, the observation log and evidence checks. Keep the facilitator materials separate from the participant’s exercise.

## Start locally

Use Node 24 LTS and npm. Node 22.23.1 was used for the Windows verification. Node must provide the built-in SQLite module. The application uses a locally served Inter font and the renderer needs Arial or DejaVu Sans on the host.

```sh
npm ci
npm run dev
```

Open [MapNow](http://127.0.0.1:5173) or [Test Studio](http://127.0.0.1:5173/test-studio). The initial startup loads the PostGIS WebAssembly module. A Node experimental SQLite warning is expected. The app and worker use one process. The listener is loopback only. For a compiled local run, stop the development server and use `npm run build` then `npm start`. Change the port with `PORT`.

**Use trusted test files only.** The local identity represents the person at this computer. Local storage is unencrypted. Do not expose the server to a network or put client files, credentials or survey data into this environment. Nothing here authorises external publication.

## Try the meeting workflow

1. Open **Redwood Road**. Check the site and choose **Generate 5 drafts**. Download the ZIP from Drafts and inspect the page size and map scale.
2. Return to **Map**, choose **Revision B**, generate the revised set and download its ZIP. Open **Compare** and check the report extract. Each footprint covers 2.40 ha, with 2.10 ha shared. All of the 0.24 ha increase in overlap is in the Degraded class.
3. Choose **Revision C**. Inspect the hatched 0.19 ha gap. Acknowledge the omission to generate four drafts. Open F05 to request ecological review. The incomplete bundle contains an omission index and a blank overlap cell. In **Reviews**, respond, return for rerun and prepare a new set. Reopen **View evidence** to see the original C hold.
4. Open **Test Studio** for independent, guided or automatic runs. S02 covers the revised design and S03 the gap. Each new run creates a separate test project. Reset clears the current view. Prior evidence remains local.
5. Choose **MapNow → New project** for fictional address search, drawing, upload or a fresh example. Search for `10 Redwood Road`. For a complete file-based example, choose Upload and select `test-kit/fixtures/MN00/MN00.gpkg` in an empty project. Confirm the site on the map. Only a byte-identical test package can acquire the kit's predefined inventory status.

## Reproduce the five fictional briefs

Use Node 24 from the repository root. Each run creates a new temporary directory, uses a local database and prints the path to its proofs. The hosted switch exercises the compact renderer in isolation. It does not contact Supabase.

```sh
node --import tsx scripts/rehearse-figures.mjs
node --import tsx scripts/rehearse-figures.mjs --portrait
node --import tsx scripts/rehearse-figures.mjs --hosted
node --import tsx scripts/rehearse-figures.mjs --hosted --portrait
```

Use `python docs/research/coterra-mapping/compare_proofs.py --record tmp/new-check.json` followed by those four proof directories in order. This requires PyMuPDF, Pillow and NumPy. Use a fresh record path for each run. Review the [five cases](docs/consultant-trial/fictional-rehearsal.md) and compare the results with [the release evidence](docs/evidence/map-quality.json). Run IDs and file checksums change. Keep the [regional water check](docs/evidence/public-water.md) separate.

## Verify

For public media changes, build the site first. Run `npm run test:site`, `npm run test:story` and `npm run test:films` with a browser that supports H.264. See [release operations](docs/launch/README.md) for staged and hosted checks.

```sh
npm test
npm run test:local
npm run build
npm run test:browser
```

The browser suite uses a separate loopback server on port 5198. Install a headless Chromium binary with `npx playwright install chromium` if it is unavailable. Use `MAPNOW_BROWSER` to select an installed Chromium executable.

- `npm run site` previews the separate public root on port 5174. `npm run test:site` checks the compiled page, with enquiry posts intercepted. Choose an installed Chromium browser with H.264 support via `MAPNOW_BROWSER`.
- `npm run check:pilot` stages a disconnected training profile and checks the owner and member views with provider requests intercepted. It never deploys or sends an email.
- `npm test` runs the supplied kit checks, spatial and import tests, export verification, provider contract tests and the embedded SQL security and scenario test.
- `npm run test:local` executes all reviewed scripts through the companion adapter with a local transport, and saves the assertion report in [docs/evidence/local.json](docs/evidence/local.json). An optional script ID selects one script.
- Set `MAPNOW_ALL_SQL=1` and run `npm run test:sql` for all 14 scenarios through the actual migration functions and lease worker in embedded PostgreSQL. Auth identity and bucket catalogue are test substitutes. No Supabase account is accessed.
- `python apps/worker/gis/check_profile.py` probes native GDAL and PyQGIS and prints a separate draft smoke test when available. Exit 2 means the bindings are missing.
- `npm run test:connected` requires a separately authorised synthetic Supabase environment and a running coordinator. It fails closed when its user session is absent. See [integration notes](docs/implementation.md).

## Project guide

The [build specification](MapNow_Requirements_and_Architecture.md) defines release scope. The [implementation notes](docs/implementation.md) map each requirement to code, verification and remaining gates. The [verification record](docs/evidence/verification.md) separates local checks from release evidence. The [original kit guide](test-kit/README.md) explains the samples. The supplied archive and extracted files are unchanged.
