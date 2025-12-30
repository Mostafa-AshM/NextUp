<?php
/**
 * =============================================================================
 * PROFILE API ENDPOINT
 * =============================================================================
 * Manages user profile data and settings
 * 
 * Features:
 * - Get profile data (username, email, bio, picture, stats)
 * - Update bio (max 300 characters)
 * - Upload profile picture (JPG, PNG, GIF, WEBP, max 5MB)
 * - Auto-deletes old profile pictures
 * - File validation and security checks
 * 
 * Actions:
 * - GET: Fetch profile data
 * - POST action=update_bio: Update user bio
 * - POST action=upload_picture: Upload new profile picture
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

// GET: Retrieve profile data
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $stmt = $pdo->prepare("SELECT username, email, profile_picture, bio FROM users WHERE id = ?");
        $stmt->execute([$userId]);
        $user = $stmt->fetch();

        if ($user) {
            // Get favorites count
            $stmtFav = $pdo->prepare("SELECT COUNT(*) as count FROM user_favorites WHERE user_id = ?");
            $stmtFav->execute([$userId]);
            $favCount = $stmtFav->fetch()['count'];

            echo json_encode([
                'success' => true,
                'user' => [
                    'username' => $user['username'],
                    'email' => $user['email'],
                    'profile_picture' => $user['profile_picture'],
                    'bio' => $user['bio'],
                    'favorites_count' => $favCount
                ]
            ]);
        } else {
            echo json_encode(['success' => false, 'message' => 'User not found']);
        }
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
    exit;
}

// POST: Update profile
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    // Update Bio
    if ($action === 'update_bio') {
        $bio = trim($_POST['bio'] ?? '');

        if (strlen($bio) > 300) {
            echo json_encode(['success' => false, 'message' => 'Bio must be 300 characters or less']);
            exit;
        }

        try {
            $stmt = $pdo->prepare("UPDATE users SET bio = ? WHERE id = ?");
            $stmt->execute([$bio, $userId]);
            echo json_encode(['success' => true, 'message' => 'Bio updated successfully']);
        } catch (PDOException $e) {
            echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
        }
        exit;
    }

    // Upload Profile Picture
    if ($action === 'upload_picture') {
        if (!isset($_FILES['profile_picture'])) {
            echo json_encode(['success' => false, 'message' => 'No file uploaded']);
            exit;
        }

        $file = $_FILES['profile_picture'];
        $allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        $maxSize = 5 * 1024 * 1024; // 5MB

        // Validate file type
        if (!in_array($file['type'], $allowedTypes)) {
            echo json_encode(['success' => false, 'message' => 'Invalid file type. Only JPG, PNG, GIF, and WEBP allowed']);
            exit;
        }

        // Validate file size
        if ($file['size'] > $maxSize) {
            echo json_encode(['success' => false, 'message' => 'File too large. Maximum 5MB']);
            exit;
        }

        // Create uploads directory if it doesn't exist
        $uploadDir = '../uploads/profiles/';
        if (!file_exists($uploadDir)) {
            mkdir($uploadDir, 0777, true);
        }

        // Generate unique filename
        $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
        $filename = 'profile_' . $userId . '_' . time() . '.' . $extension;
        $filepath = $uploadDir . $filename;

        // Delete old profile picture if exists
        try {
            $stmt = $pdo->prepare("SELECT profile_picture FROM users WHERE id = ?");
            $stmt->execute([$userId]);
            $oldPicture = $stmt->fetch()['profile_picture'];
            if ($oldPicture && file_exists('../' . $oldPicture)) {
                unlink('../' . $oldPicture);
            }
        } catch (Exception $e) {
            // Continue even if deletion fails
        }

        // Move uploaded file
        if (move_uploaded_file($file['tmp_name'], $filepath)) {
            $dbPath = 'uploads/profiles/' . $filename;

            try {
                $stmt = $pdo->prepare("UPDATE users SET profile_picture = ? WHERE id = ?");
                $stmt->execute([$dbPath, $userId]);
                echo json_encode([
                    'success' => true,
                    'message' => 'Profile picture updated',
                    'profile_picture' => $dbPath
                ]);
            } catch (PDOException $e) {
                echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
            }
        } else {
            echo json_encode(['success' => false, 'message' => 'Failed to upload file']);
        }
        exit;
    }
}

echo json_encode(['success' => false, 'message' => 'Invalid request']);
?>