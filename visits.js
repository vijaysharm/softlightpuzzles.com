// Counts visits with GoatCounter: totals only, no cookies. What it records is described in app/privacy.html; change both together.
(() => {
  // The account's name on goatcounter.com. It is also in the Content-Security-Policy of daily/index.html.
  const code = 'softlightpuzzles';
  // A reader whose browser asks not to be tracked is not counted, and nothing is loaded.
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  window.goatcounter = { endpoint: `https://${code}.goatcounter.com/count`, path: location.pathname };
  const script = document.createElement('script');
  script.src = 'https://gc.zgo.at/count.v5.js';
  script.integrity = 'sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ';
  script.crossOrigin = 'anonymous';
  script.async = true;
  document.head.append(script);

  window.softlightCount = name => window.goatcounter.count?.({ path: name, title: name, event: true });
})();
