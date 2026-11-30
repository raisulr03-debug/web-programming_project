import { supabase } from './supabaseClient.js';
import { escapeHtml } from './auth.js';

export async function loadActiveAds(placement = 'dashboard') {
  const { data, error } = await supabase
    .from('ads')
    .select('id, title, body, link_url, image_url, placement')
    .eq('is_active', true)
    .in('placement', [placement, 'global'])
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function loadActiveFeatures() {
  const { data, error } = await supabase
    .from('features')
    .select('id, title, body, created_at')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(6);

  if (error) throw error;
  return data || [];
}

export function renderAds(container, ads) {
  if (!container) return;
  if (!ads.length) {
    container.innerHTML = '';
    container.hidden = true;
    return;
  }

  container.hidden = false;
  container.innerHTML = ads
    .map((ad) => {
      const media = ad.image_url
        ? `<img class="ad-image" src="${escapeHtml(ad.image_url)}" alt="" loading="lazy" />`
        : '';
      const linkStart = ad.link_url
        ? `<a class="ad-card" href="${escapeHtml(ad.link_url)}" target="_blank" rel="noopener noreferrer">`
        : '<div class="ad-card">';
      const linkEnd = ad.link_url ? '</a>' : '</div>';
      return `
        ${linkStart}
          <span class="ad-badge">Sponsored</span>
          ${media}
          <div class="ad-copy">
            <strong>${escapeHtml(ad.title)}</strong>
            <p>${escapeHtml(ad.body || '')}</p>
          </div>
        ${linkEnd}
      `;
    })
    .join('');
}

export function renderFeatures(container, features) {
  if (!container) return;
  if (!features.length) {
    container.innerHTML = '<p class="empty">No feature updates yet.</p>';
    return;
  }

  container.innerHTML = features
    .map(
      (feature) => `
        <article class="feature-card">
          <h3>${escapeHtml(feature.title)}</h3>
          <p>${escapeHtml(feature.body || '')}</p>
        </article>
      `
    )
    .join('');
}
