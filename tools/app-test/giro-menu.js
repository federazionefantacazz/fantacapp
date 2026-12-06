(async () => {
  for (const m of ['settings','team','listone','svincolati','notifiche']) { await p.evaluate(m => window.openMenuPage(m), m); await p.waitForTimeout(1500); await snap('m_' + m); await p.evaluate(() => window.closeMenuPanel({ all: true })); await p.waitForTimeout(400); }
  await p.evaluate(() => window.goPage('teams')); await p.waitForTimeout(800);
  await p.locator('#page-teams').getByText('Atletico Ma Non Troppo').first().click(); await p.waitForTimeout(1500); await snap('t_detail');
  if (await p.isVisible('#btn-info-club')) { await p.click('#btn-info-club'); await p.waitForTimeout(1200); await snap('t_info'); await p.keyboard.press('Escape'); }
  await p.evaluate(() => window.goPage('home')); await p.waitForTimeout(800);
  await p.locator('#homeLastMatch').click().catch(e => console.log('no rivedi')); await p.waitForTimeout(2500); await snap('h_rivedi');
})()
