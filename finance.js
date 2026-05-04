'use strict';

// ===== STATE =====
const state = {
  transactions: [],
  viewDate: new Date(2026, 4, 1), // May 2026
  activeView: 'dashboard',
  editingId: null,
  activeType: 'expense',
};

const CATEGORIES = {
  expense: ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Lazer', 'Educação', 'Roupas', 'Assinaturas', 'Mercado', 'Restaurante', 'Outros'],
  income:  ['Salário', 'Freelance', 'Investimentos', 'Aluguel recebido', 'Presente', 'Reembolso', 'Outros'],
};

const CAT_COLORS = {
  'Alimentação':       '#e63946',
  'Transporte':        '#2a9d8f',
  'Moradia':           '#e9c46a',
  'Saúde':             '#f4a261',
  'Lazer':             '#a8dadc',
  'Educação':          '#457b9d',
  'Roupas':            '#e76f51',
  'Assinaturas':       '#6d6875',
  'Mercado':           '#b5838d',
  'Restaurante':       '#ffb703',
  'Outros':            '#6c757d',
  'Salário':           '#4caf50',
  'Freelance':         '#81c784',
  'Investimentos':     '#a5d6a7',
  'Aluguel recebido':  '#26a69a',
  'Presente':          '#80cbc4',
  'Reembolso':         '#b2dfdb',
};

const MONTH_LABELS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

// ===== CHARTS =====
const charts = {};

// ===== INIT =====
function init() {
  loadFromStorage();
  setupListeners();
  seedDemoData();
  updateMonthDisplay();
  populateCategorySelect('expense');
  document.getElementById('txDate').value = todayStr();
  render();
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

// ===== STORAGE =====
function loadFromStorage() {
  try {
    const saved = localStorage.getItem('ff_transactions');
    if (saved) state.transactions = JSON.parse(saved);
  } catch (_) { state.transactions = []; }
}

function saveToStorage() {
  localStorage.setItem('ff_transactions', JSON.stringify(state.transactions));
}

// ===== DEMO DATA (only if empty) =====
function seedDemoData() {
  if (state.transactions.length > 0) return;

  const now = new Date(2026, 4, 1); // May 2026 base
  const demo = [
    // May 2026
    { type: 'income',  description: 'Salário',            amount: 4500,  category: 'Salário',      date: '2026-05-05', note: '' },
    { type: 'expense', description: 'Aluguel',            amount: 1200,  category: 'Moradia',      date: '2026-05-07', note: '' },
    { type: 'expense', description: 'Mercado da semana',  amount: 380,   category: 'Mercado',      date: '2026-05-08', note: '' },
    { type: 'expense', description: 'Uber',               amount: 42.5,  category: 'Transporte',   date: '2026-05-09', note: '' },
    { type: 'expense', description: 'Netflix',            amount: 39.9,  category: 'Assinaturas',  date: '2026-05-10', note: '' },
    { type: 'expense', description: 'Almoço com amigos',  amount: 95,    category: 'Restaurante',  date: '2026-05-11', note: '' },
    { type: 'expense', description: 'Academia',           amount: 120,   category: 'Saúde',        date: '2026-05-12', note: '' },
    { type: 'income',  description: 'Freelance design',   amount: 800,   category: 'Freelance',    date: '2026-05-14', note: '' },
    { type: 'expense', description: 'Farmácia',           amount: 65,    category: 'Saúde',        date: '2026-05-15', note: '' },
    { type: 'expense', description: 'Combustível',        amount: 180,   category: 'Transporte',   date: '2026-05-16', note: '' },
    { type: 'expense', description: 'Roupa nova',         amount: 210,   category: 'Roupas',       date: '2026-05-18', note: '' },
    { type: 'expense', description: 'Spotify',            amount: 21.9,  category: 'Assinaturas',  date: '2026-05-19', note: '' },
    { type: 'expense', description: 'Jantar fora',        amount: 130,   category: 'Restaurante',  date: '2026-05-20', note: '' },
    // Apr 2026
    { type: 'income',  description: 'Salário',            amount: 4500,  category: 'Salário',      date: '2026-04-05', note: '' },
    { type: 'expense', description: 'Aluguel',            amount: 1200,  category: 'Moradia',      date: '2026-04-07', note: '' },
    { type: 'expense', description: 'Mercado',            amount: 420,   category: 'Mercado',      date: '2026-04-09', note: '' },
    { type: 'expense', description: 'Uber',               amount: 55,    category: 'Transporte',   date: '2026-04-10', note: '' },
    { type: 'expense', description: 'Restaurante',        amount: 85,    category: 'Restaurante',  date: '2026-04-12', note: '' },
    { type: 'expense', description: 'Netflix',            amount: 39.9,  category: 'Assinaturas',  date: '2026-04-14', note: '' },
    { type: 'expense', description: 'Médico',             amount: 200,   category: 'Saúde',        date: '2026-04-16', note: '' },
    { type: 'income',  description: 'Freelance',          amount: 600,   category: 'Freelance',    date: '2026-04-20', note: '' },
    // Mar 2026
    { type: 'income',  description: 'Salário',            amount: 4500,  category: 'Salário',      date: '2026-03-05', note: '' },
    { type: 'expense', description: 'Aluguel',            amount: 1200,  category: 'Moradia',      date: '2026-03-07', note: '' },
    { type: 'expense', description: 'Mercado',            amount: 360,   category: 'Mercado',      date: '2026-03-09', note: '' },
    { type: 'expense', description: 'Transporte',         amount: 90,    category: 'Transporte',   date: '2026-03-11', note: '' },
    { type: 'expense', description: 'Cinema',             amount: 60,    category: 'Lazer',        date: '2026-03-15', note: '' },
    { type: 'expense', description: 'Assinaturas',        amount: 80,    category: 'Assinaturas',  date: '2026-03-18', note: '' },
    { type: 'expense', description: 'Restaurante',        amount: 150,   category: 'Restaurante',  date: '2026-03-22', note: '' },
    // Feb 2026
    { type: 'income',  description: 'Salário',            amount: 4500,  category: 'Salário',      date: '2026-02-05', note: '' },
    { type: 'expense', description: 'Aluguel',            amount: 1200,  category: 'Moradia',      date: '2026-02-07', note: '' },
    { type: 'expense', description: 'Mercado',            amount: 390,   category: 'Mercado',      date: '2026-02-09', note: '' },
    { type: 'expense', description: 'Transporte',         amount: 75,    category: 'Transporte',   date: '2026-02-12', note: '' },
    { type: 'expense', description: 'Lazer',              amount: 110,   category: 'Lazer',        date: '2026-02-14', note: '' },
  ];

  state.transactions = demo.map((t, i) => ({ ...t, id: `demo_${i}` }));
  saveToStorage();
}

// ===== EVENT LISTENERS =====
function setupListeners() {
  // Nav
  document.querySelectorAll('.nav-item').forEach(btn =>
    btn.addEventListener('click', () => switchView(btn.dataset.view))
  );
  document.querySelectorAll('.link-btn').forEach(btn =>
    btn.addEventListener('click', () => switchView(btn.dataset.view))
  );

  // Topbar add
  document.getElementById('btnAddTransaction').addEventListener('click', () => openModal());
  document.getElementById('btnAddTransaction2').addEventListener('click', () => openModal());
  document.getElementById('btnEmptyAdd').addEventListener('click', () => openModal());

  // Modal controls
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('btnCancel').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('btnSaveTransaction').addEventListener('click', saveTransaction);

  // Type toggle
  document.querySelectorAll('.type-btn').forEach(btn =>
    btn.addEventListener('click', () => setType(btn.dataset.type))
  );

  // Month nav
  document.getElementById('prevMonth').addEventListener('click', () => {
    state.viewDate.setMonth(state.viewDate.getMonth() - 1);
    updateMonthDisplay();
    render();
  });
  document.getElementById('nextMonth').addEventListener('click', () => {
    state.viewDate.setMonth(state.viewDate.getMonth() + 1);
    updateMonthDisplay();
    render();
  });

  // Filters
  document.getElementById('searchInput').addEventListener('input', renderAllTransactions);
  document.getElementById('filterType').addEventListener('change', renderAllTransactions);
  document.getElementById('filterCategory').addEventListener('change', renderAllTransactions);

  // Sidebar mobile
  document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebarOverlay').classList.toggle('open');
  });
  document.getElementById('sidebarOverlay').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  });

  // CSV
  document.getElementById('btnSelectFile').addEventListener('click', () =>
    document.getElementById('csvFile').click()
  );
  document.getElementById('csvFile').addEventListener('change', e => {
    if (e.target.files[0]) processCSV(e.target.files[0]);
  });
  const area = document.getElementById('csvUploadArea');
  area.addEventListener('dragover', e => { e.preventDefault(); area.classList.add('drag-over'); });
  area.addEventListener('dragleave', () => area.classList.remove('drag-over'));
  area.addEventListener('drop', e => {
    e.preventDefault();
    area.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) processCSV(e.dataTransfer.files[0]);
  });

  // Enter key in modal
  document.getElementById('txDescription').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveTransaction();
  });
  document.getElementById('txAmount').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveTransaction();
  });
}

// ===== MONTH DISPLAY =====
function updateMonthDisplay() {
  document.getElementById('currentMonth').textContent =
    `${MONTH_LABELS[state.viewDate.getMonth()]} ${state.viewDate.getFullYear()}`;
}

// ===== VIEW SWITCHING =====
function switchView(name) {
  state.activeView = name;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(`view-${name}`)?.classList.add('active');
  document.querySelector(`.nav-item[data-view="${name}"]`)?.classList.add('active');
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
  render();
}

// ===== MODAL =====
function openModal(editId) {
  state.editingId = editId || null;
  document.getElementById('modalTitle').textContent = editId ? 'Editar Transação' : 'Nova Transação';
  document.getElementById('modalOverlay').classList.add('open');

  if (editId) {
    const tx = state.transactions.find(t => t.id === editId);
    if (tx) {
      setType(tx.type);
      document.getElementById('txDescription').value = tx.description;
      document.getElementById('txAmount').value = tx.amount;
      document.getElementById('txDate').value = tx.date;
      document.getElementById('txNote').value = tx.note || '';
      // Wait for select to be populated then set value
      requestAnimationFrame(() => {
        document.getElementById('txCategory').value = tx.category;
      });
    }
  } else {
    resetForm();
  }

  document.getElementById('txDescription').focus();
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  resetForm();
}

function resetForm() {
  document.getElementById('txDescription').value = '';
  document.getElementById('txAmount').value = '';
  document.getElementById('txNote').value = '';
  document.getElementById('txDate').value = todayStr();
  setType('expense');
  state.editingId = null;
}

function setType(type) {
  state.activeType = type;
  document.querySelectorAll('.type-btn').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.type === type)
  );
  populateCategorySelect(type);
}

function populateCategorySelect(type) {
  const sel = document.getElementById('txCategory');
  const cats = CATEGORIES[type] || CATEGORIES.expense;
  sel.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');
}

// ===== SAVE TRANSACTION =====
function saveTransaction() {
  const description = document.getElementById('txDescription').value.trim();
  const raw = document.getElementById('txAmount').value;
  const amount = parseFloat(raw);
  const date = document.getElementById('txDate').value;
  const category = document.getElementById('txCategory').value;
  const note = document.getElementById('txNote').value.trim();

  if (!description) { showToast('Informe uma descrição.', 'error'); return; }
  if (!raw || isNaN(amount) || amount <= 0) { showToast('Informe um valor válido.', 'error'); return; }
  if (!date) { showToast('Informe a data.', 'error'); return; }

  if (state.editingId) {
    const idx = state.transactions.findIndex(t => t.id === state.editingId);
    if (idx !== -1) {
      state.transactions[idx] = { ...state.transactions[idx], description, amount, date, category, note, type: state.activeType };
    }
    showToast('Transação atualizada!');
  } else {
    state.transactions.push({
      id: `t_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      description, amount, date, category, note, type: state.activeType,
    });
    showToast('Transação adicionada!');
  }

  saveToStorage();
  closeModal();
  render();
}

// ===== DELETE =====
function deleteTransaction(id) {
  state.transactions = state.transactions.filter(t => t.id !== id);
  saveToStorage();
  showToast('Transação removida.');
  render();
}

// ===== HELPERS =====
function getMonthTx() {
  const y = state.viewDate.getFullYear();
  const m = state.viewDate.getMonth();
  return state.transactions.filter(t => {
    const d = new Date(t.date + 'T00:00:00');
    return d.getFullYear() === y && d.getMonth() === m;
  });
}

function sum(arr, type) {
  return arr.filter(t => t.type === type).reduce((s, t) => s + t.amount, 0);
}

function catColor(cat) {
  return CAT_COLORS[cat] || '#6c757d';
}

function formatBRL(v) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ===== RENDER =====
function render() {
  const monthTx = getMonthTx();
  const income  = sum(monthTx, 'income');
  const expense = sum(monthTx, 'expense');
  const allIncome  = sum(state.transactions, 'income');
  const allExpense = sum(state.transactions, 'expense');
  const balance = allIncome - allExpense;
  const saving  = income - expense;
  const savePct = income > 0 ? Math.round((saving / income) * 100) : 0;

  // Cards
  el('totalBalance').textContent = formatBRL(balance);
  el('totalBalance').className = `card-value ${balance >= 0 ? 'green' : 'red'}`;
  el('monthIncome').textContent  = formatBRL(income);
  el('monthExpense').textContent = formatBRL(expense);
  el('monthSaving').textContent  = formatBRL(saving);
  el('monthSaving').className = `card-value ${saving >= 0 ? 'green' : 'red'}`;
  el('incomeSub').textContent  = `${monthTx.filter(t=>t.type==='income').length} transações`;
  el('expenseSub').textContent = `${monthTx.filter(t=>t.type==='expense').length} transações`;
  el('savingPercent').textContent = `${savePct}% da renda`;

  renderRecentTx(monthTx);
  renderAllTransactions();
  renderCategoryChart(monthTx);
  renderFlowChart();
  renderReports();
  updateFilterCats();
}

function el(id) { return document.getElementById(id); }

// ===== RECENT TRANSACTIONS =====
function renderRecentTx(monthTx) {
  const container = el('recentTransactions');
  const empty     = el('emptyState');
  const sorted    = [...monthTx].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  if (sorted.length === 0) {
    container.innerHTML = '';
    empty.style.display = 'block';
  } else {
    empty.style.display = 'none';
    container.innerHTML = sorted.map(txHTML).join('');
    bindTxActions(container);
  }
}

// ===== ALL TRANSACTIONS =====
function renderAllTransactions() {
  const container = el('allTransactions');
  const empty     = el('emptyStateAll');
  const search    = el('searchInput').value.toLowerCase();
  const typeF     = el('filterType').value;
  const catF      = el('filterCategory').value;

  const y = state.viewDate.getFullYear();
  const m = state.viewDate.getMonth();

  let list = state.transactions.filter(t => {
    const d = new Date(t.date + 'T00:00:00');
    return d.getFullYear() === y && d.getMonth() === m;
  });

  if (search) list = list.filter(t =>
    t.description.toLowerCase().includes(search) || t.category.toLowerCase().includes(search)
  );
  if (typeF) list = list.filter(t => t.type === typeF);
  if (catF)  list = list.filter(t => t.category === catF);

  list.sort((a, b) => b.date.localeCompare(a.date));

  if (list.length === 0) {
    container.innerHTML = '';
    empty.style.display = 'block';
  } else {
    empty.style.display = 'none';
    container.innerHTML = list.map(txHTML).join('');
    bindTxActions(container);
  }
}

function txHTML(tx) {
  const isIncome = tx.type === 'income';
  const color    = catColor(tx.category);
  const dateStr  = new Date(tx.date + 'T00:00:00').toLocaleDateString('pt-BR');
  return `
    <div class="tx-item" data-id="${esc(tx.id)}">
      <div class="tx-dot" style="background:${color}"></div>
      <div class="tx-info">
        <div class="tx-desc">${esc(tx.description)}</div>
        <div class="tx-meta">${esc(tx.category)} · ${dateStr}${tx.note ? ' · ' + esc(tx.note) : ''}</div>
      </div>
      <div class="tx-amount ${isIncome ? 'green' : 'red'}">${isIncome ? '+' : '−'} ${formatBRL(tx.amount)}</div>
      <div class="tx-actions">
        <button class="action-btn edit-btn" data-id="${esc(tx.id)}" title="Editar">✏️</button>
        <button class="action-btn delete-btn" data-id="${esc(tx.id)}" title="Excluir">🗑️</button>
      </div>
    </div>
  `;
}

function bindTxActions(container) {
  container.querySelectorAll('.delete-btn').forEach(btn =>
    btn.addEventListener('click', () => {
      if (confirm('Excluir esta transação?')) deleteTransaction(btn.dataset.id);
    })
  );
  container.querySelectorAll('.edit-btn').forEach(btn =>
    btn.addEventListener('click', () => openModal(btn.dataset.id))
  );
}

function updateFilterCats() {
  const sel = el('filterCategory');
  const cur = sel.value;
  const cats = [...new Set(state.transactions.map(t => t.category))].sort();
  sel.innerHTML = '<option value="">Categoria: Todas</option>' +
    cats.map(c => `<option value="${c}">${esc(c)}</option>`).join('');
  sel.value = cur;
}

// ===== CATEGORY DONUT CHART =====
function renderCategoryChart(monthTx) {
  const expenses = monthTx.filter(t => t.type === 'expense');
  const byCat = {};
  expenses.forEach(t => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });

  const labels = Object.keys(byCat);
  const data   = Object.values(byCat);
  const colors = labels.map(catColor);

  const ctx = el('categoryChart').getContext('2d');
  if (charts.category) charts.category.destroy();

  if (labels.length === 0) {
    charts.category = new Chart(ctx, {
      type: 'doughnut',
      data: { labels: ['Sem gastos'], datasets: [{ data: [1], backgroundColor: ['#2a2a2a'], borderWidth: 0 }] },
      options: { plugins: { legend: { display: false }, tooltip: { enabled: false } }, cutout: '72%' },
    });
    el('categoryLegend').innerHTML = '<p class="chart-empty">Sem gastos no período</p>';
    return;
  }

  charts.category = new Chart(ctx, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#1e1e1e', hoverOffset: 6 }] },
    options: {
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => ` ${formatBRL(c.parsed)}` } },
      },
    },
  });

  const total = data.reduce((s, v) => s + v, 0);
  el('categoryLegend').innerHTML = labels
    .map((l, i) => `
      <div class="legend-item">
        <span class="legend-dot" style="background:${colors[i]}"></span>
        <span class="legend-label">${esc(l)}</span>
        <span class="legend-pct">${Math.round((data[i]/total)*100)}%</span>
      </div>
    `).join('');
}

// ===== FLOW BAR CHART (last 6 months) =====
function renderFlowChart() {
  const ctx = el('flowChart').getContext('2d');
  if (charts.flow) charts.flow.destroy();

  const months = [], incomeArr = [], expenseArr = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(state.viewDate.getFullYear(), state.viewDate.getMonth() - i, 1);
    months.push(MONTH_LABELS[d.getMonth()]);
    const mTx = txForYM(d.getFullYear(), d.getMonth());
    incomeArr.push(sum(mTx, 'income'));
    expenseArr.push(sum(mTx, 'expense'));
  }

  charts.flow = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [
        { label: 'Entradas', data: incomeArr,  backgroundColor: 'rgba(76,175,80,0.75)',  borderRadius: 6 },
        { label: 'Saídas',   data: expenseArr, backgroundColor: 'rgba(230,57,70,0.75)', borderRadius: 6 },
      ],
    },
    options: chartOptions(),
  });
}

// ===== REPORTS CHART (last 12 months) =====
function renderReports() {
  const ctx = el('monthlyReport').getContext('2d');
  if (charts.monthly) charts.monthly.destroy();

  const now = new Date(2026, 4, 1);
  const months = [], incomeArr = [], expenseArr = [], savingArr = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${MONTH_LABELS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`);
    const mTx = txForYM(d.getFullYear(), d.getMonth());
    const inc = sum(mTx, 'income');
    const exp = sum(mTx, 'expense');
    incomeArr.push(inc);
    expenseArr.push(exp);
    savingArr.push(inc - exp);
  }

  charts.monthly = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [
        { label: 'Entradas', data: incomeArr,  backgroundColor: 'rgba(76,175,80,0.7)',  borderRadius: 4 },
        { label: 'Saídas',   data: expenseArr, backgroundColor: 'rgba(230,57,70,0.7)', borderRadius: 4 },
        {
          label: 'Economia', data: savingArr, type: 'line',
          borderColor: '#f4a261', backgroundColor: 'rgba(244,162,97,0.1)',
          pointBackgroundColor: '#f4a261', fill: true, tension: 0.35, borderWidth: 2,
        },
      ],
    },
    options: chartOptions(),
  });

  // Category breakdown
  const byCat = {};
  state.transactions.filter(t => t.type === 'expense').forEach(t => {
    byCat[t.category] = (byCat[t.category] || 0) + t.amount;
  });
  const totalExp = Object.values(byCat).reduce((s, v) => s + v, 0);
  const sorted   = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  el('categoryBreakdown').innerHTML = sorted.length === 0
    ? '<p class="chart-empty">Sem gastos registrados ainda.</p>'
    : sorted.map(([cat, amt]) => {
        const pct = totalExp > 0 ? Math.round((amt/totalExp)*100) : 0;
        return `
          <div class="breakdown-item">
            <div class="breakdown-header">
              <span class="breakdown-dot" style="background:${catColor(cat)}"></span>
              <span class="breakdown-cat">${esc(cat)}</span>
              <span class="breakdown-amt red">${formatBRL(amt)}</span>
              <span class="breakdown-pct">${pct}%</span>
            </div>
            <div class="breakdown-bar">
              <div class="breakdown-fill" style="width:${pct}%;background:${catColor(cat)}"></div>
            </div>
          </div>
        `;
      }).join('');
}

function txForYM(y, m) {
  return state.transactions.filter(t => {
    const d = new Date(t.date + 'T00:00:00');
    return d.getFullYear() === y && d.getMonth() === m;
  });
}

function chartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#aaa', font: { size: 11, family: 'Inter' } } },
      tooltip: { callbacks: { label: c => ` ${formatBRL(c.parsed.y ?? c.parsed)}` } },
    },
    scales: {
      x: { ticks: { color: '#666', font: { size: 11 } }, grid: { color: '#222' } },
      y: {
        ticks: { color: '#666', font: { size: 11 }, callback: v => 'R$' + v.toLocaleString('pt-BR') },
        grid: { color: '#222' },
      },
    },
  };
}

// ===== CSV IMPORT =====
function processCSV(file) {
  const reader = new FileReader();
  reader.onload = e => {
    const text = e.target.result;
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) { showToast('CSV sem dados suficientes.', 'error'); return; }

    const header = lines[0].toLowerCase();
    const imported = [];

    lines.slice(1).forEach(line => {
      const cols = parseCSVLine(line);
      if (cols.length < 2) return;

      let date, description, amount;

      if (header.includes('valor') || header.includes('amount')) {
        // Nubank-style: Data,Valor,Identificador,Descrição
        [date, amount, , description] = cols;
        amount = parseFloat(String(amount).replace(',', '.'));
      } else {
        [date, description, amount] = cols;
        amount = parseFloat(String(amount).replace(/[^\d.,-]/g, '').replace(',', '.'));
      }

      if (!date || isNaN(amount)) return;

      let parsedDate = date.trim();
      if (parsedDate.includes('/')) {
        const [d, m, y] = parsedDate.split('/');
        if (d && m && y) parsedDate = `${y.length === 2 ? '20' + y : y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(parsedDate)) return;

      imported.push({
        id: `csv_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        description: (description || 'Importado').trim(),
        amount: Math.abs(amount),
        type: amount < 0 ? 'expense' : 'income',
        category: 'Outros',
        date: parsedDate,
        note: 'Importado via CSV',
      });
    });

    if (imported.length === 0) {
      showToast('Nenhuma transação reconhecida no CSV.', 'error');
      return;
    }

    const preview = el('csvPreview');
    preview.innerHTML = `
      <div class="csv-preview-header">
        <p><strong>${imported.length}</strong> transações encontradas</p>
        <button class="btn-primary-app" id="btnImportConfirm">Importar todas</button>
      </div>
      <div class="transaction-list" style="max-height:260px;overflow-y:auto;margin-top:8px">
        ${imported.slice(0, 8).map(txHTML).join('')}
        ${imported.length > 8 ? `<p class="chart-empty">... e mais ${imported.length - 8} transações</p>` : ''}
      </div>
    `;

    el('btnImportConfirm').addEventListener('click', () => {
      state.transactions.push(...imported);
      saveToStorage();
      showToast(`${imported.length} transações importadas!`);
      preview.innerHTML = '';
      el('csvFile').value = '';
      render();
    });
  };
  reader.readAsText(file, 'UTF-8');
}

function parseCSVLine(line) {
  const result = [];
  let cur = '', inQ = false;
  for (const ch of line) {
    if (ch === '"') inQ = !inQ;
    else if (ch === ',' && !inQ) { result.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  result.push(cur.trim());
  return result;
}

// ===== TOAST =====
function showToast(msg, type = 'success') {
  const toast = el('toast');
  toast.textContent = msg;
  toast.className = `toast toast--${type} toast--show`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('toast--show'), 3000);
}

// ===== START =====
document.addEventListener('DOMContentLoaded', init);
