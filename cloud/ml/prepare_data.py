"""
Prepare the Hotel Booking Demand data for the cancellation-risk model.

Source: Antonio, Almeida and Nunes, "Hotel booking demand datasets", Data in Brief 22 (2019),
the same file that the paper uses (hotel_bookings.csv / TidyTuesday 2020-02-11 hotels.csv,
SHA-256 starts with 7c2ae42a). Both hotels are used (119,390 bookings before cleaning).

Output (in ./data):
  train.csv, validation.csv  -> SageMaker built-in XGBoost format: label in the first column, no header
  test.csv                   -> same format, used only for the final evaluation
  test_features.csv          -> test rows without the label (to try batch prediction)
  feature_spec.json          -> the exact feature order and the encoding rules (Lambda uses the same rules)

Run:  python prepare_data.py            (downloads the file)
      python prepare_data.py hotels.csv (uses a local copy)
"""
import hashlib, json, os, sys, urllib.request
import numpy as np
import pandas as pd

URL = "https://raw.githubusercontent.com/rfordatascience/tidytuesday/master/data/2020/2020-02-11/hotels.csv"
EXPECTED_SHA_PREFIX = "7c2ae42a"
SEED = 42
OUT = "data"

# Only fields that the Al-Amin reservation flow knows, plus 5 simple fields asked at booking time.
# The nightly price (adr) is NOT used: the dataset is in EUR (Portugal, 2015-2017) and Al-Amin prices
# are in EGP, so the model would see values it never learned from.
NUMERIC = [
    "lead_time",                       # days between booking and check-in
    "stays_in_weekend_nights",         # Saturday and Sunday nights (dataset definition)
    # (the arrival weekday is not used: in this file it does not line up with the weekend-night
    #  counts, so it is left out instead of guessing which of the two is shifted)
    "stays_in_week_nights",            # Monday-Friday nights
    "arrival_month",                   # 1..12
    "is_repeated_guest",               # 0 / 1
    "previous_cancellations",          # earlier bookings by this guest that were cancelled
    "previous_bookings_not_canceled",  # earlier bookings by this guest that were kept
    "adults",
    "children",                        # children + babies
    "total_of_special_requests",
]
# one-hot columns; the first value of each list is the baseline (all zeros)
DEPOSIT = {"no_deposit": "No Deposit", "non_refund": "Non Refund", "refundable": "Refundable"}
SOURCE = {"direct": ["Direct"], "online_agency": ["Online TA"], "travel_agent": ["Offline TA/TO"],
          "corporate": ["Corporate"], "group": ["Groups"], "other": ["Aviation", "Complementary", "Undefined"]}

def feature_names():
    names = list(NUMERIC)
    names += [f"deposit_{k}" for k in list(DEPOSIT)[1:]]
    names += [f"source_{k}" for k in list(SOURCE)[1:]]
    return names

def load(path):
    if path is None:
        path = "hotels.csv"
        if not os.path.exists(path):
            print("downloading", URL)
            urllib.request.urlretrieve(URL, path)
    sha = hashlib.sha256(open(path, "rb").read()).hexdigest()
    print("SHA-256", sha[:16], "(expected prefix", EXPECTED_SHA_PREFIX + ")")
    if not sha.startswith(EXPECTED_SHA_PREFIX):
        print("WARNING: this is not the same file as in the paper")
    return pd.read_csv(path)

def clean(df):
    n0 = len(df)
    df = df.copy()
    df["children"] = df["children"].fillna(0) + df["babies"]
    nights = df.stays_in_weekend_nights + df.stays_in_week_nights
    guests = df.adults + df.children
    # same validity rules as the paper (S4): zero nights, zero guests, non-positive or >1000 ADR
    df = df[(nights > 0) & (guests > 0) & (df.adr > 0) & (df.adr <= 1000)]
    print(f"rows: {n0} -> {len(df)} after the validity rules")
    months = {m: i + 1 for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July",
                                               "August", "September", "October", "November", "December"])}
    df["arrival_month"] = df.arrival_date_month.map(months)
    return df

def encode(df):
    X = df[NUMERIC].astype(float).copy()
    for key, value in list(DEPOSIT.items())[1:]:
        X[f"deposit_{key}"] = (df.deposit_type == value).astype(float)
    for key, values in list(SOURCE.items())[1:]:
        X[f"source_{key}"] = df.market_segment.isin(values).astype(float)
    return X[feature_names()]

def main():
    df = clean(load(sys.argv[1] if len(sys.argv) > 1 else None))
    X, y = encode(df), df.is_canceled.astype(int)
    rng = np.random.RandomState(SEED)
    idx = rng.permutation(len(df))
    n_test, n_val = int(0.15 * len(df)), int(0.15 * len(df))
    test, val, train = idx[:n_test], idx[n_test:n_test + n_val], idx[n_test + n_val:]
    os.makedirs(OUT, exist_ok=True)
    for name, part in [("train", train), ("validation", val), ("test", test)]:
        out = pd.concat([y.iloc[part].reset_index(drop=True), X.iloc[part].reset_index(drop=True)], axis=1)
        out.to_csv(f"{OUT}/{name}.csv", header=False, index=False)
        print(f"{name:10} {len(part):6} rows, cancelled {y.iloc[part].mean():.1%}")
    X.iloc[test].to_csv(f"{OUT}/test_features.csv", header=False, index=False)
    spec = {"features": feature_names(), "numeric": NUMERIC,
            "deposit_values": list(DEPOSIT), "source_values": list(SOURCE),
            "rows": {"train": len(train), "validation": len(val), "test": len(test)},
            "label": "is_canceled (1 = cancelled)", "seed": SEED}
    json.dump(spec, open(f"{OUT}/feature_spec.json", "w"), indent=2)
    print(len(spec["features"]), "features ->", f"{OUT}/feature_spec.json")

if __name__ == "__main__":
    main()
