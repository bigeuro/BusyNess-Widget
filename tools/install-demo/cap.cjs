const { chromium } = require("playwright-core")
const path = require("path"), fs = require("fs")
const EXE = process.env.HOME + "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
;(async () => {
  const [mode, out, ...rest] = process.argv.slice(2)
  const b = await chromium.launch({ executablePath: EXE })
  const p = await b.newPage({ viewport: { width: 540, height: 540 }, deviceScaleFactor: 2 })
  await p.goto("file://" + path.resolve("install-demo.html") + "?t=0")
  await p.evaluate(() => document.fonts.ready)
  fs.mkdirSync(out, { recursive: true })
  if (mode === "stills") {
    for (const t of rest) { await p.evaluate(t => renderAt(t), +t); await p.screenshot({ path: `${out}/t${String(t).padStart(5, "0")}.png` }) }
  } else {
    const fps = +rest[0] || 30, dur = await p.evaluate(() => DURATION)
    const n = Math.round(dur * fps)
    for (let i = 0; i < n; i++) {
      await p.evaluate(t => renderAt(t), i / fps)
      await p.screenshot({ path: `${out}/f${String(i).padStart(5, "0")}.png` })
    }
    console.log("frames", n)
  }
  await b.close()
})()
