<?php
declare(strict_types=1);
defined('GOOGLE_ADS_CMD') || exit('Direct access denied');
/**
 * Handler: housekeeping — Delete files older than 7 days from data/incoming/.
 */

function handle(): void {
    $dir = __DIR__ . '/../data/incoming';
    $cutoff = time() - (7 * 86400);
    $deleted = 0;
    $errors = [];

    foreach (glob("$dir/*.json") as $file) {
        if (filemtime($file) < $cutoff) {
            if (unlink($file)) {
                $deleted++;
            } else {
                $errors[] = basename($file);
            }
        }
    }

    $report = ['deleted' => $deleted];
    if ($errors) $report['errors'] = $errors;

    echo json_encode(['ok' => true, 'report' => $report]);
}
