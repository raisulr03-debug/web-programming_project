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
const expenseForm = document.getElementById('expense-form');
const expenseFormTitle = document.getElementById('expense-form-title');
const expenseSubmit = document.getElementById('expense-submit');
const expenseCancel = document.getElementById('expense-cancel');
const categoryForm = document.getElementById('category-form');
const categoryList = document.getElementById('category-list');
const categorySelect = expenseForm.category_id;
const categoryFilter = document.getElementById('category-filter');
const monthFilter = document.getElementById('month-filter');
const clearFiltersBtn = document.getElementById('clear-filters');
const expenseRows = document.getElementById('expense-rows');

let categories = [];
let editingId = null;

async function init() {
  const session = await requireAuth();
  if (!session) return;

  await mountHeader(session.user.email);
  await ensureDefaultCategories(session.user.id);

  monthFilter.value = currentYearMonth();
  expenseForm.spent_on.value = new Date().toISOString().slice(0, 10);

  monthFilter.addEventListener('change', () => refreshExpenses().catch(handleError));
  categoryFilter.addEventListener('change', () => refreshExpenses().catch(handleError));
  clearFiltersBtn.addEventListener('click', () => {
    monthFilter.value = currentYearMonth();
    categoryFilter.value = '';
    refreshExpenses().catch(handleError);
  });

  expenseForm.addEventListener('submit', onSaveExpense);
  expenseCancel.addEventListener('click', resetExpenseForm);
  categoryForm.addEventListener('submit', onAddCategory);

  await refreshCategories();
  await refreshExpenses();
}

async function refreshCategories() {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name')
    .order('name', { ascending: true });

  if (error) throw error;
  categories = data || [];

  const options = categories
    .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
    .join('');

  categorySelect.innerHTML = options || '<option value="">No categories</option>';

  const filterValue = categoryFilter.value;
  categoryFilter.innerHTML =
    '<option value="">All categories</option>' +
    categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
  categoryFilter.value = filterValue;

  categoryList.innerHTML = categories.length
    ? categories
        .map(
          (c) => `
            <li>
              <span>${escapeHtml(c.name)}</span>
              <button type="button" class="btn btn-danger btn-small" data-delete-category="${c.id}">
                Remove
              </button>
            </li>
          `
        )
        .join('')
    : '<li><span class="empty">No categories yet.</span></li>';

  categoryList.querySelectorAll('[data-delete-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteCategory(btn.dataset.deleteCategory).catch(handleError);
    });
  });
}

async function refreshExpenses() {
  const yearMonth = monthFilter.value || currentYearMonth();
  const { start, end } = monthBounds(yearMonth);
  const categoryId = categoryFilter.value;

  let query = supabase
    .from('expenses')
    .select('id, amount, note, spent_on, category_id, categories(name)')
    .gte('spent_on', start)
    .lte('spent_on', end)
    .order('spent_on', { ascending: false })
    .order('created_at', { ascending: false });

  if (categoryId) query = query.eq('category_id', categoryId);

  const { data, error } = await query;
  if (error) throw error;

  const rows = data || [];
  if (rows.length === 0) {
    expenseRows.innerHTML = `
      <tr>
        <td colspan="5"><p class="empty">No expenses for this filter.</p></td>
      </tr>
    `;
    return;
  }

  expenseRows.innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.spent_on)}</td>
          <td>${escapeHtml(row.categories?.name || '—')}</td>
          <td>${escapeHtml(row.note || '')}</td>
          <td class="money">${formatMoney(row.amount)}</td>
          <td>
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-small" data-edit="${row.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-small" data-delete="${row.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');

  expenseRows.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.edit);
      if (row) startEdit(row);
    });
  });

  expenseRows.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteExpense(btn.dataset.delete).catch(handleError);
    });
  });
}

function startEdit(row) {
  editingId = row.id;
  expenseForm.id.value = row.id;
  expenseForm.amount.value = row.amount;
  expenseForm.spent_on.value = row.spent_on;
  expenseForm.category_id.value = row.category_id;
  expenseForm.note.value = row.note || '';
  expenseFormTitle.textContent = 'Edit expense';
  expenseSubmit.textContent = 'Update expense';
  expenseCancel.hidden = false;
  expenseForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetExpenseForm() {
  editingId = null;
  expenseForm.reset();
  expenseForm.id.value = '';
  expenseForm.spent_on.value = new Date().toISOString().slice(0, 10);
  expenseFormTitle.textContent = 'Add expense';
  expenseSubmit.textContent = 'Save expense';
  expenseCancel.hidden = true;
}

async function onSaveExpense(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const session = await requireAuth();
  if (!session) return;

  const payload = {
    user_id: session.user.id,
    amount: Number(expenseForm.amount.value),
    spent_on: expenseForm.spent_on.value,
    category_id: expenseForm.category_id.value,
    note: expenseForm.note.value.trim(),
  };

  if (!payload.category_id) {
    showMessage(messageEl, 'Add a category before saving an expense.');
    return;
  }

  expenseSubmit.disabled = true;

  try {
    if (editingId) {
      const { error } = await supabase
        .from('expenses')
        .update(payload)
        .eq('id', editingId);
      if (error) throw error;
      showMessage(messageEl, 'Expense updated.', 'success');
    } else {
      const { error } = await supabase.from('expenses').insert(payload);
      if (error) throw error;
      showMessage(messageEl, 'Expense saved.', 'success');
    }

    resetExpenseForm();
    await refreshExpenses();
  } catch (err) {
    handleError(err);
  } finally {
    expenseSubmit.disabled = false;
  }
}

async function deleteExpense(id) {
  if (!window.confirm('Delete this expense?')) return;

  const { error } = await supabase.from('expenses').delete().eq('id', id);
  if (error) throw error;

  if (editingId === id) resetExpenseForm();
  showMessage(messageEl, 'Expense deleted.', 'success');
  await refreshExpenses();
}

async function onAddCategory(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const session = await requireAuth();
  if (!session) return;

  const name = categoryForm.name.value.trim();
  if (!name) return;

  const { error } = await supabase.from('categories').insert({
    user_id: session.user.id,
    name,
  });

  if (error) throw error;

  categoryForm.reset();
  showMessage(messageEl, 'Category added.', 'success');
  await refreshCategories();
}

async function deleteCategory(id) {
  if (!window.confirm('Remove this category? Expenses using it must be deleted or reassigned first.')) {
    return;
  }

  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) {
    if (error.code === '23503') {
      throw new Error('This category still has expenses. Delete or edit those expenses first.');
    }
    throw error;
  }

  showMessage(messageEl, 'Category removed.', 'success');
  await refreshCategories();
  await refreshExpenses();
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

init().catch(handleError);
