(async () => {
  await p.evaluate(() => window.goPage('live')); await p.waitForTimeout(3000); await snap('l_live');
  await p.evaluate(() => window.scrollTo(0, 600)); await p.waitForTimeout(500); await snap('l_live2');
  const st = p.getByText('Stadio', { exact: true }).first(); if (await st.isVisible()) { await st.click(); await p.waitForTimeout(6000); await snap('l_stadio'); }
  await p.evaluate(() => window.goPage('classifica')); await p.waitForTimeout(1500); await snap('l_classifica');
  await p.evaluate(() => window.goPage('home')); await p.waitForTimeout(1500); await snap('l_home');
})()
