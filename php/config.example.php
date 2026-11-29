<?php
/**
 * Copy this file to config.php and fill in your SMTP settings.
 * Gmail: host smtp.gmail.com, port 587, use an App Password (not your normal password).
 */
return [
    'app_name' => 'Ledgerly',
    // Public site URL used in verification + welcome email links (no trailing slash).
    'app_base_url' => 'https://your-username.github.io/web-programming_project',

    // Must match js/config.js VERIFY_SECRET.
    'verify_secret' => 'change-me-to-a-long-random-string',

    'smtp' => [
        'host' => 'smtp.gmail.com',
        'port' => 587,
        'encryption' => 'tls', // tls or ssl
        'username' => 'your-email@gmail.com',
        'password' => 'your-app-password',
        'from_email' => 'your-email@gmail.com',
        'from_name' => 'Ledgerly',
    ],
];
