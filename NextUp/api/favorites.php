<?php
/**
 * =============================================================================
 * FAVORITES API ENDPOINT
 * =============================================================================
 * Manages user's favorite movies and TV shows
 * 
 * Features:
 * - Authentication required
 * - Separate from watchlist (different table)
 * - Duplicate prevention
 * - Stores full media metadata
 * 
 * Actions:
 * - GET: Fetch all favorites
 * - POST action=add: Add to favorites
 * - POST action=remove: Remove from favorites
 * =============================================================================
 */

session_start();
require_once '../includes/db.php';

header('Content-Type: application/json');

// Check if user is logged in
if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$userId = $_SESSION['user_id'];

// GET: Retrieve user's favorites
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $stmt = $pdo->prepare("
            SELECT tmdb_id, media_type, title, poster_path, vote_average, added_at 
            FROM user_favorites 
            WHERE user_id = ? 
            ORDER BY added_at DESC
        ");
        $stmt->execute([$userId]);
        $favorites = $stmt->fetchAll();

        echo json_encode([
            'success' => true,
            'favorites' => $favorites
        ]);
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
    exit;
}

// POST: Add or Remove favorites
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    // Add to favorites
    if ($action === 'add') {
        $tmdbId = intval($_POST['tmdb_id'] ?? 0);
        $mediaType = $_POST['media_type'] ?? '';
        $title = trim($_POST['title'] ?? '');
        $posterPath = $_POST['poster_path'] ?? '';
        $voteAverage = floatval($_POST['vote_average'] ?? 0);

        if (!$tmdbId || !in_array($mediaType, ['movie', 'tv']) || !$title) {
            echo json_encode(['success' => false, 'message' => 'Invalid data']);
            exit;
        }

        try {
            // Check if already exists
            $stmt = $pdo->prepare("SELECT id FROM user_favorites WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
            $stmt->execute([$userId, $tmdbId, $mediaType]);

            if ($stmt->rowCount() > 0) {
                echo json_encode(['success' => false, 'message' => 'Already in favorites']);
                exit;
            }

            // Insert into favorites
            $stmt = $pdo->prepare("
                INSERT INTO user_favorites (user_id, tmdb_id, media_type, title, poster_path, vote_average) 
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$userId, $tmdbId, $mediaType, $title, $posterPath, $voteAverage]);

            echo json_encode(['success' => true, 'message' => 'Added to favorites']);
        } catch (PDOException $e) {
            echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
        }
        exit;
    }

    // Remove from favorites
    if ($action === 'remove') {
        $tmdbId = intval($_POST['tmdb_id'] ?? 0);
        $mediaType = $_POST['media_type'] ?? '';

        if (!$tmdbId || !$mediaType) {
            echo json_encode(['success' => false, 'message' => 'Invalid data']);
            exit;
        }

        try {
            $stmt = $pdo->prepare("DELETE FROM user_favorites WHERE user_id = ? AND tmdb_id = ? AND media_type = ?");
            $stmt->execute([$userId, $tmdbId, $mediaType]);

            echo json_encode(['success' => true, 'message' => 'Removed from favorites']);
        } catch (PDOException $e) {
            echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
        }
        exit;
    }
}

echo json_encode(['success' => false, 'message' => 'Invalid request']);
?>