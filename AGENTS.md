# MapNow project handover

## Start here

- Check the branch, revision and local changes with `git status -sb` and `git rev-parse --short HEAD`. The reference branch is `prod`. The local server runs with fictional inputs. The separate public site and connected exercise share a Vercel URL. Read STATUS.md before any release.
- Read the [product brief](MapNow_Requirements_and_Architecture.md) for intended outcomes, the [implementation register](docs/implementation.md) for current capabilities and open gates, and the [verification record](docs/evidence/verification.md) for evidence.
- Help an environmental consultant produce a reviewable draft faster, including corrections and specialist referrals. For a design change, verify that the affected maps, area table and current report wording agree. If survey coverage is incomplete, preserve the hold and identify the omission while allowing independent work to continue.

## Work and verify

Follow [local setup](README.md) with Node 24 LTS, `npm ci` and `npm run dev`. Keep the server on loopback and use a separate local workspace for test runs. Storage is unencrypted. Use trusted synthetic files only. Keep credentials, real project data and individual trial records out of this public repository.

For application changes, run `npm test`, `npm run test:local`, `npm run build` and `npm run test:browser`. Check the resulting diff, including regenerated evidence. Preserve the original kit and blank observation log. Connected tests require a separately authorised synthetic environment.

## Cartographic quality

Preserve the original exercise files, source hashes and earlier run records. Use `packages/contracts/redwood.ts` for fictional display names and the allowlist for illustrations. Keep the disclosure on each illustrated plate. Customer-supplied data must retain its own names and geometry. A template change that could lead to inconsistent sheet reuse needs a new `sheetProfile` in `apps/worker/sheet.ts`. Refresh the desktop and hosted proofs, training captures and [quality check](docs/research/coterra-mapping/sheet-quality.md) for a new profile. Use the full original sheet to evaluate scale and clarity.

## Next evidence needed · 29 December 2026

The 26–29 December records cover automated checks, packaging, a hosted synthetic rehearsal and the public sales demonstration. Independent consultant performance and live readiness remain unverified.

For an authorised trial, follow the [facilitator notes](docs/consultant-trial/README.md). Observe an unaided attempt before any demonstration. Provide only the participant pack. Time the existing and proposed workflows from complete brief to internal acceptance, including waits, corrections and review. Keep all five agreed pairs, failures and timeouts visible. Record retests separately. The proposed target is at least a 50% reduction in median elapsed time with every critical fault caught and none accepted.

After substantive work, update the existing implementation or verification record with the revision, checks performed, open limitations and next action. Keep trial targets separate from measured results.

## Launch additions

Generate the light and reversed marks from `packages/brand/mark.ts` with `node --import tsx scripts/brand.mjs` before rebuilding the site, sheet examples, guides or captures. Run it with `--check` to detect drift. Use only the separate synthetic server in `scripts/capture-training.mjs` for customer footage. The `--films` run supplies the 2× sales captures. The lesson uses a separate pass.

Keep the public homepage focused on automating routine cartography, getting ahead of report work and avoiding redraw costs. One Watch button opens the film on demand. Keep the worked case, chapters and transcript on `/watch` and existing hands-on exercise on `/practice`. Preserve the old fragment links. The video uses fictional people, AI illustrations and authentic training output. The recorded generation, download and file checks exclude input preparation and human sign-off. Never extrapolate those seconds to customer savings. Run `npm run test:story` as well as the site and accessibility checks. See [film production](docs/sales/films/README.md) on the private release workstation.

The [use cases](docs/research/coterra-mapping/use-cases.md) assign each public example one primary chapter. Run `node docs/research/coterra-mapping/use-cases.mjs` after a register change. Preserve the seven chapter slugs and the distinction between a specialist handover and implemented draft output. The supplementary `/films` player is unlisted, publicly readable and independent of authentication. Keep it and its media out of public navigation and search indexes. Include no real report graphics or private scripts in the public player. Run `npm run test:films` after building. Check the extracted offline player on media changes. Keep the seven-chapter MP4 and `apps/site/tour-stream.json` in sync. `tests/tour.test.ts` verifies the assembled fragments. Run the build and `npm run test:films` on Windows WebKit as well as Firefox and Chromium after a playback change.

On the private production workstation follow `docs/sales/films/README.md` for editorial and voice work. Rebuild the narrated release from the approved recordings and word timings. Do not change the sound label without verified speech in the finished media. Rehearse all seven links and standalone clips with the private `check-meeting.mjs` after delivery changes. Private takes, recording packets, sales notes, source archives and provider links must stay outside the public repository and deployment.

The [map reference library](docs/research/coterra-mapping/README.md) is unlisted and publicly readable. Use the source register for page references, keep originals on publisher sites and omit confidential details. Preserve no-index headers, absence from the public navigation and sitemap, and separate framing rules for the library only. After a catalogue change regenerate the register with `node docs/research/coterra-mapping/register.mjs`. Verify it with `node docs/research/coterra-mapping/register.mjs --check`. After `npm run build:site`, run `node scripts/review-library.mjs` and check at least one real publisher page manually.

Read [PRODUCT](PRODUCT.md) for scope and [STATUS](STATUS.md) for the latest release evidence. Public launch information and the invited training workspace have separate entry points. Keep real project intake closed until G01–G07 and the relevant acceptance checks pass. Never deploy the desktop server or send internal sales and facilitator materials to the public site. Test the public page at narrow and wide widths, including keyboard, links, media and the enquiry route. Use versioned migrations for the allocated MapNow database only. Keep the local Supabase configuration separate from deploy/hosted. Review the hosted config diff and a database dry run against the exact target before applying either. No privileged database or Auth admin key belongs in the site or Vercel runtime. Preserve the manual operator grant for business contact details. Run `npm run check:pilot` and `npm run test:site` after launch changes. Deploy from the reviewed staged directory with its own `vercel.json`, then run `npm run check:production` with the connected stage still present.

Check [isolation and recovery](docs/launch/README.md#accessibility-and-recovery-checks) when changing the exercise backend, user grants or public packaging. The two administrator SQL templates under `docs/launch` must remain unfilled and separate. A trainee grant cannot confer enquiry access. Do not put the deck with presenter notes in the prospect ZIP. Keep private collateral sources local.
