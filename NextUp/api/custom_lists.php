<?php
session_start();
require_once '../includes/db.php';

header('Content-Type: application/json');

// Check if user is logged in
if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$userId = $_SESSION['user_id'];

// GET: Retrieve user's custom lists
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? 'get_all';

    try {
        // Get all lists for user
        if ($action === 'get_all') {
            $stmt = $pdo->prepare("
                SELECT l.*, COUNT(li.id) as item_count
                FROM lists l
                LEFT JOIN list_items li ON l.id = li.list_id
                WHERE l.user_id = ?
                GROUP BY l.id
                ORDER BY l.created_at DESC
            ");
            $stmt->execute([$userId]);
            $lists = $stmt->fetchAll();

            echo json_encode([
                'success' => true,
                'lists' => $lists
            ]);
        }
        // Get items in a specific list
        else if ($action === 'get_items') {
            $listId = intval($_GET['list_id'] ?? 0);

            // Verify list belongs to user
            $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
            $stmt->execute([$listId, $userId]);

            if ($stmt->rowCount() === 0) {
                echo json_encode(['success' => false, 'message' => 'List not found']);
                exit;
            }

            $stmt = $pdo->prepare("
                SELECT * FROM list_items 
                WHERE list_id = ? 
                ORDER BY added_at DESC
            ");
            $stmt->execute([$listId]);
            $items = $stmt->fetchAll();

            echo json_encode([
                'success' => true,
                'items' => $items
            ]);
        }
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
    exit;
}

// POST: Create, update, or manage lists
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    try {
        // Create new list
        if ($action === 'create') {
            $name = trim($_POST['name'] ?? '');

            if (empty($name)) {
                echo json_encode(['success' => false, 'message' => 'List name required']);
                exit;
            }

            $stmt = $pdo->prepare("
                INSERT INTO lists (user_id, name, is_default) 
                VALUES (?, ?, 0)
            ");
            $stmt->execute([$userId, $name]);

            echo json_encode([
                'success' => true,
                'message' => 'List created',
                'list_id' => $pdo->lastInsertId()
            ]);
        }
        // Add item to list
        else if ($action === 'add_item') {
            $listId = intval($_POST['list_id'] ?? 0);
            $tmdbId = intval($_POST['tmdb_id'] ?? 0);
            $mediaType = $_POST['media_type'] ?? '';
            $title = trim($_POST['title'] ?? '');
            $posterPath = $_POST['poster_path'] ?? '';
            $voteAverage = floatval($_POST['vote_average'] ?? 0);

            if (!$listId || !$tmdbId || !in_array($mediaType, ['movie', 'tv']) || !$title) {
                echo json_encode(['success' => false, 'message' => 'Invalid data']);
                exit;
            }

            // Verify list belongs to user
            $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
            $stmt->execute([$listId, $userId]);

            if ($stmt->rowCount() === 0) {
                echo json_encode(['success' => false, 'message' => 'List not found']);
                exit;
            }

            // Check if item already in list
            $stmt = $pdo->prepare("SELECT id FROM list_items WHERE list_id = ? AND tmdb_id = ? AND media_type = ?");
            $stmt->execute([$listId, $tmdbId, $mediaType]);

            if ($stmt->rowCount() > 0) {
                echo json_encode(['success' => false, 'message' => 'Item already in list']);
                exit;
            }

            // Add item
            $stmt = $pdo->prepare("
                INSERT INTO list_items (list_id, tmdb_id, media_type, title, poster_path, vote_average) 
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$listId, $tmdbId, $mediaType, $title, $posterPath, $voteAverage]);

            echo json_encode(['success' => true, 'message' => 'Added to list']);
        }
        // Remove item from list
        else if ($action === 'remove_item') {
            $listId = intval($_POST['list_id'] ?? 0);
            $itemId = intval($_POST['item_id'] ?? 0);

            // Verify list belongs to user
            $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
            $stmt->execute([$listId, $userId]);

            if ($stmt->rowCount() === 0) {
                echo json_encode(['success' => false, 'message' => 'List not found']);
                exit;
            }

            $stmt = $pdo->prepare("DELETE FROM list_items WHERE id = ? AND list_id = ?");
            $stmt->execute([$itemId, $listId]);

            echo json_encode(['success' => true, 'message' => 'Item removed']);
        }
        // Delete entire list
        else if ($action === 'delete') {
            $listId = intval($_POST['list_id'] ?? 0);

            // Verify list belongs to user and is not default
            $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ? AND is_default = 0");
            $stmt->execute([$listId, $userId]);

            if ($stmt->rowCount() === 0) {
                echo json_encode(['success' => false, 'message' => 'Cannot delete this list']);
                exit;
            }

            // Delete all items first
            $stmt = $pdo->prepare("DELETE FROM list_items WHERE list_id = ?");
            $stmt->execute([$listId]);

            // Delete list
            $stmt = $pdo->prepare("DELETE FROM lists WHERE id = ?");
            $stmt->execute([$listId]);

            echo json_encode(['success' => true, 'message' => 'List deleted']);
        }
        // Rename list
        else if ($action === 'rename') {
            $listId = intval($_POST['list_id'] ?? 0);
            $name = trim($_POST['name'] ?? '');

            if (empty($name)) {
                echo json_encode(['success' => false, 'message' => 'List name required']);
                exit;
            }

            // Verify list belongs to user
            $stmt = $pdo->prepare("SELECT id FROM lists WHERE id = ? AND user_id = ?");
            $stmt->execute([$listId, $userId]);

            if ($stmt->rowCount() === 0) {
                echo json_encode(['success' => false, 'message' => 'List not found']);
                exit;
            }

            $stmt = $pdo->prepare("UPDATE lists SET name = ? WHERE id = ?");
            $stmt->execute([$name, $listId]);

            echo json_encode(['success' => true, 'message' => 'List renamed']);
        }
    } catch (PDOException $e) {
        echo json_encode(['success' => false, 'message' => 'Database error: ' . $e->getMessage()]);
    }
    exit;
}

echo json_encode(['success' => false, 'message' => 'Invalid request']);
?>