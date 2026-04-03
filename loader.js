/**
 * Google Ads Script Loader
 *
 * Fetched and executed by the snippet in Google Ads Scripts.
 * Reads manifest.json to determine schedule and which scripts to run.
 */
var BASE_URL = 'https://your-server.com/';
var _CB = '?_=' + new Date().getTime();

function _loader_main() {
  var manifest = JSON.parse(
    UrlFetchApp.fetch(BASE_URL + 'manifest.json' + _CB).getContentText()
  );

  if (!_shouldRun(manifest.schedule)) {
    Logger.log('Outside scheduled hours. Skipping.');
    return;
  }

  for (var i = 0; i < manifest.scripts.length; i++) {
    _runScript(manifest.scripts[i]);
  }
}

function _shouldRun(schedule) {
  if (!schedule) return true;

  var tz = schedule.timezone || 'America/New_York';
  var now = new Date();
  var hour = parseInt(Utilities.formatDate(now, tz, 'H'), 10);
  var day = parseInt(Utilities.formatDate(now, tz, 'u'), 10);

  if (schedule.days && schedule.days.indexOf(day) === -1) return false;
  if (schedule.hours && schedule.hours.indexOf(hour) === -1) return false;

  return true;
}

function _runScript(name) {
  var url = BASE_URL + name + _CB;
  Logger.log('Fetching: ' + name);
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });

  if (response.getResponseCode() !== 200) {
    Logger.log('ERROR: Failed to fetch ' + name + ' (HTTP ' + response.getResponseCode() + ')');
    return;
  }

  var code = response.getContentText();
  code = code.replace(/function main\s*\(\)/, 'function _run_script()');
  eval(code);
  eval('_run_script()');
  Logger.log('Completed: ' + name);
}
