"""
Gemini Analysis Module
Uses Google Gemini API to generate AI-powered dataset insights and error explanations.
"""

import os
import json
import google.generativeai as genai  # type: ignore


# Configure Gemini
_api_key = os.getenv("GEMINI_API_KEY", "")
if _api_key:
    genai.configure(api_key=_api_key)


def _get_model():
    """Get the Gemini model instance."""
    return genai.GenerativeModel("gemini-2.5-flash")


def generate_dataset_insights(summary: dict) -> dict:
    """
    Send dataset summary to Gemini and ask it to generate insights.
    
    Returns structured insights including:
    - Important patterns
    - Data quality issues
    - Interesting correlations
    - Column insights
    - Overall dataset summary
    """
    if not _api_key:
        return {
            "status": "error",
            "message": "Gemini API key not configured. Set the GEMINI_API_KEY environment variable.",
            "insights": _generate_fallback_insights(summary),
        }

    prompt = _build_insights_prompt(summary)

    try:
        model = _get_model()
        response = model.generate_content(prompt)
        text = response.text

        return {
            "status": "success",
            "insights": text,
        }
    except Exception as e:
        return {
            "status": "error",
            "message": f"Gemini API error: {str(e)}",
            "insights": _generate_fallback_insights(summary),
        }


def explain_error(error_message: str, context: str = "") -> dict:
    """
    Send an error message to Gemini for a clear, user-friendly explanation.
    """
    if not _api_key:
        return {
            "status": "error",
            "explanation": f"Error occurred: {error_message}. Please check your dataset format and try again.",
        }

    prompt = f"""You are a helpful data analysis assistant. A user encountered this error while uploading/analyzing a CSV dataset:

Error: {error_message}

{f'Context: {context}' if context else ''}

Please provide:
1. **What happened**: A simple explanation of the error
2. **Why it happened**: Common causes for this error
3. **How to fix it**: Step-by-step instructions to resolve the issue

Keep your response clear, concise, and friendly. Use markdown formatting.
"""

    try:
        model = _get_model()
        response = model.generate_content(prompt)
        return {
            "status": "success",
            "explanation": response.text,
        }
    except Exception as e:
        return {
            "status": "error",
            "explanation": f"Error occurred: {error_message}. Unable to get AI explanation. Please check your dataset format and try again.",
        }


def _build_insights_prompt(summary: dict) -> str:
    """Build a detailed prompt for Gemini based on the EDA summary."""
    
    shape = summary.get("shape", {})
    dtypes = summary.get("dtypes", {})
    missing = summary.get("missing_values", {})
    total_missing_pct = summary.get("total_missing_pct", 0)
    duplicates = summary.get("duplicates", {})
    stats = summary.get("summary_statistics", {})
    top_corr = summary.get("top_correlations", [])
    cat_info = summary.get("categorical_info", {})
    col_types = summary.get("column_types", {})

    # Build a readable summary string
    summary_text = f"""
Dataset Overview:
- Rows: {shape.get('rows', 'N/A')}
- Columns: {shape.get('columns', 'N/A')}
- Numeric columns: {', '.join(col_types.get('numeric', []))}
- Categorical columns: {', '.join(col_types.get('categorical', []))}
- Total missing values: {total_missing_pct}%
- Duplicate rows: {duplicates.get('count', 0)} ({duplicates.get('percentage', 0)}%)

Column Data Types:
{json.dumps(dtypes, indent=2)}

Missing Values:
{json.dumps({k: v for k, v in missing.items() if v.get('count', 0) > 0}, indent=2)}

Summary Statistics (numeric columns):
{json.dumps(stats, indent=2)}

Top Correlations:
{json.dumps(top_corr, indent=2)}

Categorical Column Info:
{json.dumps(cat_info, indent=2)}
"""

    prompt = f"""You are an expert data analyst. Analyze this dataset summary and provide professional insights.

{summary_text}

Please provide your analysis in the following structured format using markdown:

## 📊 Overall Dataset Summary
Provide a brief overview of the dataset characteristics.

## 🔍 Important Patterns
Identify key patterns, trends, and notable observations in the data.

## ⚠️ Data Quality Issues
Highlight any data quality concerns (missing values, duplicates, outliers, etc.) and suggest fixes.

## 📈 Interesting Correlations
Discuss the most interesting correlations found and what they might mean.

## 📋 Column Insights
Provide specific insights for the most interesting columns.

## 💡 Recommendations
Suggest next steps for further analysis or data cleaning.

Keep the analysis professional, insightful, and actionable. Use bullet points for readability.
"""
    return prompt


def _generate_fallback_insights(summary: dict) -> str:
    """Generate basic insights without AI when Gemini API is unavailable."""
    shape = summary.get("shape", {})
    missing = summary.get("missing_values", {})
    duplicates = summary.get("duplicates", {})
    top_corr = summary.get("top_correlations", [])
    col_types = summary.get("column_types", {})
    total_missing_pct = summary.get("total_missing_pct", 0)

    lines = []
    lines.append("## 📊 Dataset Overview")
    lines.append(f"- The dataset contains **{shape.get('rows', 'N/A')}** rows and **{shape.get('columns', 'N/A')}** columns.")
    lines.append(f"- **{len(col_types.get('numeric', []))}** numeric columns and **{len(col_types.get('categorical', []))}** categorical columns detected.")
    lines.append("")

    # Missing values
    cols_with_missing = {k: v for k, v in missing.items() if v.get("count", 0) > 0}
    if cols_with_missing:
        lines.append("## ⚠️ Data Quality")
        lines.append(f"- **{total_missing_pct}%** of values are missing overall.")
        # Show top 5 missing
        for i, (col, info) in enumerate(cols_with_missing.items()):
            if i >= 5:
                break
            lines.append(f"  - `{col}`: {info['count']} missing ({info['percentage']}%)")
        lines.append("")

    if duplicates.get("count", 0) > 0:
        lines.append(f"- **{duplicates['count']}** duplicate rows found ({duplicates['percentage']}%).")
        lines.append("")

    # Correlations
    if top_corr:
        lines.append("## 📈 Top Correlations")
        for corr in top_corr[:5]:
            emoji = "🟢" if corr["correlation"] > 0 else "🔴"
            lines.append(f"- {emoji} `{corr['col1']}` ↔ `{corr['col2']}`: **{corr['correlation']}** ({corr['strength']})")
        lines.append("")

    lines.append("## 💡 Note")
    lines.append("*Configure your `GEMINI_API_KEY` environment variable for detailed AI-powered insights.*")

    return "\n".join(lines)
