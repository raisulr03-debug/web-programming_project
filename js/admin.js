import { supabase } from './supabaseClient.js';
import {
  escapeHtml,
  mountHeader,
  requireAdmin,
  showMessage,
} from './auth.js';

const messageEl = document.getElementById('page-message');
const tabs = document.querySelectorAll('[data-tab]');
const panels = document.querySelectorAll('[data-panel]');

const featureForm = document.getElementById('feature-form');
const featureFormTitle = document.getElementById('feature-form-title');
const featureSubmit = document.getElementById('feature-submit');
const featureCancel = document.getElementById('feature-cancel');
const featureRows = document.getElementById('feature-rows');

const adForm = document.getElementById('ad-form');
const adFormTitle = document.getElementById('ad-form-title');
const adSubmit = document.getElementById('ad-submit');
const adCancel = document.getElementById('ad-cancel');
const adRows = document.getElementById('ad-rows');

let currentUserId = null;
let editingFeatureId = null;
let editingAdId = null;

async function init() {
  const session = await requireAdmin();
  if (!session) return;

  currentUserId = session.user.id;
  await mountHeader(session.user.email);

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.panel !== tab.dataset.tab;
      });
    });
  });

  featureForm.addEventListener('submit', onSaveFeature);
  featureCancel.addEventListener('click', resetFeatureForm);
  adForm.addEventListener('submit', onSaveAd);
  adCancel.addEventListener('click', resetAdForm);

  await Promise.all([refreshFeatures(), refreshAds()]);
}

async function refreshFeatures() {
  const { data, error } = await supabase
    .from('features')
    .select('id, title, body, is_active, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;

  const rows = data || [];
  if (!rows.length) {
    featureRows.innerHTML = `<tr><td colspan="3"><p class="empty">No features yet.</p></td></tr>`;
    return;
  }

  featureRows.innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td>
            <strong>${escapeHtml(row.title)}</strong>
            <div class="muted-line">${escapeHtml(row.body || '')}</div>
          </td>
          <td>${row.is_active ? '<span class="tag tag-deposit">Active</span>' : '<span class="tag">Off</span>'}</td>
          <td>
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-small" data-edit-feature="${row.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-small" data-delete-feature="${row.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');

  featureRows.querySelectorAll('[data-edit-feature]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.editFeature);
      if (row) startEditFeature(row);
    });
  });
  featureRows.querySelectorAll('[data-delete-feature]').forEach((btn) => {
    btn.addEventListener('click', () => deleteFeature(btn.dataset.deleteFeature).catch(handleError));
  });
}

function startEditFeature(row) {
  editingFeatureId = row.id;
  featureForm.id.value = row.id;
  featureForm.title.value = row.title;
  featureForm.body.value = row.body || '';
  featureForm.is_active.checked = Boolean(row.is_active);
  featureFormTitle.textContent = 'Edit feature';
  featureSubmit.textContent = 'Update feature';
  featureCancel.hidden = false;
}

function resetFeatureForm() {
  editingFeatureId = null;
  featureForm.reset();
  featureForm.id.value = '';
  featureForm.is_active.checked = true;
  featureFormTitle.textContent = 'Add feature';
  featureSubmit.textContent = 'Save feature';
  featureCancel.hidden = true;
}

async function onSaveFeature(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const payload = {
    title: featureForm.title.value.trim(),
    body: featureForm.body.value.trim(),
    is_active: featureForm.is_active.checked,
    created_by: currentUserId,
  };

  featureSubmit.disabled = true;
  try {
    if (editingFeatureId) {
      const { error } = await supabase.from('features').update(payload).eq('id', editingFeatureId);
      if (error) throw error;
      showMessage(messageEl, 'Feature updated.', 'success');
    } else {
      const { error } = await supabase.from('features').insert(payload);
      if (error) throw error;
      showMessage(messageEl, 'Feature published.', 'success');
    }
    resetFeatureForm();
    await refreshFeatures();
  } catch (err) {
    handleError(err);
  } finally {
    featureSubmit.disabled = false;
  }
}

async function deleteFeature(id) {
  if (!window.confirm('Delete this feature?')) return;
  const { error } = await supabase.from('features').delete().eq('id', id);
  if (error) throw error;
  if (editingFeatureId === id) resetFeatureForm();
  showMessage(messageEl, 'Feature deleted.', 'success');
  await refreshFeatures();
}

async function refreshAds() {
  const { data, error } = await supabase
    .from('ads')
    .select('id, title, body, link_url, image_url, placement, is_active, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;

  const rows = data || [];
  if (!rows.length) {
    adRows.innerHTML = `<tr><td colspan="4"><p class="empty">No ads yet.</p></td></tr>`;
    return;
  }

  adRows.innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td>
            <strong>${escapeHtml(row.title)}</strong>
            <div class="muted-line">${escapeHtml(row.body || '')}</div>
          </td>
          <td>${escapeHtml(row.placement)}</td>
          <td>${row.is_active ? '<span class="tag tag-deposit">Active</span>' : '<span class="tag">Off</span>'}</td>
          <td>
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-small" data-edit-ad="${row.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-small" data-delete-ad="${row.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');

  adRows.querySelectorAll('[data-edit-ad]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.editAd);
      if (row) startEditAd(row);
    });
  });
  adRows.querySelectorAll('[data-delete-ad]').forEach((btn) => {
    btn.addEventListener('click', () => deleteAd(btn.dataset.deleteAd).catch(handleError));
  });
}

function startEditAd(row) {
  editingAdId = row.id;
  adForm.id.value = row.id;
  adForm.title.value = row.title;
  adForm.body.value = row.body || '';
  adForm.link_url.value = row.link_url || '';
  adForm.image_url.value = row.image_url || '';
  adForm.placement.value = row.placement || 'dashboard';
  adForm.is_active.checked = Boolean(row.is_active);
  adFormTitle.textContent = 'Edit ad';
  adSubmit.textContent = 'Update ad';
  adCancel.hidden = false;
  document.querySelector('[data-tab="ads"]')?.click();
}

function resetAdForm() {
  editingAdId = null;
  adForm.reset();
  adForm.id.value = '';
  adForm.placement.value = 'dashboard';
  adForm.is_active.checked = true;
  adFormTitle.textContent = 'Add ad';
  adSubmit.textContent = 'Save ad';
  adCancel.hidden = true;
}

async function onSaveAd(event) {
  event.preventDefault();
  showMessage(messageEl, '');

  const payload = {
    title: adForm.title.value.trim(),
    body: adForm.body.value.trim(),
    link_url: adForm.link_url.value.trim(),
    image_url: adForm.image_url.value.trim(),
    placement: adForm.placement.value,
    is_active: adForm.is_active.checked,
    created_by: currentUserId,
  };

  adSubmit.disabled = true;
  try {
    if (editingAdId) {
      const { error } = await supabase.from('ads').update(payload).eq('id', editingAdId);
      if (error) throw error;
      showMessage(messageEl, 'Ad updated.', 'success');
    } else {
      const { error } = await supabase.from('ads').insert(payload);
      if (error) throw error;
      showMessage(messageEl, 'Ad published.', 'success');
    }
    resetAdForm();
    await refreshAds();
  } catch (err) {
    handleError(err);
  } finally {
    adSubmit.disabled = false;
  }
}

async function deleteAd(id) {
  if (!window.confirm('Delete this ad?')) return;
  const { error } = await supabase.from('ads').delete().eq('id', id);
  if (error) throw error;
  if (editingAdId === id) resetAdForm();
  showMessage(messageEl, 'Ad deleted.', 'success');
  await refreshAds();
}

function handleError(err) {
  console.error(err);
  const msg = err?.message || 'Something went wrong.';
  const friendly = /Could not find the table|schema cache|admins/i.test(msg)
    ? 'Admin tables missing. Run supabase/admin_features_ads.sql in the Supabase SQL Editor, then insert your user into admins.'
    : msg;
  showMessage(messageEl, friendly);
}

init().catch(handleError);
