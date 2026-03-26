// === データ管理 ===
const STORAGE_KEY = 'ai-calendar-events';

function loadEvents() {
  const data = localStorage.getItem(STORAGE_KEY);
  return data ? JSON.parse(data) : [];
}

function saveEvents(events) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

let events = loadEvents();
let currentCalendarView = 'month';
let currentCalendarDate = new Date();

// === 初期化 ===
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  renderAll();
  loadSampleDataIfEmpty();
});

// === タブ切り替え ===
function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
    });
  });
}

// === レンダリング ===
function renderAll() {
  renderTimeline('interest');
  renderTimeline('email');
  renderTimeline('line');
  renderCalendar();
  updateBadges();
}

function updateBadges() {
  const sources = { interest: 0, email: 0, line: 0, confirmed: 0 };
  events.forEach(e => {
    if (e.status === 'confirmed') {
      sources.confirmed++;
    } else {
      sources[e.source]++;
    }
  });
  Object.keys(sources).forEach(key => {
    const badge = document.getElementById('badge-' + key);
    badge.textContent = sources[key];
    badge.dataset.count = sources[key];
    badge.style.display = sources[key] > 0 ? 'flex' : 'none';
  });
}

function getSourceIcon(source) {
  const icons = { interest: '🌐', email: '📩', line: '💬' };
  return icons[source] || '📅';
}

function getSourceClass(source) {
  const classes = { interest: 'source-interest', email: 'source-email', line: 'source-line' };
  return classes[source] || '';
}

function formatDateTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = d.getHours().toString().padStart(2, '0');
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  return `${month}/${day}（${weekdays[d.getDay()]}）${hours}:${minutes}`;
}

function formatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}

// === タイムライン描画 ===
function renderTimeline(source) {
  const container = document.getElementById('timeline-' + source);
  const emptyState = document.getElementById('empty-' + source);
  const items = events
    .filter(e => e.source === source && e.status !== 'confirmed')
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  if (items.length === 0) {
    container.innerHTML = '';
    emptyState.style.display = 'block';
    return;
  }

  emptyState.style.display = 'none';
  container.innerHTML = items.map(ev => `
    <div class="event-card ${getSourceClass(source)}" onclick="openDetail('${ev.id}')">
      <div class="event-card-header">
        <div class="event-card-title">${escapeHtml(ev.title)}</div>
        <div class="event-source-icon">${getSourceIcon(ev.source)}</div>
      </div>
      <div class="event-card-meta">
        <span>📅 ${formatDateTime(ev.start)}${ev.end ? ' 〜 ' + formatTime(ev.end) : ''}</span>
        ${ev.location ? `<span>📍 ${escapeHtml(ev.location)}</span>` : ''}
        ${ev.price ? `<span>💰 ${escapeHtml(ev.price)}</span>` : ''}
        ${ev.deadline ? `<span>⏰ 〆 ${formatDateTime(ev.deadline)}</span>` : ''}
      </div>
      <div class="event-card-actions">
        <button class="btn-confirm" onclick="event.stopPropagation(); confirmEvent('${ev.id}')">✅ 確定する</button>
        <button class="btn-delete" onclick="event.stopPropagation(); deleteEvent('${ev.id}')">削除</button>
      </div>
    </div>
  `).join('');
}

// === カレンダー描画 ===
function renderCalendar() {
  if (currentCalendarView === 'month') {
    renderMonthView();
  } else {
    renderWeekView();
  }
}

function renderMonthView() {
  const container = document.getElementById('calendar-view');
  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();

  document.getElementById('calendar-title').textContent =
    `${year}年 ${month + 1}月`;

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - startDate.getDay());

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const confirmedEvents = events.filter(e => e.status === 'confirmed');
  const dayHeaders = ['日', '月', '火', '水', '木', '金', '土'];

  let html = '<div class="month-grid">';
  dayHeaders.forEach(d => {
    html += `<div class="day-header">${d}</div>`;
  });

  const current = new Date(startDate);
  for (let i = 0; i < 42; i++) {
    const dateStr = current.toISOString().split('T')[0];
    const isOther = current.getMonth() !== month;
    const isToday = current.getTime() === today.getTime();
    const dayEvents = confirmedEvents.filter(e => {
      const eDate = new Date(e.start).toISOString().split('T')[0];
      return eDate === dateStr;
    });

    html += `<div class="day-cell${isOther ? ' other-month' : ''}${isToday ? ' today' : ''}">`;
    html += `<div class="day-number">${current.getDate()}</div>`;
    dayEvents.forEach(ev => {
      html += `<div class="day-event" onclick="openDetail('${ev.id}')" title="${escapeHtml(ev.title)}">
        ${getSourceIcon(ev.source)} ${escapeHtml(ev.title)}
      </div>`;
    });
    html += '</div>';
    current.setDate(current.getDate() + 1);
  }

  html += '</div>';
  container.innerHTML = html;
}

function renderWeekView() {
  const container = document.getElementById('calendar-view');
  const weekStart = new Date(currentCalendarDate);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);

  const startMonth = weekStart.getMonth() + 1;
  const endMonth = weekEnd.getMonth() + 1;
  const title = startMonth === endMonth
    ? `${weekStart.getFullYear()}年 ${startMonth}月 第${Math.ceil(weekStart.getDate() / 7)}週`
    : `${startMonth}月${weekStart.getDate()}日 〜 ${endMonth}月${weekEnd.getDate()}日`;
  document.getElementById('calendar-title').textContent = title;

  const confirmedEvents = events.filter(e => e.status === 'confirmed');
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

  let html = '<div class="week-grid">';

  for (let i = 0; i < 7; i++) {
    const day = new Date(weekStart);
    day.setDate(day.getDate() + i);
    const dateStr = day.toISOString().split('T')[0];
    const isToday = day.getTime() === today.getTime();
    const dayEvents = confirmedEvents.filter(e => {
      return new Date(e.start).toISOString().split('T')[0] === dateStr;
    }).sort((a, b) => new Date(a.start) - new Date(b.start));

    html += `<div class="week-day-row">`;
    html += `<div class="week-day-header${isToday ? ' today' : ''}">
      ${day.getMonth() + 1}/${day.getDate()}（${weekdays[day.getDay()]}）${isToday ? ' — 今日' : ''}
    </div>`;

    if (dayEvents.length === 0) {
      html += `<div class="week-no-events">予定なし</div>`;
    } else {
      dayEvents.forEach(ev => {
        html += `<div class="week-event-item" onclick="openDetail('${ev.id}')">
          <span class="week-event-time">${formatTime(ev.start)}${ev.end ? ' - ' + formatTime(ev.end) : ''}</span>
          <span class="event-source-icon">${getSourceIcon(ev.source)}</span>
          <span class="week-event-title">${escapeHtml(ev.title)}</span>
        </div>`;
      });
    }
    html += '</div>';
  }

  html += '</div>';
  container.innerHTML = html;
}

function switchCalendarView(view) {
  currentCalendarView = view;
  document.querySelectorAll('.view-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  renderCalendar();
}

function navigateCalendar(direction) {
  if (currentCalendarView === 'month') {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() + direction);
  } else {
    currentCalendarDate.setDate(currentCalendarDate.getDate() + (direction * 7));
  }
  renderCalendar();
}

function navigateToToday() {
  currentCalendarDate = new Date();
  renderCalendar();
}

// === イベント操作 ===
function confirmEvent(id) {
  const ev = events.find(e => e.id === id);
  if (ev) {
    ev.status = 'confirmed';
    saveEvents(events);
    renderAll();
    showToast('✅ 確定予定に移動しました');
  }
}

function unconfirmEvent(id) {
  const ev = events.find(e => e.id === id);
  if (ev) {
    ev.status = 'pending';
    saveEvents(events);
    renderAll();
    closeDetailModal();
    showToast('↩️ 未確定に戻しました');
  }
}

function deleteEvent(id) {
  if (!confirm('この予定を削除しますか？')) return;
  events = events.filter(e => e.id !== id);
  saveEvents(events);
  renderAll();
  closeDetailModal();
  showToast('🗑️ 削除しました');
}

// === モーダル: 追加 ===
function openAddModal(source) {
  document.getElementById('form-source').value = source;
  document.getElementById('form-edit-id').value = '';
  document.getElementById('modal-title').textContent =
    `${getSourceIcon(source)} イベント追加`;
  document.getElementById('addForm').reset();
  document.getElementById('addModal').classList.add('open');
}

function closeAddModal() {
  document.getElementById('addModal').classList.remove('open');
}

function openEditModal(id) {
  const ev = events.find(e => e.id === id);
  if (!ev) return;

  document.getElementById('form-source').value = ev.source;
  document.getElementById('form-edit-id').value = ev.id;
  document.getElementById('modal-title').textContent = '✏️ イベント編集';
  document.getElementById('form-title').value = ev.title || '';
  document.getElementById('form-start').value = ev.start || '';
  document.getElementById('form-end').value = ev.end || '';
  document.getElementById('form-location').value = ev.location || '';
  document.getElementById('form-price').value = ev.price || '';
  document.getElementById('form-deadline').value = ev.deadline || '';
  document.getElementById('form-url').value = ev.url || '';
  document.getElementById('form-memo').value = ev.memo || '';

  closeDetailModal();
  document.getElementById('addModal').classList.add('open');
}

function handleAddEvent(e) {
  e.preventDefault();

  const editId = document.getElementById('form-edit-id').value;
  const data = {
    source: document.getElementById('form-source').value,
    title: document.getElementById('form-title').value,
    start: document.getElementById('form-start').value,
    end: document.getElementById('form-end').value,
    location: document.getElementById('form-location').value,
    price: document.getElementById('form-price').value,
    deadline: document.getElementById('form-deadline').value,
    url: document.getElementById('form-url').value,
    memo: document.getElementById('form-memo').value,
  };

  if (editId) {
    const ev = events.find(e => e.id === editId);
    if (ev) {
      Object.assign(ev, data);
      showToast('✏️ 更新しました');
    }
  } else {
    events.push({
      id: generateId(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      ...data,
    });
    showToast('✅ 追加しました');
  }

  saveEvents(events);
  closeAddModal();
  renderAll();
}

// === モーダル: 詳細 ===
function openDetail(id) {
  const ev = events.find(e => e.id === id);
  if (!ev) return;

  document.getElementById('detail-title').textContent =
    `${getSourceIcon(ev.source)} ${ev.title}`;

  let html = '';

  html += detailSection('日時',
    formatDateTime(ev.start) + (ev.end ? ` 〜 ${formatDateTime(ev.end)}` : ''));

  if (ev.location) {
    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.location)}`;
    html += detailSection('場所',
      `${escapeHtml(ev.location)} <a href="${mapUrl}" target="_blank">📍地図</a>`);
  }

  if (ev.price) html += detailSection('料金', escapeHtml(ev.price));
  if (ev.deadline) html += detailSection('申込期限', formatDateTime(ev.deadline));
  if (ev.url) html += detailSection('URL', `<a href="${escapeHtml(ev.url)}" target="_blank">${escapeHtml(ev.url)}</a>`);
  if (ev.memo) html += detailSection('メモ', escapeHtml(ev.memo).replace(/\n/g, '<br>'));

  html += detailSection('情報元', `${getSourceIcon(ev.source)} ${getSourceLabel(ev.source)}`);
  html += detailSection('ステータス', ev.status === 'confirmed' ? '✅ 確定' : '🔍 検討中');

  html += '<div class="detail-actions">';
  if (ev.status === 'confirmed') {
    html += `<button class="btn-back-to-pending" onclick="unconfirmEvent('${ev.id}')">↩️ 未確定に戻す</button>`;
  } else {
    html += `<button class="btn-to-confirmed" onclick="confirmEvent('${ev.id}'); closeDetailModal();">✅ 確定する</button>`;
  }
  html += `<button class="btn-edit" onclick="openEditModal('${ev.id}')">✏️ 編集</button>`;
  html += `<button class="btn-detail-delete" onclick="deleteEvent('${ev.id}')">🗑️ 削除</button>`;
  html += '</div>';

  document.getElementById('detail-content').innerHTML = html;
  document.getElementById('detailModal').classList.add('open');
}

function closeDetailModal() {
  document.getElementById('detailModal').classList.remove('open');
}

function detailSection(label, value) {
  return `<div class="detail-section">
    <div class="detail-label">${label}</div>
    <div class="detail-value">${value}</div>
  </div>`;
}

function getSourceLabel(source) {
  const labels = {
    interest: 'AI（Web/SNS自動収集）',
    email: 'メール',
    line: 'LINE'
  };
  return labels[source] || source;
}

// === ユーティリティ ===
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function showToast(message) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

// === AI抽出モーダル ===
let extractedResults = [];
let pdfFileData = null;

function openExtractModal() {
  document.getElementById('extractModal').classList.add('open');
  document.getElementById('extract-input-area').style.display = 'block';
  document.getElementById('extract-results').style.display = 'none';
  document.getElementById('extract-text').value = '';
  document.getElementById('pdf-status').textContent = '';
  document.getElementById('btn-extract-pdf').style.display = 'none';
  pdfFileData = null;
}

function closeExtractModal() {
  document.getElementById('extractModal').classList.remove('open');
}

function switchExtractMode(mode) {
  document.querySelectorAll('.extract-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.mode === mode);
  });
  document.querySelectorAll('.extract-mode').forEach(m => m.classList.remove('active'));
  document.getElementById('mode-' + mode).classList.add('active');
}

// テキスト抽出
function handleExtractText() {
  const text = document.getElementById('extract-text').value.trim();
  if (!text) {
    showToast('テキストを入力してください');
    return;
  }

  const source = document.getElementById('extract-source').value;
  const results = Extractor.extract(text);

  if (results.length === 0) {
    showToast('日時情報が見つかりませんでした');
    return;
  }

  results.forEach(r => r.source = source);
  showExtractResults(results);
}

// PDF ドロップ・選択
document.addEventListener('DOMContentLoaded', () => {
  const dropZone = document.getElementById('pdfDropZone');
  if (!dropZone) return;

  dropZone.addEventListener('click', () => {
    document.getElementById('pdfFileInput').click();
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') {
      loadPdfFile(file);
    } else {
      showToast('PDFファイルを選択してください');
    }
  });
});

function handlePdfSelect(e) {
  const file = e.target.files[0];
  if (file) loadPdfFile(file);
}

async function loadPdfFile(file) {
  const status = document.getElementById('pdf-status');
  status.textContent = `📄 ${file.name} を読み込み中...`;
  status.className = 'pdf-status';

  try {
    const text = await Extractor.extractPdfText(file);
    pdfFileData = text;
    status.textContent = `✅ ${file.name} — テキスト抽出完了（${text.length}文字）`;
    document.getElementById('btn-extract-pdf').style.display = 'block';
  } catch (err) {
    status.textContent = `❌ 読み込みエラー: ${err.message}`;
    status.className = 'pdf-status error';
    pdfFileData = null;
  }
}

async function handleExtractPdf() {
  if (!pdfFileData) {
    showToast('まずPDFを読み込んでください');
    return;
  }

  const results = Extractor.extract(pdfFileData);

  if (results.length === 0) {
    showToast('日時情報が見つかりませんでした');
    return;
  }

  results.forEach(r => r.source = 'email');
  showExtractResults(results);
}

// 抽出結果の表示
function showExtractResults(results) {
  extractedResults = results;
  document.getElementById('extract-input-area').style.display = 'none';
  document.getElementById('extract-results').style.display = 'block';

  const list = document.getElementById('extracted-events-list');
  list.innerHTML = results.map((ev, i) => `
    <div class="extracted-event-card" id="extracted-${i}">
      <h5>${getSourceIcon(ev.source)} 抽出結果 ${results.length > 1 ? '#' + (i + 1) : ''}</h5>
      <div class="extracted-field">
        <label>タイトル</label>
        <input type="text" id="ext-title-${i}" value="${escapeAttr(ev.title)}">
      </div>
      <div class="extracted-field">
        <label>開始日時</label>
        <input type="datetime-local" id="ext-start-${i}" value="${ev.start || ''}">
      </div>
      <div class="extracted-field">
        <label>終了日時</label>
        <input type="datetime-local" id="ext-end-${i}" value="${ev.end || ''}">
      </div>
      <div class="extracted-field">
        <label>場所</label>
        <input type="text" id="ext-location-${i}" value="${escapeAttr(ev.location)}">
      </div>
      <div class="extracted-field">
        <label>料金</label>
        <input type="text" id="ext-price-${i}" value="${escapeAttr(ev.price)}">
      </div>
      <div class="extracted-field">
        <label>URL</label>
        <input type="text" id="ext-url-${i}" value="${escapeAttr(ev.url)}">
      </div>
      <button class="btn-add-single" onclick="addSingleExtracted(${i}, this)">✅ この予定を追加</button>
    </div>
  `).join('');
}

function addSingleExtracted(index, btn) {
  const ev = readExtractedFields(index);
  if (!ev.title || !ev.start) {
    showToast('タイトルと開始日時は必須です');
    return;
  }
  events.push({
    id: generateId(),
    status: 'pending',
    createdAt: new Date().toISOString(),
    ...ev,
  });
  saveEvents(events);
  renderAll();
  btn.disabled = true;
  btn.textContent = '✅ 追加済み';
  showToast(`「${ev.title}」を追加しました`);
}

function addAllExtracted() {
  let added = 0;
  for (let i = 0; i < extractedResults.length; i++) {
    const btn = document.querySelector(`#extracted-${i} .btn-add-single`);
    if (btn && btn.disabled) continue; // 既に追加済み
    const ev = readExtractedFields(i);
    if (!ev.title || !ev.start) continue;
    events.push({
      id: generateId(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      ...ev,
    });
    if (btn) {
      btn.disabled = true;
      btn.textContent = '✅ 追加済み';
    }
    added++;
  }
  saveEvents(events);
  renderAll();
  showToast(`${added}件 追加しました`);
}

function readExtractedFields(i) {
  return {
    source: extractedResults[i].source,
    title: document.getElementById(`ext-title-${i}`).value,
    start: document.getElementById(`ext-start-${i}`).value,
    end: document.getElementById(`ext-end-${i}`).value,
    location: document.getElementById(`ext-location-${i}`).value,
    price: document.getElementById(`ext-price-${i}`).value,
    url: document.getElementById(`ext-url-${i}`).value,
    memo: '',
    deadline: '',
  };
}

function backToInput() {
  document.getElementById('extract-input-area').style.display = 'block';
  document.getElementById('extract-results').style.display = 'none';
}

function escapeAttr(str) {
  if (!str) return '';
  return str.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// === サンプルデータ ===
function loadSampleDataIfEmpty() {
  if (events.length > 0) return;

  const today = new Date();
  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  function makeDate(dayOffset, hour, minute) {
    const dt = new Date(y, m, d + dayOffset, hour, minute);
    // datetime-local format: YYYY-MM-DDTHH:mm
    return dt.getFullYear() + '-' +
      String(dt.getMonth() + 1).padStart(2, '0') + '-' +
      String(dt.getDate()).padStart(2, '0') + 'T' +
      String(dt.getHours()).padStart(2, '0') + ':' +
      String(dt.getMinutes()).padStart(2, '0');
  }

  events = [
    {
      id: generateId(),
      source: 'interest',
      status: 'pending',
      title: '茶器の特別展示 — 東京国立博物館',
      start: makeDate(3, 10, 0),
      end: makeDate(3, 17, 0),
      location: '東京国立博物館 本館',
      price: '¥1,000',
      url: 'https://example.com/exhibition',
      memo: '各流派の名品が一堂に。会期は2週間。',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'interest',
      status: 'pending',
      title: '大衆茶会 in 上野公園',
      start: makeDate(7, 11, 0),
      end: makeDate(7, 16, 0),
      location: '上野公園 不忍池畔',
      price: '無料（お茶代500円）',
      url: 'https://example.com/chakai',
      memo: 'いろんな流派が参加する珍しい大衆向け茶会',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'email',
      status: 'pending',
      title: '社内研修「AI活用基礎」',
      start: makeDate(5, 14, 0),
      end: makeDate(5, 17, 0),
      location: '本社 8F 大会議室',
      price: '',
      deadline: makeDate(2, 23, 59),
      memo: 'PDFで案内あり。申込必須。',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'email',
      status: 'pending',
      title: '交通費申請〆切',
      start: makeDate(4, 0, 0),
      end: '',
      location: '',
      price: '',
      deadline: makeDate(4, 17, 0),
      memo: '3月分の交通費精算',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'line',
      status: 'pending',
      title: '飲み会 @ 新宿',
      start: makeDate(6, 19, 0),
      end: makeDate(6, 22, 0),
      location: '新宿 居酒屋やまと',
      memo: '田中さん・佐藤さんと。幹事は田中さん。',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'line',
      status: 'pending',
      title: '映画観に行く',
      start: makeDate(10, 13, 0),
      end: makeDate(10, 16, 0),
      location: 'TOHOシネマズ 池袋',
      memo: '鈴木さんと。作品は未定。',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'interest',
      status: 'confirmed',
      title: 'タカテク勉強会 #42',
      start: makeDate(2, 18, 30),
      end: makeDate(2, 20, 30),
      location: '本社 6F セミナールーム',
      url: 'https://example.com/takatech',
      memo: 'テーマ: 生成AIの社内活用事例',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId(),
      source: 'email',
      status: 'confirmed',
      title: '歯医者',
      start: makeDate(1, 10, 30),
      end: makeDate(1, 11, 30),
      location: '駅前デンタルクリニック',
      memo: '定期検診',
      createdAt: new Date().toISOString(),
    },
  ];

  saveEvents(events);
  renderAll();
}
