import { supabase } from './supabaseClient.js';
import {
  currentYearMonth,
  ensureDefaultCategories,
  formatMoney,
  monthBounds,
  mountHeader,
  requireAuth,
  showMessage,
} from './auth.js';

const messageEl = document.getElementById('page-message');
const monthFilter = document.getElementById('month-filter');
const monthTotalEl = document.getElementById('month-total');
const categoryTotalsEl = document.getElementById('category-totals');
const recentExpensesEl = document.getElementById('recent-expenses');

async function loadDashboard() {
  const session = await requireAuth();
  if (!session) return;

  mountHeader(session.user.email);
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

  const { data, error } = await supabase
    .from('expenses')
    .select('id, amount, note, spent_on, categories(name)')
    .gte('spent_on', start)
    .lte('spent_on', end)
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const expenses = data || [];
  const total = expenses.reduce((sum, row) => sum + Number(row.amount), 0);
  monthTotalEl.textContent = formatMoney(total);

  renderCategoryTotals(expenses, total);
  renderRecent(expenses.slice(0, 5));
}

function renderCategoryTotals(expenses, total) {
  const byCategory = new Map();

  for (const row of expenses) {
    const name = row.categories?.name || 'Uncategorized';
    byCategory.set(name, (byCategory.get(name) || 0) + Number(row.amount));
  }

  const entries = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    categoryTotalsEl.innerHTML = '<p class="empty">No expenses yet for this month.</p>';
    return;
  }

  categoryTotalsEl.innerHTML = entries
    .map(([name, amount]) => {
      const pct = total > 0 ? Math.round((amount / total) * 100) : 0;
      return `
        <div class="bar-item">
          <div class="bar-meta">
            <span>${escapeHtml(name)}</span>
            <strong>${formatMoney(amount)}</strong>
          </div>
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderRecent(expenses) {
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
  showMessage(messageEl, err.message || 'Something went wrong.');
}

loadDashboard().catch(handleError);
