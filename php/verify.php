<?php

require_once __DIR__ . '/lib/mail.php';

$config = app_config();
$app = htmlspecialchars($config['app_name'], ENT_QUOTES, 'UTF-8');
$email = trim((string) ($_GET['email'] ?? ''));
$token = trim((string) ($_GET['token'] ?? ''));
$expires = (int) ($_GET['expires'] ?? 0);
$publicLogin = rtrim((string) $config['app_base_url'], '/') . '/login.html';
$publicVerify = rtrim((string) $config['app_base_url'], '/') . '/verify.html';

$query = http_build_query([
    'email' => $email,
    'expires' => $expires,
    'token' => $token,
]);

// Prefer the static GitHub Pages verifier so email links work for everyone.
if ($email !== '' && $token !== '' && $expires > 0) {
    header('Location: ' . $publicVerify . '?' . $query, true, 302);
    exit;
}

$ok = false;
$error = 'This verification link is invalid or incomplete.';

if ($email !== '' && $token !== '' && $expires > 0) {
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $error = 'Invalid email address.';
    } elseif (!validate_verification_token($email, $token, $expires)) {
        $error = 'This verification link is invalid or has expired.';
    } else {
        mark_email_verified($email);
        $ok = true;
    }
}

$safeEmail = htmlspecialchars($email, ENT_QUOTES, 'UTF-8');
$title = $ok ? 'Email verified' : 'Verification failed';
$message = $ok
    ? "Thanks! <strong>{$safeEmail}</strong> is verified. You can sign in to {$app}."
    : htmlspecialchars($error, ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title><?= $app ?> — <?= htmlspecialchars($title, ENT_QUOTES, 'UTF-8') ?></title>
    <link rel="stylesheet" href="../css/styles.css?v=4" />
  </head>
  <body>
    <main class="auth-shell">
      <section class="panel auth-card">
        <h1 class="auth-brand"><?= $app ?></h1>
        <p class="auth-lead"><?= $title ?></p>
        <p class="message <?= $ok ? 'message-success' : 'message-error' ?>"><?= $message ?></p>
        <p style="margin-top: 1.25rem">
          <a class="btn" href="<?= htmlspecialchars($publicLogin, ENT_QUOTES, 'UTF-8') ?>">
            <?= $ok ? 'Sign in' : 'Back to sign in' ?>
          </a>
        </p>
      </section>
    </main>
  </body>
</html>
