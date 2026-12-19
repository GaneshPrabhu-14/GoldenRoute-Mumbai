# GoldenRoute Mumbai Healthcare Dataset Validation

Read-only validation performed at 2026-12-19T05:04:27.329263+00:00

## Scope and source inventory

### Raw files inspected
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\raw\mumbai_dispensaries.kml
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\raw\mumbai_hospitals.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\raw\mumbai_maternity_hospitals.kml
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\raw\mumbai_public_hospitals.kml
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\raw\mumbai_uphcs.kml

### Processed and enrichment files inspected
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\cross_source_match_review.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\data_quality_report.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\duplicate_review.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\mumbai_hospitals.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\reviewed_enrichment_sources.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\reviewed_external_enrichment.csv
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\unresolved_conflicts.csv

### Script files inspected
- C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\scripts\process_mumbai_datasets.py

### Identified final dataset

- `C:\Users\Abhay\OneDrive\Desktop\CodeAlpha_Projects\GoldenRoute\ml\datasets\processed\mumbai_hospitals.csv`
- The filename was selected from the actual processed directory; this is the pipeline's main output.

## Overall reconciliation

- CSV raw records: 288
- mumbai_dispensaries.kml KML placemarks: 186
- mumbai_maternity_hospitals.kml KML placemarks: 28
- mumbai_public_hospitals.kml KML placemarks: 31
- mumbai_uphcs.kml KML placemarks: 211
- Raw source record total: 744
- Final processed records: 742
- Difference: -2 (2 high-confidence CSV/KML hospital pairs are merged)

## Overall dataset statistics

- Total processed records: 742
- Unique facility IDs: 742
- Duplicate facility ID values: 0
- Rows involved in duplicate IDs: 0
- Possible duplicate name/address rows: 0
- Existing duplicate review rows: 0

## Data quality metrics

| Metric | Count | Applicable/Total |
|---|---:|---:|
| total_processed_records | 742 | 742 |
| raw_source_records | 744 | 744 |
| processed_minus_raw | -2 | 744 |
| unique_facility_ids | 742 | 742 |
| duplicate_facility_id_values | 0 | 742 |
| rows_with_duplicate_facility_ids | 0 | 742 |
| possible_duplicate_facility_name_address_rows | 0 | 742 |
| duplicate_review_rows | 0 | 742 |
| missing_facility_names | 0 | 742 |
| missing_addresses | 46 | 742 |
| missing_latitude | 287 | 742 |
| missing_longitude | 287 | 742 |
| missing_both_coordinates | 287 | 742 |
| invalid_latitude | 0 | 742 |
| invalid_longitude | 0 | 742 |
| coordinates_outside_mumbai_bounds | 0 | 742 |
| applicable_hospital_beds | 345 | 345 |
| missing_applicable_hospital_beds | 59 | 345 |
| dispensary_uphc_records | 397 | 742 |
| missing_contact_numbers | 58 | 345 |
| matched_cross_source_records | 2 | 742 |
| manual_review_cross_source_records | 2 | 742 |
| unmatched_cross_source_records | 738 | 742 |
| live_availability_non_unknown | 0 | 742 |

## Facility type distribution

- Hospital: 317
- UPHC: 211
- Dispensary: 186
- Maternity Hospital: 28

## Ownership distribution

- Public: 505
- Private: 237

## Ward distribution

- D: 63
- L: 43
- H/E: 40
- S: 38
- E: 35
- N: 28
- PN: 26
- F/S: 24
- ME: 23
- K/E: 22
- GS: 22
- M/W: 21
- KE: 21
- A: 19
- GN: 19
- FS: 19
- T: 19
- M/E: 18
- FN: 18
- RC: 17
- H/W: 16
- RS: 16
- HE: 15
- G/N: 14
- MW: 13
- KW: 13
- G/S: 12
- R/C: 12
- B: 12
- RN: 11
- K/W: 10
- P/S: 10
- PS: 9
- R/N: 9
- C: 9
- HW: 8
- P/N: 8
- R/S: 6
- F/N: 4

## Coordinate quality

- valid: 455
- missing: 287
- Missing latitude: 287
- Missing longitude: 287
- Invalid latitude: 0
- Invalid longitude: 0
- Outside Mumbai sanity bounds: 0

## Duplicate statistics

- Duplicate facility ID values: 0
- Rows with duplicate facility IDs: 0
- Possible normalized name/address duplicate rows: 0
- Duplicate review file rows: 0

## Cross-source matching

- Unmatched: 738
- Matched: 2
- Manual Review: 2
- Confidence Missing: 738
- Confidence High: 2
- Confidence Medium: 2

## Source attribution

- Coordinate source `Missing in Source`: 286
- Coordinate source `mumbai_uphcs.kml`: 211
- Coordinate source `mumbai_dispensaries.kml`: 186
- Coordinate source `mumbai_public_hospitals.kml`: 31
- Coordinate source `mumbai_maternity_hospitals.kml`: 28
- Bed source `Not Applicable`: 397
- Bed source `mumbai_hospitals.csv`: 286
- Bed source `Missing in Source`: 59
- Contact source `Not Applicable`: 397
- Contact source `mumbai_hospitals.csv`: 287
- Contact source `Missing in Source`: 58

## Live availability check

- Availability status distribution: {'unknown': np.int64(742)}
- Non-unknown live availability values: 0
- No live availability values are populated: the current field remains static `unknown`.

## Five manually reviewed / external-enrichment records

- `GR-4F8F0BA81924` — St George Hospital: in final dataset=2; CSV record=4; KML record=106; CSV bed=467; external bed=NULL; action=Hold for Manual Review (No Auto-Merge)
- `GR-4D1F47E3B83F` — Sant Muktabai Hospital: in final dataset=2; CSV record=238; KML record=344; CSV bed=104; external bed=109.0; action=Hold for Manual Review (Conflict Unresolved)
- `GR-A70495CEDB0F` — K B Bhabha Hospital: in final dataset=1; CSV record=167; KML record=162; CSV bed=436; external bed=436.0; action=Stage for Reviewed Integration (No Auto-Merge)
- `GR-3C1459F48824` — Deonar Maternity Home: in final dataset=2; CSV record=209; KML record=293; CSV bed=14; external bed=NULL; action=Hold for Manual Review (Address Conflict)
- `GR-0DABD83CF60F` — Charkop Maternity Home: in final dataset=2; CSV record=266; KML record=215; CSV bed=20; external bed=NULL; action=Hold for Manual Review (Pincode & Source Gap)

Original CSV, KML and external values are preserved separately in the enrichment traceability files.

## Unresolved conflicts

- `GR-4F8F0BA81924` St George Hospital: Bed Verification Gap & Manual Match Review. Retain CSV 467 as unverified baseline; do not auto-merge; keep external contact/coords separate.
- `GR-4D1F47E3B83F` Sant Muktabai Hospital: Total Bed Count Discrepancy. Preserve both values; do not auto-replace; require BMC/human sign-off.
- `GR-4D1F47E3B83F` Sant Muktabai Hospital: Pincode Discrepancy. Preserve both; prioritize BMC RTI 400084 for display while flagging Mapcarta pin.
- `GR-3C1459F48824` Deonar Maternity Home: Address & Locality Discrepancy. Keep both addresses separate; do not merge; field verification required.
- `GR-0DABD83CF60F` Charkop Maternity Home: Pincode & Source Authority Gap. Keep external address and KML coords (19.22, 72.83) as separate candidates; retain CSV beds (20) & phone (28679699).

## Warnings and recommended corrections

- 287 final records have missing coordinates; no coordinates were invented.
- 46 final records have missing addresses.
- 59 hospital records have missing bed values out of 345 applicable hospitals.
- 58 applicable hospital records have missing contacts.
- 397 dispensary/UPHC records are excluded from hospital bed calculations.
- Two uncertain cross-source pairs are in manual review and were not merged.
- Unresolved enrichment conflicts must be reviewed before integration.
- Live availability is not populated and should remain `unknown` until sourced from a live system.

## Remaining problems

- Missing coordinates require source verification or confirmation that they are unavailable.
- Missing hospital bed counts and contact numbers require source follow-up.
- Address conflicts and bed/contact discrepancies remain unresolved.
- No automatic corrections were made.