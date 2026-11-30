import {
  getSession,
  showMessage,
  signIn,
  signUp,
} from './auth.js';

const form = document.getElementById('auth-form');
const messageEl = document.getElementById('auth-message');
const submitBtn = document.getElementById('auth-submit');
const tabs = document.querySelectorAll('[data-mode]');

let mode = 'signin';

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    mode = tab.dataset.mode;
    tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
    submitBtn.textContent = mode === 'signin' ? 'Sign in' : 'Create account';
    form.password.autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    showMessage(messageEl, '');
  });
});

getSession()
  .then((session) => {
    if (session) window.location.href = 'index.html';
  })
  .catch((err) => {
    showMessage(messageEl, err.message || 'Could not check session.');
  });

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  showMessage(messageEl, '');

  const email = form.email.value.trim();
  const password = form.password.value;

  submitBtn.disabled = true;

  try {
    if (mode === 'signup') {
      const data = await signUp(email, password);
      const mailResult = await sendAuthEmails(email);

      if (data.session) {
        if (!mailResult.ok) {
          sessionStorage.setItem(
            'ledgerly_mail_warning',
            mailResult.error || 'Welcome/verification email could not be sent.'
          );
        }
        window.location.href = 'index.html';
        return;
      }

      showMessage(
        messageEl,
        mailResult.ok
          ? 'Account created. Check your inbox for a welcome email and a verification link.'
          : `Account created, but email failed: ${mailResult.error || 'SMTP not configured'}. You can still sign in if email confirmation is off in Supabase.`,
        mailResult.ok ? 'success' : 'error'
      );
    } else {
      await signIn(email, password);
      window.location.href = 'index.html';
    }
  } catch (err) {
    const raw = err?.message || 'Authentication failed.';
    const friendly =
      /rate limit/i.test(raw)
        ? 'Supabase email rate limit hit (free plan: ~2 auth emails/hour). In the Supabase dashboard go to Authentication → Providers → Email and turn OFF “Confirm email”. Ledgerly already sends welcome + verification via PHP SMTP.'
        : raw;
    showMessage(messageEl, friendly);
  } finally {
    submitBtn.disabled = false;
  }
});

async function sendAuthEmails(email) {
  // GitHub Pages cannot run PHP — SMTP only works when served by php -S (or another PHP host).
  const onPages = /github\.io$/i.test(window.location.hostname);
  if (onPages) {
    return {
      ok: false,
      error:
        'SMTP needs a PHP server. Run locally with: php -S 127.0.0.1:8080 — then sign up there to send mail.',
    };
  }

  try {
    const response = await fetch('php/send-auth-emails.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.error || `Mail request failed (${response.status})`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err.message ||
        'Could not reach the PHP mail endpoint. Serve the app with: php -S 127.0.0.1:8080',
    };
  }
}
