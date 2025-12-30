<?php
/**
 * =============================================================================
 * USER LOGOUT API ENDPOINT
 * =============================================================================
 * Destroys the user's session and logs them out
 * 
 * Request: GET or POST
 * Response: JSON with success status
 * =============================================================================
 */

session_start();
session_destroy(); // Kill the session on the server
header('Content-Type: application/json');
echo json_encode(['success' => true]);
?>