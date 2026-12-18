"""
Train the cancellation-risk model on Amazon SageMaker and deploy it as an endpoint.

Where to run it: a SageMaker notebook (SageMaker Studio or a notebook instance) in the same AWS account,
from this folder, after running `python prepare_data.py`.
The same steps are in train_on_sagemaker.ipynb, one step per cell.

What it does:
  1. uploads data/train.csv and data/validation.csv to S3
  2. runs a training job with the SageMaker built-in XGBoost algorithm (no custom code inside AWS)
  3. deploys the trained model as an endpoint (serverless by default: you pay per request, not per hour)
  4. sends a few test bookings to the endpoint and prints the results

Settings (environment variables, all optional):
  BUCKET         S3 bucket to use            (default: the SageMaker default bucket of the account)
  ROLE_ARN       IAM role for SageMaker      (default: the notebook's role; in AWS Academy use the LabRole ARN)
  ENDPOINT_NAME  endpoint name               (default: al-amin-cancellation-risk)
  REALTIME=1     deploy on an ml.t2.medium instance instead of serverless (costs per hour: delete it after!)
"""
import json, os, time
import boto3
import numpy as np
import pandas as pd
import sagemaker
from sagemaker import image_uris
from sagemaker.estimator import Estimator
from sagemaker.inputs import TrainingInput
from sagemaker.serializers import CSVSerializer
from sagemaker.deserializers import CSVDeserializer
from sagemaker.serverless import ServerlessInferenceConfig

PREFIX = "al-amin/cancellation-risk"
ENDPOINT_NAME = os.environ.get("ENDPOINT_NAME", "al-amin-cancellation-risk")

session = sagemaker.Session()
region = session.boto_region_name
bucket = os.environ.get("BUCKET") or session.default_bucket()
try:
    role = os.environ.get("ROLE_ARN") or sagemaker.get_execution_role()
except Exception:
    raise SystemExit("Set ROLE_ARN to the IAM role for SageMaker (in AWS Academy: the LabRole ARN)")
print("region", region, "| bucket", bucket, "| role", role)

# 1. upload the data
train_s3 = session.upload_data("data/train.csv", bucket=bucket, key_prefix=f"{PREFIX}/data")
val_s3 = session.upload_data("data/validation.csv", bucket=bucket, key_prefix=f"{PREFIX}/data")
session.upload_data("data/feature_spec.json", bucket=bucket, key_prefix=f"{PREFIX}/data")
print("uploaded", train_s3, val_s3)

# 2. training job with the built-in XGBoost container
container = image_uris.retrieve("xgboost", region, "1.7-1")
hyperparameters = json.load(open("hyperparameters.json"))
estimator = Estimator(
    image_uri=container,
    role=role,
    instance_count=1,
    instance_type="ml.m5.large",
    output_path=f"s3://{bucket}/{PREFIX}/model",
    hyperparameters=hyperparameters,
    sagemaker_session=session,
    base_job_name="al-amin-cancellation",
)
estimator.fit({
    "train": TrainingInput(train_s3, content_type="text/csv"),
    "validation": TrainingInput(val_s3, content_type="text/csv"),
})
print("model artifact:", estimator.model_data)

# 3. deploy
if os.environ.get("REALTIME") == "1":
    predictor = estimator.deploy(initial_instance_count=1, instance_type="ml.t2.medium",
                                 endpoint_name=ENDPOINT_NAME,
                                 serializer=CSVSerializer(), deserializer=CSVDeserializer())
else:
    predictor = estimator.deploy(
        serverless_inference_config=ServerlessInferenceConfig(memory_size_in_mb=2048, max_concurrency=5),
        endpoint_name=ENDPOINT_NAME, serializer=CSVSerializer(), deserializer=CSVDeserializer())
print("endpoint ready:", ENDPOINT_NAME)

# 4. try it on held-out test bookings (the first call to a serverless endpoint can take ~20 s: cold start)
test = pd.read_csv("data/test.csv", header=None).sample(300, random_state=1)
rows = test.iloc[:, 1:].values
probs = []
for i in range(0, len(rows), 50):
    out = predictor.predict(rows[i:i + 50])
    probs += [float(r[0]) for r in out]
probs = np.array(probs)
acc = ((probs >= 0.5).astype(int) == test.iloc[:, 0].values).mean()
print(f"accuracy on {len(rows)} test bookings through the endpoint: {acc:.1%}")
print("first five probabilities:", np.round(probs[:5], 3))

# When the project is finished, delete the endpoint so it does not keep costing money:
#   predictor.delete_endpoint()
