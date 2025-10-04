// Initialize AOS animations
AOS.init({
    duration: 800,
    once: true,
    offset: 100
});

// Global state
let modelInfo = {};
let performanceChart = null;
let distributionChart = null;

// Initialize on load
document.addEventListener('DOMContentLoaded', function() {
    loadModelInfo();
    initCharts();
    setupDragAndDrop();
    loadRecentActivity();
    
    // Refresh stats periodically
    setInterval(loadModelInfo, 30000);
    setInterval(loadRecentActivity, 10000);
});

// Load model information
async function loadModelInfo() {
    try {
        const response = await fetch('/api/model-info');
        modelInfo = await response.json();
        
        // Update hero stats with animation
        animateValue('hero-auc', 0, modelInfo.test_auc, 2000, 4);
        animateValue('hero-predictions', 0, modelInfo.total_predictions, 1500);
        animateValue('hero-planets', 0, modelInfo.planets_detected, 1500);
        
        updateCharts();
    } catch (error) {
        console.error('Error loading model info:', error);
    }
}

// Animate number counting
function animateValue(id, start, end, duration, decimals = 0) {
    const element = document.getElementById(id);
    if (!element) return;
    
    const range = end - start;
    const increment = range / (duration / 16);
    let current = start;
    
    const timer = setInterval(() => {
        current += increment;
        if ((increment > 0 && current >= end) || (increment < 0 && current <= end)) {
            current = end;
            clearInterval(timer);
        }
        element.textContent = decimals > 0 ? current.toFixed(decimals) : Math.floor(current);
    }, 16);
}

// Scan planet type
async function scanPlanet(planetType) {
    // Show scanning overlay
    const overlay = document.getElementById('scanning-overlay');
    overlay.style.display = 'flex';
    
    // Hide previous results
    document.getElementById('result-display').style.display = 'none';
    
    // Simulate scanning time
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    try {
        const response = await fetch('/api/predict-simple', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ planet_type: planetType })
        });
        
        const result = await response.json();
        
        // Hide scanning overlay
        overlay.style.display = 'none';
        
        // Display result
        displayResult(result);
        
        // Refresh stats
        loadModelInfo();
        loadRecentActivity();
        
    } catch (error) {
        overlay.style.display = 'none';
        showNotification('Error analyzing candidate', 'danger');
        console.error(error);
    }
}

// Display result with animation
function displayResult(result) {
    const resultDiv = document.getElementById('result-display');
    const predictionEl = document.getElementById('result-prediction');
    const badgeEl = document.getElementById('result-badge');
    const confidenceBar = document.getElementById('confidence-bar');
    const confidenceText = document.getElementById('confidence-text');
    const probabilityBar = document.getElementById('probability-bar');
    const probabilityText = document.getElementById('probability-text');
    const confidenceLevel = document.getElementById('confidence-level');
    const thresholdValue = document.getElementById('threshold-value');
    
    // Set prediction
    predictionEl.textContent = result.prediction;
    badgeEl.className = result.prediction === 'PLANET' ? 'result-badge planet' : 'result-badge non-planet';
    
    // Animate progress bars
    setTimeout(() => {
        const confPercent = (result.confidence_score * 100).toFixed(1);
        confidenceBar.style.width = confPercent + '%';
        confidenceText.textContent = confPercent + '%';
        
        const probPercent = (result.probability * 100).toFixed(1);
        probabilityBar.style.width = probPercent + '%';
        probabilityText.textContent = probPercent + '%';
    }, 100);
    
    // Set details
    confidenceLevel.textContent = result.confidence;
    thresholdValue.textContent = result.threshold_used.toFixed(4);
    
    // Show result
    resultDiv.style.display = 'block';
    resultDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
    
    // Show notification
    const message = result.prediction === 'PLANET' ? 
        '🌍 Planet detected!' : 
        '❌ Not a planet';
    showNotification(message, result.prediction === 'PLANET' ? 'success' : 'info');
}

// Reset scanner
function resetScanner() {
    document.getElementById('result-display').style.display = 'none';
    document.getElementById('scanner').scrollIntoView({ behavior: 'smooth' });
}

// Setup drag and drop
function setupDragAndDrop() {
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });
    
    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }
    
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.classList.add('drag-over');
        }, false);
    });
    
    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.classList.remove('drag-over');
        }, false);
    });
    
    dropZone.addEventListener('drop', handleDrop, false);
    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', handleFileSelect);
}

function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
}

function handleFileSelect(e) {
    const files = e.target.files;
    handleFiles(files);
}

async function handleFiles(files) {
    if (files.length === 0) return;
    
    const file = files[0];
    
    if (!file.name.endsWith('.csv')) {
        showNotification('Please upload a CSV file', 'warning');
        return;
    }
    
    const formData = new FormData();
    formData.append('file', file);
    
    // Show loading
    showNotification('Processing batch...', 'info');
    
    try {
        const response = await fetch('/api/batch-predict', {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        displayBatchResults(result);
        
        loadModelInfo();
        
    } catch (error) {
        showNotification('Error processing file', 'danger');
        console.error(error);
    }
}

// Display batch results
function displayBatchResults(result) {
    document.getElementById('batch-total').textContent = result.total;
    document.getElementById('batch-planets').textContent = result.planets_detected;
    
    const rate = ((result.planets_detected / result.total) * 100).toFixed(1);
    document.getElementById('batch-rate').textContent = rate + '%';
    
    const tbody = document.getElementById('batch-table-body');
    tbody.innerHTML = '';
    
    result.results.forEach(row => {
        const tr = document.createElement('tr');
        const isPlanet = row.prediction === 'PLANET';
        
        tr.innerHTML = `
            <td>${row.index + 1}</td>
            <td>
                <span class="badge ${isPlanet ? 'bg-success' : 'bg-secondary'}">
                    ${row.prediction}
                </span>
            </td>
            <td>
                <div class="progress" style="height: 20px; width: 100px;">
                    <div class="progress-bar ${isPlanet ? 'bg-success' : 'bg-danger'}" 
                         style="width: ${(row.probability * 100).toFixed(0)}%">
                    </div>
                </div>
            </td>
            <td>${(row.probability * 100).toFixed(1)}%</td>
        `;
        tbody.appendChild(tr);
    });
    
    document.getElementById('batch-results-container').style.display = 'block';
    document.getElementById('batch-results-container').scrollIntoView({ behavior: 'smooth' });
    
    showNotification(`Analyzed ${result.total} candidates, found ${result.planets_detected} planets!`, 'success');
}

// Initialize charts
function initCharts() {
    // Performance Chart
    const ctx1 = document.getElementById('performance-chart');
    if (ctx1) {
        performanceChart = new Chart(ctx1, {
            type: 'radar',
            data: {
                labels: ['AUC', 'F1 Score', 'Precision', 'Recall', 'Accuracy'],
                datasets: [{
                    label: 'Model Performance',
                    data: [0, 0, 0, 0, 0],
                    fill: true,
                    backgroundColor: 'rgba(0, 245, 255, 0.2)',
                    borderColor: 'rgb(0, 245, 255)',
                    pointBackgroundColor: 'rgb(0, 245, 255)',
                    pointBorderColor: '#fff',
                    pointHoverBackgroundColor: '#fff',
                    pointHoverBorderColor: 'rgb(0, 245, 255)'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                scales: {
                    r: {
                        angleLines: { color: 'rgba(255, 255, 255, 0.1)' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' },
                        pointLabels: { color: '#fff', font: { size: 12 } },
                        ticks: { 
                            color: '#fff',
                            backdropColor: 'transparent',
                            min: 0,
                            max: 1
                        }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: '#fff', font: { size: 14 } }
                    }
                }
            }
        });
    }
    
    // Distribution Chart
    const ctx2 = document.getElementById('distribution-chart');
    if (ctx2) {
        distributionChart = new Chart(ctx2, {
            type: 'doughnut',
            data: {
                labels: ['Planets Detected', 'Non-Planets'],
                datasets: [{
                    data: [0, 0],
                    backgroundColor: [
                        'rgba(16, 185, 129, 0.8)',
                        'rgba(239, 68, 68, 0.8)'
                    ],
                    borderColor: [
                        'rgb(16, 185, 129)',
                        'rgb(239, 68, 68)'
                    ],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        labels: { color: '#fff', font: { size: 14 } }
                    }
                }
            }
        });
    }
}

// Update charts
function updateCharts() {
    if (performanceChart && modelInfo.test_auc) {
        performanceChart.data.datasets[0].data = [
            modelInfo.test_auc,
            modelInfo.test_f1,
            0.89,  // Approximate precision
            0.90,  // Approximate recall
            0.89   // Approximate accuracy
        ];
        performanceChart.update();
    }
    
    if (distributionChart && modelInfo.total_predictions > 0) {
        distributionChart.data.datasets[0].data = [
            modelInfo.planets_detected,
            modelInfo.total_predictions - modelInfo.planets_detected
        ];
        distributionChart.update();
    }
}

// Load recent activity
async function loadRecentActivity() {
    try {
        const response = await fetch('/api/history?limit=10');
        const data = await response.json();
        
        const feed = document.getElementById('activity-feed');
        
        if (data.predictions.length === 0) {
            feed.innerHTML = `
                <div class="activity-placeholder">
                    <i class="bi bi-inbox"></i>
                    <p>No recent activity</p>
                </div>
            `;
            return;
        }
        
        feed.innerHTML = '';
        
        data.predictions.reverse().forEach(pred => {
            const item = document.createElement('div');
            item.className = 'activity-item';
            
            const time = new Date(pred.timestamp).toLocaleTimeString();
            const isPlanet = pred.prediction === 'PLANET';
            
            item.innerHTML = `
                <div class="d-flex justify-content-between align-items-center">
                    <div>
                        <span class="badge ${isPlanet ? 'bg-success' : 'bg-secondary'}">
                            ${pred.prediction}
                        </span>
                        <span class="ms-2 text-white-50">${time}</span>
                    </div>
                    <div>
                        <strong>${(pred.probability * 100).toFixed(1)}%</strong>
                        <span class="text-white-50 ms-2">${pred.confidence}</span>
                    </div>
                </div>
            `;
            
            feed.appendChild(item);
        });
        
    } catch (error) {
        console.error('Error loading activity:', error);
    }
}

// Download CSV template
function downloadTemplate() {
    const features = [
        'period_log', 'depth_log', 'duration_log', 'prad_log', 'teq_log',
        'koi_steff', 'koi_slogg', 'koi_srad', 'radius_ratio', 'depth_anomaly',
        'stellar_density_proxy', 'temp_ratio', 'duration_period_ratio',
        'koi_impact', 'koi_insol'
    ];
    
    const csv = features.join(',') + '\n' + features.map(() => '0.0').join(',');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exoplanet_template.csv';
    a.click();
}

// Show notification toast
function showNotification(message, type = 'info') {
    const toast = document.getElementById('notification-toast');
    const toastMessage = document.getElementById('toast-message');
    
    toast.className = `toast align-items-center text-bg-${type}`;
    toastMessage.textContent = message;
    
    const bsToast = new bootstrap.Toast(toast);
    bsToast.show();
}

// Add to main.js

let aucChart = null;
let f1Chart = null;
let prChart = null;

// Load model comparison
async function loadModelComparison() {
    try {
        const response = await fetch('/api/compare-models');
        const data = await response.json();
        
        displayLeaderboard(data.comparison);
        updateComparisonCharts(data.comparison);
        
    } catch (error) {
        console.error('Error loading comparison:', error);
    }
}

// Display leaderboard
function displayLeaderboard(comparison) {
    const container = document.getElementById('leaderboard-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    comparison.forEach((model, index) => {
        const item = document.createElement('div');
        item.className = 'leaderboard-item';
        item.style.borderLeftColor = model.color;
        
        const rankClass = index === 0 ? 'first' : index === 1 ? 'second' : index === 2 ? 'third' : '';
        
        item.innerHTML = `
            <div class="leaderboard-rank ${rankClass}">
                ${index + 1}
            </div>
            <div class="leaderboard-content">
                <div class="leaderboard-name" style="color: ${model.color}">
                    ${model.name}
                </div>
                <div class="leaderboard-metrics">
                    <div class="leaderboard-metric">
                        <div class="leaderboard-metric-value">${model.metrics.auc.toFixed(4)}</div>
                        <div class="leaderboard-metric-label">AUC</div>
                    </div>
                    <div class="leaderboard-metric">
                        <div class="leaderboard-metric-value">${model.metrics.f1.toFixed(4)}</div>
                        <div class="leaderboard-metric-label">F1</div>
                    </div>
                    <div class="leaderboard-metric">
                        <div class="leaderboard-metric-value">${model.metrics.precision.toFixed(3)}</div>
                        <div class="leaderboard-metric-label">Precision</div>
                    </div>
                    <div class="leaderboard-metric">
                        <div class="leaderboard-metric-value">${model.metrics.recall.toFixed(3)}</div>
                        <div class="leaderboard-metric-label">Recall</div>
                    </div>
                </div>
            </div>
        `;
        
        container.appendChild(item);
    });
}

// Update comparison charts
function updateComparisonCharts(comparison) {
    const labels = comparison.map(m => m.name);
    const colors = comparison.map(m => m.color);
    
    // AUC Chart
    const aucCtx = document.getElementById('auc-comparison-chart');
    if (aucCtx) {
        if (aucChart) aucChart.destroy();
        
        aucChart = new Chart(aucCtx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'AUC Score',
                    data: comparison.map(m => m.metrics.auc),
                    backgroundColor: colors.map(c => c + '80'),
                    borderColor: colors,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 1,
                        ticks: { color: '#fff' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' }
                    },
                    x: {
                        ticks: { color: '#fff' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: '#fff' }
                    }
                }
            }
        });
    }
    
    // F1 Chart
    const f1Ctx = document.getElementById('f1-comparison-chart');
    if (f1Ctx) {
        if (f1Chart) f1Chart.destroy();
        
        f1Chart = new Chart(f1Ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'F1 Score',
                    data: comparison.map(m => m.metrics.f1),
                    backgroundColor: colors.map(c => c + '80'),
                    borderColor: colors,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 1,
                        ticks: { color: '#fff' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' }
                    },
                    x: {
                        ticks: { color: '#fff' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: '#fff' }
                    }
                }
            }
        });
    }
    
    // Precision-Recall Scatter
    const prCtx = document.getElementById('precision-recall-chart');
    if (prCtx) {
        if (prChart) prChart.destroy();
        
        prChart = new Chart(prCtx, {
            type: 'scatter',
            data: {
                datasets: comparison.map(m => ({
                    label: m.name,
                    data: [{
                        x: m.metrics.recall,
                        y: m.metrics.precision
                    }],
                    backgroundColor: m.color,
                    borderColor: m.color,
                    pointRadius: 10,
                    pointHoverRadius: 15
                }))
            },
            options: {
                responsive: true,
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: 'Recall',
                            color: '#fff'
                        },
                        min: 0.8,
                        max: 1,
                        ticks: { color: '#fff' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' }
                    },
                    y: {
                        title: {
                            display: true,
                            text: 'Precision',
                            color: '#fff'
                        },
                        min: 0.8,
                        max: 1,
                        ticks: { color: '#fff' },
                        grid: { color: 'rgba(255, 255, 255, 0.1)' }
                    }
                },
                plugins: {
                    legend: {
                        labels: { color: '#fff' }
                    }
                }
            }
        });
    }
}

// Modified scanPlanet function to use all models
async function scanPlanet(planetType) {
    const overlay = document.getElementById('scanning-overlay');
    overlay.style.display = 'flex';
    
    document.getElementById('result-display').style.display = 'none';
    document.getElementById('multi-result-display').style.display = 'none';
    
    await new Promise(resolve => setTimeout(resolve, 2500));
    
    try {
        const response = await fetch('/api/predict-all', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ planet_type: planetType })
        });
        
        const data = await response.json();
        
        overlay.style.display = 'none';
        
        displayMultiModelResults(data);
        
        loadModelInfo();
        loadRecentActivity();
        
    } catch (error) {
        overlay.style.display = 'none';
        showNotification('Error analyzing candidate', 'danger');
        console.error(error);
    }
}

// Display multi-model results
function displayMultiModelResults(data) {
    const container = document.getElementById('multi-result-display');
    const grid = document.getElementById('model-results-grid');
    
    grid.innerHTML = '';
    
    // Display each model's result
    Object.entries(data.results).forEach(([name, result]) => {
        if (name === 'Ensemble' || result.error) return;
        
        const card = document.createElement('div');
        card.className = 'col-md-6 col-lg-3';
        
        const isPlanet = result.prediction === 'PLANET';
        const badgeClass = isPlanet ? 'planet' : 'non-planet';
        
        card.innerHTML = `
            <div class="model-result-card" style="border-color: ${result.color}">
                <div class="model-result-header">
                    <div class="model-result-name" style="color: ${result.color}">
                        ${name}
                    </div>
                    <div class="model-result-badge ${badgeClass}">
                        ${result.prediction}
                    </div>
                </div>
                <div class="model-probability">
                    <div class="model-probability-value" style="color: ${result.color}">
                        ${(result.probability * 100).toFixed(1)}%
                    </div>
                    <div class="text-white-50" style="font-size: 0.85rem;">Probability</div>
                </div>
                <div class="model-confidence ${result.confidence.toLowerCase()}">
                    ${result.confidence} CONFIDENCE
                </div>
            </div>
        `;
        
        grid.appendChild(card);
    });
    
    // Display ensemble
    const ensemble = data.ensemble;
    document.getElementById('ensemble-prediction').textContent = ensemble.prediction;
    document.getElementById('ensemble-badge').className = 
        ensemble.prediction === 'PLANET' ? 'result-badge planet' : 'result-badge non-planet';
    
    const ensemblePercent = (ensemble.probability * 100).toFixed(1);
    document.getElementById('ensemble-bar').style.width = ensemblePercent + '%';
    document.getElementById('ensemble-text').textContent = ensemblePercent + '%';
    
    document.getElementById('model-agreement').textContent = 
        data.agreement === 1 ? 'All models agree!' : `${data.agreement} different predictions`;
    
    container.style.display = 'block';
    container.scrollIntoView({ behavior: 'smooth', block: 'center' });
    
    showNotification(`Analyzed with ${Object.keys(data.results).length - 1} models!`, 'success');
}

// Call on page load
document.addEventListener('DOMContentLoaded', function() {
    // ... existing code ...
    loadModelComparison();
});