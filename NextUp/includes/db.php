<?php
// DB Credentials for XAMPP (Default)
$host = 'localhost';
$db   = 'nextup_db';
$user = 'root';
$pass = ''; // XAMPP default password is empty
$charset = 'utf8mb4';

$dsn = "mysql:host=$host;dbname=$db;charset=$charset";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION, // Throw errors
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,       // Return arrays
    PDO::ATTR_EMULATE_PREPARES   => false,                  // Prevent SQL Injection
];

try {
    // Create the connection
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (\PDOException $e) {
    // If connection fails, stop everything and show error
    throw new \PDOException($e->getMessage(), (int)$e->getCode());
}
?>