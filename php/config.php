<?php
/**
 * SMTP settings for verification + welcome emails.
 * Fill in username/password before testing live mail.
 */
return [
    'app_name' => 'Ledgerly',
    'app_base_url' => 'http://127.0.0.1:8080',
    'verify_secret' => 'ledgerly-verify-secret-change-in-production-9f3a2c',

    'smtp' => [
        'host' => 'smtp.gmail.com',
        'port' => 587,
        'encryption' => 'tls',
        'username' => '',
        'password' => '',
        'from_email' => '',
        'from_name' => 'Ledgerly',
    ],
];
