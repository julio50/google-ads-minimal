<?php
declare(strict_types=1);
defined('GOOGLE_ADS_CMD') || exit('Direct access denied');
/**
 * Handler: sync — Receive entity + performance data from Google Ads.
 *
 * Saves raw JSON payload to data/incoming/ and returns 200 immediately.
 */

function handle(): void {
    $data = get_json_input();
    $customerId = (string)require_field($data, 'customer_id');

    $dir = __DIR__ . '/../data/incoming';
    if (!is_dir($dir)) mkdir($dir, 0750, true);

    $filename = date('Y-m-d_His') . '_' . $customerId . '_' . bin2hex(random_bytes(4)) . '.json';
    $path = "$dir/$filename";

    $written = file_put_contents($path, json_encode($data, JSON_PRETTY_PRINT));
    if ($written === false) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Failed to write data file']);
        return;
    }

    $stats = [
        'campaigns'   => count($data['campaigns'] ?? []),
        'ad_groups'   => count($data['ad_groups'] ?? []),
        'keywords'    => count($data['keywords'] ?? []),
        'ads'         => count($data['ads'] ?? []),
        'performance' => count($data['performance'] ?? []),
    ];

    echo json_encode(['ok' => true, 'file' => $filename, 'stats' => $stats]);
}
