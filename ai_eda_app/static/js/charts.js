/**
 * AI Data Explorer — Charts & Dashboard Logic
 * Light-mode professional dashboard with sidebar layout.
 */

// ─── State ───
let currentDatasetId = null;
let edaData = null;
let chartsData = null;

// ─── DOM Ready ───
document.addEventListener('DOMContentLoaded', () => {
    initUpload();
});

// ════════════════════════════════════════════
//  UPLOAD HANDLER
// ════════════════════════════════════════════

function initUpload() {
    const zone = document.getElementById('upload-zone');
    const input = document.getElementById('file-input');
    const browseBtn = document.getElementById('upload-btn');

    // Click to upload
    zone.addEventListener('click', (e) => {
        if (e.target === browseBtn || browseBtn.contains(e.target)) return;
        input.click();
    });
    browseBtn.addEventListener('click', (e) => { e.stopPropagation(); input.click(); });

    // File selected
    input.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleUpload(e.target.files[0]);
    });

    // Drag & drop
    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('drag-over');
        if (e.dataTransfer.files.length > 0) handleUpload(e.dataTransfer.files[0]);
    });
}

async function handleUpload(file) {
    if (!file.name.toLowerCase().endsWith('.csv')) {
        showToast('Please upload a CSV file.', 'error');
        return;
    }

    const progress = document.getElementById('progress-container');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');

    progress.classList.add('active');
    progressFill.style.width = '10%';
    progressText.textContent = 'Uploading dataset...';

    const formData = new FormData();
    formData.append('file', file);

    try {
        // Upload
        progressFill.style.width = '30%';
        progressText.textContent = 'Uploading...';
        const uploadRes = await fetch('/api/upload', { method: 'POST', body: formData });
        const uploadData = await uploadRes.json();

        if (!uploadRes.ok || uploadData.error) {
            showToast(uploadData.error || 'Upload failed', 'error');
            if (uploadData.ai_explanation) showErrorPanel(uploadData.ai_explanation);
            progress.classList.remove('active');
            return;
        }

        currentDatasetId = uploadData.dataset_id;
        showToast(`Dataset "${uploadData.filename}" uploaded successfully!`, 'success');
        showFileInfo(uploadData);

        // Run EDA
        progressFill.style.width = '50%';
        progressText.textContent = 'Running analysis...';
        const edaRes = await fetch(`/api/eda/${currentDatasetId}`);
        edaData = await edaRes.json();

        // Load charts
        progressFill.style.width = '75%';
        progressText.textContent = 'Generating visualizations...';
        const chartsRes = await fetch(`/api/charts/${currentDatasetId}`);
        const chartsJson = await chartsRes.json();
        chartsData = chartsJson.charts || [];

        // Load sample
        const sampleRes = await fetch(`/api/sample/${currentDatasetId}?rows=5`);
        const sampleData = await sampleRes.json();

        // Render everything
        progressFill.style.width = '90%';
        progressText.textContent = 'Rendering dashboard...';

        renderStats(edaData);
        renderSampleTable(sampleData);
        renderDataQuality(edaData);
        renderMissingValues(edaData);
        renderSummaryStatistics(edaData);
        renderCorrelations(edaData);
        renderCharts(chartsData);

        // Show all hidden sections
        document.querySelectorAll('.hidden-section').forEach(s => s.classList.add('visible'));

        progressFill.style.width = '100%';
        progressText.textContent = 'Analysis complete!';
        setTimeout(() => progress.classList.remove('active'), 1200);

    } catch (err) {
        showToast('An error occurred: ' + err.message, 'error');
        progress.classList.remove('active');
    }
}

// ════════════════════════════════════════════
//  RENDER FUNCTIONS
// ════════════════════════════════════════════

function showFileInfo(data) {
    const container = document.getElementById('file-info');
    container.innerHTML = `
        <span class="file-info-icon">📄</span>
        <span class="file-info-name">${escapeHtml(data.filename)}</span>
        <span class="file-info-detail">${data.info.rows.toLocaleString()} rows × ${data.info.columns} columns • ${data.info.memory_mb} MB</span>
    `;
    container.classList.add('visible');
}

function renderStats(data) {
    const grid = document.getElementById('stats-grid');
    const numericCount = data.column_types.numeric.length;
    const catCount = data.column_types.categorical.length;

    grid.innerHTML = `
        <div class="stat-card">
            <p class="stat-label">Total Rows</p>
            <p class="stat-value">${data.shape.rows.toLocaleString()}</p>
            <div class="stat-sub green">+100% since upload</div>
        </div>
        <div class="stat-card">
            <p class="stat-label">Columns</p>
            <p class="stat-value">${data.shape.columns}</p>
            <div class="stat-sub slate">${numericCount} Numerical, ${catCount} Categorical</div>
        </div>
        <div class="stat-card">
            <p class="stat-label">Memory Usage</p>
            <p class="stat-value">${data.memory_usage.total_mb} MB</p>
            <div class="stat-sub indigo">Optimized for EDA</div>
        </div>
        <div class="stat-card">
            <p class="stat-label">Data Types</p>
            <p class="stat-value">Mixed</p>
            <div class="stat-sub slate"><span class="stat-sub-dot teal"></span>Int/Float, Object, Date</div>
        </div>
    `;
}

function renderDataQuality(data) {
    const cleanPct = (100 - data.total_missing_pct).toFixed(1);
    const totalPoints = data.shape.rows * data.shape.columns;

    document.getElementById('quality-pct').textContent = `${cleanPct}% Clean`;
    document.getElementById('quality-bar').style.width = `${cleanPct}%`;
    document.getElementById('quality-note').textContent = `Calculated across ${totalPoints.toLocaleString()} data points.`;
}

function renderSampleTable(data) {
    const container = document.getElementById('sample-table');
    if (!data || !data.columns) return;

    const titleEl = document.getElementById('preview-title');
    titleEl.textContent = `Dataset Preview (First ${data.data.length} rows)`;

    let html = '<table class="preview-table"><thead><tr>';
    data.columns.forEach(col => { html += `<th>${escapeHtml(col)}</th>`; });
    html += '</tr></thead><tbody>';

    data.data.forEach((row) => {
        html += '<tr>';
        row.forEach((val, i) => {
            const isFirst = i === 0;
            html += `<td${isFirst ? ' class="font-mono"' : ''}>${escapeHtml(String(val))}</td>`;
        });
        html += '</tr>';
    });

    html += '</tbody></table>';
    html += `<div class="preview-footer">Showing first ${data.data.length} of ${data.total_rows.toLocaleString()} rows</div>`;
    container.innerHTML = html;
}

function renderMissingValues(data) {
    const container = document.getElementById('missing-grid');
    const missing = data.missing_values;
    const entries = Object.entries(missing).sort((a, b) => b[1].percentage - a[1].percentage);

    if (data.total_missing === 0) {
        container.innerHTML = `
            <div style="text-align:center;padding:30px;color:#16a34a;grid-column:1/-1;">
                <div style="font-size:2rem;margin-bottom:8px;">✅</div>
                <strong>No missing values found!</strong>
                <p style="color:#94a3b8;margin-top:4px;">Your dataset is complete.</p>
            </div>`;
        return;
    }

    const itemsWithMissing = entries.filter(([, v]) => v.count > 0);

    if (itemsWithMissing.length === 0) {
        container.innerHTML = `
            <div style="text-align:center;padding:30px;color:#16a34a;grid-column:1/-1;">
                <div style="font-size:2rem;margin-bottom:8px;">✅</div>
                <strong>No missing values!</strong>
            </div>`;
        return;
    }

    container.innerHTML = itemsWithMissing.map(([col, info]) => {
        const level = info.percentage > 30 ? 'high' : info.percentage > 10 ? 'medium' : 'low';
        return `
            <div class="missing-item">
                <span class="missing-col-name">${escapeHtml(col)}</span>
                <div class="missing-bar-track">
                    <div class="missing-bar-fill ${level}" style="width:${Math.max(info.percentage, 2)}%"></div>
                </div>
                <span class="missing-pct">${info.percentage}%</span>
            </div>`;
    }).join('');
}

function renderSummaryStatistics(data) {
    const container = document.getElementById('summary-stats');
    const stats = data.summary_statistics;
    const cols = Object.keys(stats);

    if (cols.length === 0) {
        container.innerHTML = '<p style="color:#94a3b8;">No numeric columns found for summary statistics.</p>';
        return;
    }

    const metrics = ['count', 'mean', 'std', 'min', '25%', '50%', '75%', 'max', 'skewness', 'kurtosis'];

    let html = '<div class="stats-table-wrap"><table class="stats-table"><thead><tr><th>Metric</th>';
    cols.forEach(col => { html += `<th>${escapeHtml(col)}</th>`; });
    html += '</tr></thead><tbody>';

    metrics.forEach(metric => {
        html += `<tr><td>${metric}</td>`;
        cols.forEach(col => {
            const val = stats[col][metric];
            html += `<td>${val !== null && val !== undefined ? formatNumber(val) : '—'}</td>`;
        });
        html += '</tr>';
    });

    html += '</tbody></table></div>';
    container.innerHTML = html;
}

function renderCorrelations(data) {
    const container = document.getElementById('correlations');
    const topCorr = data.top_correlations;

    if (!topCorr || topCorr.length === 0) {
        container.innerHTML = '<p style="color:#94a3b8;">Not enough numeric columns for correlation analysis.</p>';
        return;
    }

    let html = '<div class="corr-table-wrap"><table class="corr-table"><thead><tr>';
    html += '<th>Column 1</th><th>Column 2</th><th>Correlation</th><th>Strength</th>';
    html += '</tr></thead><tbody>';

    topCorr.forEach(c => {
        const cls = c.correlation > 0 ? 'positive' : c.correlation < 0 ? 'negative' : 'neutral';
        html += `<tr>
            <td style="font-weight:600;color:#0f172a">${escapeHtml(c.col1)}</td>
            <td style="font-weight:600;color:#0f172a">${escapeHtml(c.col2)}</td>
            <td><span class="corr-badge ${cls}">${c.correlation.toFixed(4)}</span></td>
            <td>${c.strength}</td>
        </tr>`;
    });

    html += '</tbody></table></div>';
    container.innerHTML = html;
}

// ════════════════════════════════════════════
//  CHARTS — Light mode colors
// ════════════════════════════════════════════

function renderCharts(charts) {
    const container = document.getElementById('charts-container');
    const filtersContainer = document.getElementById('chart-filters');

    if (!charts || charts.length === 0) {
        container.innerHTML = '<p style="color:#94a3b8;text-align:center;padding:30px;">No charts to display.</p>';
        return;
    }

    // Build filter buttons
    const categories = [...new Set(charts.map(c => c.category))];
    let filterHtml = '<button class="chart-filter-btn active" data-filter="all">All</button>';
    const categoryLabels = { numeric: 'Numeric', categorical: 'Categorical', correlation: 'Correlation' };
    categories.forEach(cat => {
        filterHtml += `<button class="chart-filter-btn" data-filter="${cat}">${categoryLabels[cat] || cat}</button>`;
    });
    filtersContainer.innerHTML = filterHtml;

    // Filter click handler
    filtersContainer.querySelectorAll('.chart-filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            filtersContainer.querySelectorAll('.chart-filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filterCharts(btn.dataset.filter);
        });
    });

    // Render charts
    container.innerHTML = '';
    
    // Premium Color Palettes
    const palettes = {
        primary: ['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff'],
        diverging: ['#4f46e5', '#818cf8', '#f8fafc', '#f9a8d4', '#ef4444'],
        sequential: ['#eef2ff', '#e0e7ff', '#c7d2fe', '#a5b4fc', '#818cf8', '#6366f1', '#4f46e5', '#4338ca', '#3730a3'],
        categorical: ['#6366f1', '#8b5cf6', '#ec4899', '#14b8a6', '#f59e0b', '#ef4444', '#06b6d4', '#84cc16', '#f97316', '#64748b']
    };

    charts.forEach((chart, idx) => {
        const div = document.createElement('div');
        div.className = `chart-card ${chart.type === 'heatmap' ? 'full-width' : ''}`;
        div.dataset.category = chart.category;
        div.id = `chart-${idx}`;
        div.style.opacity = '0';
        div.style.transform = 'translateY(20px)';
        div.style.transition = `all 0.5s ease out ${idx * 0.1}s`;

        // Card header
        const header = document.createElement('div');
        header.className = 'chart-card-header';
        header.innerHTML = `
            <div class="chart-title-group">
                <h4 class="chart-card-title">${escapeHtml(chart.title)}</h4>
                <p class="chart-card-sub">${chart.type === 'heatmap' ? 'Pearson Correlation Matrix' : chart.category + ' analysis'}</p>
            </div>
            <div class="chart-actions">
                <span class="chart-badge">${chart.type}</span>
            </div>
        `;
        div.appendChild(header);

        // Plot container
        const plotDiv = document.createElement('div');
        plotDiv.className = 'chart-container';
        plotDiv.id = `plot-${idx}`;
        div.appendChild(plotDiv);
        container.appendChild(div);

        // Animation for card appearance
        setTimeout(() => {
            div.style.opacity = '1';
            div.style.transform = 'translateY(0)';
        }, 100);

        // Override chart layout for premium light mode
        const lightLayout = {
            ...chart.layout,
            autosize: true,
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            font: { color: '#475569', family: 'Inter, sans-serif', size: 11 },
            title: undefined, 
            showlegend: chart.type === 'pie' || chart.type === 'box',
            legend: {
                orientation: 'h',
                y: -0.2,
                x: 0.5,
                xanchor: 'center',
                font: { size: 10 }
            },
            margin: { l: 50, r: 20, t: 20, b: 60 },
            hovermode: 'closest',
            clickmode: 'event+select',
            transition: {
                duration: 800,
                easing: 'cubic-in-out'
            },
            frame: { duration: 800 }
        };

        // Modern Axis Styling
        const axisStyle = {
            color: '#94a3b8',
            gridcolor: '#f1f5f9',
            zerolinecolor: '#e2e8f0',
            tickfont: { size: 10, color: '#64748b' },
            title: { font: { size: 12, color: '#475569', weight: 600 } },
            fixedrange: true
        };

        if (lightLayout.xaxis) lightLayout.xaxis = { ...lightLayout.xaxis, ...axisStyle };
        if (lightLayout.yaxis) lightLayout.yaxis = { ...lightLayout.yaxis, ...axisStyle };

        // Premium Data Styling & Colours based on data
        const lightData = chart.data.map(trace => {
            const updated = { ...trace };
            
            if (trace.type === 'histogram') {
                updated.marker = {
                    color: '#6366f1',
                    line: { color: '#ffffff', width: 1 },
                    opacity: 0.8
                };
            } else if (trace.type === 'box') {
                updated.marker = { color: '#8b5cf6', size: 4 };
                updated.line = { width: 1.5 };
                updated.fillcolor = 'rgba(139, 92, 246, 0.1)';
                updated.boxpoints = 'outliers';
            } else if (trace.type === 'bar') {
                // DATA-DRIVEN COLOURS: Gradient based on value
                // If orientation is horizontal ('h'), values are in 'x', otherwise 'y'
                const vals = trace.orientation === 'h' ? trace.x : trace.y;
                const maxVal = Math.max(...vals);
                const minVal = Math.min(...vals);
                
                updated.marker = {
                    color: vals.map(v => {
                        const ratio = maxVal === minVal ? 0.5 : (v - minVal) / (maxVal - minVal);
                        return `rgba(99, 102, 241, ${0.4 + ratio * 0.6})`;
                    }),
                    line: { color: '#ffffff', width: 1.5 },
                    opacity: 0.9
                };
                updated.hoverinfo = 'x+y';
                updated.textposition = 'auto';
            } else if (trace.type === 'pie') {
                updated.marker = {
                    colors: palettes.categorical,
                    line: { color: '#ffffff', width: 2 }
                };
                updated.hole = 0.5; // Donut style is more modern
                updated.textinfo = 'percent';
                updated.insidetextorientation = 'radial';
            } else if (trace.type === 'heatmap') {
                updated.colorscale = [
                    [0, '#4f46e5'],
                    [0.3, '#818cf8'],
                    [0.5, '#ffffff'],
                    [0.7, '#f9a8d4'],
                    [1, '#ef4444']
                ];
                updated.showscale = true;
                updated.colorbar = {
                    thickness: 15,
                    len: 0.8,
                    tickfont: { size: 10 }
                };
            }
            return updated;
        });

        const config = {
            responsive: true,
            displayModeBar: false, // Cleaner look
            scrollZoom: false,
        };

        Plotly.newPlot(plotDiv, lightData, lightLayout, config);
    });
}

function filterCharts(category) {
    document.querySelectorAll('.chart-card').forEach(card => {
        card.style.display = (category === 'all' || card.dataset.category === category) ? '' : 'none';
    });
    setTimeout(() => {
        document.querySelectorAll('.chart-card').forEach(card => {
            if (card.style.display !== 'none') {
                const plotDiv = card.querySelector('.chart-container');
                if (plotDiv) Plotly.Plots.resize(plotDiv);
            }
        });
    }, 50);
}

// ════════════════════════════════════════════
//  AI INSIGHTS
// ════════════════════════════════════════════

async function loadInsights() {
    if (!currentDatasetId) {
        showToast('Please upload a dataset first.', 'info');
        return;
    }

    const panelBody = document.getElementById('ai-panel-body');
    const fullContent = document.getElementById('insights-content');
    const btn = document.getElementById('insights-btn');

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Generating...';

    panelBody.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px;color:#94a3b8;">
            <div class="spinner"></div>
            <p style="font-size:0.8rem;">AI is analyzing your dataset...</p>
        </div>`;

    try {
        const res = await fetch(`/api/insights/${currentDatasetId}`);
        const data = await res.json();

        const rawInsights = data.insights || data.message || 'No insights generated.';

        // Render compact insights in the dark panel
        renderQuickInsights(rawInsights);

        // Render full insights in the expanded section
        fullContent.innerHTML = `<div class="insights-content">${markdownToHtml(rawInsights)}</div>`;

        if (data.status === 'error' && data.message) {
            showToast(data.message, 'info');
        }

    } catch (err) {
        panelBody.innerHTML = `
            <div style="padding:16px;text-align:center;">
                <p style="color:#ef4444;font-size:0.85rem;">⚠️ Failed to generate insights</p>
                <p style="color:#94a3b8;font-size:0.78rem;margin-top:6px;">${escapeHtml(err.message)}</p>
            </div>`;
    }

    btn.disabled = false;
    btn.innerHTML = '✨ Generate Insights';
}

function renderQuickInsights(insightsText) {
    const panelBody = document.getElementById('ai-panel-body');

    // Extract key sections from the insights
    const sections = [];

    // Try to extract patterns
    const patternsMatch = insightsText.match(/(?:patterns|trends|observations)([\s\S]*?)(?=##|$)/i);
    if (patternsMatch) {
        const text = patternsMatch[1].replace(/[*#\-]/g, '').trim().substring(0, 200);
        sections.push({ label: 'Key Patterns', color: 'teal', icon: 'bulb', text });
    }

    // Try to extract quality issues
    const qualityMatch = insightsText.match(/(?:quality|issues|missing|clean)([\s\S]*?)(?=##|$)/i);
    if (qualityMatch) {
        const text = qualityMatch[1].replace(/[*#\-]/g, '').trim().substring(0, 200);
        sections.push({ label: 'Quality Alerts', color: 'amber', icon: 'warning', text });
    }

    // Default if no sections found
    if (sections.length === 0) {
        const shortText = insightsText.replace(/[*#]/g, '').trim().substring(0, 300);
        sections.push({ label: 'Key Patterns', color: 'teal', icon: 'bulb', text: shortText });
    }

    const svgIcons = {
        bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>',
        warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>',
    };

    let html = '';
    sections.forEach(s => {
        html += `
            <div>
                <h4 class="ai-section-label ${s.color}">
                    ${svgIcons[s.icon] || ''}
                    ${s.label}
                </h4>
                <p class="ai-text">${escapeHtml(s.text)}</p>
            </div>`;
    });

    html += `
        <hr class="ai-divider">
        <div>
            <h4 class="ai-section-label indigo">Recommended Actions</h4>
            <div style="display:flex;flex-direction:column;gap:6px;">
                <button class="ai-action-btn" onclick="switchTab('missing')">Review missing values</button>
                <button class="ai-action-btn" onclick="switchTab('statistics')">View summary statistics</button>
            </div>
        </div>`;

    panelBody.innerHTML = html;
}

// ════════════════════════════════════════════
//  UTILITIES
// ════════════════════════════════════════════

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatNumber(val) {
    if (typeof val !== 'number') return val;
    if (Number.isInteger(val)) return val.toLocaleString();
    if (Math.abs(val) >= 1000) return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
    if (Math.abs(val) < 0.01 && val !== 0) return val.toExponential(2);
    return val.toFixed(4);
}

function markdownToHtml(md) {
    if (!md) return '';
    let html = md
        .replace(/^### (.+)$/gm, '<h3>$1</h3>')
        .replace(/^## (.+)$/gm, '<h2>$1</h2>')
        .replace(/^# (.+)$/gm, '<h1>$1</h1>')
        .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/^[-*] (.+)$/gm, '<li>$1</li>')
        .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
        .replace(/\n\n/g, '</p><p>')
        .replace(/\n/g, '<br>');

    html = html.replace(/(<li>.*?<\/li>(?:<br>)?)+/gs, (match) => {
        return '<ul>' + match.replace(/<br>/g, '') + '</ul>';
    });

    return `<p>${html}</p>`;
}

// ─── Toast Notifications ───

function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-message">${escapeHtml(message)}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;

    container.appendChild(toast);
    setTimeout(() => toast.remove(), 5000);
}

function showErrorPanel(explanation) {
    const container = document.getElementById('error-container');
    if (!container) return;
    container.innerHTML = `
        <div class="error-panel">
            <h4>🤖 AI Error Explanation</h4>
            <div class="insights-content">${markdownToHtml(explanation)}</div>
        </div>`;
    container.style.display = 'block';
}

// ─── Tab Navigation ───

function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.style.display = panel.dataset.tab === tabName ? 'block' : 'none';
    });

    // Scroll to details section
    const detailsSection = document.getElementById('details-section');
    if (detailsSection) {
        detailsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
