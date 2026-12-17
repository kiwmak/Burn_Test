// ==================== WEEKLY REPORT ====================
let weeklyReportCache = null;
function getWeekRangeDefault(){
  const end = new Date(); const start = new Date(end); start.setDate(end.getDate() - 6);
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return { from:iso(start), to:iso(end) };
}

async function loadWeeklyReport(){
  const from = document.getElementById('weeklyFrom');
  const to = document.getElementById('weeklyTo');
  if(!from.value || !to.value){ const r = getWeekRangeDefault(); from.value = r.from; to.value = r.to; }

  const cusId = document.getElementById('weeklyFilterCustomer')?.value || '';
  const resFlt = document.getElementById('weeklyFilterResult')?.value || '';
  const poId = document.getElementById('weeklyFilterPo')?.value || '';
  const productCode = (document.getElementById('weeklyFilterProduct')?.value || '').trim().toLowerCase();
  const tester = (document.getElementById('weeklyFilterTester')?.value || '').trim().toLowerCase();

  try{
    if(!posCache || !posCache.length){ await loadClientsAndPos(); }

    const allTests = await fetchAllTestsNormalized();

    // Lọc theo ngày
    let filtered = allTests.filter(t => {
      const d = t.test_date;
      return d >= from.value && d <= to.value;
    });

    // Lọc theo khách hàng
    if(cusId){
      const poCustMap = {};
      posCache.forEach(p => { poCustMap[String(p.PO_Id)] = String(p.Cus_id); });
      filtered = filtered.filter(t => {
        // Ưu tiên customer_id có sẵn, fallback tra qua PO
        if(t.customer_id) return String(t.customer_id) === String(cusId);
        return poCustMap[String(t.po_id)] === String(cusId);
      });
    }

    if(poId) filtered = filtered.filter(t => String(t.po_id) === String(poId));
    if(productCode) filtered = filtered.filter(t => String(t.product_code || '').toLowerCase().includes(productCode));
    if(tester) filtered = filtered.filter(t => String(t.tester || '').toLowerCase().includes(tester));

    // Lọc theo kết quả
    if(resFlt){
      filtered = filtered.filter(t => t.test_result === resFlt);
    }

    // Summary
    const total = filtered.length;
    const pass_count = filtered.filter(t => t.test_result === 'PASS').length;
    const fail_count = filtered.filter(t => t.test_result === 'FAIL').length;
    const pending_count = filtered.filter(t => t.test_result === 'PENDING').length;
    const burning_count = filtered.filter(t => t.test_result === 'BURNING').length;
    const pass_rate = total > 0 ? (pass_count / total) * 100 : 0;

    // Daily
    const dayMap = {};
    const dFrom = new Date(`${from.value}T00:00:00`);
    const dTo = new Date(`${to.value}T00:00:00`);
    for(let d = new Date(dFrom); d <= dTo; d.setDate(d.getDate() + 1)){
      const isoD = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      dayMap[isoD] = { date: isoD, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
    }
    filtered.forEach(t => {
      const date = t.test_date;
      if(!date) return;
      if(!dayMap[date]) dayMap[date] = { date, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
      const x = dayMap[date]; x.total++;
      if(t.test_result === 'PASS') x.pass++;
      else if(t.test_result === 'FAIL') x.fail++;
      else if(t.test_result === 'BURNING') x.burning++;
      else x.pending++;
    });
    const daily = Object.values(dayMap).sort((a,b) => a.date.localeCompare(b.date));

    const data = {
      from_date: from.value, to_date: to.value, total, pass_count, fail_count, pending_count, burning_count, pass_rate, daily,
      filters: { customer_id: cusId, po_id: poId, product_code: productCode, tester, result: resFlt }
    };
    weeklyReportCache = data;

    // Render KPI — không hiển thị "0" khi toàn bộ kỳ không có dữ liệu.
    const hasWeeklyData = data.total > 0;
    document.getElementById('weeklyTotal').textContent = hasWeeklyData ? data.total : '—';
    document.getElementById('weeklyPass').textContent = hasWeeklyData ? data.pass_count : '—';
    document.getElementById('weeklyFail').textContent = hasWeeklyData ? data.fail_count : '—';
    document.getElementById('weeklyPending').textContent = hasWeeklyData ? data.pending_count : '—';
    document.getElementById('weeklyBurning').textContent = hasWeeklyData ? data.burning_count : '—';
    document.querySelectorAll('.weekly-metric').forEach(card => {
      card.classList.toggle('is-empty', !hasWeeklyData);
      const sub = card.querySelector('.metric-sub');
      if(!sub) return;
      if(!hasWeeklyData) sub.textContent = 'Chưa có dữ liệu trong kỳ';
      else if(card.classList.contains('pass')) sub.innerHTML = `Tỷ lệ: <span id="weeklyPassRate">${Number(data.pass_rate).toFixed(1)}%</span>`;
      else if(card.classList.contains('fail')) sub.textContent = 'Cần kiểm tra / xử lý';
      else if(card.classList.contains('pending')) sub.textContent = 'Đang chờ kết quả';
      else if(card.classList.contains('burning')) sub.textContent = 'Đang thực hiện Burn Test';
      else sub.textContent = '100% dữ liệu trong kỳ';
    });
    document.getElementById('weeklyRangeLabel').textContent = `${formatVNDate(data.from_date)} — ${formatVNDate(data.to_date)}`;

    const setBar = (sel, val, total) => {
      const card = document.querySelector(sel); if(!card) return;
      card.querySelector('.metric-progress')?.remove();
      const pct = total > 0 ? Math.min(100, (val / total) * 100) : 0;
      const bar = document.createElement('div');
      bar.className = 'metric-progress';
      bar.innerHTML = `<div class="metric-progress-fill" style="width:${pct}%"></div>`;
      card.appendChild(bar);
    };
    setBar('.weekly-metric.pass', data.pass_count, data.total);
    setBar('.weekly-metric.fail', data.fail_count, data.total);
    setBar('.weekly-metric.pending', data.pending_count, data.total);
    setBar('.weekly-metric.burning', data.burning_count, data.total);
    setBar('.weekly-metric.total', data.total, data.total);

    renderWeeklyChart(data.daily);
    renderWeeklyTrend(data.daily);
    const wtl = document.getElementById('weeklyTrendLabel');
    if(wtl) wtl.textContent = `${formatVNDate(data.from_date)} — ${formatVNDate(data.to_date)}`;
    renderWeeklyInsights(data.daily);

    document.getElementById('weeklyTableBody').innerHTML = !hasWeeklyData
      ? '<tr><td colspan="7" class="module-empty">Chưa có dữ liệu trong kỳ đã chọn.</td></tr>'
      : data.daily.map(x => {
      const total = Number(x.total) || 0;
      const pct = total > 0 ? (Number(x.pass) / total) * 100 : 0;
      const cls = pct === 0 ? 'zero' : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low';
      const d = new Date(`${x.date}T00:00:00`);
      const wd = !isNaN(d.getTime()) ? ['CN','T2','T3','T4','T5','T6','T7'][d.getDay()] : '';
      return `<tr>
        <td><div class="date-cell"><span class="d-weekday">${wd}</span><span class="d-date">${formatVNDate(x.date)}</span></div></td>
        <td><b>${total}</b></td>
        <td style="color:#329b58;font-weight:600">${x.pass}</td>
        <td style="color:#e33f3c;font-weight:600">${x.fail}</td>
        <td style="color:#d99b00;font-weight:600">${x.pending}</td>
        <td style="color:#D96800;font-weight:600">${x.burning}</td>
        <td><div class="rate-cell"><div class="rate-bar"><div class="rate-bar-fill ${cls}" style="width:${pct}%"></div></div><span class="rate-num ${cls}">${pct.toFixed(1)}%</span></div></td>
      </tr>`;
    }).join('') + (() => {
      const tAll = data.daily.reduce((s,x) => s + Number(x.total||0), 0);
      const pAll = data.daily.reduce((s,x) => s + Number(x.pass||0), 0);
      const fAll = data.daily.reduce((s,x) => s + Number(x.fail||0), 0);
      const pdAll = data.daily.reduce((s,x) => s + Number(x.pending||0), 0);
      const bAll = data.daily.reduce((s,x) => s + Number(x.burning||0), 0);
      const pctAll = tAll > 0 ? (pAll/tAll)*100 : 0;
      const cls = pctAll === 0 ? 'zero' : pctAll >= 80 ? 'high' : pctAll >= 50 ? 'mid' : 'low';
      return `<tr style="background:linear-gradient(180deg,#EAF5FB,#E1EFFB);border-top:2px solid #B8D9F0">
        <td><b>TỔNG CỘNG</b></td><td><b>${tAll}</b></td>
        <td style="color:#329b58"><b>${pAll}</b></td>
        <td style="color:#e33f3c"><b>${fAll}</b></td>
        <td style="color:#d99b00"><b>${pdAll}</b></td>
        <td style="color:#D96800"><b>${bAll}</b></td>
        <td><div class="rate-cell"><div class="rate-bar"><div class="rate-bar-fill ${cls}" style="width:${pctAll}%"></div></div><span class="rate-num ${cls}"><b>${pctAll.toFixed(2)}%</b></span></div></td>
      </tr>`;
    })();

    await renderWeeklyCompare(data, allTests);
    await renderWeeklyTopPo(data, allTests);
    renderWeeklyFailAnalysis(filtered);
  }catch(err){ alert(err.message); }
}

function renderWeeklyChart(daily){
  const wrap = document.querySelector('.weekly-chart-wrap');
  const canvas = document.getElementById('weeklyChartCanvas');
  if(!wrap || !canvas) return;

  const hasData = (daily || []).some(x => Number(x.total) > 0);
  if(!hasData){
    wrap.classList.add('is-empty');
    let empty = wrap.querySelector('.weekly-empty-state');
    if(!empty){
      empty = document.createElement('div');
      empty.className = 'weekly-empty-state';
      wrap.appendChild(empty);
    }
    empty.innerHTML = '<div class="we-icon">📊</div><div class="we-title">Chưa có dữ liệu trong kỳ</div><div class="we-desc">Thử thay đổi khoảng thời gian hoặc bộ lọc để xem kết quả.</div>';
    weeklyChartInstance = safeDestroy(weeklyChartInstance);
    destroyChartOn(canvas);
    return;
  }
  wrap.classList.remove('is-empty');
  wrap.querySelector('.weekly-empty-state')?.remove();

  const wd = ['CN','T2','T3','T4','T5','T6','T7'];
  const labels = daily.map(x => {
    const d = new Date(`${x.date}T00:00:00`);
    const day = !isNaN(d.getTime()) ? wd[d.getDay()] : '';
    const short = formatVNDate(x.date).slice(0,5);
    return day ? `${short} · ${day}` : short;
  });
  const passData = daily.map(x => Number(x.pass) || 0);
  const failData = daily.map(x => Number(x.fail) || 0);
  const pendingData = daily.map(x => Number(x.pending) || 0);
  const burningData = daily.map(x => Number(x.burning) || 0);
  const maxBarValue = daily.reduce((max, day) => Math.max(
    max,
    Number(day.pass) || 0,
    Number(day.fail) || 0,
    Number(day.pending) || 0,
    Number(day.burning) || 0
  ), 0);
  const axisMax = maxBarValue + (maxBarValue % 2 === 0 ? 2 : 1);

  weeklyChartInstance = safeDestroy(weeklyChartInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  window.weeklyChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: tl('Đạt (PASS)'), data: passData, backgroundColor: '#2F9A55', hoverBackgroundColor: '#268548', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 },
        { label: tl('Không đạt (FAIL)'), data: failData, backgroundColor: '#D93A34', hoverBackgroundColor: '#C02E29', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 },
        { label: 'Pending', data: pendingData, backgroundColor: '#E0A20F', hoverBackgroundColor: '#C48E0C', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 },
        { label: tl('🔥 BURNING'), data: burningData, backgroundColor: '#E8751A', hoverBackgroundColor: '#C95D00', borderRadius: 3, borderSkipped: false, maxBarThickness: 28 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 550, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, boxHeight: 12, borderRadius: 2, useBorderRadius: true, padding: 16, font: { size: 12, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 12, family: 'Inter, sans-serif' },
          bodyFont: { size: 12, family: 'IBM Plex Mono, monospace' },
          padding: 10,
          cornerRadius: 6
        },
        datalabelsTop: true
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10.5, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0, autoSkip: true },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        y: {
          beginAtZero: true,
          max: axisMax,
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace', weight: '600' }, color: '#5B6772', padding: 6 },
          grid: { color: '#E6ECF1', lineWidth: 1 },
          border: { display: false }
        }
      }
    },
    plugins: [chartValueLabelsPlugin]
  });
}


function renderWeeklyFailAnalysis(rows){
  const failRows = (rows || []).filter(t => t.test_result === 'FAIL');
  const reasonBody = document.getElementById('weeklyFailReasonBody');
  const productBody = document.getElementById('weeklyFailProductBody');
  if(reasonBody){
    const reasons = {};
    failRows.forEach(t => {
      const notes = [String(t.note || '').trim(), String(t.log_notes || '').trim()].filter(Boolean);
      if(!notes.length){
        reasons['Không ghi rõ nguyên nhân'] = (reasons['Không ghi rõ nguyên nhân'] || 0) + 1;
      }else{
        notes.forEach(note => {
          String(note).split(/\s*\|\s*/).filter(Boolean).forEach(reason => {
            reasons[reason] = (reasons[reason] || 0) + 1;
          });
        });
      }
    });
    const reasonItems = Object.entries(reasons).sort((a,b) => b[1]-a[1]).slice(0,10);
    reasonBody.innerHTML = reasonItems.length ? reasonItems.map(([reason,count]) =>
      `<tr><td>${homeEscape(reason)}</td><td><b>${count}</b></td></tr>`
    ).join('') : '<tr><td colspan="2" class="module-empty">Không có test FAIL trong bộ lọc.</td></tr>';
  }
  if(productBody){
    const productMap = {};
    (rows || []).forEach(t => {
      const code = String(t.product_code || '').trim() || 'Không rõ mã';
      if(!productMap[code]) productMap[code] = { code, total:0, fail:0 };
      productMap[code].total++;
      if(t.test_result === 'FAIL') productMap[code].fail++;
    });
    const items = Object.values(productMap).filter(x => x.fail > 0).sort((a,b) => b.fail-a.fail || b.fail/b.total-(a.fail/a.total)).slice(0,10);
    productBody.innerHTML = items.length ? items.map(x => {
      const pct = x.total ? x.fail/x.total*100 : 0;
      return `<tr><td><b>${homeEscape(x.code)}</b></td><td style="color:#d93a34"><b>${x.fail}</b></td><td>${x.total}</td><td>${pct.toFixed(1)}%</td></tr>`;
    }).join('') : '<tr><td colspan="4" class="module-empty">Không có mã hàng FAIL trong bộ lọc.</td></tr>';
  }
}

function renderWeeklyInsights(daily){
  const box = document.getElementById('weeklyInsights'); if(!box) return;
  if(!daily.some(x => Number(x.total) > 0)){
    box.innerHTML = '<div class="insight-card" style="grid-column:1 / -1"><div class="insight-icon">ℹ</div><div class="insight-body"><small>Tổng quan</small><b>Chưa có kết quả test trong kỳ đã chọn.</b></div></div>';
    return;
  }
  const daySorted = [...daily].sort((a,b) => b.total - a.total);
  const mostPass  = [...daily].sort((a,b) => b.pass - a.pass)[0];
  const mostFail  = [...daily].sort((a,b) => b.fail - a.fail)[0];
  const bestDay = daySorted[0];
  box.innerHTML = `
    <div class="insight-card"><div class="insight-icon">📅</div><div class="insight-body"><small>Ngày đông nhất</small><b>${bestDay && bestDay.total > 0 ? `${formatVNDate(bestDay.date)} · ${bestDay.total} test` : '—'}</b></div></div>
    <div class="insight-card green"><div class="insight-icon">✓</div><div class="insight-body"><small>Ngày nhiều PASS nhất</small><b>${mostPass && mostPass.pass > 0 ? `${formatVNDate(mostPass.date)} · ${mostPass.pass} PASS` : '—'}</b></div></div>
    <div class="insight-card red"><div class="insight-icon">✕</div><div class="insight-body"><small>Ngày cần chú ý</small><b>${mostFail && mostFail.fail > 0 ? `${formatVNDate(mostFail.date)} · ${mostFail.fail} FAIL` : '✓ Không có FAIL'}</b></div></div>`;
}

async function renderWeeklyCompare(data, allTests){
  const box = document.getElementById('weeklyCompare'); if(!box) return;
  try{
    const dFrom = new Date(`${data.from_date}T00:00:00`);
    const dTo   = new Date(`${data.to_date}T00:00:00`);
    const days  = Math.round((dTo - dFrom) / 86400000) + 1;
    const prevTo = new Date(dFrom); prevTo.setDate(dFrom.getDate() - 1);
    const prevFrom = new Date(prevTo); prevFrom.setDate(prevTo.getDate() - days + 1);
    const isoD = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const prevFromISO = isoD(prevFrom);
    const prevToISO = isoD(prevTo);

    const list = allTests || [];
    const prevFiltered = list.filter(t => t.test_date >= prevFromISO && t.test_date <= prevToISO);
    const prevTotal = prevFiltered.length;
    const prevPass = prevFiltered.filter(t => t.test_result === 'PASS').length;
    const prevRate = prevTotal > 0 ? (prevPass / prevTotal) * 100 : 0;
    const passDrop = prevRate - Number(data.pass_rate || 0);
    const warning = document.getElementById('weeklyWarning');
    if(warning){
      if(passDrop >= 5){
        warning.className = 'weekly-warning';
        warning.textContent = `⚠ Cảnh báo: tỷ lệ PASS giảm ${passDrop.toFixed(1)}% so với kỳ trước (${prevRate.toFixed(1)}% → ${Number(data.pass_rate||0).toFixed(1)}%).`;
      }else if(Number(data.fail_count||0) > 0){
        warning.className = 'weekly-warning warning-ok';
        warning.textContent = `✓ Tỷ lệ PASS ổn định. Hiện có ${Number(data.fail_count||0)} test FAIL cần kiểm tra nguyên nhân.`;
      }else{
        warning.className = 'weekly-warning warning-ok';
        warning.textContent = '✓ Không ghi nhận test FAIL trong bộ lọc hiện tại.';
      }
    }

    const diff = Number(data.total||0) - prevTotal;
    const pct = prevTotal > 0 ? (diff / prevTotal) * 100 : 0;
    const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '●';
    box.innerHTML = `
      <span class="compare-item ${cls}"><span class="compare-arrow">${arrow}</span><b>${diff >= 0 ? '+' : ''}${diff}</b> test <small>(${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% so với kỳ trước)</small></span>
      <span class="compare-item">Kỳ trước: <b>${prevTotal}</b> test · <b>${prevRate.toFixed(1)}%</b> PASS</span>
      <span class="compare-item">Kỳ này: <b>${data.total}</b> test · <b>${Number(data.pass_rate||0).toFixed(1)}%</b> PASS</span>`;
  }catch(_){ box.innerHTML = ''; }
}

async function renderWeeklyTopPo(data, allTests){
  const body = document.getElementById('weeklyPoBody'); if(!body) return;
  body.innerHTML = '<tr><td colspan="6" class="module-empty">Đang tải...</td></tr>';
  try{
    if(!posCache || !posCache.length) await loadClientsAndPos();
    const cusId = document.getElementById('weeklyFilterCustomer')?.value || '';
    const resFlt = document.getElementById('weeklyFilterResult')?.value || '';

    const poCustMap = {};
    posCache.forEach(p => { poCustMap[String(p.PO_Id)] = String(p.Cus_id); });

    const inRange = (allTests || []).filter(t => {
      if(!(t.test_date >= data.from_date && t.test_date <= data.to_date)) return false;
      if(cusId){
        if(t.customer_id){
          if(String(t.customer_id) !== String(cusId)) return false;
        } else {
          if(poCustMap[String(t.po_id)] !== String(cusId)) return false;
        }
      }
      if(resFlt && t.test_result !== resFlt) return false;
      return true;
    });

    const poMap = {};
    inRange.forEach(t => {
      const key = t.po_number || `#${t.po_id}`;
      if(!poMap[key]) poMap[key] = { po: key, cus: t.customer_name || '—', total: 0, pass: 0, fail: 0 };
      const x = poMap[key]; x.total++;
      if(t.test_result === 'PASS') x.pass++;
      else if(t.test_result === 'FAIL') x.fail++;
    });
    const topPo = Object.values(poMap).sort((a, b) => b.total - a.total).slice(0, 5);
    body.innerHTML = topPo.length ? topPo.map(x => {
      const pct = x.total ? (x.pass / x.total) * 100 : 0;
      const cls = pct === 0 ? 'zero' : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low';
      return `<tr>
        <td><b>${homeEscape(x.po)}</b></td>
        <td>${homeEscape(x.cus)}</td>
        <td><b>${x.total}</b></td>
        <td style="color:#329b58">${x.pass}</td>
        <td style="color:#e33f3c">${x.fail}</td>
        <td><div class="rate-cell"><div class="rate-bar"><div class="rate-bar-fill ${cls}" style="width:${pct}%"></div></div><span class="rate-num ${cls}">${pct.toFixed(1)}%</span></div></td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" class="module-empty">Không có dữ liệu trong kỳ.</td></tr>';
  } catch(e){ body.innerHTML = `<tr><td colspan="6" class="module-empty">Lỗi: ${homeEscape(e.message)}</td></tr>`; }
}
function weeklyReportUrl(type){
  if(!weeklyReportCache) return null;
  const q = new URLSearchParams({ from_date:weeklyReportCache.from_date, to_date:weeklyReportCache.to_date });
  const filters = weeklyReportCache.filters || {};
  if(filters.customer_id) q.set('customer_id', filters.customer_id);
  if(filters.po_id) q.set('po_id', filters.po_id);
  if(filters.product_code) q.set('product_code', filters.product_code);
  if(filters.tester) q.set('tester', filters.tester);
  if(filters.result) q.set('result', filters.result);
  return `${API}/burn-tests/weekly-report.${type}?${q}`;
}
document.getElementById('weeklyLoadBtn').addEventListener('click', loadWeeklyReport);
document.getElementById('weeklyFrom').addEventListener('change', () => { if(document.getElementById('weeklyFrom').value > document.getElementById('weeklyTo').value) document.getElementById('weeklyTo').value = document.getElementById('weeklyFrom').value; });
document.getElementById('weeklyFilterCustomer')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterPo')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterProduct')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterTester')?.addEventListener('change', loadWeeklyReport);
document.getElementById('weeklyFilterResult')?.addEventListener('change', loadWeeklyReport);

async function downloadWeeklyReport(type){
  const u = weeklyReportUrl(type); if(!u) return alert('Hãy bấm Tìm trước.');
  const btn = type === 'pdf' ? document.getElementById('weeklyPdfBtn') : document.getElementById('weeklyXlsxBtn');
  const oldText = btn ? btn.textContent : '';
  try{
    if(btn){ btn.disabled = true; btn.textContent = '⏳ Đang tạo...'; }
    const r = await fetch(u);
    if(!r.ok){ const text = await r.text(); let msg = 'Không tạo được báo cáo'; try{ msg = JSON.parse(text).error||msg; }catch{} throw new Error(msg + ` (HTTP ${r.status})`); }
    const blob = await r.blob();
    const cd = r.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename=\"?([^\";]+)\"?/i);
    const filename = m ? m[1] : `bao-cao-tuan.${type==='pdf'?'pdf':'xlsx'}`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }catch(err){ alert('Lỗi xuất báo cáo: ' + err.message); }
  finally{ if(btn){ btn.disabled = false; btn.textContent = oldText; } }
}
document.getElementById('weeklyPdfBtn').addEventListener('click', () => downloadWeeklyReport('pdf'));
document.getElementById('weeklyXlsxBtn').addEventListener('click', () => downloadWeeklyReport('xlsx'));

// ==================== MASTER ====================
let masterEditingClientId = null, masterEditingPoId = null, masterClients = [], masterPos = [];
let masterActivePoId = null;
const MASTER_PAGE_SIZE = 10;
let masterClientPage = readSavedPage('master-clients');
let masterPoPage = readSavedPage('master-pos');

async function apiJsonMaster(url, options){
  const r = await fetch(url, options);
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { throw new Error(`Server trả về dữ liệu không hợp lệ (${r.status})`); }
  if(!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
  return data;
}
function escMaster(v){ return String(v ?? '').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
function masterPoStatusLabel(status){
  return ({NEW:'Mới',TESTING:'Đang test',WAITING_APPROVAL:'Chờ duyệt',PASS:'PASS',FAIL:'FAIL',DELIVERED:'Đã giao',CANCELLED:'Đã hủy'})[String(status||'NEW')] || String(status||'Mới');
}
function masterDueBadge(po){
  if(!po.due_date) return '<span class="master-badge">Chưa đặt hạn</span>';
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  if(po.due_date < todayKey && !['DELIVERED','PASS','CANCELLED'].includes(String(po.status||''))) return `<span class="master-badge overdue">⚠ ${escMaster(po.due_date)}</span>`;
  const due = new Date(`${po.due_date}T00:00:00`);
  const diff = Math.ceil((due - new Date(`${todayKey}T00:00:00`))/86400000);
  if(diff >= 0 && diff <= 7) return `<span class="master-badge due-soon">${escMaster(po.due_date)} · ${diff} ngày</span>`;
  return `<span class="master-badge">${escMaster(po.due_date)}</span>`;
}
function closeMasterPoDetail(){
  document.getElementById('masterPoDetailModal').style.display = 'none';
  masterActivePoId = null;
}
async function loadMasterPoDetails(){
  if(!masterActivePoId) return;
  const list = document.getElementById('masterPoAttachmentList');
  const productList = document.getElementById('masterPoProductList');
  list.innerHTML = '<div class="master-detail-row"><span>Đang tải file...</span></div>';
  productList.innerHTML = '<div class="master-detail-row"><span>Đang tải mã hàng...</span></div>';
  try{
    const [attachments, history, products] = await Promise.all([
      apiJsonMaster(`${API}/pos/${masterActivePoId}/attachments`),
      apiJsonMaster(`${API}/pos/${masterActivePoId}/history`),
      apiJsonMaster(`${API}/products?order_id=${encodeURIComponent(masterActivePoId)}`)
    ]);
    list.innerHTML = attachments.length ? attachments.map(a => `
      <div class="master-attachment-row">
        <a class="master-attachment-name" href="${escMaster(a.file_url)}" target="_blank" rel="noopener" title="${escMaster(a.original_name)}">📄 ${escMaster(a.original_name)}</a>
        <button type="button" class="icon-btn danger" title="Xóa file" onclick="deleteMasterPoAttachment(${a.id})">×</button>
      </div>`).join('') : '<div class="master-detail-row"><span>Chưa có file đính kèm.</span></div>';
    document.getElementById('masterPoHistoryList').innerHTML = history.length ? history.map(h => `
      <div class="master-detail-row">
        <div><b>${escMaster(h.action)}</b><br><small>${escMaster(h.detail || '')}</small></div>
        <small>${escMaster(h.created_at)}</small>
      </div>`).join('') : '<div class="master-detail-row"><span>Chưa có lịch sử thao tác.</span></div>';
    productList.innerHTML = products.length ? `
      <table class="master-product-table">
        <thead><tr><th>Mã nội bộ</th><th>Mã PO khách</th><th>Mã SKU khách</th><th>Quy cách</th><th>Trạng thái test</th></tr></thead>
        <tbody>${products.map(p => {
          const code = p.Product_Code || p.product_code || '';
          const customerPoCode = p.customer_po_code || '';
          const customerCode = p.customer_code || '';
          const spec = [p.size, p.weight ? `${p.weight}g` : '', p.wick ? `Bấc ${p.wick}` : ''].filter(Boolean).join(' · ');
          const tested = Number(p.has_test || p.has_burn_test || 0) === 1;
          return `<tr><td><b>${escMaster(code)}</b></td><td>${escMaster(customerPoCode || '—')}</td><td>${escMaster(customerCode || '—')}</td><td>${escMaster(spec || '—')}</td><td><span class="master-badge${tested?'':' untested'}">${tested?'Đã test':'Chưa test'}</span></td></tr>`;
        }).join('')}</tbody>
      </table>` : '<div class="master-detail-row"><span>PO chưa có mã hàng.</span></div>';
  }catch(err){
    list.innerHTML = `<div class="master-detail-row"><span>⚠ ${escMaster(err.message)}</span></div>`;
    productList.innerHTML = `<div class="master-detail-row"><span>⚠ ${escMaster(err.message)}</span></div>`;
  }
}
async function uploadMasterPoAttachment(){
  if(!masterActivePoId) return;
  const input = document.getElementById('masterPoAttachmentFile');
  const msg = document.getElementById('masterPoAttachmentMsg');
  if(!input.files?.length){ msg.textContent = '⚠ Vui lòng chọn file'; return; }
  const form = new FormData();
  form.append('file', input.files[0]);
  msg.textContent = 'Đang tải lên...';
  try{
    await apiJsonMaster(`${API}/pos/${masterActivePoId}/attachments`, {method:'POST', body:form});
    input.value = '';
    msg.textContent = '✓ Đã tải lên';
    await loadMasterPoDetails();
  }catch(err){ msg.textContent = `⚠ ${err.message}`; }
}
async function deleteMasterPoAttachment(attachmentId){
  if(!masterActivePoId) return;
  if(!confirm('Xóa file đính kèm này?')) return;
  try{
    await apiJsonMaster(`${API}/pos/${masterActivePoId}/attachments/${attachmentId}`, {method:'DELETE'});
    await loadMasterPoDetails();
  }catch(err){ alert(err.message); }
}
function openMasterPoDetails(id){
  const po = masterPos.find(x => Number(x.PO_Id) === Number(id));
  if(!po) return;
  masterActivePoId = id;
  document.getElementById('masterPoDetailTitle').textContent = `PO ${po.PO_Name || id}`;
  document.getElementById('masterPoDetailMeta').textContent = `${po.Cus_Name || ''}${po.owner ? ` · Phụ trách: ${po.owner}` : ''}`;
  document.getElementById('masterPoDetailModal').style.display = 'flex';
  document.getElementById('masterPoAttachmentMsg').textContent = '';
  loadMasterPoDetails();
}
async function loadMasterData(){
  try{
    const [clients,pos] = await Promise.all([apiJsonMaster(`${API}/clients`), apiJsonMaster(`${API}/pos`)]);
    masterClients = Array.isArray(clients) ? clients : [];
    masterPos = Array.isArray(pos) ? pos : [];
    renderMaster();
  }catch(err){
    document.getElementById('masterClientBody').innerHTML = `<tr><td colspan="3" class="master-empty">⚠ ${escMaster(err.message)}</td></tr>`;
    document.getElementById('masterPoBody').innerHTML = `<tr><td colspan="4" class="master-empty">Không tải được dữ liệu.</td></tr>`;
  }
}
function renderMaster(){
  document.getElementById('masterClientCount').textContent = masterClients.length;
  document.getElementById('masterPoCount').textContent = masterPos.length;
  document.getElementById('masterTestCount').textContent = masterPos.reduce((s,p) => s + Number(p.test_count||0), 0);
  const q = (document.getElementById('masterClientSearch').value||'').toLowerCase().trim();
  const cq = Number(document.getElementById('masterPoFilter').value||0);
  const counts = {}; masterPos.forEach(p => counts[p.Cus_id] = (counts[p.Cus_id]||0) + 1);
  const filteredClients = masterClients.filter(c => !q || String(c.Cus_Name).toLowerCase().includes(q));
  const ps = (document.getElementById('masterPoStatusFilter')?.value || '').trim();
  const pq = (document.getElementById('masterPoSearch')?.value || '').toLowerCase().trim();
  const filteredPos = masterPos.filter(p =>
    (!cq || Number(p.Cus_id) === cq) &&
    (!ps || String(p.status || 'NEW') === ps) &&
    (!pq || `${p.PO_Name||''} ${p.Cus_Name||''} ${p.owner||''}`.toLowerCase().includes(pq))
  );
  masterClientPage = Math.min(masterClientPage, Math.max(1, Math.ceil(filteredClients.length / MASTER_PAGE_SIZE)));
  masterPoPage = Math.min(masterPoPage, Math.max(1, Math.ceil(filteredPos.length / MASTER_PAGE_SIZE)));
  savePage('master-clients', masterClientPage);
  savePage('master-pos', masterPoPage);
  const clientStart = (masterClientPage-1) * MASTER_PAGE_SIZE;
  const poStart = (masterPoPage-1) * MASTER_PAGE_SIZE;
  const clientRows = filteredClients.slice(clientStart, clientStart + MASTER_PAGE_SIZE);
  const poRows = filteredPos.slice(poStart, poStart + MASTER_PAGE_SIZE);
  document.getElementById('masterClientBody').innerHTML = clientRows.map(c =>
    `<tr><td><b>${escMaster(c.Cus_Name)}</b>${c.contact_name ? `<br><small>${escMaster(c.contact_name)}${c.phone ? ` · ${escMaster(c.phone)}` : ''}</small>` : ''}</td><td><span class="master-badge">${counts[c.Cus_id]||0} PO</span></td><td><div class="master-actions"><button class="icon-btn" title="Sửa" onclick="editMasterClient(${c.Cus_id})">✎</button><button class="icon-btn danger" title="Xóa" onclick="deleteMasterClient(${c.Cus_id})">×</button></div></td></tr>`
  ).join('') || '<tr><td colspan="3" class="master-empty">Chưa có khách hàng.</td></tr>';
  document.getElementById('masterPoBody').innerHTML = poRows.map(p => {
    const progress = Number(p.progress||0);
    return `<tr>
      <td><b>${escMaster(p.PO_Name)}</b><br><small>${escMaster(p.owner ? `Phụ trách: ${p.owner}` : '')}</small></td>
      <td>${escMaster(p.Cus_Name)}</td>
      <td><span class="master-progress"><span style="width:${progress}%"></span></span><b>${progress}%</b><br><small>${Number(p.test_count||0)} <span>test</span> · ${Number(p.untested_count||0)} <span>chưa test</span></small></td>
      <td><span class="master-badge">✓ ${Number(p.pass_count||0)}</span> <span class="master-badge${Number(p.fail_count||0)>0?' untested':''}">✕ ${Number(p.fail_count||0)}</span></td>
      <td>${masterDueBadge(p)}</td>
      <td><span class="master-badge">${escMaster(masterPoStatusLabel(p.status))}</span></td>
      <td><div class="master-actions"><button class="icon-btn" title="Xem mã hàng trong PO" onclick="openMasterPoDetails(${p.PO_Id})">›</button><button class="icon-btn" title="Sửa" onclick="editMasterPo(${p.PO_Id})">✎</button><button class="icon-btn danger" title="Xóa" onclick="deleteMasterPo(${p.PO_Id})">×</button></div></td>
    </tr>`;
  }).join('') || '<tr><td colspan="7" class="master-empty">Chưa có PO.</td></tr>';
  const clientPages = Math.max(1, Math.ceil(filteredClients.length / MASTER_PAGE_SIZE));
  const poPages = Math.max(1, Math.ceil(filteredPos.length / MASTER_PAGE_SIZE));
  document.getElementById('masterClientPageInfo').textContent = `${filteredClients.length} khách hàng`;
  document.getElementById('masterClientPageLabel').textContent = `${masterClientPage} / ${clientPages}`;
  document.getElementById('masterClientPrev').disabled = masterClientPage <= 1;
  document.getElementById('masterClientNext').disabled = masterClientPage >= clientPages;
  document.getElementById('masterPoPageInfo').textContent = `${filteredPos.length} PO`;
  document.getElementById('masterPoPageLabel').textContent = `${masterPoPage} / ${poPages}`;
  document.getElementById('masterPoPrev').disabled = masterPoPage <= 1;
  document.getElementById('masterPoNext').disabled = masterPoPage >= poPages;
  const customerSelect = document.getElementById('masterPoCustomer');
  const currentCustomer = customerSelect.value;
  const opts = masterClients.map(c => `<option value="${c.Cus_id}">${escMaster(c.Cus_Name)}</option>`).join('');
  customerSelect.innerHTML = opts || '<option value="">Chưa có khách hàng</option>';
  if(currentCustomer && masterClients.some(c => String(c.Cus_id) === String(currentCustomer))){
    customerSelect.value = currentCustomer;
  }
  const currentFilter = document.getElementById('masterPoFilter').value;
  document.getElementById('masterPoFilter').innerHTML = '<option value="">Tất cả khách hàng</option>' + opts;
  if(currentFilter && masterClients.some(c => String(c.Cus_id) === String(currentFilter))) document.getElementById('masterPoFilter').value = currentFilter;
}
function openMasterClientForm(edit=false){ document.getElementById('masterClientForm').style.display = 'block'; document.getElementById('masterClientName').focus(); document.getElementById('masterClientSaveBtn').textContent = edit ? 'Cập nhật' : 'Lưu'; }
function resetMasterClientForm(){ masterEditingClientId = null; document.getElementById('masterClientForm').style.display = 'none'; ['masterClientName','masterClientCode','masterClientContact','masterClientEmail','masterClientPhone','masterClientAddress','masterClientCountry','masterClientNote'].forEach(id => document.getElementById(id).value = ''); document.getElementById('masterClientStatus').value = 'ACTIVE'; document.getElementById('masterClientMsg').textContent = ''; }
async function saveMasterClient(){
  const name = document.getElementById('masterClientName').value.trim();
  if(!name){ document.getElementById('masterClientMsg').textContent = '⚠ Vui lòng nhập tên khách hàng'; return; }
  const payload = {
    name,
    code: document.getElementById('masterClientCode').value.trim(),
    contact_name: document.getElementById('masterClientContact').value.trim(),
    email: document.getElementById('masterClientEmail').value.trim(),
    phone: document.getElementById('masterClientPhone').value.trim(),
    address: document.getElementById('masterClientAddress').value.trim(),
    country: document.getElementById('masterClientCountry').value.trim(),
    status: document.getElementById('masterClientStatus').value,
    note: document.getElementById('masterClientNote').value.trim()
  };
  try{ await apiJsonMaster(masterEditingClientId ? `${API}/clients/${masterEditingClientId}` : `${API}/clients`, { method: masterEditingClientId?'PUT':'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }); resetMasterClientForm(); await loadMasterData(); await loadClientsAndPos(); }
  catch(e){ document.getElementById('masterClientMsg').textContent = '⚠ ' + e.message; }
}
function editMasterClient(id){ const c = masterClients.find(x => Number(x.Cus_id) === Number(id)); if(!c) return; masterEditingClientId = id; document.getElementById('masterClientName').value = c.Cus_Name || ''; document.getElementById('masterClientCode').value = c.code || ''; document.getElementById('masterClientContact').value = c.contact_name || ''; document.getElementById('masterClientEmail').value = c.email || ''; document.getElementById('masterClientPhone').value = c.phone || ''; document.getElementById('masterClientAddress').value = c.address || ''; document.getElementById('masterClientCountry').value = c.country || ''; document.getElementById('masterClientStatus').value = c.status || 'ACTIVE'; document.getElementById('masterClientNote').value = c.note || ''; openMasterClientForm(true); }
async function deleteMasterClient(id){ const c = masterClients.find(x => Number(x.Cus_id) === Number(id)); if(!c) return; if(!confirm(`Xóa khách hàng "${c.Cus_Name}"?`)) return; try{ await apiJsonMaster(`${API}/clients/${id}`, { method:'DELETE' }); await loadMasterData(); await loadClientsAndPos(); }catch(e){ alert(e.message); } }
function openMasterPoForm(edit=false){ document.getElementById('masterPoForm').style.display = 'block'; document.getElementById('masterPoSaveBtn').textContent = edit ? 'Cập nhật' : 'Lưu'; document.getElementById('masterPoName').focus(); }
function resetMasterPoForm(){ masterEditingPoId = null; document.getElementById('masterPoForm').style.display = 'none'; ['masterPoName','masterPoDate','masterPoDue','masterPoOwner','masterPoNote'].forEach(id => document.getElementById(id).value = ''); document.getElementById('masterPoStatus').value = 'NEW'; document.getElementById('masterPoMsg').textContent = ''; }
async function saveMasterPo(){
  const customer_id = Number(document.getElementById('masterPoCustomer').value);
  const po_number = document.getElementById('masterPoName').value.trim();
  if(!customer_id || !po_number){ document.getElementById('masterPoMsg').textContent = '⚠ Vui lòng chọn khách hàng và nhập PO'; return; }
  const payload = {
    customer_id,
    po_number,
    po_date: document.getElementById('masterPoDate').value,
    due_date: document.getElementById('masterPoDue').value,
    status: document.getElementById('masterPoStatus').value,
    owner: document.getElementById('masterPoOwner').value.trim(),
    note: document.getElementById('masterPoNote').value.trim()
  };
  try{ await apiJsonMaster(masterEditingPoId ? `${API}/pos/${masterEditingPoId}` : `${API}/pos`, { method: masterEditingPoId?'PUT':'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }); resetMasterPoForm(); await loadMasterData(); await loadClientsAndPos(); }
  catch(e){ document.getElementById('masterPoMsg').textContent = '⚠ ' + e.message; }
}
function editMasterPo(id){ const p = masterPos.find(x => Number(x.PO_Id) === Number(id)); if(!p) return; masterEditingPoId = id; openMasterPoForm(true); document.getElementById('masterPoCustomer').value = p.Cus_id; document.getElementById('masterPoName').value = p.PO_Name || ''; document.getElementById('masterPoDate').value = p.po_date || ''; document.getElementById('masterPoDue').value = p.due_date || ''; document.getElementById('masterPoStatus').value = p.status || 'NEW'; document.getElementById('masterPoOwner').value = p.owner || ''; document.getElementById('masterPoNote').value = p.note || ''; }
async function deleteMasterPo(id){ const p = masterPos.find(x => Number(x.PO_Id) === Number(id)); if(!p) return; if(!confirm(`Xóa PO "${p.PO_Name}"?`)) return; try{ await apiJsonMaster(`${API}/pos/${id}`, { method:'DELETE' }); await loadMasterData(); await loadClientsAndPos(); }catch(e){ alert(e.message); } }
document.getElementById('masterClientNewBtn').addEventListener('click', () => openMasterClientForm(false));
document.getElementById('masterClientCancelBtn').addEventListener('click', resetMasterClientForm);
document.getElementById('masterClientSaveBtn').addEventListener('click', saveMasterClient);
document.getElementById('masterClientSearch').addEventListener('input', () => { masterClientPage = 1; renderMaster(); });
document.getElementById('masterPoNewBtn').addEventListener('click', () => openMasterPoForm(false));
document.getElementById('masterPoCancelBtn').addEventListener('click', resetMasterPoForm);
document.getElementById('masterPoSaveBtn').addEventListener('click', saveMasterPo);
document.getElementById('masterPoFilter').addEventListener('change', () => { masterPoPage = 1; renderMaster(); });
document.getElementById('masterPoStatusFilter').addEventListener('change', () => { masterPoPage = 1; renderMaster(); });
document.getElementById('masterPoSearch').addEventListener('input', () => { masterPoPage = 1; renderMaster(); });
document.getElementById('masterPoAttachmentUploadBtn').addEventListener('click', uploadMasterPoAttachment);
document.getElementById('masterPoOpenProductsBtn').addEventListener('click', () => {
  if(!masterActivePoId) return;
  const poId = Number(masterActivePoId);
  const po = masterPos.find(x => Number(x.PO_Id) === poId);
  closeMasterPoDetail();
  switchView('products');
  setTimeout(() => {
    const search = document.getElementById('prod_filter_po_search');
    if(search){
      search.value = po ? getProductPoLabel(po) : '';
      search.dataset.poId = String(poId);
      if(typeof loadProducts === 'function') loadProducts(false, true);
    }
  }, 100);
});
document.getElementById('masterClientPrev').addEventListener('click', () => { if(masterClientPage > 1){ masterClientPage--; renderMaster(); } });
document.getElementById('masterClientNext').addEventListener('click', () => { const n = Math.max(1, Math.ceil(masterClients.filter(c => { const q = (document.getElementById('masterClientSearch').value||'').toLowerCase().trim(); return !q || String(c.Cus_Name).toLowerCase().includes(q); }).length / MASTER_PAGE_SIZE)); if(masterClientPage < n){ masterClientPage++; renderMaster(); } });
document.getElementById('masterPoPrev').addEventListener('click', () => { if(masterPoPage > 1){ masterPoPage--; renderMaster(); } });
document.getElementById('masterPoNext').addEventListener('click', () => {
  const cq = Number(document.getElementById('masterPoFilter').value||0);
  const ps = document.getElementById('masterPoStatusFilter').value;
  const pq = (document.getElementById('masterPoSearch').value||'').toLowerCase().trim();
  const n = Math.max(1, Math.ceil(masterPos.filter(p =>
    (!cq || Number(p.Cus_id) === cq) &&
    (!ps || String(p.status||'NEW') === ps) &&
    (!pq || `${p.PO_Name||''} ${p.Cus_Name||''} ${p.owner||''}`.toLowerCase().includes(pq))
  ).length / MASTER_PAGE_SIZE));
  if(masterPoPage < n){ masterPoPage++; renderMaster(); }
});

// ==================== CLOCK ====================
function updateHeaderClock(){
  const el = document.getElementById('dashboardDateTime'); if(!el) return;
  const d = new Date(); const pad = n => String(n).padStart(2,'0');
  el.textContent = `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
updateHeaderClock(); setInterval(updateHeaderClock, 1000);

// ==================== HOME DASHBOARD ====================
let homeDashboardLoading = false;
function homePct(v,total){ return total ? `${(Number(v||0)/total*100).toFixed(1)}%` : '0.0%'; }
function homeStatus(v){
  const r = String(v||'PENDING').toUpperCase();
  return r==='PASS'?'<span class="home-status pass">✓ PASS</span>':r==='FAIL'?'<span class="home-status fail">✕ FAIL</span>':r==='BURNING'?`<span class="home-status burning">${tl('🔥 BURNING')}</span>`:'<span class="home-status pending">◷ Pending</span>';
}

function renderHomeChart(daily){
  const canvas = document.getElementById('homeChartCanvas');
  if(!canvas || typeof Chart === 'undefined') return;

  const wd = ['CN','T2','T3','T4','T5','T6','T7'];
  const labels = (daily || []).map(x => {
    const d = new Date(`${x.date}T00:00:00`);
    const day = !isNaN(d.getTime()) ? wd[d.getDay()] : '';
    const short = formatVNDate(x.date).slice(0,5);
    return day ? `${short}` : short;
  });
  const passData = (daily || []).map(x => Number(x.pass) || 0);
  const failData = (daily || []).map(x => Number(x.fail) || 0);
  const pendingData = (daily || []).map(x => Number(x.pending) || 0);
  const burningData = (daily || []).map(x => Number(x.burning) || 0);
  const maxBarValue = (daily || []).reduce((max, day) => Math.max(
    max,
    Number(day.pass) || 0,
    Number(day.fail) || 0,
    Number(day.pending) || 0,
    Number(day.burning) || 0
  ), 0);
  const axisMax = maxBarValue + (maxBarValue % 2 === 0 ? 2 : 1);

  homeChartInstance = safeDestroy(homeChartInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  window.homeChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: tl('Đạt'), data: passData, backgroundColor: '#2F9A55', hoverBackgroundColor: '#268548', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 },
        { label: tl('Không đạt'), data: failData, backgroundColor: '#D93A34', hoverBackgroundColor: '#C02E29', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 },
        { label: 'Pending', data: pendingData, backgroundColor: '#E0A20F', hoverBackgroundColor: '#C48E0C', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 },
        { label: tl('🔥 BURNING'), data: burningData, backgroundColor: '#E8751A', hoverBackgroundColor: '#C95D00', borderRadius: 3, borderSkipped: false, maxBarThickness: 22 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 11, boxHeight: 11, borderRadius: 2, useBorderRadius: true, padding: 14, font: { size: 11, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 11, family: 'Inter, sans-serif' },
          bodyFont: { size: 11, family: 'IBM Plex Mono, monospace' },
          padding: 9,
          cornerRadius: 6
        },
        datalabelsTop: true
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 9.5, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0 },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        y: {
          beginAtZero: true,
          max: axisMax,
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace', weight: '600' }, color: '#5B6772', padding: 4 },
          grid: { color: '#E6ECF1' },
          border: { display: false }
        }
      }
    },
    plugins: [chartValueLabelsPlugin]
  });
}


function renderKpiProgress(total, pass, fail, pending, burning){
  const map = [{ sel:'.home-kpi.pass', val:pass, total:total },{ sel:'.home-kpi.fail', val:fail, total:total },{ sel:'.home-kpi.pending', val:pending, total:total },{ sel:'.home-kpi.burning', val:burning, total:total },{ sel:'.home-kpi.total', val:total, total:total }];
  map.forEach(({ sel, val, total }) => {
    const card = document.querySelector(sel); if(!card) return;
    card.querySelector('.kpi-progress')?.remove();
    const rateSpan = card.querySelector('.kpi-rate, [id$="Rate"]');
    const pct = total > 0 ? Math.min(100, (Number(val) / Number(total)) * 100) : 0;
    const bar = document.createElement('div');
    bar.className = 'kpi-progress';
    bar.innerHTML = `<div class="kpi-progress-fill" style="width:${pct}%"></div>`;
    card.appendChild(bar);
    if(rateSpan && !rateSpan.classList.contains('kpi-rate')) rateSpan.classList.add('kpi-rate');
  });
}

function renderHomeDonut(total, pass, fail, pending, burning){
  const box = document.getElementById('homeDonutBox'); if(!box) return;
  // Luôn hủy instance cũ TRƯỚC khi thay innerHTML (tránh canvas orphan)
  homeDonutInstance = safeDestroy(homeDonutInstance);
  destroyChartOn('homeDonutCanvas');

  if(total === 0){
    box.innerHTML = `<div class="chart-empty-state" style="min-height:220px"><div class="ce-icon">🥧</div><div class="ce-title">Chưa có dữ liệu</div><div class="ce-desc">Biểu đồ phân bố sẽ hiển thị khi có kết quả test</div></div>`;
    return;
  }
  box.innerHTML = `<div class="home-donut-wrap"><div class="home-donut-canvas-wrap"><canvas id="homeDonutCanvas" aria-label="Phân bố kết quả"></canvas><div class="home-donut-center"><b id="homeDonutTotal">${total}</b><small>tổng</small></div></div><div class="home-donut-legend" id="homeDonutLegend"></div></div>`;
  document.getElementById('homeDonutLegend').innerHTML = [
    {label:'PASS', val:pass, color:'#2F9A55'},
    {label:'FAIL', val:fail, color:'#D93A34'},
    {label:'Pending', val:pending, color:'#E0A20F'},
    {label:tl('🔥 BURNING'), val:burning, color:'#E8751A'}
  ].map(s => `<div class="donut-item"><span class="di-dot" style="background:${s.color}"></span><span class="di-label">${s.label}</span><span class="di-value">${s.val}</span></div>`).join('');

  const canvas = document.getElementById('homeDonutCanvas');
  if(!canvas || typeof Chart === 'undefined') return;
  destroyChartOn(canvas);
  window.homeDonutInstance = new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['PASS', 'FAIL', 'Pending', tl('🔥 BURNING')],
      datasets: [{
        data: [pass, fail, pending, burning],
        backgroundColor: ['#2F9A55', '#D93A34', '#E0A20F', '#E8751A'],
        hoverBackgroundColor: ['#268548', '#C02E29', '#C48E0C', '#C95D00'],
        borderWidth: 0,
        borderRadius: 3,
        spacing: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      animation: { animateRotate: true, duration: 700 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          padding: 9,
          cornerRadius: 6,
          callbacks: {
            label: (ctx) => {
              const v = ctx.raw || 0;
              const pct = total ? ((v / total) * 100).toFixed(1) : '0.0';
              return ` ${ctx.label}: ${v} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}


// ==================== GỘP 2 NGUỒN TEST ====================
// Trả về mảng thống nhất từ cả Nhật ký test đốt và Test hàng mẫu
async function fetchAllTestsNormalized(){
  try{
    const [burnRows, sampleRows] = await Promise.all([
      fetch(`${API}/burn-tests`).then(r => r.json()).catch(() => []),
      fetch(`${API}/sample-tests`).then(r => r.json()).catch(() => [])
    ]);

    const burnList = (Array.isArray(burnRows) ? burnRows : []).map(r => ({
      source: 'burn',
      id: Number(r.Id || r.id || 0),
      po_id: Number(r.PO_Id || r.purchase_order_id || 0),
      po_number: r.po_number || r.PO_Name || '',
      customer_id: Number(r.Cus_Id || r.customer_id || 0),
      customer_name: r.customer_name || r.Cus_Name || '',
      product_code: r.Product_Code || r.product_code || '',
      test_result: String(r.Test_result || r.result || 'PENDING').toUpperCase(),
      test_date: String(r.Test_date || r.test_date || '').slice(0,10),
      start_datetime: r.Start || r.start_datetime || '',
      end_datetime: r.End || r.end_datetime || '',
      total_burn_time: r.Total_Burn_Time || r.total_burn_time || '',
      tester: r.Tester || r.tester || '',
      approver: r.Approved || r.approver || '',
      note: r.Note || r.note || '',
      log_notes: Array.isArray(r.logs) ? r.logs.map(l => l.note).filter(Boolean).join(' | ') : (r.log_notes || '')
    }));

    const sampleList = (Array.isArray(sampleRows) ? sampleRows : []).map(r => ({
      source: 'sample',
      id: Number(r.id || 0),
      po_id: Number(r.purchase_order_id || 0),
      po_number: r.po_number || '',
      customer_id: Number(r.customer_id || 0),
      customer_name: r.customer_name || '',
      product_code: r.product_name || r.size || 'Mẫu',
      test_result: String(r.test_result || 'PENDING').toUpperCase(),
      test_date: String(r.start_datetime || r.test_date || '').slice(0,10),
      start_datetime: r.start_datetime || '',
      end_datetime: r.end_datetime || '',
      total_burn_time: r.total_burn_time || '',
      tester: r.tester || '',
      approver: r.approver || '',
      note: r.note || ''
    }));

    return [...burnList, ...sampleList];
  } catch(_){
    return [];
  }
}



function buildTrendLabels(daily){
  const wd = ['CN','T2','T3','T4','T5','T6','T7'];
  return (daily || []).map(x => {
    const d = new Date(`${x.date}T00:00:00`);
    const day = !isNaN(d.getTime()) ? wd[d.getDay()] : '';
    const short = formatVNDate(x.date).slice(0,5);
    return day ? `${short} · ${day}` : short;
  });
}

function dailyPassRates(daily){
  return (daily || []).map(x => {
    const t = Number(x.total) || ((Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0));
    const p = Number(x.pass) || 0;
    return t > 0 ? Math.round((p / t) * 1000) / 10 : null;
  });
}

function renderHomeTrend(daily){
  const wrap = document.getElementById('homeTrendWrap');
  const canvas = document.getElementById('homeTrendCanvas');
  if(!wrap || !canvas || typeof Chart === 'undefined') return;

  const hasData = (daily || []).some(x => {
    const t = Number(x.total) || ((Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0));
    return t > 0;
  });

  if(!hasData){
    wrap.classList.add('has-empty');
    let emptyEl = wrap.querySelector('.chart-empty-state');
    if(!emptyEl){ emptyEl = document.createElement('div'); emptyEl.className = 'chart-empty-state'; wrap.appendChild(emptyEl); }
    emptyEl.innerHTML = `<div class="ce-icon">📈</div><div class="ce-title">Chưa có dữ liệu xu hướng</div><div class="ce-desc">Biểu đồ đường sẽ hiển thị khi có test trong 7 ngày gần nhất</div>`;
    homeTrendInstance = safeDestroy(homeTrendInstance);
    destroyChartOn(canvas);
    return;
  }
  wrap.classList.remove('has-empty');
  wrap.querySelector('.chart-empty-state')?.remove();

  const labels = buildTrendLabels(daily);
  const totals = (daily || []).map(x => Number(x.total) || ((Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0)));
  const rates = dailyPassRates(daily);
  const passCounts = (daily || []).map(x => Number(x.pass) || 0);

  homeTrendInstance = safeDestroy(homeTrendInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  // gradient under PASS rate line
  const grad = ctx.createLinearGradient(0, 0, 0, 240);
  grad.addColorStop(0, 'rgba(47,154,85,0.22)');
  grad.addColorStop(1, 'rgba(47,154,85,0.02)');

  window.homeTrendInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: tl('Tỷ lệ PASS (%)'),
          data: rates,
          yAxisID: 'yRate',
          borderColor: '#2F9A55',
          backgroundColor: grad,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#fff',
          pointBorderColor: '#2F9A55',
          pointBorderWidth: 2,
          borderWidth: 2.5,
          spanGaps: true,
          order: 1
        },
        {
          label: tl('Tổng test'),
          data: totals,
          yAxisID: 'yCount',
          borderColor: '#2178D4',
          backgroundColor: 'rgba(33,120,212,0.08)',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#2178D4',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 2,
          borderDash: [5, 4],
          order: 2
        },
        {
          label: 'PASS',
          data: passCounts,
          yAxisID: 'yCount',
          borderColor: '#5CCB7E',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#5CCB7E',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 1.75,
          order: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, boxHeight: 3, borderRadius: 2, useBorderRadius: true, padding: 14, font: { size: 11, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 12, family: 'Inter, sans-serif' },
          bodyFont: { size: 12, family: 'IBM Plex Mono, monospace' },
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label(ctx){
              const v = ctx.parsed.y;
              if(v == null) return ` ${ctx.dataset.label}: —`;
              if(ctx.dataset.yAxisID === 'yRate') return ` ${ctx.dataset.label}: ${v}%`;
              return ` ${ctx.dataset.label}: ${v}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0 },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        yRate: {
          type: 'linear',
          position: 'left',
          min: 0,
          max: 100,
          title: { display: true, text: tl('Tỷ lệ PASS %'), font: { size: 10, weight: '600' }, color: '#2F9A55' },
          ticks: { callback: v => v + '%', font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2F9A55', padding: 4 },
          grid: { color: '#E6ECF1' },
          border: { display: false }
        },
        yCount: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          title: { display: true, text: 'Số test', font: { size: 10, weight: '600' }, color: '#2178D4' },
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2178D4', padding: 4 },
          grid: { drawOnChartArea: false },
          border: { display: false }
        }
      }
    }
  });
}

function renderWeeklyTrend(daily){
  const wrap = document.getElementById('weeklyTrendWrap');
  const canvas = document.getElementById('weeklyTrendCanvas');
  if(!wrap || !canvas || typeof Chart === 'undefined') return;

  const hasData = (daily || []).some(x => Number(x.total) > 0);
  if(!hasData){
    wrap.classList.add('is-empty');
    let empty = wrap.querySelector('.weekly-empty-state');
    if(!empty){ empty = document.createElement('div'); empty.className = 'weekly-empty-state'; wrap.appendChild(empty); }
    empty.innerHTML = '<div class="we-icon">📈</div><div class="we-title">Chưa có dữ liệu xu hướng</div><div class="we-desc">Chọn khoảng thời gian có kết quả test để xem đường xu hướng.</div>';
    weeklyTrendInstance = safeDestroy(weeklyTrendInstance);
    destroyChartOn(canvas);
    return;
  }
  wrap.classList.remove('is-empty');
  wrap.querySelector('.weekly-empty-state')?.remove();

  const labels = buildTrendLabels(daily);
  const totals = (daily || []).map(x => Number(x.total) || 0);
  const rates = dailyPassRates(daily);
  const failCounts = (daily || []).map(x => Number(x.fail) || 0);

  weeklyTrendInstance = safeDestroy(weeklyTrendInstance);
  destroyChartOn(canvas);

  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, 'rgba(47,154,85,0.20)');
  grad.addColorStop(1, 'rgba(47,154,85,0.02)');

  window.weeklyTrendInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: tl('Tỷ lệ PASS (%)'),
          data: rates,
          yAxisID: 'yRate',
          borderColor: '#2F9A55',
          backgroundColor: grad,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#fff',
          pointBorderColor: '#2F9A55',
          pointBorderWidth: 2,
          borderWidth: 2.5,
          spanGaps: true
        },
        {
          label: tl('Tổng test'),
          data: totals,
          yAxisID: 'yCount',
          borderColor: '#2178D4',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#2178D4',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 2,
          borderDash: [5, 4]
        },
        {
          label: 'FAIL',
          data: failCounts,
          yAxisID: 'yCount',
          borderColor: '#D93A34',
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#D93A34',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          borderWidth: 1.75
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 12, boxHeight: 3, borderRadius: 2, useBorderRadius: true, padding: 16, font: { size: 12, family: 'Inter, sans-serif', weight: '550' }, color: '#3C454D' }
        },
        tooltip: {
          backgroundColor: 'rgba(18,26,33,.94)',
          titleFont: { size: 12, family: 'Inter, sans-serif' },
          bodyFont: { size: 12, family: 'IBM Plex Mono, monospace' },
          padding: 10,
          cornerRadius: 6,
          callbacks: {
            label(ctx){
              const v = ctx.parsed.y;
              if(v == null) return ` ${ctx.dataset.label}: —`;
              if(ctx.dataset.yAxisID === 'yRate') return ` ${ctx.dataset.label}: ${v}%`;
              return ` ${ctx.dataset.label}: ${v}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 10.5, family: 'Inter, sans-serif', weight: '600' }, color: '#4A5763', maxRotation: 0, autoSkip: true },
          border: { color: '#B8C4CE', width: 1.5 }
        },
        yRate: {
          type: 'linear',
          position: 'left',
          min: 0,
          max: 100,
          title: { display: true, text: tl('Tỷ lệ PASS %'), font: { size: 11, weight: '600' }, color: '#2F9A55' },
          ticks: { callback: v => v + '%', font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2F9A55' },
          grid: { color: '#E6ECF1' },
          border: { display: false }
        },
        yCount: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          title: { display: true, text: tl('Số lượng'), font: { size: 11, weight: '600' }, color: '#2178D4' },
          ticks: { precision: 0, font: { size: 10, family: 'IBM Plex Mono, monospace' }, color: '#2178D4' },
          grid: { drawOnChartArea: false },
          border: { display: false }
        }
      }
    }
  });
}

async function loadHomeDashboard(){
  if(homeDashboardLoading) return; homeDashboardLoading = true;
  try{
    const end = new Date(), start = new Date(end); start.setDate(end.getDate() - 6);
    const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const from = iso(start), to = iso(end);

    const [allTests, pos, prodRes] = await Promise.all([
      fetchAllTestsNormalized(),
      fetch(`${API}/pos`).then(r => r.json()).catch(() => []),
      fetch(`${API}/products`).then(r => r.json()).catch(() => [])
    ]);

    // Tính KPI trên toàn bộ
    const total = allTests.length;
    const pass = allTests.filter(t => t.test_result === 'PASS').length;
    const fail = allTests.filter(t => t.test_result === 'FAIL').length;
    const pending = allTests.filter(t => t.test_result === 'PENDING').length;
    const burning = allTests.filter(t => t.test_result === 'BURNING').length;

    // Chỉ hiển thị trạng thái rỗng khi chưa có test nào. Giá trị FAIL/PASS/Pending = 0
    // vẫn là số liệu hợp lệ và cần hiển thị 0 thay vì biểu tượng trạng thái rỗng.
    const setKpi = (id, val) => { const el = document.getElementById(id); if(!el) return; el.textContent = val; const card = el.closest('.home-kpi'); if(card) card.classList.toggle('is-empty', total === 0); };
    setKpi('homeTotal', total); setKpi('homePass', pass); setKpi('homeFail', fail); setKpi('homePending', pending); setKpi('homeBurning', burning);
    document.getElementById('homePassRate').textContent = `Tỷ lệ: ${homePct(pass, total)}`;
    document.getElementById('homeFailRate').textContent = `Tỷ lệ: ${homePct(fail, total)}`;
    document.getElementById('homePendingRate').textContent = `Tỷ lệ: ${homePct(pending, total)}`;
    document.getElementById('homeBurningRate').textContent = `Tỷ lệ: ${homePct(burning, total)}`;
    document.getElementById('homeTotalSub').textContent = `${pos.length || 0} PO đang quản lý`;
    document.getElementById('homeDateLabel').textContent = `Tình hình hệ thống · ${formatVNDate(from)} — ${formatVNDate(to)}`;
    document.getElementById('homeChartRange').textContent = `${formatVNDate(from)} — ${formatVNDate(to)}`;
    renderKpiProgress(total, pass, fail, pending, burning);

    const syncEl = document.getElementById('homeLastSync');
    if(syncEl){ const now = new Date(); const pad = n => String(n).padStart(2,'0'); syncEl.textContent = `Cập nhật lúc ${pad(now.getHours())}:${pad(now.getMinutes())} · ${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()}`; }

    // Lọc 7 ngày + tính daily
    const fromT = `${from}T00:00:00`;
    const toT = `${to}T23:59:59`;
    const recent7d = allTests.filter(t => {
      const d = String(t.test_date || '').slice(0,10);
      return d >= from && d <= to;
    });

    // Tính daily
    const dayMap = {};
    for(let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)){
      const isoD = iso(d);
      dayMap[isoD] = { date: isoD, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
    }
    recent7d.forEach(t => {
      const d = t.test_date;
      if(!d) return;
      if(!dayMap[d]) dayMap[d] = { date: d, total: 0, pass: 0, fail: 0, pending: 0, burning: 0 };
      const x = dayMap[d];
      x.total++;
      if(t.test_result === 'PASS') x.pass++;
      else if(t.test_result === 'FAIL') x.fail++;
      else if(t.test_result === 'BURNING') x.burning++;
      else x.pending++;
    });
    const daily = Object.values(dayMap).sort((a,b) => a.date.localeCompare(b.date));

    // Mini strip
    document.getElementById('mini7dTotal').textContent = recent7d.length;
    document.getElementById('miniPoCount').textContent = pos.length || 0;
    document.getElementById('miniProdCount').textContent = Array.isArray(prodRes) ? prodRes.length : 0;
    document.getElementById('miniPassRate').textContent = total ? `${((pass/total)*100).toFixed(0)}%` : '0%';

    // Chart
    const chartWrap = document.getElementById('homeChartWrap');
    if(total === 0){
      chartWrap.classList.add('has-empty');
      let emptyEl = chartWrap.querySelector('.chart-empty-state');
      if(!emptyEl){ emptyEl = document.createElement('div'); emptyEl.className = 'chart-empty-state'; chartWrap.appendChild(emptyEl); }
      emptyEl.innerHTML = `<div class="ce-icon">📊</div><div class="ce-title">Chưa có dữ liệu test</div><div class="ce-desc">Hãy nhập hoặc import dữ liệu để xem biểu đồ</div><a class="ce-cta" href="#" onclick="switchView('tests');return false">＋ Nhập test đầu tiên</a>`;
      homeChartInstance = safeDestroy(homeChartInstance);
      destroyChartOn('homeChartCanvas');
    } else {
      chartWrap.classList.remove('has-empty');
      const emptyEl = chartWrap.querySelector('.chart-empty-state'); if(emptyEl) emptyEl.remove();
      renderHomeChart(daily);
    }
    renderHomeDonut(total, pass, fail, pending, burning);
    renderHomeTrend(daily);
    const trendRangeEl = document.getElementById('homeTrendRange');
    if(trendRangeEl){
      const has7 = daily.some(x => (Number(x.total)||0) > 0 || (Number(x.pass)||0)+(Number(x.fail)||0)+(Number(x.pending)||0)+(Number(x.burning)||0) > 0);
      trendRangeEl.textContent = has7 ? 'Tỷ lệ PASS & số lượng test theo ngày' : 'Chưa có dữ liệu 7 ngày gần nhất';
    }

    // Test gần đây (8 mới nhất)
    const recentBody = document.getElementById('homeRecentBody');
    const sorted = [...allTests].sort((a,b) => {
      const da = a.start_datetime || a.test_date || '';
      const db = b.start_datetime || b.test_date || '';
      return String(db).localeCompare(String(da));
    });
    if(sorted.length === 0){
      recentBody.innerHTML = `<tr><td colspan="7"><div class="table-empty-state"><div class="te-icon">📋</div><div class="te-title">Chưa có bản ghi test nào</div><div class="te-desc">Bắt đầu bằng cách nhập kết quả test</div></div></td></tr>`;
    } else {
      const recent = sorted.slice(0, 8);
      recentBody.innerHTML = recent.map(r => {
        const badge = r.source === 'sample'
          ? '<span class="src-badge sample">🕯️ Mẫu</span>'
          : '<span class="src-badge burn">🔥 Đốt</span>';
        const link = r.source === 'sample'
          ? `onclick="openSamplePhotoViewer(${r.id});return false"`
          : `onclick="editRow(${r.id});return false"`;
        return `<tr>
          <td>${homeEscape(formatVNDate(r.test_date))}</td>
          <td>${homeEscape(r.po_number || '—')}</td>
          <td class="left">
            <span class="home-link-wrap">
              <a class="home-link home-recent-link" href="#" data-id="${r.id}" data-source="${r.source || 'burn'}" ${link}>${homeEscape(r.product_code || '—')}</a>
              <span class="home-link-thumb"><img src="" data-home-preview="${r.id}" alt="Preview ${homeEscape(r.product_code || 'mã hàng')}" onerror="this.parentElement.style.display='none'"></span>
            </span>
          </td>
          <td class="left">${homeEscape(r.customer_name || '—')}</td>
          <td class="mono">${homeEscape(r.total_burn_time || '—')}</td>
          <td>${badge}</td>
          <td>${homeStatus(r.test_result)}</td>
        </tr>`;
      }).join('');
    }

    // Tổng quan theo PO
    const poMap = {};
    allTests.forEach(r => {
      const id = r.po_id || 0;
      const name = r.po_number || `PO #${id}`;
      if(!poMap[id]) poMap[id] = { name, total:0, pass:0, fail:0, pending:0, burning:0, last:'' };
      const x = poMap[id]; x.total++;
      if(r.test_result === 'PASS') x.pass++; else if(r.test_result === 'FAIL') x.fail++; else if(r.test_result === 'BURNING') x.burning++; else x.pending++;
      if(String(r.test_date) > String(x.last)) x.last = r.test_date;
    });
    const poRows = Object.values(poMap).sort((a,b) => String(b.last).localeCompare(String(a.last))).slice(0, 10);
    document.getElementById('homePoBody').innerHTML = poRows.length
      ? poRows.map(x => `<tr><td class="left"><b>${homeEscape(x.name)}</b></td><td>${x.total}</td><td style="color:#329b58;font-weight:600">${x.pass}</td><td style="color:#e33f3c;font-weight:600">${x.fail}</td><td>${homePct(x.pass,x.total)}</td></tr>`).join('')
      : `<tr><td colspan="5"><div class="table-empty-state" style="padding:22px"><div class="te-icon" style="font-size:28px">📦</div><div class="te-desc">Chưa có PO nào có test</div></div></td></tr>`;

    // Alerts
    const alerts = [];
    if(pending) alerts.push(`<div class="home-alert warn"><div class="aicon">◷</div><div><b>${pending} test đang Pending</b><span>Cần hoàn thành và cập nhật kết quả.</span></div></div>`);
    if(fail) alerts.push(`<div class="home-alert fail"><div class="aicon">✕</div><div><b>${fail} test Không đạt</b><span>Kiểm tra nguyên nhân và xử lý CAPA nếu cần.</span></div></div>`);
    if(!pending && !fail && total > 0) alerts.push(`<div class="home-alert info"><div class="aicon">✓</div><div><b>Không có cảnh báo tồn đọng</b><span>Tất cả kết quả hiện tại đang được kiểm soát.</span></div></div>`);
    if(total === 0) alerts.push(`<div class="home-alert info"><div class="aicon">i</div><div><b>Chưa có dữ liệu test</b><span>Hãy nhập hoặc import dữ liệu để bắt đầu.</span></div></div>`);
    const alertBox = document.getElementById('homeAlerts');
    if(alertBox) alertBox.innerHTML = alerts.join('');
  }catch(err){
    console.error('Home dashboard:', err);
    const errBox = document.getElementById('homeAlerts');
    if(errBox) errBox.innerHTML = `<div class="home-alert fail"><div class="aicon">!</div><div><b>Không tải được Dashboard</b><span>${homeEscape(err.message)}</span></div></div>`;
    const syncEl = document.getElementById('homeLastSync');
    if(syncEl) syncEl.textContent = 'Không tải được Dashboard: ' + (err && err.message ? err.message : 'lỗi không xác định');
  } finally { homeDashboardLoading = false; }
} 	

