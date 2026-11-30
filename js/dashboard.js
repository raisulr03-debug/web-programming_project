import { Chart, registerables } from 'https://cdn.jsdelivr.net/npm/chart.js@4.4.8/+esm';
import { supabase } from './supabaseClient.js';
import {
  CHART_COLORS,
  currentYearMonth,
  ensureDefaultCategories,
  formatMoney,
  monthBounds,
  mountHeader,
  requireAuth,
  showMessage,
} from './auth.js';
import { loadActiveAds, loadActiveFeatures, renderAds, renderFeatures } from './ads.js';

Chart.register(...registerables);

const messageEl = document.getElementById('page-message');
const monthFilter = document.getElementById('month-filter');
const monthTotalEl = document.getElementById('month-total');
const monthCountEl = document.getElementById('month-count');
const incomeTotalEl = document.getElementById('income-total');
const incomeCountEl = document.getElementById('income-count');
const netTotalEl = document.getElementById('net-total');
const savingsTotalEl = document.getElementById('savings-total');
const savingsGoalSubEl = document.getElementById('savings-goal-sub');
const dashGoalLabel = document.getElementById('dash-goal-label');
const dashGoalText = document.getElementById('dash-goal-text');
const dashGoalFill = document.getElementById('dash-goal-fill');
const dashGoalPct = document.getElementById('dash-goal-pct');
const categoryTotalsEl = document.getElementById('category-totals');
const recentExpensesEl = document.getElementById('recent-expenses');
const recentEarningsEl = document.getElementById('recent-earnings');
const pieEmptyEl = document.getElementById('pie-empty');
const pieLegendEl = document.getElementById('pie-legend');
const pieCanvas = document.getElementById('expense-pie');

let pieChart = null;

async function loadDashboard() {
  const session = await requireAuth();
  if (!session) return;

  await mountHeader(session.user.email);
  await ensureDefaultCategories(session.user.id);

  monthFilter.value = currentYearMonth();
  monthFilter.addEventListener('change', () => {
    refresh().catch(handleError);
  });

  await refresh();
}

async function refresh() {
  const yearMonth = monthFilter.value || currentYearMonth();
  const { start, end } = monthBounds(yearMonth);

  const [
    expensesResult,
    earningsResult,
    savingsEntriesResult,
    savingsGoalResult,
    ads,
    features,
  ] = await Promise.all([
    supabase
      .from('expenses')
      .select('id, amount, note, spent_on, categories(name)')
      .gte('spent_on', start)
      .lte('spent_on', end)
      .order('spent_on', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('earnings')
      .select('id, amount, source, note, earned_on')
      .gte('earned_on', start)
      .lte('earned_on', end)
      .order('earned_on', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase.from('savings_entries').select('amount, kind'),
    supabase.from('savings_goals').select('label, goal_amount').maybeSingle(),
    loadActiveAds('dashboard').catch(() => []),
    loadActiveFeatures().catch(() => []),
  ]);

  if (expensesResult.error) throw expensesResult.error;
  if (earningsResult.error) throw earningsResult.error;
  if (savingsEntriesResult.error) throw savingsEntriesResult.error;
  if (savingsGoalResult.error) throw savingsGoalResult.error;

  renderAds(document.getElementById('ads-rail'), ads);
  renderFeatures(document.getElementById('features-rail'), features);

  const expenses = expensesResult.data || [];
  const earnings = earningsResult.data || [];
  const savingsEntries = savingsEntriesResult.data || [];
  const goal = savingsGoalResult.data;

  const spent = expenses.reduce((sum, row) => sum + Number(row.amount), 0);
  const earned = earnings.reduce((sum, row) => sum + Number(row.amount), 0);
  const net = earned - spent;
  const savingsBalance = savingsEntries.reduce((sum, row) => {
    const amount = Number(row.amount) || 0;
    return row.kind === 'withdraw' ? sum - amount : sum + amount;
  }, 0);

  monthTotalEl.textContent = formatMoney(spent);
  monthCountEl.textContent = `${expenses.length} expense${expenses.length === 1 ? '' : 's'}`;
  incomeTotalEl.textContent = formatMoney(earned);
  incomeCountEl.textContent = `${earnings.length} earning${earnings.length === 1 ? '' : 's'}`;
  netTotalEl.textContent = formatMoney(net);
  netTotalEl.classList.toggle('is-negative', net < 0);
  savingsTotalEl.textContent = formatMoney(savingsBalance);

  const goalAmount = Number(goal?.goal_amount) || 0;
  const goalLabel = goal?.label || 'Savings goal';
  const pct = goalAmount > 0 ? Math.min(100, Math.round((savingsBalance / goalAmount) * 100)) : 0;

  savingsGoalSubEl.textContent =
    goalAmount > 0 ? `${pct}% of ${formatMoney(goalAmount)}` : 'Set a goal on Earnings → Savings';
  dashGoalLabel.textContent = goalLabel;
  dashGoalText.textContent = `${formatMoney(Math.max(0, savingsBalance))} / ${formatMoney(goalAmount)}`;
  dashGoalFill.style.width = `${pct}%`;
  dashGoalPct.textContent = goalAmount > 0 ? `${pct}% of goal` : 'No savings goal yet';

  const entries = summarizeByCategory(expenses);
  renderCategoryTotals(entries, spent);
  renderPieChart(entries, spent);
  renderRecentExpenses(expenses.slice(0, 5));
  renderRecentEarnings(earnings.slice(0, 5));
}

function summarizeByCategory(expenses) {
  const byCategory = new Map();

  for (const row of expenses) {
    const name = row.categories?.name || 'Uncategorized';
    byCategory.set(name, (byCategory.get(name) || 0) + Number(row.amount));
  }

  return [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
}

function renderCategoryTotals(entries, total) {
  if (entries.length === 0) {
    categoryTotalsEl.innerHTML = '<p class="empty">No expenses yet for this month.</p>';
    return;
  }

  categoryTotalsEl.innerHTML = entries
    .map(([name, amount], index) => {
      const pct = total > 0 ? Math.round((amount / total) * 100) : 0;
      const color = CHART_COLORS[index % CHART_COLORS.length];
      return `
        <div class="bar-item">
          <div class="bar-meta">
            <span>${escapeHtml(name)}</span>
            <strong>${formatMoney(amount)}</strong>
          </div>
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" style="width: ${pct}%; background: ${color}"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderPieChart(entries, total) {
  if (!pieCanvas) return;

  if (entries.length === 0 || total <= 0) {
    if (pieChart) {
      pieChart.destroy();
      pieChart = null;
    }
    pieEmptyEl.hidden = false;
    pieLegendEl.innerHTML = '';
    pieCanvas.style.opacity = '0';
    return;
  }

  pieEmptyEl.hidden = true;
  pieCanvas.style.opacity = '1';

  const labels = entries.map(([name]) => name);
  const values = entries.map(([, amount]) => amount);
  const colors = entries.map((_, index) => CHART_COLORS[index % CHART_COLORS.length]);

  pieLegendEl.innerHTML = entries
    .map(([name, amount], index) => {
      const pct = Math.round((amount / total) * 100);
      return `
        <li>
          <div class="legend-left">
            <span class="legend-swatch" style="background:${colors[index]}"></span>
            <span>${escapeHtml(name)} · ${pct}%</span>
          </div>
          <strong>${formatMoney(amount)}</strong>
        </li>
      `;
    })
    .join('');

  const config = {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: colors,
          borderColor: '#ffffff',
          borderWidth: 3,
          hoverOffset: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      cutout: '58%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label(context) {
              const value = Number(context.raw) || 0;
              const pct = total > 0 ? Math.round((value / total) * 100) : 0;
              return ` ${formatMoney(value)} (${pct}%)`;
            },
          },
        },
      },
      animation: {
        animateRotate: true,
        duration: 750,
      },
    },
  };

  if (pieChart) {
    pieChart.data = config.data;
    pieChart.options = config.options;
    pieChart.update();
  } else {
    pieChart = new Chart(pieCanvas, config);
  }
}

function renderRecentExpenses(expenses) {
  if (expenses.length === 0) {
    recentExpensesEl.innerHTML = `
      <tr>
        <td colspan="3"><p class="empty">Nothing yet. <a href="expenses.html">Add an expense</a>.</p></td>
      </tr>
    `;
    return;
  }

  recentExpensesEl.innerHTML = expenses
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.spent_on)}</td>
          <td>${escapeHtml(row.categories?.name || '—')}</td>
          <td class="money">${formatMoney(row.amount)}</td>
        </tr>
      `
    )
    .join('');
}

function renderRecentEarnings(earnings) {
  if (earnings.length === 0) {
    recentEarningsEl.innerHTML = `
      <tr>
        <td colspan="3"><p class="empty">Nothing yet. <a href="earnings.html">Add an earning</a>.</p></td>
      </tr>
    `;
    return;
  }

  recentEarningsEl.innerHTML = earnings
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.earned_on)}</td>
          <td>${escapeHtml(row.source || '—')}</td>
          <td class="money">${formatMoney(row.amount)}</td>
        </tr>
      `
    )
    .join('');
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function handleError(err) {
  console.error(err);
  const msg = err?.message || 'Something went wrong.';
  const friendly = /Could not find the table|schema cache/i.test(msg)
    ? 'Missing tables. Run supabase/earnings_savings.sql in the Supabase SQL Editor, then refresh.'
    : msg;
  showMessage(messageEl, friendly);
}

loadDashboard().catch(handleError);
