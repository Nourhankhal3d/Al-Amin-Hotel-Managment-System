# Cloud project

| Part | Where |
|---|---|
| Backend container (Docker, ECR, ECS) | `backend/Dockerfile`, `backend/.dockerignore`, `cloud/ecs/task-definition.json` – explained line by line in `cloud/docker/DOCKER_EXPLAINED.md` |
| AI: booking cancellation risk (SageMaker, Lambda, API Gateway) | below |

# AI part: booking cancellation risk

The manager portal has a page **"توقع إلغاء الحجز" / Cancellation risk** (`/manager/cancellation-risk`).
The manager enters a booking and gets the probability that it will be cancelled.
The prediction comes from a machine-learning model hosted on **Amazon SageMaker**:

```
Manager page (CloudFront + S3)
   └─ POST /predict ─▶ Amazon API Gateway (REST API) ◀── AWS WAF Web ACL
                         └─▶ AWS Lambda  predict_cancellation  (checks input, builds features)
                                └─▶ Amazon SageMaker endpoint  al-amin-cancellation-risk  (XGBoost)
```

| Folder | What it is |
|---|---|
| `ml/prepare_data.py` | Downloads and cleans the dataset, writes train / validation / test files |
| `ml/hyperparameters.json` | XGBoost settings (used both locally and on SageMaker) |
| `ml/local_train_eval.py` | Trains the same model on your laptop and writes `metrics.json` |
| `ml/train_on_sagemaker.ipynb` (+ `.py`) | Uploads to S3, runs the SageMaker training job, deploys the endpoint |
| `ml/metrics.json` | Results on the held-out test set |
| `lambda/predict_cancellation/lambda_function.py` | The Lambda code |
| `lambda/predict_cancellation/test_lambda.py` | Local tests (no AWS needed) |
| `lambda/predict_cancellation/iam-policy.json` | Least-privilege permission for the Lambda role |
| `lambda/predict_cancellation/sample-event.json` | Test event for the Lambda console |

## The model

* **Data:** *Hotel Booking Demand* (Antonio, Almeida & Nunes, Data in Brief 22, 2019) – the same file as in our paper
  (SHA-256 `7c2ae42a…`). Both hotels: 119,390 bookings → **117,398** after the paper's validity rules.
  Split 70 / 15 / 15 (train / validation / test), seed 42.
* **Algorithm:** SageMaker built-in **XGBoost 1.7-1**, binary classification (`is_canceled`).
* **17 features**, only things the hotel knows at booking time: days before arrival, weekend / week nights,
  arrival month, adults, children, special requests, deposit type, booking source, returning guest,
  previous cancellations, previous completed stays.
* **Not used:** the nightly price (dataset is in EUR, Portugal 2015-17; Al-Amin is EGP) and the arrival weekday
  (it does not line up with the weekend-night counts in this file).
* **Results on 17,609 test bookings it never saw** (`ml/metrics.json`):

| Metric | Value |
|---|---|
| Accuracy | **82.0%** (always answering "not cancelled" would give 62.1%) |
| AUC | **0.883** |
| Precision / Recall (cancelled) | 82.1% / 66.9% |

* Risk levels: below 30% low, 30–60% medium, 60% and more high.
* Known data effect: in this dataset almost every *non-refundable deposit* booking was cancelled, so the model
  gives those bookings a very high risk. This comes from the data, not from a bug.

## Run it locally (no AWS)

```bash
cd cloud/ml
pip install pandas scikit-learn xgboost
python prepare_data.py          # downloads hotels.csv (17 MB) and writes data/
python local_train_eval.py      # trains, prints metrics, writes model/ and metrics.json
cd ../lambda/predict_cancellation
python -m unittest test_lambda.py -v   # 7 tests, uses the local model instead of SageMaker
```

### Feature flag

The page is **off by default**. It (and its sidebar link) only exists in a build made with
`VITE_ENABLE_CANCELLATION_RISK=true`. Without the flag the manager portal looks exactly as before, so the
code can be merged into `Sprint-3` before the product owner decides, and removed later with GitHub's
**Revert** button on the pull request.

Frontend without AWS: `VITE_ENABLE_CANCELLATION_RISK=true VITE_USE_MOCKS=true npm run dev` – the page is answered by a mock
(`frontend/src/mocks/handlers/cancellationRisk.handler.ts`, a rough score, not the model).

## On AWS (in this order)

1. **SageMaker** – open SageMaker Studio (or a notebook instance), upload `cloud/ml/`, open
   `train_on_sagemaker.ipynb` and run the cells. In AWS Academy set `ROLE_ARN` to the **LabRole** ARN if
   `get_execution_role()` fails. Result: endpoint **`al-amin-cancellation-risk`** (serverless).
2. **Lambda** – create function `predict_cancellation`, runtime **Python 3.12**, paste `lambda_function.py`.
   * Environment: `ENDPOINT_NAME=al-amin-cancellation-risk`, `ALLOWED_ORIGIN=https://<your CloudFront domain>`
   * Timeout **30 s** (the first call to a serverless endpoint can take ~20 s), memory 256 MB
   * Role: allow `sagemaker:InvokeEndpoint` on the endpoint (`iam-policy.json`); in AWS Academy use **LabRole**
   * Test with `sample-event.json` → status 200 with `probability`.
3. **API Gateway** – create a **REST API** (not HTTP API: WAF works with REST APIs only):
   resource `/predict`, method **POST**, *Lambda proxy integration* → `predict_cancellation`;
   *Enable CORS* on `/predict`; **Deploy** to stage `prod`.
   URL: `https://<api-id>.execute-api.<region>.amazonaws.com/prod/predict`
4. **WAF** – create a **Regional** Web ACL and associate it with the API stage `prod`. Rules:
   AWS managed *Core rule set*, *SQL database*, *Known bad inputs*, and a rate-based rule
   (e.g. 100 requests / 5 min per IP). Demo during the discussion:
   ```bash
   curl -i -X POST "$API/predict" -H "Content-Type: application/json" \
        -d '{"check_in":"2027-01-10","check_out":"2027-01-12","booking_source":"1 OR 1=1; DROP TABLE x--"}'
   # -> HTTP 403 Forbidden from WAF (without WAF the Lambda would answer 400 VALIDATION_ERROR)
   ```
5. **Frontend** – build with the page switched on and the API URL, then upload `dist/` to the S3 bucket
   behind CloudFront:
   ```bash
   VITE_ENABLE_CANCELLATION_RISK=true \
   VITE_PREDICT_API_URL=https://<api-id>.execute-api.<region>.amazonaws.com/prod/predict npm run build
   ```

## Cost and clean-up

The serverless endpoint is billed per request, the training job (`ml.m5.large`, a few minutes) once.
After the discussion delete: the endpoint (`predictor.delete_endpoint()` or SageMaker console → Endpoints),
the endpoint configuration and model, the API, the Web ACL and the Lambda.
