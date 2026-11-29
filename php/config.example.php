<?php
/**
 * Copy this file to config.php and fill in your SMTP settings.
 * Gmail: host smtp.gmail.com, port 587, use an App Password (not your normal password).
 */
return [
    'app_name' => 'Ledgerly',
    // Public URL of this project (no trailing slash). Used in verification links.
    'app_base_url' => 'http://127.0.0.1:8080',

    // Random secret for verification tokens — change this.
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
