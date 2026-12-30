# MapNow consultant trial

**For the facilitator.** This exercise uses only fictional data on one local machine. Keep this page, the [scoring key](Facilitator/Facilitator_Key.pdf), the [observation log](Facilitator/Observation_log.csv) and the detailed review away from participants until the attempt is over. The original exercise, source fixtures and blank observation log remain available for reproducing earlier sessions. Use the checklist below for this build’s updated controls.

The [five fictional briefs](fictional-rehearsal.md) are an engineering check. They do not count as the five paired observations. After the trial, use the [Wattlebend walkthrough](../training/wattlebend.md) to demonstrate four parcels, a second park, a works outline on F03 and a separate CAD exercise. Keep worked answers out of the participant pack.

## Before the session

1. Follow [local setup](../../README.md#start-locally). Check the workspace on the same computer at [127.0.0.1:5173](http://127.0.0.1:5173). Use one server per workspace. Set `MAPNOW_HOME` to a separate folder before starting if running an isolated class. Keep the input limit at 12 MB per file until representative files have been assessed.
2. Check that a fresh MN00 sample has the fictional site, S1 and its inventory. Use a separate sample for the demonstration. Leave every participant's project untouched.
3. Choose a teaching session or a baseline observation. For an unaided baseline, **observe before demonstrating**. For the current trial give access only to the exercise ZIP in the launch kit’s 04 Participant folder. It contains the Redwood Road brief, the original report passage and the three unchanged replacement drawings. To reproduce an earlier session, use the [original participant ZIP](../../output/MapNow-Consultant-Exercise.zip). Record which edition you used. Extract it locally to find the brief, passage and individual files. Keep all outputs local. Do not upload a ZIP, the key or the log to MapNow.

**Road names in the reference file.** The new participant copy of `MN00-Redwood-Road.gpkg` shows Redwood Road and Smith Street in desktop GIS. Only two labels and the roads layer timestamp differ from the original reference. QGIS reproduced the same areas and coverage from all ten layers. Use a fresh built-in MN00 sample in the app. The separate reference is for inspection. Only works D, E and F are replacement drawings in this exercise. Never overwrite the original test fixture.

## A 12-minute demonstration

Ask the consultant, “If the design moves during the meeting, can we update both the maps and the paragraph?” The timings below are a suggested agenda. Record actual performance separately.

| Time | Show | Ask the room |
| --- | --- | --- |
| 0–2 min | Open an MN00 sample. Identify the site, proposed works, S1 and inventory in Sources and Map. Show and hide Native overlap under Checks. | What does the footprint measure? Why does hiding the overlay leave the number alone? |
| 2–5 min | Generate A and save the ZIP. Open F05 at full size. Keep the same survey and layout, generate B and save its own ZIP. Overlay changes, then open **Footprints and condition classes**. | Which two sheets changed? Why is 2.10 ha common to both when each covers 2.40 ha? Locate the extra 30 m × 80 m in Degraded. |
| 5–7 min | Check the earlier report text. Expand both matches. Change only the current claim in a copy, then recheck. Open B’s index, maps and area table. | Which historical reference should remain? Verify project, set, design and run against the saved files. |
| 7–10 min | Select C. Leave F05 requested. Confirm the omission, open the four sheets and index, then send the F05 question to the local Ecology queue. | If the context-only F03 sheet is reused, do the new works avoid wetlands? Inspect the north-east corner. What evidence is missing? |
| 10–12 min | Run **S12** in Test Studio. Check both location sheets and the new title. Expand the edit step. | Which sheet was redrawn? What happened to the measurements, earlier set and two held sheets? Record a block if a step is unavailable. |

**Water and vegetation are separate checks.** A touches the wetland boundary for 10 m with no shared area. B has no contact. In C the 15 m × 20 m wetland intersection lies inside the 19 m × 100 m unsurveyed strip. Never add those two areas. In this MN00 exercise, leave Show works on F03 off. F03 can be reused because its context layers are unchanged and it omits works. A sheet that displays the revised works needs new content. Wetland evidence cannot fill a vegetation survey gap.

**Escalation practice.** Use PW01 / S04 to discuss the 9103 versus 9010 lot discrepancy. Confirm only the exercise polygon. The earthworks intersect 500 m² of proposed retention. Stop for a decision. Do not infer real boundaries or impacts from this exercise.

## Observe a fresh attempt

Use a new copy of the log for each session. Have the participant follow the provided brief in its own order. After the main trial, add the following two tasks without supplying the result.

- Ask for a corrected F01 title on a saved set without changing the works, survey or layout. Have the participant reopen the old set, find the new sheet and check the changes file.
- Ask for a separate set that deliberately omits F05. Compare the meaning of its CSV status with the other results. Record this control separately.

Use a fresh project and a saved A baseline for each unfamiliar works file. Check the actual filename and layer, embedded revision, metres, EPSG:7850, source date, geometry and retained inventory. Use only **Sources → Upload file** and the explicit replacement action. If the build refuses a step, record its exact message. Keep the original identity. Never rename a rejected drawing to force it through.

For the review exercise, ask for a comment, return and new run. Reopen the old set through **View evidence**. In a separate project, try the [controlled corrected survey](../training/inputs/README.md) on C. Record its new run ID and check that no acceptance carries over and no design-only delta appears across surveys.

Score the participant as independent, assisted or incorrect. Score the build separately as pass, fail, blocked or untested. A correct hold is a successful safeguard. Leave the person unscored when a missing control prevents an attempt. Stop on the wrong revision, a number quoted for an unknown area, a hidden omission or a partial set described as complete. Note the precise action, intervention, result, local path, full run ID and set number. Record retests as separate attempts.

## Print and evidence checks

After the unaided attempt, use the six-page `MapNow-Print-Review.pdf` in the private facilitator folder. Keep the printed set ID and a separate copy of the review form. Unchecked items need a decision before a quality claim.

- Download each of A, B and C twice. Repeat in a second fresh project named MN00. A repeated download should match its original bytes. A different run should have a different name. Match each filename to the index and manifest. Check the origins of reused sheets.
- Inspect all five PDFs and the combined pages. Print A3 landscape F05 at actual size on A3. On the current MN00 A3 F05 default at 1:1,500 the 60 m bar should measure 40 mm. Confirm the printed denominator first on other layouts. Check text, key, clipping, north arrow, scale, credits, revision, dates and draft marking. Repeat with a cartographer on an authorised dense layout before relying on print quality. Do not combine GDA94 / MGA zone 50 with GDA2020 / MGA zone 50 without checking the transformation.
- Keep `areas.csv`, `changes.csv`, `index.txt`, `change-log.txt`, `review-summary.txt` and `manifest.json` with the sheets. The review summary is a snapshot at generation. Later comments and decisions remain in the workspace. A partial set must have an omission and no held PDF or PNG.
- **Save report** downloads the current Studio execution results. **Save evidence** refers to the latest completed execution of the selected scenario, identified on screen. **Reset example** clears the displayed attempt. Each new run has an independent project. Studio records live in `scenarios`, project sources and generated artifacts in `projects`, and queued work in `jobs` under `MAPNOW_HOME` (default `.mapnow`). They remain until removed. Browser downloads are separate copies. Archiving retains files. Neither archive nor reset is a secure deletion operation.

## Separate pilot decisions

These checks cannot establish time saved, unaided skill, commercial rights or release readiness. Use the [implementation register](../implementation.md) and [verification record](../evidence/verification.md) before considering an authorised pilot. Named access, organisation isolation, revocation, storage recovery and deletion, approved providers, specialist sign-off, native drawing support and permitted GIS delivery each need separate evidence.

For an authorised study, agree on five paired cases first. Use one primary attempt per case and show every pair. Include queue time, corrections and waits. Count incomplete runs and timeouts as misses. Record retests separately.

| Proposed measure | How to evaluate |
| --- | --- |
| Time to usable internal draft | From complete brief through internal acceptance, target at least 50% lower median time across the five paired cases. |
| First complete set | Five checked figures and required files within ten minutes from confirmation on at least four cases. |
| Revision | Revised figures, area table and log within two minutes from replacement confirmation on at least four cases. |
| Quality and independence | No critical error accepted. Catch every planted critical fault. Both participants complete routine work and refer an exception unaided. |
