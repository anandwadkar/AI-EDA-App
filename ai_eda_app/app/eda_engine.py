"""
EDA Engine Module
Performs comprehensive Exploratory Data Analysis on uploaded datasets.
"""

import pandas as pd
import numpy as np
import json


def run_eda(df: pd.DataFrame) -> dict:
    """
    Perform comprehensive EDA on a pandas DataFrame.
    
    Returns a dictionary containing:
    - shape, dtypes, missing values, duplicates
    - summary statistics, correlation matrix
    - unique values for categorical columns
    - distribution info for numeric columns
    """
    results = {}

    # 1. Dataset Shape
    results["shape"] = {"rows": int(df.shape[0]), "columns": int(df.shape[1])}

    # 2. Column Data Types
    results["dtypes"] = {col: str(dtype) for col, dtype in df.dtypes.items()}

    # 3. Column Classification
    numeric_cols = df.select_dtypes(include=["number"]).columns.tolist()
    categorical_cols = df.select_dtypes(include=["object", "category", "bool"]).columns.tolist()
    datetime_cols = df.select_dtypes(include=["datetime64", "datetimetz"]).columns.tolist()

    results["column_types"] = {
        "numeric": numeric_cols,
        "categorical": categorical_cols,
        "datetime": datetime_cols,
    }

    # 4. Missing Values
    missing = df.isnull().sum()
    missing_pct = (df.isnull().sum() / len(df) * 100).round(2)
    results["missing_values"] = {
        col: {"count": int(missing[col]), "percentage": float(missing_pct[col])}
        for col in df.columns
    }
    results["total_missing"] = int(missing.sum())
    results["total_missing_pct"] = round(float(missing.sum() / (df.shape[0] * df.shape[1]) * 100), 2) if df.shape[0] * df.shape[1] > 0 else 0

    # 5. Duplicate Rows
    dup_count = int(df.duplicated().sum())
    results["duplicates"] = {
        "count": dup_count,
        "percentage": round(dup_count / len(df) * 100, 2) if len(df) > 0 else 0,
    }

    # 6. Summary Statistics (numeric)
    if numeric_cols:
        stats = df[numeric_cols].describe().round(4)
        results["summary_statistics"] = {}
        for col in numeric_cols:
            results["summary_statistics"][col] = {
                stat: _safe_value(stats.loc[stat, col]) for stat in stats.index
            }
            # Add skewness and kurtosis
            results["summary_statistics"][col]["skewness"] = _safe_value(df[col].skew())
            results["summary_statistics"][col]["kurtosis"] = _safe_value(df[col].kurtosis())
    else:
        results["summary_statistics"] = {}

    # 7. Correlation Matrix (numeric columns only)
    if len(numeric_cols) >= 2:
        corr_matrix = df[numeric_cols].corr().round(4)
        results["correlation"] = {
            col: {
                col2: _safe_value(corr_matrix.loc[col, col2])
                for col2 in corr_matrix.columns
            }
            for col in corr_matrix.index
        }
        # Find top correlations (excluding self-correlation)
        results["top_correlations"] = _get_top_correlations(corr_matrix, n=10)
    else:
        results["correlation"] = {}
        results["top_correlations"] = []

    # 8. Categorical Unique Values
    results["categorical_info"] = {}
    for col in categorical_cols:
        value_counts = df[col].value_counts().head(20)
        results["categorical_info"][col] = {
            "unique_count": int(df[col].nunique()),
            "top_values": {str(k): int(v) for k, v in value_counts.items()},
        }

    # 9. Numeric Distribution Info
    results["numeric_info"] = {}
    for col in numeric_cols:
        col_data = df[col].dropna()
        if len(col_data) > 0:
            results["numeric_info"][col] = {
                "min": _safe_value(col_data.min()),
                "max": _safe_value(col_data.max()),
                "mean": _safe_value(col_data.mean()),
                "median": _safe_value(col_data.median()),
                "std": _safe_value(col_data.std()),
                "q1": _safe_value(col_data.quantile(0.25)),
                "q3": _safe_value(col_data.quantile(0.75)),
                "iqr": _safe_value(col_data.quantile(0.75) - col_data.quantile(0.25)),
                "unique_count": int(col_data.nunique()),
            }

    # 10. Dataset sample (first 5 rows)
    results["sample_data"] = json.loads(df.head(5).to_json(orient="records", date_format="iso"))

    # 11. Memory usage
    mem_usage = df.memory_usage(deep=True)
    results["memory_usage"] = {
        "total_bytes": int(mem_usage.sum()),
        "total_mb": round(mem_usage.sum() / (1024 * 1024), 2),
    }

    return results


def _safe_value(val):
    """Convert numpy/pandas types to JSON-serializable Python types."""
    if pd.isna(val) or (isinstance(val, float) and (np.isinf(val) or np.isnan(val))):
        return None
    if isinstance(val, (np.integer,)):
        return int(val)
    if isinstance(val, (np.floating,)):
        return round(float(val), 4)
    if isinstance(val, np.bool_):
        return bool(val)
    return val


def _get_top_correlations(corr_matrix: pd.DataFrame, n: int = 10) -> list:
    """Extract top N strongest correlations from correlation matrix."""
    pairs = []
    cols = corr_matrix.columns.tolist()
    for i in range(len(cols)):
        for j in range(i + 1, len(cols)):
            val = corr_matrix.iloc[i, j]
            if pd.notna(val):
                pairs.append({
                    "col1": cols[i],
                    "col2": cols[j],
                    "correlation": round(float(val), 4),
                    "strength": _correlation_strength(abs(float(val))),
                })
    pairs.sort(key=lambda x: abs(x["correlation"]), reverse=True)
    return pairs[:n]


def _correlation_strength(val: float) -> str:
    """Classify correlation strength."""
    if val >= 0.8:
        return "Very Strong"
    elif val >= 0.6:
        return "Strong"
    elif val >= 0.4:
        return "Moderate"
    elif val >= 0.2:
        return "Weak"
    else:
        return "Very Weak"
