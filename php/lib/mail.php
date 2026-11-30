<?php

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/Exception.php';
require_once __DIR__ . '/PHPMailer.php';
require_once __DIR__ . '/SMTP.php';

function app_config(): array
{
    static $config = null;
    if ($config === null) {
        $config = require __DIR__ . '/../config.php';
    }
    return $config;
}

function create_mailer(): PHPMailer
{
    $config = app_config();
    $smtp = $config['smtp'];

    if ($smtp['username'] === '' || $smtp['password'] === '' || $smtp['from_email'] === '') {
        throw new RuntimeException(
            'SMTP is not configured. Edit php/config.php and set username, password, and from_email.'
        );
    }

    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = $smtp['host'];
    $mail->Port = (int) ($smtp['port'] ?: 587);
    $mail->SMTPAuth = true;
    $mail->Username = $smtp['username'];
    // Gmail app passwords are often pasted with spaces — strip them.
    $mail->Password = preg_replace('/\s+/', '', (string) $smtp['password']);
    $mail->SMTPSecure = ($smtp['encryption'] ?? 'tls') === 'ssl'
        ? PHPMailer::ENCRYPTION_SMTPS
        : PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Timeout = 25;
    $mail->CharSet = 'UTF-8';
    $mail->setFrom($smtp['from_email'], $smtp['from_name'] ?: $config['app_name']);

    return $mail;
}

function make_verification_token(string $email, int $expiresAt): string
{
    $config = app_config();
    $payload = strtolower(trim($email)) . '|' . $expiresAt;
    return hash_hmac('sha256', $payload, $config['verify_secret']);
}

function verification_link(string $email): array
{
    $config = app_config();
    $expiresAt = time() + 60 * 60 * 24; // 24 hours
    $token = make_verification_token($email, $expiresAt);
    $query = http_build_query([
        'email' => $email,
        'expires' => $expiresAt,
        'token' => $token,
    ]);
    // Static page on GitHub Pages (PHP verify.php cannot run there).
    $url = rtrim($config['app_base_url'], '/') . '/verify.html?' . $query;
    return ['url' => $url, 'expires' => $expiresAt, 'token' => $token];
}

function login_url(): string
{
    $config = app_config();
    return rtrim($config['app_base_url'], '/') . '/login.html';
}

function validate_verification_token(string $email, string $token, int $expiresAt): bool
{
    if ($expiresAt < time()) {
        return false;
    }
    $expected = make_verification_token($email, $expiresAt);
    return hash_equals($expected, $token);
}

function mark_email_verified(string $email): void
{
    $dir = __DIR__ . '/../data';
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $file = $dir . '/verified.json';
    $list = [];
    if (is_file($file)) {
        $decoded = json_decode((string) file_get_contents($file), true);
        if (is_array($decoded)) {
            $list = $decoded;
        }
    }
    $key = strtolower(trim($email));
    $list[$key] = [
        'email' => $key,
        'verified_at' => gmdate('c'),
    ];
    file_put_contents($file, json_encode($list, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
}

function email_shell(string $title, string $innerHtml): string
{
    $config = app_config();
    $app = htmlspecialchars($config['app_name'], ENT_QUOTES, 'UTF-8');
    $safeTitle = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');

    return <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{$safeTitle}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f6;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f1c2e;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef2f6;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #d7dee7;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#123047;padding:28px 32px;">
              <div style="font-size:22px;font-weight:800;letter-spacing:-0.03em;color:#ffffff;">{$app}</div>
              <div style="margin-top:6px;font-size:13px;color:rgba(255,255,255,0.72);letter-spacing:0.04em;text-transform:uppercase;">Personal finance · BDT</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              {$innerHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 28px;border-top:1px solid #e8eef4;font-size:12px;line-height:1.5;color:#5a6b7d;">
              You’re receiving this because an account was created on {$app}.
              If this wasn’t you, you can ignore this email.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
HTML;
}

function cta_button(string $url, string $label): string
{
    $safeUrl = htmlspecialchars($url, ENT_QUOTES, 'UTF-8');
    $safeLabel = htmlspecialchars($label, ENT_QUOTES, 'UTF-8');
    return <<<HTML
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 8px;">
        <tr>
          <td style="border-radius:10px;background:#123047;">
            <a href="{$safeUrl}" style="display:inline-block;padding:14px 22px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">
              {$safeLabel}
            </a>
          </td>
        </tr>
      </table>
    HTML;
}

function send_welcome_email(string $email): void
{
    $config = app_config();
    $app = $config['app_name'];
    $login = login_url();
    $safeApp = htmlspecialchars($app, ENT_QUOTES, 'UTF-8');
    $safeLogin = htmlspecialchars($login, ENT_QUOTES, 'UTF-8');
    $button = cta_button($login, 'Open Ledgerly');

    $inner = <<<HTML
      <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;letter-spacing:-0.03em;color:#0f1c2e;">Welcome to {$safeApp}</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#5a6b7d;">
        Your account is ready. Track expenses, log earnings, and grow savings — all in Bangladeshi Taka.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0 8px;background:#f3f5f8;border:1px solid #e8eef4;border-radius:12px;">
        <tr>
          <td style="padding:16px 18px;font-size:14px;line-height:1.55;color:#0f1c2e;">
            <strong style="display:block;margin-bottom:8px;color:#123047;">What you can do</strong>
            • Log daily spending by category<br />
            • Record income and monthly net balance<br />
            • Set a savings goal and track progress
          </td>
        </tr>
      </table>
      {$button}
      <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#5a6b7d;">
        Or paste this link into your browser:<br />
        <a href="{$safeLogin}" style="color:#0f6b5c;word-break:break-all;">{$safeLogin}</a>
      </p>
    HTML;

    $mail = create_mailer();
    $mail->addAddress($email);
    $mail->Subject = "Welcome to {$app}";
    $mail->isHTML(true);
    $mail->Body = email_shell("Welcome to {$app}", $inner);
    $mail->AltBody = "Welcome to {$app}. Open your dashboard: {$login}";
    $mail->send();
}

function send_verification_email(string $email): void
{
    $config = app_config();
    $app = $config['app_name'];
    $link = verification_link($email)['url'];
    $safeApp = htmlspecialchars($app, ENT_QUOTES, 'UTF-8');
    $safeLink = htmlspecialchars($link, ENT_QUOTES, 'UTF-8');
    $button = cta_button($link, 'Verify my email');

    $inner = <<<HTML
      <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;letter-spacing:-0.03em;color:#0f1c2e;">Verify your email</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#5a6b7d;">
        Thanks for joining <strong style="color:#0f1c2e;">{$safeApp}</strong>. Confirm your address to finish setting up your account.
      </p>
      {$button}
      <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#5a6b7d;">
        This link expires in 24 hours. If the button doesn’t work, copy and paste:<br />
        <a href="{$safeLink}" style="color:#0f6b5c;word-break:break-all;">{$safeLink}</a>
      </p>
    HTML;

    $mail = create_mailer();
    $mail->addAddress($email);
    $mail->Subject = "Verify your {$app} account";
    $mail->isHTML(true);
    $mail->Body = email_shell("Verify your {$app} account", $inner);
    $mail->AltBody = "Verify your {$app} account: {$link}";
    $mail->send();
}

function json_response(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    echo json_encode($payload);
    exit;
}
