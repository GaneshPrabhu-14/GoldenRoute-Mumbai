
import pandas as pd
import xml.etree.ElementTree as ET

import re
import html
import hashlib
import math
from pathlib import Path
from collections import defaultdict


ROOT = Path(__file__).resolve().parents[2]

RAW_DIR = ROOT / "ml" / "datasets" / "raw"
OUTPUT_DIR = ROOT / "ml" / "datasets" / "processed"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

MAIN_OUTPUT = OUTPUT_DIR / "mumbai_hospitals.csv"
DUPLICATE_OUTPUT = OUTPUT_DIR / "duplicate_review.csv"
QUALITY_OUTPUT = OUTPUT_DIR / "data_quality_report.csv"
MATCH_REVIEW_OUTPUT = OUTPUT_DIR / "cross_source_match_review.csv"

MUMBAI_BOUNDS = {
    "min_lat": 18.8,
    "max_lat": 19.4,
    "min_lon": 72.7,
    "max_lon": 73.1
}

OUTPUT_COLUMNS = [
    "facility_id",
    "facility_name",
    "facility_type",
    "ownership",
    "address",
    "ward",
    "latitude",
    "longitude",
    "beds",
    "beds_applicability",
    "contact",
    "contact_status",
    "availability_status",
    "coordinate_status",
    "coordinate_source",
    "bed_source",
    "contact_source",
    "match_status",
    "match_confidence",
    "source_file",
    "source_record"
]

def clean_text(value):

    if value is None:
        return ""

    if pd.isna(value):
        return ""

    value = html.unescape(str(value))
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"\s+", " ", value)

    return value.strip()


def normalize_column(value):

    value = str(value).strip().lower()

    value = re.sub(r"[^a-z0-9]+", "_", value)

    return value.strip("_")


def normalize_identity(value):

    value = clean_text(value).lower()

    value = re.sub(r"[^a-z0-9]+", " ", value)

    return re.sub(r"\s+", " ", value).strip()


def first_matching_column(df, aliases):

    normalized_aliases = {
        normalize_column(alias) for alias in aliases
    }

    for column in df.columns:

        if normalize_column(column) in normalized_aliases:
            return column

    return None


def safe_value(row, column):

    if column is None:
        return ""

    return clean_text(row.get(column, ""))

def standardize_facility_type(value, default="Hospital"):

    original = clean_text(value)

    text = original.lower()

    if "dispensary" in text:
        return "Dispensary"

    if "uphc" in text or "urban primary health" in text:
        return "UPHC"

    if "maternity" in text:
        return "Maternity Hospital"

    if "medical college" in text:
        return "Medical College Hospital"

    if "specialty" in text or "speciality" in text:
        return "Specialty Hospital"

    if "hospital" in text:
        return "Hospital"

    if "health centre" in text or "health center" in text:
        return "Health Centre"

    if original:
        return original

    return default


def standardize_ownership(value):

    text = clean_text(value).lower()

    if not text:
        return "Unknown"

    if any(word in text for word in [
        "private", "trust", "charitable", "corporate"
    ]):
        return "Private"

    if any(word in text for word in [
        "government", "govt", "public", "bmc",
        "municipal", "state", "central", "defence",
        "defense", "municipal"
    ]):
        return "Public"

    return "Unknown"
def parse_coordinate(value):

    if value is None or pd.isna(value):
        return None

    value = str(value).strip()

    if not value:
        return None

    try:
        number = float(value)

        if not math.isfinite(number):
            return None

        return number

    except (ValueError, TypeError):
        return None


def validate_coordinates(latitude, longitude):

    if (
        latitude is None
        or longitude is None
        or pd.isna(latitude)
        or pd.isna(longitude)
    ):
        return "missing"

    if not (-90 <= latitude <= 90):
        return "invalid"

    if not (-180 <= longitude <= 180):
        return "invalid"

    bounds = MUMBAI_BOUNDS

    if not (
        bounds["min_lat"] <= latitude <= bounds["max_lat"]
        and bounds["min_lon"] <= longitude <= bounds["max_lon"]
    ):
        return "outside_mumbai_check"

    return "valid"

def generate_facility_id(name, address, latitude, longitude):

    identity = "|".join([
        normalize_identity(name),
        normalize_identity(address),
        str(latitude) if latitude is not None else "",
        str(longitude) if longitude is not None else ""
    ])

    digest = hashlib.sha256(
        identity.encode("utf-8")
    ).hexdigest()[:12]

    return "GR-" + digest.upper()


def is_hospital(facility_type):

    text = clean_text(facility_type).lower()

    if "dispensary" in text or "uphc" in text:
        return False

    return (
        "hospital" in text
        or "medical college" in text
        or "health centre" in text
        or "health center" in text
    )

def process_hospital_csv():

    path = RAW_DIR / "mumbai_hospitals.csv"

    records = []

    if not path.exists():

        print("Hospital CSV missing. Skipping.")

        return records

    print("\nReading hospital CSV...")

    df = pd.read_csv(
        path,
        dtype=str,
        keep_default_na=False,
        encoding="cp1252"
    )

    df.columns = [
        normalize_column(column)
        for column in df.columns
    ]

    name_col = first_matching_column(df, [
        "hospital_name",
        "name",
        "facility_name"
    ])

    address_col = first_matching_column(df, [
        "address",
        "hospital_address",
        "location"
    ])

    ward_col = first_matching_column(df, [
        "ward_name",
        "ward",
        "bmc_ward"
    ])

    type_col = first_matching_column(df, [
        "type_of_hospital",
        "facility_type",
        "type"
    ])

    beds_col = first_matching_column(df, [
        "number_of_beds",
        "no_of_beds",
        "beds",
        "bed_count"
    ])

    contact_col = first_matching_column(df, [
        "contact",
        "phone",
        "contact_number",
        "telephone"
    ])

    ownership_col = first_matching_column(df, [
        "ownership",
        "ownership_type",
        "management",
        "type_of_hospital_health_facility"
    ])

    latitude_col = first_matching_column(df, [
        "latitude",
        "lat"
    ])

    longitude_col = first_matching_column(df, [
        "longitude",
        "lon",
        "lng"
    ])

    if name_col is None:

        raise ValueError(
            "Could not identify hospital name column. "
            f"Available columns: {list(df.columns)}"
        )

    print("Detected CSV columns:")
    print(f"Name: {name_col}")
    print(f"Address: {address_col}")
    print(f"Ward: {ward_col}")
    print(f"Type: {type_col}")
    print(f"Beds: {beds_col}")
    print(f"Latitude: {latitude_col}")
    print(f"Longitude: {longitude_col}")

    for index, row in df.iterrows():

        name = safe_value(row, name_col)

        if not name:
            continue

        address = safe_value(row, address_col)

        latitude = parse_coordinate(
            safe_value(row, latitude_col)
        )

        longitude = parse_coordinate(
            safe_value(row, longitude_col)
        )

        beds_text = safe_value(row, beds_col)

        # Preserve bed counts only when numeric.
        beds = None

        if beds_text:

            try:
                parsed_beds = float(
                    beds_text.replace(",", "")
                )

                if parsed_beds >= 0:
                    beds = parsed_beds

            except ValueError:
                pass

        facility_type = standardize_facility_type(
            safe_value(row, type_col)
        )

        ownership = standardize_ownership(
            safe_value(row, ownership_col)
        )

        record = {
            "facility_name": name,
            "facility_type": facility_type,
            "ownership": ownership,
            "address": address,
            "ward": safe_value(row, ward_col),
            "latitude": latitude,
            "longitude": longitude,
            "beds": beds,
            "contact": safe_value(row, contact_col),
            "availability_status": "unknown",
            "source_file": "mumbai_hospitals.csv",
            "source_record": str(index + 2)
        }

        records.append(record)

    print(f"Hospital CSV records loaded: {len(records)}")

    return records

def process_kml(file_name, default_type, default_ownership):

    path = RAW_DIR / file_name

    records = []

    if not path.exists():

        print(f"KML missing: {file_name}")

        return records

    print(f"\nReading {file_name}...")

    tree = ET.parse(path)

    root = tree.getroot()

    for placemark_number, placemark in enumerate(
        root.iter(), start=1
    ):

        if placemark.tag.split("}")[-1] != "Placemark":
            continue

        data = {}

        for element in placemark.iter():

            tag = element.tag.split("}")[-1]

            if tag == "name":

                data["name"] = clean_text(element.text)

            elif tag == "description":

                data["description"] = clean_text(element.text)

            elif tag == "Data":

                key = normalize_column(
                    element.attrib.get("name", "")
                )

                for child in element:

                    if child.tag.split("}")[-1] == "value":

                        data[key] = clean_text(child.text)

            elif tag == "SimpleData":

                key = normalize_column(
                    element.attrib.get("name", "")
                )

                data[key] = clean_text(element.text)

        name = data.get("name", "")

        if not name:
            name = data.get("facility_name", "")

        if not name:
            for key, value in data.items():
                if (
                    "name" in key
                    or "hospital" in key
                    or "mat_home" in key
                ) and value:
                    name = value
                    break

        if not name:
            print(
                f"Skipping unnamed KML placemark "
                f"{placemark_number}"
            )
            continue

        coordinate_text = None

        for point in placemark.iter():

            if point.tag.split("}")[-1] == "Point":

                for child in point.iter():

                    if child.tag.split("}")[-1] == "coordinates":

                        if child.text and child.text.strip():

                            coordinate_text = child.text.strip()

                            break

            if coordinate_text:
                break

        if not coordinate_text:

            for element in placemark.iter():

                if element.tag.split("}")[-1] == "coordinates":

                    if element.text and element.text.strip():

                        coordinate_text = element.text.strip()

                        break

        latitude = None
        longitude = None

        if coordinate_text:

            first_coordinate = coordinate_text.split()[0]

            parts = first_coordinate.split(",")

            if len(parts) >= 2:

                longitude = parse_coordinate(parts[0])
                latitude = parse_coordinate(parts[1])

        address = ""

        for key, value in data.items():

            if (
                "address" in key
                or "addre" in key
                or "current_co" in key
                or key == "location"
            ):

                address = value

                if address:
                    break

        ward = ""

        for key, value in data.items():

            if "ward" in key:

                ward = value

                if ward:
                    break

        record = {
            "facility_name": name,
            "facility_type": standardize_facility_type(
                default_type, default_type
            ),
            "ownership": default_ownership,
            "address": address,
            "ward": ward,
            "latitude": latitude,
            "longitude": longitude,
            "beds": None,
            "contact": "",
            "availability_status": "unknown",
            "source_file": file_name,
            "source_record": str(placemark_number)
        }

        records.append(record)

    print(f"KML records loaded: {len(records)}")

    return records
def load_all_datasets():

    records = []

    records.extend(process_hospital_csv())

    kml_sources = [
        (
            "mumbai_public_hospitals.kml",
            "Public Hospital",
            "Public"
        ),
        (
            "mumbai_dispensaries.kml",
            "Dispensary",
            "Public"
        ),
        (
            "mumbai_uphcs.kml",
            "UPHC",
            "Public"
        ),
        (
            "mumbai_maternity_hospitals.kml",
            "Maternity Hospital",
            "Public"
        )
    ]

    for file_name, facility_type, ownership in kml_sources:

        records.extend(
            process_kml(
                file_name,
                facility_type,
                ownership
            )
        )

    return records


def normalize_address(value):

    text = normalize_identity(value)

    for generic in [
        "near",
        "opp",
        "opposite",
        "road",
        "rd",
        "street",
        "st",
        "mumbai",
        "maharashtra"
    ]:
        text = re.sub(r"\b" + generic + r"\b", " ", text)

    return re.sub(r"\s+", " ", text).strip()


def address_similarity(left, right):

    left = normalize_address(left)
    right = normalize_address(right)

    if not left or not right:
        return 0.0

    if left == right:
        return 1.0

    left_tokens = set(left.split())
    right_tokens = set(right.split())

    if not left_tokens or not right_tokens:
        return 0.0

    return len(left_tokens & right_tokens) / len(left_tokens | right_tokens)


def match_csv_kml(csv_row, kml_row):

    csv_name = normalize_identity(csv_row["facility_name"])
    kml_name = normalize_identity(kml_row["facility_name"])

    if not csv_name or csv_name != kml_name:
        return 0.0, "Name mismatch"

    score = 50.0

    csv_ward = clean_text(csv_row["ward"]).upper()
    kml_ward = clean_text(kml_row["ward"]).upper()
    ward_match = bool(csv_ward and kml_ward and csv_ward == kml_ward)

    address_score = address_similarity(
        csv_row["address"],
        kml_row["address"]
    )

    if ward_match:
        score += 25.0

    if address_score >= 0.60:
        score += 25.0
    elif address_score >= 0.15:
        score += 15.0

    if ward_match and address_score >= 0.15:
        reason = "Exact name, matching ward and similar address"
    elif ward_match:
        reason = "Exact name and matching ward; address not sufficiently similar"
    elif address_score >= 0.60:
        reason = "Exact name and similar address; ward not matching"
    else:
        reason = "Exact name only or insufficient address evidence"

    return score, reason

def clean_records(records):

    df = pd.DataFrame(records)

    if df.empty:
        raise ValueError("No facility records were loaded.")

    for column in [
        "facility_name",
        "facility_type",
        "ownership",
        "address",
        "ward",
        "latitude",
        "longitude",
        "beds",
        "beds_applicability",
        "contact",
        "contact_status",
        "availability_status",
        "source_file",
        "source_record"
    ]:

        if column not in df.columns:
            df[column] = ""

    for column in [
        "facility_name",
        "facility_type",
        "ownership",
        "address",
        "ward",
        "contact",
        "availability_status",
        "source_file",
        "source_record"
    ]:

        df[column] = df[column].apply(clean_text)

    df["facility_type"] = df["facility_type"].apply(
        standardize_facility_type
    )

    df["ownership"] = df["ownership"].apply(
        standardize_ownership
    )

    for column in ["latitude", "longitude", "beds"]:

        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )

    df.loc[df["beds"] < 0, "beds"] = None

    df["coordinate_status"] = df.apply(
        lambda row: validate_coordinates(
            row["latitude"],
            row["longitude"]
        ),
        axis=1
    )

    df["beds_applicability"] = df["facility_type"].apply(
        lambda value: "Applicable" if is_hospital(value) else "Not Applicable"
    )

    df.loc[
        df["beds_applicability"].eq("Not Applicable"),
        "beds"
    ] = None

    df["contact"] = df["contact"].apply(
        lambda value: None if clean_text(value) == "" else clean_text(value)
    )

    df["contact_status"] = df.apply(
        lambda row: (
            "Not Applicable"
            if row["facility_type"].lower() in ("dispensary", "uphc")
            else (
                "Available"
                if row["contact"] is not None
                else "Missing in Source"
            )
        ),
        axis=1
    )

    csv_df = df[df["source_file"].eq("mumbai_hospitals.csv")].copy()
    kml_df = df[df["source_file"].ne("mumbai_hospitals.csv")].copy()

    matched_kml_indices = set()
    matched_csv_indices = set()
    manual_csv_indices = set()
    review_rows = []
    merged_rows = []

    kml_hospital_df = kml_df[
        kml_df["facility_type"].apply(is_hospital)
    ]

    for csv_index, csv_row in csv_df.iterrows():
        candidates = []

        for kml_index, kml_row in kml_hospital_df.iterrows():
            if kml_index in matched_kml_indices:
                continue

            score, reason = match_csv_kml(csv_row, kml_row)

            if score > 0:
                candidates.append(
                    (score, kml_index, kml_row, reason)
                )

        candidates.sort(
            key=lambda candidate: candidate[0],
            reverse=True
        )

        if candidates:
            score, kml_index, kml_row, reason = candidates[0]

            if score >= 90:
                matched_csv_indices.add(csv_index)
                matched_kml_indices.add(kml_index)

                merged = csv_row.copy()
                merged["facility_name"] = csv_row["facility_name"] or kml_row["facility_name"]
                merged["address"] = csv_row["address"] or kml_row["address"]
                merged["ward"] = csv_row["ward"] or kml_row["ward"]
                merged["latitude"] = kml_row["latitude"]
                merged["longitude"] = kml_row["longitude"]
                merged["coordinate_status"] = validate_coordinates(
                    kml_row["latitude"],
                    kml_row["longitude"]
                )
                merged["coordinate_source"] = kml_row["source_file"]
                merged["match_status"] = "Matched"
                merged["match_confidence"] = "High"
                merged["source_file"] = (
                    "mumbai_hospitals.csv | " + kml_row["source_file"]
                )
                merged["source_record"] = (
                    str(csv_row["source_record"])
                    + " | "
                    + str(kml_row["source_record"])
                )
                merged_rows.append(merged)
                continue

            if score >= 75:
                manual_csv_indices.add(csv_index)
                review_rows.append({
                    "review_status": "Manual Review",
                    "csv_facility_name": csv_row["facility_name"],
                    "csv_address": csv_row["address"],
                    "csv_ward": csv_row["ward"],
                    "kml_facility_name": kml_row["facility_name"],
                    "kml_address": kml_row["address"],
                    "kml_ward": kml_row["ward"],
                    "match_confidence": "Medium",
                    "match_score": round(score, 2),
                    "reason": reason,
                    "csv_source_record": csv_row["source_record"],
                    "kml_source_record": kml_row["source_record"]
                })

    for csv_index in manual_csv_indices:
        csv_row = csv_df.loc[csv_index].copy()
        csv_row["latitude"] = None
        csv_row["longitude"] = None
        csv_row["coordinate_status"] = "missing"
        csv_row["coordinate_source"] = "Missing in Source"
        csv_row["match_status"] = "Manual Review"
        csv_row["match_confidence"] = "Medium"
        merged_rows.append(csv_row)

    unmatched_csv_indices = (
        set(csv_df.index)
        - matched_csv_indices
        - manual_csv_indices
    )

    for csv_index in unmatched_csv_indices:
        csv_row = csv_df.loc[csv_index].copy()

        candidates = []

        for kml_index, kml_row in kml_hospital_df.iterrows():
            if kml_index in matched_kml_indices:
                continue

            score, reason = match_csv_kml(csv_row, kml_row)

            if score > 0:
                candidates.append((score, kml_index, kml_row, reason))

        candidates.sort(
            key=lambda candidate: candidate[0],
            reverse=True
        )

        review_rows.append({
            "review_status": "Unmatched",
            "csv_facility_name": csv_row["facility_name"],
            "csv_address": csv_row["address"],
            "csv_ward": csv_row["ward"],
            "kml_facility_name": (
                candidates[0][2]["facility_name"] if candidates else ""
            ),
            "kml_address": (
                candidates[0][2]["address"] if candidates else ""
            ),
            "kml_ward": (
                candidates[0][2]["ward"] if candidates else ""
            ),
            "match_confidence": "None",
            "match_score": round(candidates[0][0], 2) if candidates else 0,
            "reason": (
                candidates[0][3]
                if candidates
                else "No hospital KML record had the normalized facility name"
            ),
            "csv_source_record": csv_row["source_record"],
            "kml_source_record": (
                candidates[0][2]["source_record"] if candidates else ""
            )
        })

        csv_row["latitude"] = None
        csv_row["longitude"] = None
        csv_row["coordinate_status"] = "missing"
        csv_row["coordinate_source"] = "Missing in Source"
        csv_row["match_status"] = "Unmatched"
        csv_row["match_confidence"] = "None"
        merged_rows.append(csv_row)

    for kml_index, kml_row in kml_df.iterrows():
        if kml_index in matched_kml_indices:
            continue

        kml_record = kml_row.copy()
        kml_record["coordinate_status"] = validate_coordinates(
            kml_row["latitude"],
            kml_row["longitude"]
        )
        kml_record["coordinate_source"] = kml_row["source_file"]
        kml_record["match_status"] = "Unmatched"
        kml_record["match_confidence"] = "None"

        review_rows.append({
            "review_status": "Unmatched",
            "csv_facility_name": "",
            "csv_address": "",
            "csv_ward": "",
            "kml_facility_name": kml_row["facility_name"],
            "kml_address": kml_row["address"],
            "kml_ward": kml_row["ward"],
            "match_confidence": "None",
            "match_score": 0,
            "reason": "No complementary CSV hospital record matched",
            "csv_source_record": "",
            "kml_source_record": kml_row["source_record"]
        })
        merged_rows.append(kml_record)

    df = pd.DataFrame(merged_rows)

    for column in [
        "coordinate_source",
        "bed_source",
        "contact_source",
        "match_status",
        "match_confidence"
    ]:
        if column not in df.columns:
            df[column] = ""

    df["bed_source"] = df.apply(
        lambda row: (
            "Not Applicable"
            if row["beds_applicability"] == "Not Applicable"
            else (
                "mumbai_hospitals.csv"
                if pd.notna(row["beds"])
                else "Missing in Source"
            )
        ),
        axis=1
    )

    df["contact_source"] = df.apply(
        lambda row: (
            "Not Applicable"
            if row["contact_status"] == "Not Applicable"
            else (
                "mumbai_hospitals.csv"
                if row["contact"] is not None
                else "Missing in Source"
            )
        ),
        axis=1
    )

    df["coordinate_source"] = df["coordinate_source"].fillna(
        "Missing in Source"
    )

    df["facility_id"] = df.apply(
        lambda row: generate_facility_id(
            row["facility_name"],
            row["address"],
            row["latitude"],
            row["longitude"]
        ),
        axis=1
    )

    match_review = pd.DataFrame(review_rows)

    if match_review.empty:
        match_review = pd.DataFrame([
            {
                "review_status": "No Unmatched or Uncertain Records",
                "csv_facility_name": "",
                "csv_address": "",
                "csv_ward": "",
                "kml_facility_name": "",
                "kml_address": "",
                "kml_ward": "",
                "match_confidence": "",
                "match_score": 0,
                "reason": "",
                "csv_source_record": "",
                "kml_source_record": ""
            }
        ])

    return df, match_review


def create_duplicate_review(df):

    review = df.copy()

    review["normalized_name"] = review[
        "facility_name"
    ].apply(normalize_identity)

    review["normalized_address"] = review[
        "address"
    ].apply(normalize_identity)

    review["duplicate_key"] = (
        review["normalized_name"]
        + "|"
        + review["normalized_address"]
    )

    review = review[
        review.duplicated(
            subset=["duplicate_key"],
            keep=False
        )
        & (review["normalized_name"] != "")
    ]

    return review[
        [
            "facility_id",
            "facility_name",
            "facility_type",
            "address",
            "latitude",
            "longitude",
            "beds",
            "beds_applicability",
            "contact",
            "contact_status",
            "source_file",
            "duplicate_key"
        ]
    ].sort_values("duplicate_key")


def create_quality_report(df):

    report = []

    total = len(df)

    hospital_mask = df["beds_applicability"].eq("Applicable")
    hospital_records = int(hospital_mask.sum())

    contact_applicable_mask = df["contact_status"].ne("Not Applicable")
    contact_applicable_records = int(contact_applicable_mask.sum())

    checks = [
        (
            "Missing facility name",
            total,
            int(df["facility_name"].eq("").sum())
        ),
        (
            "Missing address",
            total,
            int(df["address"].eq("").sum())
        ),
        (
            "Missing latitude",
            total,
            int(df["latitude"].isna().sum())
        ),
        (
            "Missing longitude",
            total,
            int(df["longitude"].isna().sum())
        ),
        (
            "Missing both coordinates",
            total,
            int(
                (
                    df["latitude"].isna()
                    | df["longitude"].isna()
                ).sum()
            )
        ),
        (
            "Coordinates recovered through cross-source matching",
            total,
            int(df["match_status"].eq("Matched").sum())
        ),
        (
            "Coordinates outside Mumbai check bounds",
            total,
            int(
                df["coordinate_status"].eq(
                    "outside_mumbai_check"
                ).sum()
            )
        ),
        (
            "Invalid coordinates",
            total,
            int(df["coordinate_status"].eq("invalid").sum())
        ),
        (
            "Missing hospital bed values",
            hospital_records,
            int(
                (
                    hospital_mask
                    & df["beds"].isna()
                ).sum()
            )
        ),
        (
            "Missing contact numbers",
            contact_applicable_records,
            int(
                (
                    contact_applicable_mask
                    & df["contact"].isna()
                ).sum()
            )
        ),
        (
            "Unknown ownership",
            total,
            int(df["ownership"].eq("Unknown").sum())
        ),
        (
            "Unknown facility type",
            total,
            int(df["facility_type"].eq("").sum())
        )
    ]

    for issue, applicable_records, missing_records in checks:
        report.append({
            "quality_check": issue,
            "total_records": total,
            "applicable_records": int(applicable_records),
            "missing_applicable_records": int(missing_records),
            "percentage": round(
                missing_records / applicable_records * 100,
                2
            ) if applicable_records else 0
        })

    return pd.DataFrame(report)

def main():

    print("=" * 55)
    print("GOLDENROUTE MUMBAI DATA PROCESSING")
    print("=" * 55)

    records = load_all_datasets()

    print(f"\nTotal raw records: {len(records)}")

    df, match_review = clean_records(records)

    df = df[OUTPUT_COLUMNS]

    df = df.sort_values(
        by=["facility_type", "facility_name"]
    ).reset_index(drop=True)

    df.to_csv(
        MAIN_OUTPUT,
        index=False,
        encoding="utf-8-sig"
    )
    duplicates = create_duplicate_review(df)

    duplicates.to_csv(
        DUPLICATE_OUTPUT,
        index=False,
        encoding="utf-8-sig"
    )

    match_review.to_csv(
        MATCH_REVIEW_OUTPUT,
        index=False,
        encoding="utf-8-sig"
    )

    quality = create_quality_report(df)

    quality.to_csv(
        QUALITY_OUTPUT,
        index=False,
        encoding="utf-8-sig"
    )

    print("\n" + "=" * 55)
    print("PROCESSING COMPLETED")
    print("=" * 55)

    print(f"\nTotal processed facilities: {len(df)}")

    print("\nFacility type distribution:")
    print(df["facility_type"].value_counts().to_string())

    print("\nCoordinate status:")
    print(df["coordinate_status"].value_counts().to_string())

    print(f"\nPossible duplicate records: {len(duplicates)}")
    print("\nCross-source match summary:")
    print(df["match_status"].value_counts().to_string())
    print("\nCross-source match confidence:")
    print(df["match_confidence"].value_counts().to_string())
    print(
        f"\nManual reviewable/unmatched rows: "
        f"{len(match_review)}"
    )

    print("\nFiles generated:")

    print(f"1. {MAIN_OUTPUT}")
    print(f"2. {DUPLICATE_OUTPUT}")
    print(f"3. {QUALITY_OUTPUT}")
    print(f"4. {MATCH_REVIEW_OUTPUT}")

    print("\nData quality report:")
    print(quality.to_string(index=False))


if __name__ == "__main__":
    main()
