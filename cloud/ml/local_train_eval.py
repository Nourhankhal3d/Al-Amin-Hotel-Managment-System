"""
Train the same model locally (same XGBoost settings as the SageMaker job) to check the results
before spending AWS time, and to get a model file for testing the Lambda without AWS.

Run after prepare_data.py:  python local_train_eval.py
Writes: model/xgboost-model, metrics.json
"""
import json, os
import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score

hp = json.load(open("hyperparameters.json"))
params = {k: (float(v) if "." in v else (int(v) if v.isdigit() else v)) for k, v in hp.items()
          if k not in ("num_round", "early_stopping_rounds")}
params["seed"] = 42

def load(name):
    d = pd.read_csv(f"data/{name}.csv", header=None)
    return d.iloc[:, 1:].values, d.iloc[:, 0].values

Xtr, ytr = load("train"); Xva, yva = load("validation"); Xte, yte = load("test")
dtr, dva, dte = xgb.DMatrix(Xtr, ytr), xgb.DMatrix(Xva, yva), xgb.DMatrix(Xte)
booster = xgb.train(params, dtr, num_boost_round=int(hp["num_round"]), evals=[(dva, "validation")],
                    early_stopping_rounds=int(hp["early_stopping_rounds"]), verbose_eval=False)
p = booster.predict(dte, iteration_range=(0, booster.best_iteration + 1))
pred = (p >= 0.5).astype(int)
tn, fp, fn, tp = confusion_matrix(yte, pred).ravel()
m = {"test_rows": int(len(yte)), "best_round": int(booster.best_iteration + 1),
     "auc": round(roc_auc_score(yte, p), 4), "accuracy": round(accuracy_score(yte, pred), 4),
     "precision": round(precision_score(yte, pred), 4), "recall": round(recall_score(yte, pred), 4),
     "f1": round(f1_score(yte, pred), 4), "always_not_cancelled_accuracy": round(1 - yte.mean(), 4),
     "confusion_matrix": {"true_negative": int(tn), "false_positive": int(fp), "false_negative": int(fn), "true_positive": int(tp)}}
os.makedirs("model", exist_ok=True)
booster.save_model("model/xgboost-model.json")
json.dump(m, open("metrics.json", "w"), indent=2)
print(json.dumps(m, indent=2))
