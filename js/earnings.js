import { supabase } from './supabaseClient.js';
import {
  currentYearMonth,
  formatMoney,
  monthBounds,
  mountHeader,
  requireAuth,
  showMessage,
} from './auth.js';

const messageEl = document.getElementById('page-message');
const tabs = document.querySelectorAll('[data-tab]');
const panels = document.querySelectorAll('[data-panel]');

const earningForm = document.getElementById('earning-form');
const earningFormTitle = document.getElementById('earning-form-title');
const earningSubmit = document.getElementById('earning-submit');
const earningCancel = document.getElementById('earning-cancel');
const incomeMonthFilter = document.getElementById('income-month-filter');
const incomeClearMonth = document.getElementById('income-clear-month');
const earningRows = document.getElementById('earning-rows');
const incomeTotalEl = document.getElementById('income-total');
const incomeCountEl = document.getElementById('income-count');

const goalForm = document.getElementById('goal-form');
const savingsForm = document.getElementById('savings-form');
const savingsBalanceEl = document.getElementById('savings-balance');
const savingsGoalLabel = document.getElementById('savings-goal-label');
const savingsGoalText = document.getElementById('savings-goal-text');
const savingsProgressFill = document.getElementById('savings-progress-fill');
const savingsProgressPct = document.getElementById('savings-progress-pct');
const savingsRows = document.getElementById('savings-rows');

let editingEarningId = null;
let currentUserId = null;

async function init() {
  const session = await requireAuth();
  if (!session) return;

  currentUserId = session.user.id;
  await mountHeader(session.user.email);

  const today = new Date().toISOString().slice(0, 10);
  earningForm.earned_on.value = today;
  savingsForm.saved_on.value = today;
  incomeMonthFilter.value = currentYearMonth();

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const name = tab.dataset.tab;
      tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.panel !== name;
      });
    });
  });

  incomeMonthFilter.addEventListener('change', () => refreshEarnings().catch(handleError));
  incomeClearMonth.addEventListener('click', () => {
    incomeMonthFilter.value = currentYearMonth();
    refreshEarnings().catch(handleError);
  });

  earningForm.addEventListener('submit', onSaveEarning);
  earningCancel.addEventListener('click', resetEarningForm);
  goalForm.addEventListener('submit', onSaveGoal);
  savingsForm.addEventListener('submit', onSaveSavings);

  await Promise.all([refreshEarnings(), refreshSavings()]);
}

async function refreshEarnings() {
  const yearMonth = incomeMonthFilter.value || currentYearMonth();
  const { start, end } = monthBounds(yearMonth);

  const { data, error } = await supabase
    .from('earnings')
    .select('id, amount, source, note, earned_on')
    .gte('earned_on', start)
    .lte('earned_on', end)
    .order('earned_on', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = data || [];
  const total = rows.reduce((sum, row) => sum + Number(row.amount), 0);
  incomeTotalEl.textContent = formatMoney(total);
  incomeCountEl.textContent = `${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}`;

  if (rows.length === 0) {
    earningRows.innerHTML = `
      <tr>
        <td colspan="5"><p class="empty">No earnings for this month.</p></td>
      </tr>
    `;
    return;
  }

  earningRows.innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.earned_on)}</td>
          <td>${escapeHtml(row.source)}</td>
          <td>${escapeHtml(row.note || '')}</td>
          <td class="money">${formatMoney(row.amount)}</td>
          <td>
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-small" data-edit-earning="${row.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-small" data-delete-earning="${row.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');

  earningRows.querySelectorAll('[data-edit-earning]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.editEarning);
      if (row) startEditEarning(row);
    });
  });

  earningRows.querySelectorAll('[data-delete-earning]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteEarning(btn.dataset.deleteEarning).catch(handleError);
    });
  });
}

function startEditEarning(row) {
  editingEarningId = row.id;
  earningForm.id.value = row.id;
  earningForm.amount.value = row.amount;
  earningForm.earned_on.value = row.earned_on;
  earningForm.source.value = row.source;
  earningForm.note.value = row.note || '';
  earningFormTitle.textContent = 'Edit earning';
  earningSubmit.textContent = 'Update earning';
  earningCancel.hidden = false;
  document.querySelector('[data-tab="income"]')?.click();
  earningForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetEarningForm() {
  editingEarningId = null;
  earningForm.reset();
  earningForm.id.value = '';
  earningForm.earned_on.value = new Date().toISOString().slice(0, 10);
  earningFormTitle.textContent = 'Add earning';
  earningSubmit.textContent = 'Save earning';
  earningCancel.hidden = true;
}

async function onSaveEarning(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const payload = {
    user_id: currentUserId,
    amount: Number(earningForm.amount.value),
    earned_on: earningForm.earned_on.value,
    source: earningForm.source.value.trim(),
    note: earningForm.note.value.trim(),
  };

  earningSubmit.disabled = true;
  try {
    if (editingEarningId) {
      const { error } = await supabase.from('earnings').update(payload).eq('id', editingEarningId);
      if (error) throw error;
      showMessage(messageEl, 'Earning updated.', 'success');
    } else {
      const { error } = await supabase.from('earnings').insert(payload);
      if (error) throw error;
      showMessage(messageEl, 'Earning saved.', 'success');
    }
    resetEarningForm();
    await refreshEarnings();
  } catch (err) {
    handleError(err);
  } finally {
    earningSubmit.disabled = false;
  }
}

async function deleteEarning(id) {
  if (!window.confirm('Delete this earning?')) return;
  const { error } = await supabase.from('earnings').delete().eq('id', id);
  if (error) throw error;
  if (editingEarningId === id) resetEarningForm();
  showMessage(messageEl, 'Earning deleted.', 'success');
  await refreshEarnings();
}

async function refreshSavings() {
  const [{ data: goalData, error: goalError }, { data: entryData, error: entryError }] =
    await Promise.all([
      supabase.from('savings_goals').select('id, label, goal_amount').maybeSingle(),
      supabase
        .from('savings_entries')
        .select('id, amount, kind, note, saved_on')
        .order('saved_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

  if (goalError) throw goalError;
  if (entryError) throw entryError;

  const entries = entryData || [];
  const balance = entries.reduce((sum, row) => {
    const amount = Number(row.amount) || 0;
    return row.kind === 'withdraw' ? sum - amount : sum + amount;
  }, 0);

  const goalAmount = Number(goalData?.goal_amount) || 0;
  const goalLabel = goalData?.label || 'Emergency fund';
  const pct = goalAmount > 0 ? Math.min(100, Math.round((balance / goalAmount) * 100)) : 0;

  savingsBalanceEl.textContent = formatMoney(balance);
  savingsGoalLabel.textContent = goalLabel;
  savingsGoalText.textContent = `${formatMoney(Math.max(0, balance))} / ${formatMoney(goalAmount)}`;
  savingsProgressFill.style.width = `${pct}%`;
  savingsProgressPct.textContent =
    goalAmount > 0 ? `${pct}% of goal` : 'Set a savings goal to track progress';

  goalForm.label.value = goalLabel;
  goalForm.goal_amount.value = goalAmount || '';

  if (entries.length === 0) {
    savingsRows.innerHTML = `
      <tr>
        <td colspan="5"><p class="empty">No savings movements yet.</p></td>
      </tr>
    `;
    return;
  }

  savingsRows.innerHTML = entries
    .map(
      (row) => `
        <tr>
          <td>${escapeHtml(row.saved_on)}</td>
          <td><span class="tag tag-${row.kind}">${row.kind === 'deposit' ? 'Deposit' : 'Withdraw'}</span></td>
          <td>${escapeHtml(row.note || '')}</td>
          <td class="money">${row.kind === 'withdraw' ? '−' : '+'}${formatMoney(row.amount)}</td>
          <td>
            <div class="actions">
              <button type="button" class="btn btn-danger btn-small" data-delete-savings="${row.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');

  savingsRows.querySelectorAll('[data-delete-savings]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteSavings(btn.dataset.deleteSavings).catch(handleError);
    });
  });
}

async function onSaveGoal(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const payload = {
    user_id: currentUserId,
    label: goalForm.label.value.trim() || 'Emergency fund',
    goal_amount: Number(goalForm.goal_amount.value) || 0,
    updated_at: new Date().toISOString(),
  };

  const { data: existing, error: existingError } = await supabase
    .from('savings_goals')
    .select('id')
    .maybeSingle();
  if (existingError) throw existingError;

  let error;
  if (existing?.id) {
    ({ error } = await supabase.from('savings_goals').update(payload).eq('id', existing.id));
  } else {
    ({ error } = await supabase.from('savings_goals').insert(payload));
  }
  if (error) throw error;

  showMessage(messageEl, 'Savings goal saved.', 'success');
  await refreshSavings();
}

async function onSaveSavings(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const kind = savingsForm.kind.value;
  const amount = Number(savingsForm.amount.value);

  if (kind === 'withdraw') {
    const { data, error } = await supabase.from('savings_entries').select('amount, kind');
    if (error) throw error;
    const balance = (data || []).reduce((sum, row) => {
      const value = Number(row.amount) || 0;
      return row.kind === 'withdraw' ? sum - value : sum + value;
    }, 0);
    if (amount > balance) {
      showMessage(messageEl, `Not enough savings. Current balance is ${formatMoney(balance)}.`);
      return;
    }
  }

  const payload = {
    user_id: currentUserId,
    amount,
    kind,
    note: savingsForm.note.value.trim(),
    saved_on: savingsForm.saved_on.value,
  };

  const { error } = await supabase.from('savings_entries').insert(payload);
  if (error) throw error;

  savingsForm.reset();
  savingsForm.saved_on.value = new Date().toISOString().slice(0, 10);
  savingsForm.kind.value = 'deposit';
  showMessage(messageEl, kind === 'deposit' ? 'Deposit recorded.' : 'Withdrawal recorded.', 'success');
  await refreshSavings();
}

async function deleteSavings(id) {
  if (!window.confirm('Delete this savings entry?')) return;
  const { error } = await supabase.from('savings_entries').delete().eq('id', id);
  if (error) throw error;
  showMessage(messageEl, 'Savings entry deleted.', 'success');
  await refreshSavings();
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
    ? 'Earnings/savings tables are missing. Run supabase/earnings_savings.sql in the Supabase SQL Editor.'
    : msg;
  showMessage(messageEl, friendly);
}

init().catch(handleError);
