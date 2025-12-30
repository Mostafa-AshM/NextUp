<?php
/**
 * =============================================================================
 * SESSION CHECK API ENDPOINT
 * =============================================================================
 * Returns the current login state to prevent UI flicker
 * Called on page load to verify if user is still logged in
 * 
 * Request: GET
 * Response: JSON with logged_in status, user_id, and username
 * =============================================================================
 */

require_once '../includes/db.php';
session_start();

header('Content-Type: application/json');

if (isset($_SESSION['user_id'])) {
    echo json_encode([
        'logged_in' => true,
        'user_id' => $_SESSION['user_id'],
        'username' => $_SESSION['username']
    ]);
} else {
    echo json_encode(['logged_in' => false]);
}
?>