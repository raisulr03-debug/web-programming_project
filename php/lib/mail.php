<?php

use PHPMailer\PHPMailer\Exception;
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
    $mail->Port = (int) $smtp['port'];
    $mail->SMTPAuth = true;
    $mail->Username = $smtp['username'];
    $mail->Password = $smtp['password'];
    $mail->SMTPSecure = $smtp['encryption'] === 'ssl'
        ? PHPMailer::ENCRYPTION_SMTPS
        : PHPMailer::ENCRYPTION_STARTTLS;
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
    $url = rtrim($config['app_base_url'], '/') . '/php/verify.php?' . $query;
    return ['url' => $url, 'expires' => $expiresAt, 'token' => $token];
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

function send_welcome_email(string $email): void
{
    $config = app_config();
    $app = $config['app_name'];
    $mail = create_mailer();
    $mail->addAddress($email);
    $mail->Subject = "Welcome to {$app}";
    $mail->isHTML(true);
    $mail->Body = <<<HTML
      <p>Hi,</p>
      <p>Welcome to <strong>{$app}</strong> — your personal expense tracker.</p>
      <p>Sign in anytime to log spending, organize categories, and see monthly totals.</p>
      <p>— The {$app} team</p>
    HTML;
    $mail->AltBody = "Welcome to {$app}. Sign in anytime to track your spending.";
    $mail->send();
}

function send_verification_email(string $email): void
{
    $config = app_config();
    $app = $config['app_name'];
    $link = verification_link($email)['url'];

    $mail = create_mailer();
    $mail->addAddress($email);
    $mail->Subject = "Verify your {$app} account";
    $mail->isHTML(true);
    $mail->Body = <<<HTML
      <p>Hi,</p>
      <p>Thanks for creating a {$app} account. Please verify your email:</p>
      <p><a href="{$link}">Verify my email</a></p>
      <p>This link expires in 24 hours. If you did not sign up, you can ignore this message.</p>
      <p>— The {$app} team</p>
    HTML;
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
