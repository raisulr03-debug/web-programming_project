import { supabase } from './supabaseClient.js';

const DEFAULT_CATEGORIES = ['Food', 'Transport', 'Rent', 'Bills', 'Other'];

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function requireAuth() {
  const session = await getSession();
  if (!session) {
    window.location.href = 'login.html';
    return null;
  }
  return session;
}

export async function isAdmin() {
  const session = await getSession();
  if (!session?.user?.id) return false;
  const { data, error } = await supabase
    .from('admins')
    .select('user_id')
    .eq('user_id', session.user.id)
    .maybeSingle();
  if (error) {
    // Table missing or RLS — treat as non-admin.
    console.warn(error.message);
    return false;
  }
  return Boolean(data?.user_id);
}

export async function requireAdmin() {
  const session = await requireAuth();
  if (!session) return null;
  const admin = await isAdmin();
  if (!admin) {
    window.location.href = 'index.html';
    return null;
  }
  return session;
}

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  window.location.href = 'login.html';
}

export async function ensureDefaultCategories(userId) {
  const { data, error } = await supabase
    .from('categories')
    .select('id')
    .eq('user_id', userId)
    .limit(1);

  if (error) throw error;
  if (data && data.length > 0) return;

  const rows = DEFAULT_CATEGORIES.map((name) => ({
    user_id: userId,
    name,
  }));

  const { error: insertError } = await supabase.from('categories').insert(rows);
  if (insertError) throw insertError;
}

export function formatMoney(amount) {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('en-BD', {
    style: 'currency',
    currency: 'BDT',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export const CHART_COLORS = [
  '#0f6b5c',
  '#123047',
  '#157a74',
  '#b45309',
  '#3d5a80',
  '#8a4b12',
  '#475569',
  '#0e7490',
];


export function monthBounds(yearMonth) {
  const [year, month] = yearMonth.split('-').map(Number);
  const start = `${yearMonth}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${yearMonth}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function currentYearMonth() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}`;
}

export async function mountHeader(userEmail) {
  const header = document.querySelector('[data-app-header]');
  if (!header) return;

  const admin = await isAdmin();

  header.innerHTML = `
    <div class="brand">
      <a href="index.html" class="brand-name">Ledgerly</a>
    </div>
    <nav class="nav">
      <a href="index.html" data-nav="dashboard">Dashboard</a>
      <a href="expenses.html" data-nav="expenses">Expenses</a>
      <a href="earnings.html" data-nav="earnings">Earnings</a>
      ${admin ? '<a href="admin.html" data-nav="admin">Admin</a>' : ''}
    </nav>
    <div class="header-user">
      <span class="user-email">${escapeHtml(userEmail || '')}</span>
      <button type="button" class="btn btn-ghost" data-logout>Log out</button>
    </div>
  `;

  const page = document.body.dataset.page;
  header.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === page) link.classList.add('is-active');
  });

  header.querySelector('[data-logout]')?.addEventListener('click', () => {
    signOut().catch((err) => {
      console.error(err);
      alert(err.message || 'Could not log out.');
    });
  });
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function showMessage(el, message, type = 'error') {
  if (!el) return;
  el.hidden = !message;
  el.textContent = message || '';
  el.className = `message message-${type}`;
}
