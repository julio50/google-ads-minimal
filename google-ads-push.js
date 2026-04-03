/**
 * Google Ads Push Script
 *
 * Runs GAQL queries to collect entities + performance data,
 * then POSTs everything to the server in one request.
 *
 * Works in both MCC (multi-account) and single-account contexts.
 */

var CONFIG = {
  API_URL: 'https://your-server.com/api.php',
  API_KEY: 'CHANGE_ME',
  METRICS_DAYS: 7,
};

function main() {
  var isMcc = (typeof AdsManagerApp !== 'undefined');
  var accounts = getAccounts_();
  accounts.forEach(function(account) {
    if (isMcc) AdsManagerApp.select(account);
    var customerId = account.getCustomerId().replace(/-/g, '');
    Logger.log('Processing account: ' + account.getName() + ' (' + customerId + ')');

    var payload = {
      customer_id: customerId,
      account: {
        name: account.getName(),
        currency: account.getCurrencyCode(),
        timezone: account.getTimeZone(),
      },
      campaigns: [],
      ad_groups: [],
      keywords: [],
      ads: [],
      negative_keywords: [],
      performance: [],
    };

    var seenCampaigns = {};
    var seenAdGroups = {};
    var seenKeywords = {};
    var seenAds = {};

    // ── Campaigns ───────────────────────────────────────────────────────────
    var rows = AdsApp.search(
      'SELECT campaign.id, campaign.name, campaign.status, ' +
      'campaign_budget.amount_micros, ' +
      'metrics.impressions, metrics.clicks, metrics.cost_micros, ' +
      'metrics.conversions, metrics.conversions_value, segments.date ' +
      'FROM campaign WHERE segments.date DURING LAST_7_DAYS'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var cid = String(row.campaign.id);
      if (!seenCampaigns[cid]) {
        seenCampaigns[cid] = true;
        payload.campaigns.push({
          campaign_id: cid,
          name: row.campaign.name,
          status: row.campaign.status,
          budget_micros: Number(row.campaignBudget.amountMicros || 0),
        });
      }
      payload.performance.push({
        entity_type: 'campaign',
        entity_id: cid,
        entity_name: row.campaign.name,
        date: row.segments.date,
        impressions: Number(row.metrics.impressions),
        clicks: Number(row.metrics.clicks),
        cost_micros: Number(row.metrics.costMicros),
        conversions: Number(row.metrics.conversions),
        conversion_value: Number(row.metrics.conversionsValue),
      });
    }

    // ── Ad Groups ───────────────────────────────────────────────────────────
    rows = AdsApp.search(
      'SELECT ad_group.id, ad_group.name, ad_group.status, ' +
      'ad_group.campaign, ' +
      'metrics.impressions, metrics.clicks, metrics.cost_micros, ' +
      'metrics.conversions, metrics.conversions_value, segments.date ' +
      'FROM ad_group WHERE segments.date DURING LAST_7_DAYS'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var agid = String(row.adGroup.id);
      var campId = extractId_(row.adGroup.campaign);
      if (!seenAdGroups[agid]) {
        seenAdGroups[agid] = true;
        payload.ad_groups.push({
          ad_group_id: agid,
          name: row.adGroup.name,
          status: row.adGroup.status,
          campaign_id: campId,
        });
      }
      payload.performance.push({
        entity_type: 'ad_group',
        entity_id: agid,
        entity_name: row.adGroup.name,
        date: row.segments.date,
        impressions: Number(row.metrics.impressions),
        clicks: Number(row.metrics.clicks),
        cost_micros: Number(row.metrics.costMicros),
        conversions: Number(row.metrics.conversions),
        conversion_value: Number(row.metrics.conversionsValue),
      });
    }

    // ── Keywords (all, including low search volume) ─────────────────────────
    rows = AdsApp.search(
      'SELECT ad_group_criterion.criterion_id, ' +
      'ad_group_criterion.keyword.text, ' +
      'ad_group_criterion.keyword.match_type, ' +
      'ad_group_criterion.status, ' +
      'ad_group_criterion.system_serving_status, ' +
      'ad_group_criterion.ad_group ' +
      'FROM ad_group_criterion ' +
      'WHERE ad_group_criterion.type = "KEYWORD" ' +
      'AND ad_group_criterion.negative = false ' +
      'AND ad_group_criterion.status != "REMOVED"'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var kwid = String(row.adGroupCriterion.criterionId);
      var agId = extractId_(row.adGroupCriterion.adGroup);
      if (!seenKeywords[kwid]) {
        seenKeywords[kwid] = true;
        payload.keywords.push({
          keyword_id: kwid,
          text: row.adGroupCriterion.keyword.text,
          match_type: row.adGroupCriterion.keyword.matchType,
          status: row.adGroupCriterion.status,
          serving_status: (row.adGroupCriterion.systemServingStatus || '').toLowerCase(),
          ad_group_id: agId,
        });
      }
    }

    // ── Keyword performance ─────────────────────────────────────────────────
    rows = AdsApp.search(
      'SELECT ad_group_criterion.criterion_id, ' +
      'ad_group_criterion.keyword.text, ' +
      'ad_group_criterion.keyword.match_type, ' +
      'ad_group_criterion.status, ' +
      'ad_group_criterion.ad_group, ' +
      'metrics.impressions, metrics.clicks, metrics.cost_micros, ' +
      'metrics.conversions, metrics.conversions_value, segments.date ' +
      'FROM keyword_view WHERE segments.date DURING LAST_7_DAYS'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var kwid = String(row.adGroupCriterion.criterionId);
      var agId = extractId_(row.adGroupCriterion.adGroup);
      if (!seenKeywords[kwid]) {
        seenKeywords[kwid] = true;
        payload.keywords.push({
          keyword_id: kwid,
          text: row.adGroupCriterion.keyword.text,
          match_type: row.adGroupCriterion.keyword.matchType,
          status: row.adGroupCriterion.status,
          serving_status: '',
          ad_group_id: agId,
        });
      }
      payload.performance.push({
        entity_type: 'keyword',
        entity_id: kwid,
        entity_name: row.adGroupCriterion.keyword.text,
        date: row.segments.date,
        impressions: Number(row.metrics.impressions),
        clicks: Number(row.metrics.clicks),
        cost_micros: Number(row.metrics.costMicros),
        conversions: Number(row.metrics.conversions),
        conversion_value: Number(row.metrics.conversionsValue),
      });
    }

    // ── Ads ─────────────────────────────────────────────────────────────────
    rows = AdsApp.search(
      'SELECT ad_group_ad.ad.id, ad_group_ad.ad.type, ' +
      'ad_group_ad.status, ad_group_ad.ad_group, ' +
      'metrics.impressions, metrics.clicks, metrics.cost_micros, ' +
      'metrics.conversions, metrics.conversions_value, segments.date ' +
      'FROM ad_group_ad WHERE segments.date DURING LAST_7_DAYS'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var adid = String(row.adGroupAd.ad.id);
      var agId = extractId_(row.adGroupAd.adGroup);
      if (!seenAds[adid]) {
        seenAds[adid] = true;
        payload.ads.push({
          ad_id: adid,
          type: row.adGroupAd.ad.type,
          status: row.adGroupAd.status,
          ad_group_id: agId,
        });
      }
      payload.performance.push({
        entity_type: 'ad',
        entity_id: adid,
        entity_name: 'Ad ' + adid,
        date: row.segments.date,
        impressions: Number(row.metrics.impressions),
        clicks: Number(row.metrics.clicks),
        cost_micros: Number(row.metrics.costMicros),
        conversions: Number(row.metrics.conversions),
        conversion_value: Number(row.metrics.conversionsValue),
      });
    }

    // ── Negative Keywords (campaign-level) ──────────────────────────────────
    var seenNegatives = {};
    rows = AdsApp.search(
      'SELECT campaign_criterion.keyword.text, ' +
      'campaign_criterion.keyword.match_type, ' +
      'campaign_criterion.campaign ' +
      'FROM campaign_criterion ' +
      'WHERE campaign_criterion.type = "KEYWORD" AND campaign_criterion.negative = true'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var text = row.campaignCriterion.keyword.text;
      var campId = extractId_(row.campaignCriterion.campaign);
      var key = 'campaign_' + campId + '_' + text;
      if (!seenNegatives[key]) {
        seenNegatives[key] = true;
        payload.negative_keywords.push({
          keyword_text: text,
          match_type: row.campaignCriterion.keyword.matchType,
          level: 'campaign',
          campaign_id: campId,
          ad_group_id: '',
        });
      }
    }

    // ── Negative Keywords (ad group-level) ─────────────────────────────────
    rows = AdsApp.search(
      'SELECT ad_group_criterion.keyword.text, ' +
      'ad_group_criterion.keyword.match_type, ' +
      'ad_group_criterion.ad_group ' +
      'FROM ad_group_criterion ' +
      'WHERE ad_group_criterion.type = "KEYWORD" AND ad_group_criterion.negative = true'
    );
    while (rows.hasNext()) {
      var row = rows.next();
      var text = row.adGroupCriterion.keyword.text;
      var agId = extractId_(row.adGroupCriterion.adGroup);
      var key = 'adgroup_' + agId + '_' + text;
      if (!seenNegatives[key]) {
        seenNegatives[key] = true;
        payload.negative_keywords.push({
          keyword_text: text,
          match_type: row.adGroupCriterion.keyword.matchType,
          level: 'ad_group',
          campaign_id: '',
          ad_group_id: agId,
        });
      }
    }

    // ── POST to server ──────────────────────────────────────────────────────
    Logger.log('Sending: ' + payload.campaigns.length + ' campaigns, ' +
      payload.ad_groups.length + ' ad groups, ' +
      payload.keywords.length + ' keywords, ' +
      payload.ads.length + ' ads, ' +
      payload.negative_keywords.length + ' neg kws, ' +
      payload.performance.length + ' perf rows');

    var response = UrlFetchApp.fetch(CONFIG.API_URL + '?action=sync', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Api-Key': CONFIG.API_KEY },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });

    var code = response.getResponseCode();
    var body = response.getContentText();
    if (code === 200) {
      Logger.log('Sync OK: ' + JSON.stringify(JSON.parse(body).stats));
    } else {
      Logger.log('Sync FAILED (' + code + '): ' + body);
    }
  });
}

function getAccounts_() {
  if (typeof AdsManagerApp !== 'undefined') {
    var accounts = [];
    var iter = AdsManagerApp.accounts().get();
    while (iter.hasNext()) accounts.push(iter.next());
    return accounts;
  }
  return [AdsApp.currentAccount()];
}

function extractId_(resourceName) {
  if (!resourceName) return '';
  var parts = String(resourceName).split('/');
  return parts[parts.length - 1];
}
