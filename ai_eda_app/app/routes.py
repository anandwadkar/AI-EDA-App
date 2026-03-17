"""
FastAPI Routes Module
Handles all API endpoints for the EDA application.
"""

import os
import uuid
import traceback
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, File, UploadFile, HTTPException, Request
from fastapi.responses import JSONResponse

from .eda_engine import run_eda
from .gemini_analysis import generate_dataset_insights, explain_error

router = APIRouter()

# In-memory storage for uploaded datasets
from typing import Dict, Any
_datasets: Dict[str, Any] = {}

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB


@router.post("/upload")
async def upload_csv(file: UploadFile = File(...)):
    """
    Upload a CSV file and return dataset info.
    
    Steps:
    1. Validate file type and size
    2. Save file to uploads folder
    3. Read file using pandas
    4. Store DataFrame in memory
    5. Return dataset info
    """
    # Validate file extension
    if not file.filename or not file.filename.lower().endswith(".csv"):
        ai_explanation = explain_error(
            "Invalid file type. Only CSV files are allowed.",
            context=f"User uploaded a file named: {file.filename}"
        )
        return JSONResponse(
            status_code=400,
            content={
                "error": "Invalid file type. Please upload a CSV file.",
                "ai_explanation": ai_explanation.get("explanation", ""),
            },
        )

    try:
        # Read file content
        content: bytes = await file.read()

        # Check file size
        if len(content) > MAX_FILE_SIZE:
            return JSONResponse(
                status_code=400,
                content={"error": f"File too large. Maximum size is {MAX_FILE_SIZE // (1024*1024)} MB."},
            )

        # Generate unique ID for this dataset
        uid_str: str = str(uuid.uuid4().hex)
        dataset_id: str = uid_str[:8]
        
        # Save file
        file_path = UPLOAD_DIR / f"{dataset_id}_{file.filename}"
        with open(file_path, "wb") as f:
            f.write(content)  # type: ignore

        # Read with pandas
        try:
            df = pd.read_csv(file_path, encoding="utf-8")
        except UnicodeDecodeError:
            df = pd.read_csv(file_path, encoding="latin-1")
        except Exception as parse_error:
            ai_explanation = explain_error(
                str(parse_error),
                context=f"Error while parsing CSV file: {file.filename}"
            )
            return JSONResponse(
                status_code=400,
                content={
                    "error": f"Failed to parse CSV: {str(parse_error)}",
                    "ai_explanation": ai_explanation.get("explanation", ""),
                },
            )

        if df.empty:
            return JSONResponse(
                status_code=400,
                content={"error": "The uploaded CSV file is empty."},
            )

        # Store in memory
        _datasets[dataset_id] = {
            "df": df,
            "filename": file.filename,
            "file_path": str(file_path),
        }

        # Return dataset info
        return JSONResponse(content={
            "status": "success",
            "dataset_id": dataset_id,
            "filename": file.filename,
            "info": {
                "rows": int(df.shape[0]),
                "columns": int(df.shape[1]),
                "column_names": df.columns.tolist(),
                "data_types": {col: str(dtype) for col, dtype in df.dtypes.items()},
                "memory_mb": round(df.memory_usage(deep=True).sum() / (1024 * 1024), 2),
            },
        })

    except Exception as e:
        ai_explanation = explain_error(str(e), context="Error during file upload")
        return JSONResponse(
            status_code=500,
            content={
                "error": f"Upload failed: {str(e)}",
                "ai_explanation": ai_explanation.get("explanation", ""),
            },
        )


@router.get("/eda/{dataset_id}")
async def get_eda(dataset_id: str):
    """Run full EDA on an uploaded dataset."""
    if dataset_id not in _datasets:
        raise HTTPException(status_code=404, detail="Dataset not found. Please upload a dataset first.")

    try:
        df: pd.DataFrame = _datasets[dataset_id]["df"]
        eda_results = run_eda(df)
        eda_results["dataset_id"] = dataset_id
        eda_results["filename"] = _datasets[dataset_id]["filename"]
        return JSONResponse(content=eda_results)
    except Exception as e:
        ai_explanation = explain_error(str(e), context="Error during EDA analysis")
        return JSONResponse(
            status_code=500,
            content={
                "error": f"EDA failed: {str(e)}",
                "ai_explanation": ai_explanation.get("explanation", ""),
            },
        )


@router.get("/charts/{dataset_id}")
async def get_charts(dataset_id: str):
    """Generate Plotly chart data for an uploaded dataset."""
    if dataset_id not in _datasets:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    try:
        df: pd.DataFrame = _datasets[dataset_id]["df"]
        charts = _generate_chart_data(df)
        return JSONResponse(content={"status": "success", "charts": charts})
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={"error": f"Chart generation failed: {str(e)}"},
        )


@router.get("/insights/{dataset_id}")
async def get_insights(dataset_id: str):
    """Generate AI-powered insights for an uploaded dataset."""
    if dataset_id not in _datasets:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    try:
        df: pd.DataFrame = _datasets[dataset_id]["df"]
        eda_results = run_eda(df)
        insights = generate_dataset_insights(eda_results)
        return JSONResponse(content=insights)
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={"error": f"Insight generation failed: {str(e)}"},
        )


@router.get("/sample/{dataset_id}")
async def get_sample(dataset_id: str, rows: int = 10):
    """Get sample rows from the dataset."""
    if dataset_id not in _datasets:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    df: pd.DataFrame = _datasets[dataset_id]["df"]
    sample = df.head(min(rows, 100))
    return JSONResponse(content={
        "columns": sample.columns.tolist(),
        "data": sample.fillna("N/A").values.tolist(),
        "total_rows": int(df.shape[0]),
    })


def _generate_chart_data(df: pd.DataFrame) -> list:
    """Generate Plotly chart configurations with intelligent layout choices."""
    charts = []
    
    # Identify column types
    numeric_cols = df.select_dtypes(include=["number"]).columns.tolist()
    categorical_all = df.select_dtypes(include=["object", "category", "bool"]).columns.tolist()
    
    # Filter out columns that look like unique IDs (high cardinality)
    categorical_cols = []
    for col in categorical_all:
        unique_ratio = df[col].nunique() / len(df) if len(df) > 0 else 0
        # If unique ratio is > 90% and more than 10 rows, it's likely an ID
        if unique_ratio > 0.9 and len(df) > 10:
            continue
        categorical_cols.append(col)

    # 1. Histograms (Distribution)
    for i, col in enumerate(numeric_cols):
        if i >= 6:
            break
        col_data = df[col].dropna()
        if not col_data.empty:
            charts.append({
                "type": "histogram",
                "title": f"Distribution of {col}",
                "data": [{
                    "x": col_data.tolist(),
                    "type": "histogram",
                    "name": col,
                    "opacity": 0.75,
                }],
                "layout": {
                    "xaxis": {"title": col},
                    "yaxis": {"title": "Frequency"},
                },
                "column": col,
                "category": "numeric",
            })

    # 2. Box Plots (Spread & Outliers)
    for i, col in enumerate(numeric_cols):
        if i >= 6:
            break
        col_data = df[col].dropna()
        if not col_data.empty:
            charts.append({
                "type": "box",
                "title": f"Range Analysis: {col}",
                "data": [{
                    "y": col_data.tolist(),
                    "type": "box",
                    "name": col,
                }],
                "layout": {
                    "yaxis": {"title": col},
                },
                "column": col,
                "category": "numeric",
            })

    # 3. Bar Charts (Categorical Frequencies) - Using Horizontal for better label readability
    for i, col in enumerate(categorical_cols):
        if i >= 6:
            break
        value_counts = df[col].value_counts().head(12)
        if not value_counts.empty:
            is_large = len(value_counts) > 6
            charts.append({
                "type": "bar",
                "title": f"Top Frequencies: {col}",
                "data": [{
                    "y": [str(v) for v in value_counts.index.tolist()],
                    "x": value_counts.values.tolist(),
                    "type": "bar",
                    "orientation": "h",
                    "name": col,
                }],
                "layout": {
                    "xaxis": {"title": "Count"},
                    "yaxis": {"title": col, "automargin": True},
                    "margin": {"l": 150 if is_large else 100},
                },
                "column": col,
                "category": "categorical",
            })

    # 4. Pie Charts (Parts-to-Whole) - Only for low cardinality
    for i, col in enumerate(categorical_cols):
        if i >= 4:
            break
        unique_vals = df[col].nunique()
        # Only use pie charts if there are between 2 and 6 categories for readability
        if 2 <= unique_vals <= 6:
            value_counts = df[col].value_counts()
            charts.append({
                "type": "pie",
                "title": f"Proportion of {col}",
                "data": [{
                    "labels": [str(v) for v in value_counts.index.tolist()],
                    "values": value_counts.values.tolist(),
                    "type": "pie",
                    "hole": 0.4,
                }],
                "layout": {
                    "showlegend": True,
                    "legend": {"orientation": "h", "y": -0.1},
                },
                "column": col,
                "category": "categorical",
            })

    # 5. Correlation Heatmap
    if len(numeric_cols) >= 2:
        corr = df[numeric_cols].corr().round(4)
        z_values = corr.values.tolist()
        z_values = [[0 if (v != v) else v for v in row] for row in z_values]
        
        charts.append({
            "type": "heatmap",
            "title": "Variable Correlation Matrix",
            "data": [{
                "z": z_values,
                "x": numeric_cols,
                "y": numeric_cols,
                "type": "heatmap",
                "zmin": -1,
                "zmax": 1,
                "colorscale": "RdBu",
                "reversescale": True,
            }],
            "layout": {
                "xaxis": {"tickangle": -45},
                "yaxis": {"autorange": "reversed"},
                "margin": {"l": 100, "b": 100},
            },
            "column": "all",
            "category": "correlation",
        })

    return charts
