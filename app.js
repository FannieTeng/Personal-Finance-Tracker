// --- 設定區域 ---
const CLIENT_ID = '229355750293-mmhjq7detpun6f9rb9fo9bigtn54b526.apps.googleusercontent.com';
const SPREADSHEET_ID = '1CyLXGtfufpZVyEfEhdeTPBaxy101IwxqMvArma4iLyo';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';

let tokenClient, gapiInited = false, gisInited = false;
let configData = {}, allRecords = [], currentChartMode = '支出';
let myChart = null;

// 1. 初始化
function gapiLoaded() { gapi.load('client', async () => { await gapi.client.init({ discoveryDocs: ['https://sheets.googleapis.com/$discovery/rest?version=v4'] }); gapiInited = true; checkAuth(); }); }
function gisLoaded() { tokenClient = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPES, callback: '' }); gisInited = true; checkAuth(); }
function checkAuth() { if (gapiInited && gisInited) document.getElementById('auth-btn').onclick = handleAuth; }

// 處理登入與畫面切換
async function handleAuth() {
    tokenClient.callback = async (resp) => {
        if(resp.error !== undefined) throw(resp);
        // 微互動：淡出登入卡片，顯示主系統
        document.getElementById('login-screen').classList.add('hidden');
        document.getElementById('app-container').classList.remove('hidden');
        await initializeApp();
    };
    tokenClient.requestAccessToken({prompt: 'consent'});
}

// 2. 初始化 App
async function initializeApp() {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('date').value = today;
    document.getElementById('month-filter').value = today.substring(0, 7);
    
    document.getElementById('month-filter').onchange = fetchRecords;
    document.getElementById('day-filter').onchange = renderTable;

    const response = await gapi.client.sheets.spreadsheets.values.get({ spreadsheetId: SPREADSHEET_ID, range: '欄位表!A2:D' });
    const rows = response.result.values || [];
    configData = {
        catEx: rows.map(r => r[1]).filter(Boolean),
        catIn: rows.map(r => r[2]).filter(Boolean),
        pay: rows.map(r => r[3]).filter(Boolean)
    };
    
    updateFormOptions();
    fetchRecords();
}

function updateFormOptions() {
    const type = document.getElementById('type').value;
    const cats = type === '支出' ? configData.catEx : configData.catIn;
    document.getElementById('category').innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');
    document.getElementById('payment').innerHTML = configData.pay.map(p => `<option value="${p}">${p}</option>`).join('');
}
document.getElementById('type').onchange = updateFormOptions;

// 3. 資料獲取與統計
async function fetchRecords() {
    const response = await gapi.client.sheets.spreadsheets.values.get({ spreadsheetId: SPREADSHEET_ID, range: '記帳紀錄!A2:H' });
    allRecords = response.result.values || [];
    processAndRender();
}

function processAndRender() {
    const targetMonth = document.getElementById('month-filter').value;
    let tIn = 0, tEx = 0, chartMap = {};

    const monthData = allRecords.filter(r => r[1] && r[1].startsWith(targetMonth));
    
    monthData.forEach(r => {
        const val = parseFloat(r[5]) || 0;
        if (r[2] === '收入') tIn += val; else tEx += val;
        
        if (r[2] === currentChartMode) {
            const cat = currentChartMode === '支出' ? r[4] : r[3];
            chartMap[cat] = (chartMap[cat] || 0) + val;
        }
    });

    document.getElementById('total-in').innerText = `$${tIn.toLocaleString()}`;
    document.getElementById('total-ex').innerText = `$${tEx.toLocaleString()}`;
    
    drawChart(chartMap);
    renderTable();
}

function toggleChart(mode) {
    currentChartMode = mode;
    document.getElementById('btn-ex').classList.toggle('active', mode === '支出');
    document.getElementById('btn-in').classList.toggle('active', mode === '收入');
    processAndRender();
}

// 4. 圖表渲染
function drawChart(dataMap) {
    const ctx = document.getElementById('mainChart').getContext('2d');
    if (myChart) myChart.destroy();

    const labels = Object.keys(dataMap);
    const values = Object.values(dataMap);
    const legendLabels = labels.map((k, i) => `${k}: $${values[i].toLocaleString()}`);

    const chartColors = currentChartMode === '支出' 
        ? ['#f5a6a1', '#f7b7b3', '#f9c8c5', '#fbd9d7', '#e3948f', '#d1827d'] 
        : ['#8ba665', '#9cb876', '#adc987', '#bedb98', '#7a9454', '#688243']; 

    myChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: legendLabels,
            datasets: [{
                data: values,
                backgroundColor: chartColors,
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 4 // 微互動：圖表區塊懸浮放大
            }]
        },
        options: {
            maintainAspectRatio: false,
            animation: {
                animateScale: true,
                animateRotate: true // 微互動：載入時的旋轉展開動畫
            },
            plugins: {
                legend: { position: 'right', labels: { boxWidth: 12, padding: 15, font: {family: "'PingFang TC', sans-serif"} } }
            }
        }
    });
}

// 5. 表格渲染
function renderTable() {
    const targetMonth = document.getElementById('month-filter').value;
    const targetDay = document.getElementById('day-filter').value;
    const tbody = document.getElementById('table-body');
    
    const filtered = allRecords.filter(r => {
        const isMonth = r[1] && r[1].startsWith(targetMonth);
        const isDay = targetDay ? r[1] === targetDay : true;
        return isMonth && isDay;
    });

    tbody.innerHTML = filtered.slice().reverse().map(r => `
        <tr>
            <td>${r[1]}</td>
            <td style="color:${r[2]==='支出'?'var(--pink-dark)':'var(--primary)'}; font-weight:bold">${r[2]}</td>
            <td>${r[2]==='支出' ? r[4] : r[3]}</td>
            <td style="color:var(--text-muted)">${r[6] || '-'}</td>
            <td>${r[7]}</td>
            <td class="text-right"><strong>$${parseFloat(r[5]).toLocaleString()}</strong></td>
        </tr>
    `).join('');
}

function clearDayFilter() {
    document.getElementById('day-filter').value = '';
    renderTable();
}

// 儲存表單
document.getElementById('record-form').onsubmit = async (e) => {
    e.preventDefault();
    const type = document.getElementById('type').value;
    const cat = document.getElementById('category').value;
    const btn = document.querySelector('.btn-submit');
    const originalText = btn.innerText;
    
    // 微互動：按下按鈕時的載入狀態
    btn.innerText = '儲存中...';
    btn.style.opacity = '0.8';

    const values = [[
        Date.now(), document.getElementById('date').value, type,
        (type==='收入' ? cat : ''), (type==='支出' ? cat : ''),
        document.getElementById('amount').value, document.getElementById('description').value,
        document.getElementById('payment').value
    ]];
    
    try {
        await gapi.client.sheets.spreadsheets.values.append({ spreadsheetId: SPREADSHEET_ID, range: '記帳紀錄!A:H', valueInputOption: 'USER_ENTERED', resource: { values } });
        
        // 成功後恢復狀態並重整
        btn.innerText = '儲存成功 ✓';
        btn.style.backgroundColor = 'var(--primary-hover)';
        
        setTimeout(() => {
            btn.innerText = originalText;
            btn.style.backgroundColor = '';
            btn.style.opacity = '1';
        }, 1500);

        fetchRecords();
        document.getElementById('record-form').reset();
        document.getElementById('date').value = new Date().toISOString().split('T')[0];
        updateFormOptions();
    } catch (err) { 
        alert('儲存失敗，請檢查權限'); 
        btn.innerText = originalText;
        btn.style.opacity = '1';
    }
};