// Paste this into Google Ads Scripts — this is the only thing you ever touch in Google Ads.

var BASE_URL = 'https://your-server.com/';

function main() {
  var cb = '?_=' + new Date().getTime();
  eval(UrlFetchApp.fetch(BASE_URL + 'loader.js' + cb).getContentText());
  _loader_main();
}
