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
      if (data.session) {
        window.location.href = 'index.html';
        return;
      }
      showMessage(
        messageEl,
        'Account created. Check your email to confirm, or turn off email confirmation in Supabase Auth settings for instant access.',
        'success'
      );
    } else {
      await signIn(email, password);
      window.location.href = 'index.html';
    }
  } catch (err) {
    showMessage(messageEl, err.message || 'Authentication failed.');
  } finally {
    submitBtn.disabled = false;
  }
});
