let statusChartInstance = null;
let trendChartInstance = null;

document.addEventListener('DOMContentLoaded', () => {
  const statusBox = document.getElementById('status');
  const refreshBtn = document.getElementById('refreshBtn');
  const executeBtn = document.getElementById('executeBtn');

  // Helper: Show status messages
  function showStatus(message, type = 'info') {
    statusBox.textContent = message;
    statusBox.className = 'status-box';
    if (type === 'error') {
      statusBox.classList.add('error');
    } else if (type === 'success') {
      statusBox.classList.add('success');
    }
  }

  // Helper: Number Animation
  function animateValue(id, start, end, duration) {
    const obj = document.getElementById(id);
    if (!obj) return;
    const range = end - start;
    let startTime = null;

    function step(timestamp) {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      obj.textContent = Math.floor(progress * range + start);
      if (progress < 1) {
        window.requestAnimationFrame(step);
      } else {
        obj.textContent = end;
      }
    }
    window.requestAnimationFrame(step);
  }

  // 1. Fetch data from backend
  async function fetchData() {
    showStatus('正在從 Google 試算表載入資料...', 'info');
    try {
      const response = await fetch('/api/preview');
      const result = await response.json();

      if (!response.ok || result.error) {
        showStatus(result.error || '載入資料時發生未知錯誤', 'error');
        renderTable([], []);
        updateStats([], []);
        return;
      }

      showStatus('資料同步完成', 'success');
      renderTable(result.headers || [], result.data || []);
      updateStats(result.headers || [], result.data || []);
    } catch (error) {
      console.error('Fetch error:', error);
      showStatus('錯誤: 無法與伺服器建立連線', 'error');
      renderTable([], []);
      updateStats([], []);
    }
  }

  // 2. Render Data Table
  function renderTable(headers, data) {
    const tableHead = document.getElementById('tableHead');
    const tableBody = document.getElementById('tableBody');

    // Reset table contents
    tableHead.innerHTML = '';
    tableBody.innerHTML = '';

    if (!headers || headers.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.setAttribute('colspan', '100');
      td.style.textAlign = 'center';
      td.style.padding = '2rem';
      td.textContent = '未找到資料';
      tr.appendChild(td);
      tableBody.appendChild(tr);
      return;
    }

    // Generate table headers
    headers.forEach(header => {
      const th = document.createElement('th');
      th.textContent = header;
      tableHead.appendChild(th);
    });

    // Generate table body rows
    data.forEach(row => {
      const tr = document.createElement('tr');
      headers.forEach(header => {
        const td = document.createElement('td');
        const value = row[header];

        if (header === '是否自動回覆') {
          const badge = document.createElement('span');
          badge.className = 'table-badge';
          if (value === 'Y') {
            badge.classList.add('table-badge-y');
            badge.textContent = 'Y';
          } else {
            badge.classList.add('table-badge-pending');
            badge.textContent = '待處理';
          }
          td.appendChild(badge);
        } else {
          td.textContent = value !== undefined ? value : '';
        }
        tr.appendChild(td);
      });
      tableBody.appendChild(tr);
    });
  }

  // 3. Update Statistics & Prepare Charts Data
  function updateStats(headers, data) {
    const total = data.length;
    let replied = 0;
    
    data.forEach(row => {
      const val = row['是否自動回覆'];
      if (val && String(val).trim().toUpperCase() === 'Y') {
        replied++;
      }
    });

    const pending = total - replied;

    // Animate stats values
    animateValue('totalUsers', 0, total, 800);
    animateValue('pendingUsers', 0, pending, 800);
    animateValue('repliedUsers', 0, replied, 800);

    // Identify Date Column
    const dateHeader = headers.find(h => {
      const s = String(h).toLowerCase();
      return s.includes('日期') || s.includes('date') || s.includes('time') || s.includes('時間');
    });

    const dateCounts = {};
    if (dateHeader) {
      data.forEach(row => {
        const val = row[dateHeader];
        if (val) {
          const dateStr = String(val).trim();
          let key = '';
          const match = dateStr.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
          if (match) {
            const yyyy = match[1];
            const mm = match[2].padStart(2, '0');
            const dd = match[3].padStart(2, '0');
            key = `${yyyy}-${mm}-${dd}`;
          } else {
            const parsed = new Date(dateStr);
            if (!isNaN(parsed.getTime())) {
              const yyyy = parsed.getFullYear();
              const mm = String(parsed.getMonth() + 1).padStart(2, '0');
              const dd = String(parsed.getDate()).padStart(2, '0');
              key = `${yyyy}-${mm}-${dd}`;
            } else {
              key = dateStr.split(/[ T\s\u2000-\u200F\u202F\u205F]/)[0];
            }
          }
          if (key) {
            dateCounts[key] = (dateCounts[key] || 0) + 1;
          }
        }
      });
    }

    renderCharts(replied, pending, dateCounts);
  }

  // 4. Render ChartJS Objects
  function renderCharts(replied, pending, dateCounts) {
    // Destroy previous chart instances to prevent canvas overlapping
    if (statusChartInstance) {
      statusChartInstance.destroy();
    }
    if (trendChartInstance) {
      trendChartInstance.destroy();
    }

    // Doughnut Chart Setup
    const ctxStatus = document.getElementById('statusChart').getContext('2d');
    statusChartInstance = new Chart(ctxStatus, {
      type: 'doughnut',
      data: {
        labels: ['已回覆', '待處理'],
        datasets: [{
          data: [replied, pending],
          backgroundColor: ['#00ff9d', '#ffb800'],
          borderColor: '#0a0b14',
          borderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#e2e8f0',
              font: {
                family: "'Inter', sans-serif",
                size: 12
              }
            }
          }
        }
      }
    });

    // Bar Chart Setup
    const ctxTrend = document.getElementById('trendChart').getContext('2d');
    const sortedDates = Object.keys(dateCounts).sort();
    
    let chartLabels = sortedDates;
    let chartValues = sortedDates.map(date => dateCounts[date]);

    if (sortedDates.length === 0) {
      chartLabels = ['No Data'];
      chartValues = [0];
    }

    trendChartInstance = new Chart(ctxTrend, {
      type: 'bar',
      data: {
        labels: chartLabels,
        datasets: [{
          label: '註冊人數',
          data: chartValues,
          backgroundColor: '#00f3ff',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false
          }
        },
        scales: {
          x: {
            grid: {
              color: 'rgba(255, 255, 255, 0.05)'
            },
            ticks: {
              color: '#94a3b8',
              font: {
                family: "'Inter', sans-serif"
              }
            }
          },
          y: {
            grid: {
              color: 'rgba(255, 255, 255, 0.05)'
            },
            ticks: {
              color: '#94a3b8',
              font: {
                family: "'Inter', sans-serif"
              },
              stepSize: 1
            }
          }
        }
      }
    });
  }

  // 5. Execute Action Click Handler
  executeBtn.addEventListener('click', async () => {
    const isConfirmed = confirm('您確定要發送 Email 給所有待處理的使用者嗎？');
    if (!isConfirmed) return;

    // UI state updates: Disable actions during backend request
    executeBtn.disabled = true;
    const originalText = executeBtn.textContent;
    executeBtn.textContent = '處理中...';
    showStatus('正在執行自動發信並更新狀態中，請稍候...', 'info');

    try {
      const response = await fetch('/api/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      const result = await response.json();

      if (response.ok) {
        showStatus(`成功: 執行完成。已處理 ${result.processed} 封郵件。`, 'success');
        // Reload data to reflect latest changes in grid & stats
        await fetchData();
      } else {
        showStatus(`錯誤: ${result.error || '執行自動化任務失敗'}`, 'error');
      }
    } catch (error) {
      console.error('Execute error:', error);
      showStatus('錯誤: 無法完成自動發信請求', 'error');
    } finally {
      executeBtn.disabled = false;
      executeBtn.textContent = originalText;
    }
  });

  // 6. Refresh Button Click Handler
  refreshBtn.addEventListener('click', fetchData);

  // Initialize page load
  fetchData();
});
