// Giro di prova dell'app con Firebase finto (fb.js) e dati inventati (data.js). Vedi README.md.
// Variabili: URL (index.html | admin.html), STEPS (pagine separate da virgola, vuoto = nessuna),
// EXTRA (file .js con altri passi: usa p = pagina, snap(nome) = screenshot + errori), PRE (codice prima dell'avvio),
// OUT (cartella degli screenshot).
const { chromium } = require('playwright'); const fs = require('fs');
const OUT = process.env.OUT || '/tmp/app-test-shots'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack||'').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
  const fb = fs.readFileSync(__dirname + '/fb.js', 'utf8'); const data = fs.readFileSync(__dirname + '/data.js', 'utf8');
  await p.route('https://www.gstatic.com/**', r => r.fulfill({ contentType: 'application/javascript', body: fb }));
  await p.route(u => !u.href.startsWith('http://localhost') && !u.href.includes('gstatic'), r => r.abort());
  await p.addInitScript(data); if (process.env.PRE) await p.addInitScript(process.env.PRE);
  await p.addInitScript(() => { localStorage.setItem('fantaUser', 'team-1'); });
  await p.goto('http://localhost:8765/' + (process.env.URL || 'index.html'));
  await p.waitForTimeout(3000);
  const snap = async (n) => { await p.screenshot({ path: `${OUT}/${n}.png` }); console.log('--', n, errs.splice(0).join('\n   ')); };
  await snap('00_boot');
  // entra se serve
  if (await p.isVisible('text=Entra nell\'App')) { await p.click('text=Entra nell\'App'); await p.waitForTimeout(2500); await snap('01_after_enter'); }
  const steps = (process.env.STEPS ?? 'home,calendario,classifica,formazione,mercato,teams').split(',').filter(Boolean);
  for (const s of steps) { await p.evaluate(s => window.goPage(s), s); await p.waitForTimeout(1500); await snap('p_' + s); }
  if (process.env.EXTRA) await eval(fs.readFileSync(process.env.EXTRA, 'utf8'));
  await b.close();
})();
