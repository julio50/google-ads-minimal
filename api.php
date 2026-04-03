<?php
/**
 * Google Ads Collector — Router
 *
 * Receives data from Google Ads Scripts and saves to flat JSON files.
 * Read-only: no write-back to Google Ads.
 */

declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('Pragma: no-cache');

define('GOOGLE_ADS_CMD', true);

require_once __DIR__ . '/config.php';
date_default_timezone_set(TIMEZONE);

// ─── Input Helpers ────────────────────────────────────────────────────────────

function get_json_input(int $maxBytes = 10 * 1024 * 1024): array {
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw !== false && strlen($raw) > $maxBytes) {
        http_response_code(413);
        echo json_encode(['ok' => false, 'error' => 'Payload too large (max ' . ($maxBytes / 1024 / 1024) . 'MB)']);
        exit;
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid JSON body']);
        exit;
    }
    return $data;
}

function require_field(array $data, string $field): mixed {
    if (!isset($data[$field]) || $data[$field] === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => "Missing required field: $field"]);
        exit;
    }
    return $data[$field];
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

function authenticate(): void {
    $key = $_SERVER['HTTP_X_API_KEY'] ?? '';
    if (!hash_equals(API_KEY, $key)) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'Unauthorized']);
        exit;
    }
}

// ─── Router ───────────────────────────────────────────────────────────────────

$action = $_GET['action'] ?? '';

$routes = [
    'health'      => ['GET'],
    'sync'        => ['POST'],
    'housekeeping' => ['GET', 'POST'],
];

if (!isset($routes[$action])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Unknown action. Available: ' . implode(', ', array_keys($routes))]);
    exit;
}

if ($action !== 'health') {
    authenticate();
}

if (!in_array($_SERVER['REQUEST_METHOD'], $routes[$action], true)) {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => implode('/', $routes[$action]) . ' required']);
    exit;
}

require_once __DIR__ . "/handlers/$action.php";
handle();
