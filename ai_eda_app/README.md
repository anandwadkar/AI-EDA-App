# 📊 AI EDA App

**AI-Powered Exploratory Data Analysis** — Upload any CSV dataset and get instant analysis, interactive visualizations, and AI-generated insights.

## ✨ Features

- **CSV Upload** — Drag & drop or browse for any CSV file (up to 50 MB)
- **Automatic EDA** — Detects numeric & categorical columns automatically
- **Interactive Charts** — Histograms, box plots, bar charts, pie charts, and correlation heatmaps
- **Dataset Summary** — Shape, data types, memory usage, and sample preview
- **Missing Values** — Visual breakdown with percentage bars
- **Summary Statistics** — Mean, std, min/max, quartiles, skewness, kurtosis
- **Correlation Analysis** — Heatmap and top correlation pairs with strength labels
- **AI Insights** — Google Gemini analyzes your data and explains patterns
- **AI Error Handling** — If something goes wrong, Gemini explains the error in plain English

## 🛠 Tech Stack

| Component  | Technology                  |
|------------|-----------------------------|
| Backend    | FastAPI, Python 3.11+       |
| Analysis   | Pandas, NumPy               |
| Charts     | Plotly.js                   |
| AI         | Google Gemini 1.5 Flash     |
| Frontend   | HTML, Tailwind CSS, JS      |
| Deployment | Render / Uvicorn            |

## 📁 Project Structure

```
ai_eda_app/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI application
│   ├── routes.py             # API endpoints
│   ├── eda_engine.py         # EDA analysis logic
│   └── gemini_analysis.py    # Gemini AI integration
├── templates/
│   └── index.html            # Dashboard UI
├── static/
│   ├── css/style.css         # Custom styles
│   └── js/charts.js          # Frontend logic
├── uploads/                  # Uploaded CSV files
├── requirements.txt
├── render.yaml               # Render deployment config
└── README.md
```

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd ai_eda_app
pip install -r requirements.txt
```

### 2. Set Gemini API Key (optional)

```bash
# Windows PowerShell
$env:GEMINI_API_KEY = "your-api-key-here"

# Linux/Mac
export GEMINI_API_KEY="your-api-key-here"
```

> Without the API key, the app will generate basic fallback insights instead of AI-powered analysis.

### 3. Run the App

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open [http://localhost:8000](http://localhost:8000) in your browser.

## 📡 API Endpoints

| Method | Endpoint               | Description                       |
|--------|------------------------|-----------------------------------|
| GET    | `/`                    | Dashboard UI                      |
| POST   | `/api/upload`          | Upload CSV file                   |
| GET    | `/api/eda/{id}`        | Run EDA analysis                  |
| GET    | `/api/charts/{id}`     | Get Plotly chart data             |
| GET    | `/api/insights/{id}`   | Generate AI insights              |
| GET    | `/api/sample/{id}`     | Get sample rows                   |
| GET    | `/health`              | Health check                      |

## 📊 Supported Chart Types

- **Numeric Columns**: Histogram, Box Plot
- **Categorical Columns**: Bar Chart, Pie Chart (donut)
- **Correlation**: Heatmap with color scale

## 📜 License

MIT License
