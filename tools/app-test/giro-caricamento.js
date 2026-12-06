// Riquadri di caricamento e "tira giu" per aggiornare. Usare con:
// STEPS= PRE="window.__MOCKSLOW = { players: 6000, competitions: 6000 }" EXTRA=tools/app-test/giro-caricamento.js node tools/app-test/run.js
(async () => {
  for (const pg of ['home','calendario','classifica','mercato','teams','formazione']) { await p.evaluate(s => window.goPage(s), pg); await p.waitForTimeout(250); await snap('sk_' + pg); }
  await p.waitForTimeout(7000); await snap('sk_after');
  await p.evaluate(() => window.goPage('home')); await p.waitForTimeout(800);
  const cdp = await p.context().newCDPSession(p);
  const t = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await t('touchStart', 200); for (let y = 210; y <= 400; y += 15) { await t('touchMove', y); await p.waitForTimeout(16); }
  await snap('ptr_pull'); await t('touchEnd'); await p.waitForTimeout(150); await snap('ptr_loading'); await p.waitForTimeout(1500); await snap('ptr_done');
})()
