"""
Local tests for the Lambda (no AWS needed). Run from this folder:
    python -m unittest test_lambda.py -v
The SageMaker endpoint is replaced by the locally trained model (../../ml/model/xgboost-model.json),
so the numbers here are the same as the real endpoint will return.
"""
import io, json, os, sys, unittest
from datetime import date, timedelta

import numpy as np
import pandas as pd
import xgboost as xgb

HERE = os.path.dirname(os.path.abspath(__file__))
ML = os.path.join(HERE, "..", "..", "ml")
sys.path.insert(0, HERE)
sys.path.insert(0, ML)
import lambda_function as lf  # noqa: E402
import prepare_data as pdp  # noqa: E402


class FakeEndpoint:
    """Behaves like boto3's sagemaker-runtime client, using the local model."""
    def __init__(self):
        self.booster = xgb.Booster()
        self.booster.load_model(os.path.join(ML, "model", "xgboost-model.json"))
        self.calls = []

    def invoke_endpoint(self, EndpointName, ContentType, Accept, Body):
        self.calls.append(Body)
        x = np.array([[float(v) for v in Body.split(",")]])
        p = self.booster.predict(xgb.DMatrix(x))[0]
        return {"Body": io.BytesIO(f"{p}".encode())}


def call(body, method="POST"):
    event = {"requestContext": {"http": {"method": method}}, "body": json.dumps(body)}
    out = lf.lambda_handler(event, None)
    return out["statusCode"], json.loads(out["body"])


BASE = {"booking_date": "2026-12-18", "check_in": "2027-01-10", "check_out": "2027-01-14",
        "adults": 2, "children": 0, "special_requests": 1, "deposit_type": "no_deposit",
        "booking_source": "direct", "is_repeated_guest": False, "previous_cancellations": 0, "previous_stays": 0}


class LambdaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = FakeEndpoint()
        lf._runtime = cls.fake

    def test_feature_order_matches_training(self):
        with open(os.path.join(ML, "data", "feature_spec.json")) as fh:
            spec = json.load(fh)
        self.assertEqual(lf.FEATURES, spec["features"])

    def test_valid_request(self):
        status, body = call(BASE)
        self.assertEqual(status, 200)
        self.assertTrue(0 <= body["probability"] <= 1)
        self.assertIn(body["risk_level"], ("low", "medium", "high"))
        f = body["inputs"]
        self.assertEqual(f["lead_time"], 23)                  # 18 Dec -> 10 Jan
        self.assertEqual(f["stays_in_weekend_nights"], 1)      # 10 Jan 2027 is a Sunday
        self.assertEqual(f["stays_in_week_nights"], 3)
        self.assertEqual(f["arrival_month"], 1)

    def test_non_refundable_long_lead_is_high_risk(self):
        risky = dict(BASE, booking_date="2026-12-18", check_in="2027-09-01", check_out="2027-09-04",
                     deposit_type="non_refund", booking_source="travel_agent", special_requests=0)
        safe = dict(BASE, check_in="2026-12-19", check_out="2026-12-21", special_requests=2,
                    is_repeated_guest=True, previous_stays=3)
        _, r = call(risky); _, s = call(safe)
        print(f"\n  risky booking -> {r['percent']}% ({r['risk_level']}), safe booking -> {s['percent']}% ({s['risk_level']})")
        self.assertEqual(r["risk_level"], "high")
        self.assertEqual(s["risk_level"], "low")

    def test_validation_errors(self):
        cases = [({"check_in": "2027-01-10"}, "check_out"),
                 (dict(BASE, check_out="2027-01-09"), "check_out"),
                 (dict(BASE, check_in="2026-12-01", check_out="2026-12-03"), "check_in"),
                 (dict(BASE, adults=0), "adults"),
                 (dict(BASE, children=2.5), "children"),
                 (dict(BASE, deposit_type="cash"), "deposit_type"),
                 (dict(BASE, booking_source="facebook"), "booking_source"),
                 (dict(BASE, is_repeated_guest="yes"), "is_repeated_guest"),
                 (dict(BASE, check_in="10/01/2027"), "check_in")]
        for body, field in cases:
            status, out = call(body)
            self.assertEqual(status, 400, body)
            self.assertEqual(out["field"], field, out)

    def test_options_and_bad_json(self):
        self.assertEqual(lf.lambda_handler({"requestContext": {"http": {"method": "OPTIONS"}}}, None)["statusCode"], 204)
        out = lf.lambda_handler({"requestContext": {"http": {"method": "POST"}}, "body": "{not json"}, None)
        self.assertEqual(out["statusCode"], 400)

    def test_endpoint_failure_returns_502(self):
        class Broken:
            def invoke_endpoint(self, **kw): raise RuntimeError("endpoint not found")
        lf._runtime = Broken()
        try:
            status, body = call(BASE)
            self.assertEqual(status, 502); self.assertEqual(body["error"], "MODEL_UNAVAILABLE")
        finally:
            lf._runtime = self.fake

    def test_same_encoding_as_training_on_real_bookings(self):
        """Rebuild 300 real bookings as Lambda requests: the features must equal prepare_data.py's."""
        raw = pdp.clean(pd.read_csv(os.path.join(ML, "hotels.csv")))
        raw = raw[raw.stays_in_weekend_nights + raw.stays_in_week_nights <= 60].sample(300, random_state=7)
        expected = pdp.encode(raw)
        src = {v: k for k, vals in pdp.SOURCE.items() for v in vals}
        dep = {v: k for k, v in pdp.DEPOSIT.items()}
        mismatched = 0
        for (_, row), (_, exp) in zip(raw.iterrows(), expected.iterrows()):
            arrive = date(int(row.arrival_date_year), int(row.arrival_month), int(row.arrival_date_day_of_month))
            nights = int(row.stays_in_weekend_nights + row.stays_in_week_nights)
            body = {"booking_date": str(arrive - timedelta(days=int(row.lead_time))), "check_in": str(arrive),
                    "check_out": str(arrive + timedelta(days=nights)), "adults": int(max(row.adults, 1)),
                    "children": int(row.children), "special_requests": int(row.total_of_special_requests),
                    "deposit_type": dep[row.deposit_type], "booking_source": src[row.market_segment],
                    "is_repeated_guest": bool(row.is_repeated_guest),
                    "previous_cancellations": int(row.previous_cancellations),
                    "previous_stays": int(row.previous_bookings_not_canceled)}
            try:
                f = lf.build_features(body)
            except lf.ValidationError:
                continue  # e.g. adults = 0 with children only, or values outside the form limits
            got = [f[n] for n in lf.FEATURES]
            same_except_weekend = [g == e for g, e, n in zip(got, exp.values, lf.FEATURES)
                                   if n not in ("stays_in_weekend_nights", "stays_in_week_nights", "adults")]
            if not all(same_except_weekend):
                mismatched += 1
        self.assertEqual(mismatched, 0)


if __name__ == "__main__":
    unittest.main()
