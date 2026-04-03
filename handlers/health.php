<?php
declare(strict_types=1);
defined('GOOGLE_ADS_CMD') || exit('Direct access denied');
/**
 * Handler: health — Check that the data directory is writable.
 */

function handle(): void {
    $dir = __DIR__ . '/../data/incoming';
    if (is_dir($dir) && is_writable($dir)) {
        echo json_encode(['ok' => true, 'time' => date('c')]);
    } else {
        http_response_code(503);
        echo json_encode(['ok' => false, 'error' => 'Data directory not writable']);
    }
}
