(async () => {
  for (const s of ['dashboard','regole','teams','trofei','palmares','players','votes','mercato','classifica','calendar-gen','crea-competizioni','notifiche','themes','kitassets','accounts']) {
    const ok = await p.evaluate(s => { try { window.showSec(s); return true; } catch (e) { return e.message; } }, s);
    await p.waitForTimeout(1200); await snap('a_' + s + (ok === true ? '' : '_ERR'));
  }
})()
