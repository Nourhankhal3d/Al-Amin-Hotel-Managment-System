"""
AWS Lambda: cancellation risk of a hotel booking.

Called by Amazon API Gateway (REST API, POST /predict, Lambda proxy integration;
REST, not HTTP API, because AWS WAF can be attached to REST APIs only). It checks the input, turns it into the 17 model
features (same order and rules as ml/prepare_data.py), sends them to the SageMaker endpoint and
returns the probability that the booking will be cancelled.

Environment variables:
  ENDPOINT_NAME   SageMaker endpoint name (default: al-amin-cancellation-risk)
  ALLOWED_ORIGIN  CORS origin of the manager site, e.g. https://dxxxx.cloudfront.net (default: *)

Request body (JSON):
  {
    "check_in": "2027-01-10", "check_out": "2027-01-14",   # required, YYYY-MM-DD
    "booking_date": "2026-12-18",                           # optional, default: today (Africa/Cairo)
    "adults": 2, "children": 0, "special_requests": 1,
    "deposit_type": "no_deposit" | "non_refund" | "refundable",
    "booking_source": "direct" | "online_agency" | "travel_agent" | "corporate" | "group" | "other",
    "is_repeated_guest": false, "previous_cancellations": 0, "previous_stays": 0
  }
Response 200:
  {"probability": 0.42, "percent": 42, "risk_level": "medium", "inputs": {...the model features...}}
Errors: 400 {"error": "VALIDATION_ERROR", "field": "...", "message": "..."}, 502 {"error": "MODEL_UNAVAILABLE"}
"""
import json
import os
from datetime import date, datetime, timedelta, timezone

import boto3

ENDPOINT_NAME = os.environ.get("ENDPOINT_NAME", "al-amin-cancellation-risk")
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "*")
CAIRO = timezone(timedelta(hours=2))

DEPOSIT_VALUES = ["no_deposit", "non_refund", "refundable"]          # first value = baseline
SOURCE_VALUES = ["direct", "online_agency", "travel_agent", "corporate", "group", "other"]
FEATURES = [
    "lead_time", "stays_in_weekend_nights", "stays_in_week_nights", "arrival_month",
    "is_repeated_guest", "previous_cancellations", "previous_bookings_not_canceled",
    "adults", "children", "total_of_special_requests",
    "deposit_non_refund", "deposit_refundable",
    "source_online_agency", "source_travel_agent", "source_corporate", "source_group", "source_other",
]
LOW, HIGH = 0.30, 0.60          # below 30% = low, 30-60% = medium, 60% and more = high

_runtime = None


def runtime():
    global _runtime
    if _runtime is None:
        _runtime = boto3.client("sagemaker-runtime")
    return _runtime


class ValidationError(Exception):
    def __init__(self, field, message):
        super().__init__(message)
        self.field, self.message = field, message


def _date(body, field, default=None):
    value = body.get(field)
    if value in (None, ""):
        if default is not None:
            return default
        raise ValidationError(field, f"{field} is required (YYYY-MM-DD)")
    try:
        return datetime.strptime(str(value)[:10], "%Y-%m-%d").date()
    except ValueError:
        raise ValidationError(field, f"{field} must be a date in the form YYYY-MM-DD")


def _int(body, field, low, high, default=0):
    value = body.get(field, default)
    if isinstance(value, bool) or value is None:
        raise ValidationError(field, f"{field} must be a whole number")
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ValidationError(field, f"{field} must be a whole number")
    if number != float(value) or not low <= number <= high:
        raise ValidationError(field, f"{field} must be a whole number from {low} to {high}")
    return number


def _choice(body, field, values, default):
    value = body.get(field, default)
    if value not in values:
        raise ValidationError(field, f"{field} must be one of: {', '.join(values)}")
    return value


def build_features(body):
    """Validate the request and return the model features as an ordered dict."""
    if not isinstance(body, dict):
        raise ValidationError("body", "the request body must be a JSON object")
    today = datetime.now(CAIRO).date()
    booking = _date(body, "booking_date", default=today)
    check_in = _date(body, "check_in")
    check_out = _date(body, "check_out")
    if check_out <= check_in:
        raise ValidationError("check_out", "check_out must be after check_in")
    if check_in < booking:
        raise ValidationError("check_in", "check_in cannot be before the booking date")
    lead_time = (check_in - booking).days
    if lead_time > 730:
        raise ValidationError("check_in", "check_in must be within two years of the booking date")
    nights = (check_out - check_in).days
    if nights > 60:
        raise ValidationError("check_out", "a stay can be at most 60 nights")
    # weekend night = a night that starts on Saturday or Sunday (the dataset's definition)
    weekend = sum(1 for i in range(nights) if (check_in + timedelta(days=i)).weekday() >= 5)

    adults = _int(body, "adults", 1, 10, default=2)
    children = _int(body, "children", 0, 10)
    requests = _int(body, "special_requests", 0, 5)
    repeated = body.get("is_repeated_guest", False)
    if not isinstance(repeated, bool):
        raise ValidationError("is_repeated_guest", "is_repeated_guest must be true or false")
    prev_cancel = _int(body, "previous_cancellations", 0, 50)
    prev_stays = _int(body, "previous_stays", 0, 100)
    deposit = _choice(body, "deposit_type", DEPOSIT_VALUES, "no_deposit")
    source = _choice(body, "booking_source", SOURCE_VALUES, "direct")

    f = {
        "lead_time": lead_time,
        "stays_in_weekend_nights": weekend,
        "stays_in_week_nights": nights - weekend,
        "arrival_month": check_in.month,
        "is_repeated_guest": int(repeated),
        "previous_cancellations": prev_cancel,
        "previous_bookings_not_canceled": prev_stays,
        "adults": adults,
        "children": children,
        "total_of_special_requests": requests,
    }
    for value in DEPOSIT_VALUES[1:]:
        f[f"deposit_{value}"] = int(deposit == value)
    for value in SOURCE_VALUES[1:]:
        f[f"source_{value}"] = int(source == value)
    assert list(f) == FEATURES
    return f


def to_csv(features):
    return ",".join(str(features[name]) for name in FEATURES)


def risk_level(p):
    return "high" if p >= HIGH else "medium" if p >= LOW else "low"


def _response(status, payload):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "POST,OPTIONS",
        },
        "body": json.dumps(payload),
    }


def _read_body(event):
    if "body" not in event:          # direct test invoke from the Lambda console
        return event
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        import base64
        raw = base64.b64decode(raw).decode("utf-8")
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        raise ValidationError("body", "the request body is not valid JSON")


def lambda_handler(event, context):
    method = (event.get("requestContext", {}).get("http", {}).get("method")
              or event.get("httpMethod") or "POST")
    if method == "OPTIONS":
        return _response(204, {})
    try:
        features = build_features(_read_body(event))
    except ValidationError as e:
        return _response(400, {"error": "VALIDATION_ERROR", "field": e.field, "message": e.message})
    try:
        result = runtime().invoke_endpoint(
            EndpointName=ENDPOINT_NAME, ContentType="text/csv", Accept="text/csv", Body=to_csv(features))
        probability = float(result["Body"].read().decode("utf-8").strip().split(",")[0].split("\n")[0])
    except Exception as e:  # endpoint missing, cold-start timeout, permissions ...
        print("SageMaker call failed:", repr(e))
        return _response(502, {"error": "MODEL_UNAVAILABLE", "message": "The prediction model is not available right now."})
    probability = max(0.0, min(1.0, probability))
    return _response(200, {
        "probability": round(probability, 4),
        "percent": round(probability * 100),
        "risk_level": risk_level(probability),
        "inputs": features,
    })
