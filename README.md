# Google Ads Minimal Collector

**Automatically back up your Google Ads data to your own server — every hour, hands-free.**

No more relying solely on Google's interface to access your campaign history. This tool quietly runs in the background, copies your Google Ads data (campaigns, keywords, ads, performance metrics) to your own server, and stores it as plain files you can open, query, or feed into any other tool.

**Your data stays yours.** If Google's interface changes, goes down, or you lose account access, your history is safe on your server.

**Nothing is ever changed in Google Ads.** This tool only reads — it cannot pause campaigns, modify bids, or touch anything in your account. It is completely safe to run.

**Works with any account structure.** Single accounts and manager (MCC) accounts are both supported.

**No ongoing setup required.** Once installed, it runs on a schedule and you never have to touch it again. New campaigns, keywords, and ads are picked up automatically.

**Built for data analysis at scale.** Every entity — campaigns, ad groups, keywords, ads — is saved with its unique Google Ads ID. This means you can reliably join datasets across time periods, accounts, and tools without ambiguity. Whether you're building reports in a spreadsheet, a BI tool, or a custom dashboard, the IDs give you a consistent key to work with.

---

## For Developers

A lightweight, read-only collector that pulls data from Google Ads and stores it as flat JSON files on your server. No database required.

**One direction only:** Google Ads → Server. Nothing is ever written back to Google Ads.

## How It Works

A Google Ads Script runs on a schedule (e.g. hourly). It queries campaigns, ad groups, keywords, ads, negative keywords, and 7-day performance data, then POSTs everything to your PHP server in a single request. The server authenticates the request and saves the payload as a timestamped JSON file.

```
Google Ads Script
      │
      │  POST ?action=sync  (JSON payload)
      ▼
   api.php  ──►  handlers/sync.php  ──►  data/incoming/{timestamp}_{customerId}_{rand}.json
```

That's it. What you do with the JSON files is up to you — import into a database, process with a cron job, feed into a dashboard, etc.

## File Structure

```
google-ads-minimal/
├── api.php                  # Router — dispatches ?action= to handlers
├── config.php               # API key + timezone
├── google-ads-push.js       # Google Ads Script (paste into Google Ads)
├── handlers/
│   ├── sync.php             # Receives and saves push payload
│   ├── health.php           # Checks data directory is writable
│   └── housekeeping.php     # Deletes files older than 7 days
└── data/
    └── incoming/            # JSON files land here
```

## API Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `?action=health` | GET | No | Check server is ready |
| `?action=sync` | POST | Yes | Receive and save Google Ads data |
| `?action=housekeeping` | GET | Yes | Delete files older than 7 days |

Auth = `X-Api-Key` header must match the key in `config.php`.

## Payload Format

Each sync saves one JSON file per account with this structure:

```json
{
  "customer_id": "1234567890",
  "account": {
    "name": "My Account",
    "currency": "USD",
    "timezone": "America/New_York"
  },
  "campaigns": [
    {
      "campaign_id": "111",
      "name": "Brand",
      "status": "ENABLED",
      "budget_micros": 5000000
    }
  ],
  "ad_groups": [
    {
      "ad_group_id": "222",
      "name": "Brand - Exact",
      "status": "ENABLED",
      "campaign_id": "111"
    }
  ],
  "keywords": [
    {
      "keyword_id": "333",
      "text": "my brand",
      "match_type": "EXACT",
      "status": "ENABLED",
      "serving_status": "serving",
      "ad_group_id": "222"
    }
  ],
  "ads": [
    {
      "ad_id": "444",
      "type": "RESPONSIVE_SEARCH_AD",
      "status": "ENABLED",
      "ad_group_id": "222"
    }
  ],
  "negative_keywords": [
    {
      "keyword_text": "free",
      "match_type": "BROAD",
      "level": "campaign",
      "campaign_id": "111",
      "ad_group_id": ""
    }
  ],
  "performance": [
    {
      "entity_type": "campaign",
      "entity_id": "111",
      "entity_name": "Brand",
      "date": "2024-01-15",
      "impressions": 1200,
      "clicks": 80,
      "cost_micros": 4500000,
      "conversions": 5,
      "conversion_value": 250.0
    }
  ]
}
```

Cost values are in micros (divide by 1,000,000 to get the actual currency amount).

## Setup

### 1. Server

**Requirements:** PHP 8.1+, web server (Apache/Nginx)

Clone or upload the files to your server:

```bash
git clone https://git.sti.luxmarketing.agency/julio/google-ads-minimal.git
cd google-ads-minimal
mkdir -p data/incoming
chmod 750 data/incoming
```

**Edit `config.php`:**

```php
define('API_KEY', 'your-secret-key-here');
define('TIMEZONE', 'America/New_York');
```

Generate a secure API key:

```bash
openssl rand -hex 32
```

**Make sure `data/incoming/` is writable by your web server user** (e.g. `www-data`):

```bash
chown www-data:www-data data/incoming
```

**Block direct access to `data/` and `config.php`** — add to `.htaccess` or Nginx config:

```apache
# Apache
<FilesMatch "config\.php">
    Require all denied
</FilesMatch>
<Directory "data">
    Require all denied
</Directory>
```

```nginx
# Nginx
location ~* /data/ { deny all; }
location ~* /config\.php { deny all; }
```

Verify the server is ready:

```bash
curl https://your-server.com/api.php?action=health
# {"ok":true,"time":"2024-01-15T10:00:00+00:00"}
```

### 2. Google Ads Script

1. Open [Google Ads](https://ads.google.com) → **Tools & Settings** → **Bulk Actions** → **Scripts**
2. Create a new script and paste the contents of `google-ads-push.js`
3. Update the `CONFIG` block at the top:

```javascript
var CONFIG = {
  API_URL: 'https://your-server.com/api.php',
  API_KEY: 'your-secret-key-here',  // must match config.php
  METRICS_DAYS: 7,
};
```

4. Click **Preview** to test — check the logs for `Sync OK`
5. Set the schedule to run **hourly**

The script works in both single-account and MCC (manager account) contexts.

### 3. Housekeeping (optional)

Set up a daily cron job to delete files older than 7 days:

```bash
0 3 * * * curl -s -H "X-Api-Key: your-secret-key-here" \
  https://your-server.com/api.php?action=housekeeping
```

## Verification

**Check a recent sync file:**

```bash
ls -lh data/incoming/
cat data/incoming/2024-01-15_100000_1234567890_abcd1234.json | python3 -m json.tool
```

**Test sync endpoint manually:**

```bash
curl -s -X POST \
  -H "X-Api-Key: your-secret-key-here" \
  -H "Content-Type: application/json" \
  -d '{"customer_id":"123","campaigns":[],"ad_groups":[],"keywords":[],"ads":[],"negative_keywords":[],"performance":[]}' \
  https://your-server.com/api.php?action=sync
```

Expected response:

```json
{"ok":true,"file":"2024-01-15_100000_123_abcd1234.json","stats":{"campaigns":0,"ad_groups":0,"keywords":0,"ads":0,"performance":0}}
```

## Extending

To process the incoming JSON files, add your own handler:

1. Create `handlers/my-processor.php` defining a `handle()` function
2. Add `'my-processor' => ['GET', 'POST']` to the `$routes` array in `api.php`
3. Call it from a cron job or trigger it manually

Example — import into SQLite:

```bash
0 * * * * php /path/to/my-processor.php
```

## License

MIT
