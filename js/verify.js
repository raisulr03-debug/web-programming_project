import { VERIFY_SECRET } from './config.js';

const titleEl = document.getElementById('verify-title');
const messageEl = document.getElementById('verify-message');
const ctaEl = document.getElementById('verify-cta');

const params = new URLSearchParams(window.location.search);
const email = (params.get('email') || '').trim();
const token = (params.get('token') || '').trim();
const expires = Number(params.get('expires') || 0);

function show(title, message, ok) {
  titleEl.textContent = title;
  messageEl.hidden = false;
  messageEl.className = `message ${ok ? 'message-success' : 'message-error'}`;
  messageEl.innerHTML = message;
  ctaEl.hidden = false;
  ctaEl.textContent = ok ? 'Continue to sign in' : 'Back to sign in';
}

async function hmacSha256Hex(message, secret) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function run() {
  if (!email || !token || !expires) {
    show('Verification failed', 'This verification link is invalid or incomplete.', false);
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    show('Verification failed', 'Invalid email address.', false);
    return;
  }

  if (expires < Math.floor(Date.now() / 1000)) {
    show('Verification failed', 'This verification link has expired. Sign up again to get a new one.', false);
    return;
  }

  const payload = `${email.toLowerCase()}|${expires}`;
  const expected = await hmacSha256Hex(payload, VERIFY_SECRET);

  if (expected !== token) {
    show('Verification failed', 'This verification link is invalid or has been tampered with.', false);
    return;
  }

  try {
    localStorage.setItem(
      'ledgerly_verified_email',
      JSON.stringify({ email: email.toLowerCase(), verified_at: new Date().toISOString() })
    );
  } catch {
    // Ignore storage failures; verification UI can still succeed.
  }

  const safeEmail = email
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

  show(
    'Email verified',
    `Thanks! <strong>${safeEmail}</strong> is verified. You can sign in to Ledgerly.`,
    true
  );

  window.setTimeout(() => {
    window.location.href = 'login.html';
  }, 2500);
}

run().catch((err) => {
  console.error(err);
  show('Verification failed', err.message || 'Something went wrong while verifying.', false);
});
