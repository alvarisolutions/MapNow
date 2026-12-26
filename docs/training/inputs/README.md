# MN00 survey correction exercise

[MN00_S2.gpkg](MN00_S2.gpkg) is a separate, fictional replacement survey and complete field inventory for MapNow training. The file is dated 26 December 2026 and uses GDA2020 / MGA zone 50 (EPSG:7850), in metres. It contains no site selection, works or assessment results. Keep it out of the independent consultant trial, which uses S1 throughout.

## Try a survey-only rerun

1. In a fresh MN00 project, generate Design C with S1 and all five figures. Keep the incomplete set, its omission index and its run ID.
2. Select the held F05 and request a local Ecology review. Return the task for rerun. The task itself cannot supply survey evidence.
3. On the returned task, choose **Attach source**. In **Sources**, upload the unmodified S2 package supplied here. Check the version and source date, then choose **Use survey S2**. Keep the same Design C geometry and default print layouts.
4. Check the map shows the returned F05 task and generate a new set. Inspect F04 and F05. In **Reviews**, use **View evidence** to reopen the original S1 set and its omission index. The S1 gap remains part of that set. Use **View rerun** for the new set. Where the survey version changes, MapNow suppresses the overlap delta and replacement suggestions.

## How to reproduce the geometry

Create two two-dimensional polygon layers in a GeoPackage. Use the MN00 site rectangle as the single `survey_extent` polygon. The south-west corner is (389970, 6459970) and the north-east corner is (390330, 6460190). Set `case_id` to `MN00`, `revision` to `S2` and `data_kind` to `synthetic` on every record in both layers.

The `vegetation` layer partitions the full site into three records. The exercise keeps the original Good polygon and extends the Degraded polygon east to the edge of Design C. The non-native record explicitly accounts for the rest of the survey.

| class_code | is_native | Geometry |
| --- | --- | --- |
| good | 1 | Rectangle (390108.75, 6460010) to (390180, 6460090) |
| degraded | 1 | Rectangle (390180, 6460010) to (390300, 6460090) |
| completely_degraded | 0 | Survey rectangle with the union of the two native polygons removed as an interior ring |

The full survey covers 79,200 m². Under these synthetic assumptions, C intersects 5,700 m² of Good and 9,600 m² of Degraded vegetation. The 15,300 m² result belongs only to S2. It cannot fill the blank in the earlier S1 set.

The server recognises this training source by its exact SHA-256 digest, `e747ca6e75698dd097db1fc06e46672cf3955df168600552d7edf827e524ed5f`. A file reconstructed from the geometry above may differ byte-for-byte and will remain unverified. The exercise demonstrates source versioning and coverage checks. It grants no authority to approve real survey material.
