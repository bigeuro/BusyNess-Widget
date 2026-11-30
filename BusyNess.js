// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: pink; icon-glyph: chart-bar;

// ─────────────────────────────────────────────────────────────
// BusyNess Widget — live Google "Popular times" on your Home Screen
// https://github.com/bigeuro/BusyNess-Widget  ·  MIT License
//
// • Run this script in the Scriptable app to set up: it walks you through
//   getting a free Apify API token and picking a place.
// • Add a Scriptable widget (small or medium), choose this script, and set
//   "When Interacting" to "Open URL" so a tap opens the place in Google Maps.
// • Optional widget Parameter: the name of one of your saved places, or
//   "Place | Short label". Leave it blank to show your current place.
//
// Data comes from Apify's "Google Maps Scraper" (compass/crawler-google-places)
// using YOUR Apify account. About $0.006 per refresh; Apify's free plan
// includes $5 of usage a month, and the script caps itself below that.
// ─────────────────────────────────────────────────────────────

const VERSION = "0.1.5" // beta until 1.0.0; see CHANGELOG.md
const REPO = "bigeuro/BusyNess-Widget"
const RAW_URL = `https://raw.githubusercontent.com/${REPO}/main/BusyNess.js`
const REPO_URL = `https://github.com/${REPO}`
const APIFY_SIGNUP = "https://console.apify.com/sign-up"
const APIFY_TOKEN_PAGE = "https://console.apify.com/settings/integrations"

// Defaults. Most of these can be changed in the app under "Refresh & limits".
const DEFAULTS = {
  refreshMinutes: 60,    // fresh data at most this often (60 min ≈ $3/month); 0 = only when you tap ↻
  activeStartHour: 5,    // no Apify runs before this hour…
  activeEndHour: 22,     // …or after this hour (saved data still shows)
  monthlyLimit: 750,     // hard stop ≈ $4.50, stays inside Apify's free $5
  costPerRun: 0.006,
  liveMaxAgeMinutes: 90, // after this, "LIVE" falls back to the typical value
  retryMinutes: 15,      // wait this long after a failed run
  manualRefreshMinutes: 10, // tapping the time fetches again only after this long
}

const ACTOR = "compass~crawler-google-places"
const KEY_API = "busyness_apify_token"
const DAY_KEYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
const CORAL_HEX = "#FF5A79", GRAY_HEX = "#8E8E93"
const CORAL = new Color(CORAL_HEX)
const GRAY = new Color(GRAY_HEX)

// ── storage ──────────────────────────────────────────────────
const fm = FileManager.local()
const dir = fm.joinPath(fm.documentsDirectory(), "busyness")
if (!fm.fileExists(dir)) fm.createDirectory(dir, true)

function readJSON(name, fallback) {
  const p = fm.joinPath(dir, name)
  if (!fm.fileExists(p)) return fallback
  try { return JSON.parse(fm.readString(p)) } catch (e) { return fallback }
}
function writeJSON(name, obj) { fm.writeString(fm.joinPath(dir, name), JSON.stringify(obj)) }
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) }

function monthKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` }
function getUsage() {
  const u = readJSON("usage-apify.json", {})
  return u.month === monthKey() ? u : { month: monthKey(), count: 0 }
}
function addUsage(n) { const u = getUsage(); u.count += n; writeJSON("usage-apify.json", u) }

// settings.json: { place, places: [...], prefs: {...} }
// A place is { name, query, placeId, address }.
function getSettings() {
  const s = readJSON("settings.json", {})
  if (!s.places) s.places = []
  // Older versions saved just a business name.
  if (!s.place && s.business) s.place = { name: s.business, query: s.business }
  return s
}
function saveSettings(s) { delete s.business; writeJSON("settings.json", s) }

let CONFIG = DEFAULTS
function loadConfig() { CONFIG = Object.assign({}, DEFAULTS, getSettings().prefs || {}) }
loadConfig()

function hasKey() { return Keychain.contains(KEY_API) && Keychain.get(KEY_API).length > 0 }

// ── Apify ────────────────────────────────────────────────────
async function apify(method, path, body, timeout = 75) {
  const req = new Request("https://api.apify.com/v2" + path)
  req.method = method
  req.headers = { Authorization: "Bearer " + Keychain.get(KEY_API), "Content-Type": "application/json" }
  if (body) req.body = JSON.stringify(body)
  req.timeoutInterval = timeout
  const j = await req.loadJSON()
  if (j && j.error) throw new Error(j.error.message || j.error.type || "Apify error")
  return j
}

function isPlaceId(s) { return /^(ChIJ|GhIJ)[\w-]{10,}$/.test(s || "") }
function isUrl(s) { return /^https?:\/\//i.test(s || "") }

function actorInput(place) {
  const base = { maxCrawledPlacesPerSearch: 1, scrapePlaceDetailPage: true, language: "en" }
  if (place.placeId) return { ...base, placeIds: [place.placeId] }
  if (isPlaceId(place.query)) return { ...base, placeIds: [place.query] }
  if (isUrl(place.query)) return { ...base, startUrls: [{ url: place.query }] }
  return { ...base, searchStringsArray: [place.query] }
}

// Every run is capped in time and cost, so a stuck or runaway run can't drain your credit.
// $0.50 is the lowest cost cap Apify accepts; a normal run costs about $0.006.
const RUN_LIMITS = "timeout=180&maxItems=1&maxTotalChargeUsd=0.5"
const SEARCH_LIMITS = "timeout=120&maxItems=5&maxTotalChargeUsd=0.5"
async function startRun(input) { return (await apify("POST", `/acts/${ACTOR}/runs?${RUN_LIMITS}`, input)).data }
async function waitRun(id, seconds) { return (await apify("GET", `/actor-runs/${id}?waitForFinish=${seconds}`)).data }
// Ask Apify only for the fields the widget uses, not the whole place record.
const ITEM_FIELDS = ["title", "placeId", "url", "scrapedAt", "popularTimesLiveText", "popularTimesLivePercent", "popularTimesHistogram"]
const SEARCH_FIELDS = "title,placeId,address,street,city,categoryName"
async function datasetItems(id) { return await apify("GET", `/datasets/${id}/items?clean=true&format=json&limit=1&fields=${ITEM_FIELDS.join(",")}`) }

// Quick search for the place picker: up to 5 matches, no detail pages.
async function searchPlaces(text) {
  const input = isUrl(text)
    ? { startUrls: [{ url: text }], maxCrawledPlacesPerSearch: 1, scrapePlaceDetailPage: false, language: "en" }
    : { searchStringsArray: [text], maxCrawledPlacesPerSearch: 5, scrapePlaceDetailPage: false, language: "en" }
  const items = await apify("POST", `/acts/${ACTOR}/run-sync-get-dataset-items?${SEARCH_LIMITS}&clean=true&format=json&fields=${SEARCH_FIELDS}`, input, 150)
  addUsage(1)
  return (Array.isArray(items) ? items : []).filter(i => i && i.title).map(i => ({
    name: i.title,
    query: text,
    placeId: i.placeId || null,
    address: i.address || [i.street, i.city].filter(Boolean).join(", ") || "",
    category: i.categoryName || "",
  }))
}

// ── data shaping ─────────────────────────────────────────────
function num(v) { return typeof v === "number" && isFinite(v) ? v : null }

function normalize(item) {
  const week = {}
  for (const [k, arr] of Object.entries(item.popularTimesHistogram || {})) {
    const i = DAY_KEYS.indexOf(String(k).slice(0, 2))
    if (i < 0 || !Array.isArray(arr)) continue
    week[i] = arr.filter(e => typeof e.hour === "number").map(e => ({ hour: e.hour, score: num(e.occupancyPercent) || 0 }))
  }
  return {
    title: item.title || null,
    placeId: item.placeId || null,
    url: item.url || null,
    liveInfo: item.popularTimesLiveText || null,
    liveScore: num(item.popularTimesLivePercent),
    scrapedAt: Date.parse(item.scrapedAt) || Date.now(),
    week,
    noPopularTimes: Object.keys(week).length === 0,
  }
}

function level(score) {
  if (score === null) return { label: "No data", color: GRAY }
  if (score < 25) return { label: "Not busy", color: new Color("#34C759") }
  if (score < 50) return { label: "A little busy", color: new Color("#FFCC00") }
  if (score < 75) return { label: "Busy", color: new Color("#FF9500") }
  return { label: "Very busy", color: new Color("#FF3B30") }
}

// Google's "day" for late-night places runs ~4 AM → 3 AM, so at 1 AM
// we're still on yesterday's chart.
function todaySeries(d, now) {
  const di = now.getDay(), h = now.getHours()
  const today = d.week[di] || []
  if (today.length && h < today[0].hour) {
    const prev = d.week[(di + 6) % 7] || []
    if (prev.some(e => e.hour === h)) return prev
  }
  return today
}

function currentStatus(cache, now) {
  const d = cache.data
  const today = todaySeries(d, now)
  const hour = now.getHours()
  const entry = today.find(e => e.hour === hour) || null
  const typical = entry ? entry.score : null

  const fresh = (now.getTime() - cache.fetchedAt) / 60000 <= CONFIG.liveMaxAgeMinutes
  const liveScore = fresh ? d.liveScore : null
  const liveInfo = fresh ? d.liveInfo : null

  const isLive = liveScore !== null || !!liveInfo
  const score = liveScore !== null ? liveScore : typical
  const hasData = !d.noPopularTimes
  let label
  if (!hasData) label = "No busyness data"
  else if (liveInfo) label = liveInfo
  else if (liveScore !== null) label = level(liveScore).label
  else if (typical === 0) label = "Quiet / closed"
  else if (typical === null) label = "No data this hour"
  else label = "Usually " + level(typical).label.toLowerCase()

  // Live vs usual: >10 points busier → red, >10 points quieter → green.
  let color = level(score).color
  if (liveScore !== null && typical !== null) {
    if (liveScore - typical > 10) color = new Color("#FF3B30")
    else if (typical - liveScore > 10) color = new Color("#34C759")
  }
  return { isLive, score, typical, liveScore, label, color, today, hour, hasData }
}

// ── fetch policy ─────────────────────────────────────────────
function placeKey(place) { return String(place.placeId || slug(place.query || place.name)).replace(/[^\w-]/g, "_").slice(0, 80) }
function cacheName(place) { return `apify-${placeKey(place)}.json` }

const MIN = 60000

function inActiveHours(now) {
  const h = new Date(now).getHours()
  return h >= CONFIG.activeStartHour && h < CONFIG.activeEndHour
}

// Battery and orientation checks. If iOS doesn't report them to widgets,
// they simply never kick in.
function lowBattery() {
  try { return Device.batteryLevel() < 0.2 && !Device.isCharging() } catch (e) { return false }
}
function faceDown() {
  try { return Device.isFaceDown() } catch (e) { return false }
}

// Minutes between automatic fetches. 0 = only when you tap ↻. Doubled on low battery.
function intervalMinutes() {
  const m = CONFIG.refreshMinutes
  return m > 0 && lowBattery() ? m * 2 : m
}

// Google's chart shows 0% (or nothing) for this hour, so there's no live reading to get.
function usuallyClosed(cache, now) {
  if (!cache.data || cache.data.noPopularTimes) return false
  const d = new Date(now)
  const e = todaySeries(cache.data, d).find(x => x.hour === d.getHours())
  return !e || !e.score
}

// The next hour today when the place is usually open, or null.
function nextOpen(cache, now) {
  const d = new Date(now)
  const e = (cache.data.week[d.getDay()] || []).find(x => x.hour > d.getHours() && x.score > 0)
  if (!e) return null
  d.setHours(e.hour, 0, 0, 0)
  return d.getTime()
}

// After repeated failures, wait longer each time: 15, 30, 60, then 120 min.
function retryWait(cache) {
  return Math.min(120, CONFIG.retryMinutes * 2 ** Math.max(0, (cache.failures || 1) - 1)) * MIN
}

function shouldFetch(cache, now) {
  if (getUsage().count >= CONFIG.monthlyLimit) return false
  if (cache.lastAttempt && now - cache.lastAttempt < retryWait(cache)) return false
  if (!cache.data) return true
  if (!inActiveHours(now)) return false
  if (cache.data.noPopularTimes) return now - cache.fetchedAt >= 24 * 3600000
  const m = intervalMinutes()
  if (!m || usuallyClosed(cache, now) || faceDown()) return false
  // 5 minutes' slack, so a wake right on the hour still fetches.
  return now - cache.fetchedAt >= (m - 5) * MIN
}

// When the widget should wake next. Between these moments nothing on it
// changes, so waking more often would only use battery.
function nextWake(cache, now) {
  if (cache.pending) return now + 5 * MIN
  const at = h => { const x = new Date(now); x.setHours(h, 0, 0, 0); if (x.getTime() <= now) x.setDate(x.getDate() + 1); return x.getTime() }
  const topOfHour = ms => { const x = new Date(ms); if (x.getMinutes() || x.getSeconds() || x.getMilliseconds()) { x.setMinutes(0, 0, 0); x.setHours(x.getHours() + 1) } return x.getTime() }
  const t = [now + 6 * 3600000]
  if (!inActiveHours(now)) t.push(at(CONFIG.activeStartHour))                                  // sleep until morning
  else if (usuallyClosed(cache, now)) t.push(nextOpen(cache, now) || at(CONFIG.activeStartHour)) // sleep until it opens
  else t.push(topOfHour(now + 1))                                                              // the current-hour bar moves on
  if (cache.fetchedAt) t.push(cache.fetchedAt + CONFIG.liveMaxAgeMinutes * MIN)                // LIVE turns TYPICAL
  if (cache.lastError && cache.lastAttempt) t.push(cache.lastAttempt + retryWait(cache))
  const m = intervalMinutes()
  const due = cache.fetchedAt + m * MIN
  if (cache.fetchedAt && m && inActiveHours(due)) {
    const hb = topOfHour(due)
    t.push(hb - due <= 15 * MIN ? hb : due) // fetch with the hourly redraw instead of waking twice
  }
  return Math.max(now + 5 * MIN, Math.min(...t.filter(x => x > now)))
}

// Starts an Apify run when data is due, then waits up to waitSec for it.
// If it isn't done yet, the run ID is saved and picked up next refresh.
async function loadData(place, force, waitSec) {
  const now = Date.now()
  if (!place) return { cache: null, error: "Open Scriptable to choose a place", pending: false, wake: now + 60 * MIN }
  const name = cacheName(place)
  const cache = readJSON(name, null) || {}
  let error = null

  if (!hasKey()) error = "Open Scriptable to add your Apify token"
  else {
    try {
      if (!cache.pending && (force || shouldFetch(cache, now))) {
        if (getUsage().count >= CONFIG.monthlyLimit) throw new Error("Monthly run limit reached")
        cache.lastAttempt = now
        const run = await startRun(actorInput(place))
        addUsage(1)
        cache.pending = { id: run.id, startedAt: now }
        writeJSON(name, cache)
      }
      if (cache.pending) {
        const run = await waitRun(cache.pending.id, waitSec)
        if (run.status === "SUCCEEDED") {
          const items = await datasetItems(run.defaultDatasetId)
          const slim = (Array.isArray(items) ? items : []).slice(0, 1).map(it => Object.fromEntries(ITEM_FIELDS.map(k => [k, it[k]])))
          writeJSON(`raw-${placeKey(place)}.json`, { at: Date.now(), items: slim })
          delete cache.pending
          if (!Array.isArray(items) || !items[0]) throw new Error("Place not found")
          cache.data = normalize(items[0])
          cache.fetchedAt = cache.data.scrapedAt
          delete cache.lastError
          delete cache.failures
        } else if ((run.status === "READY" || run.status === "RUNNING") && now - cache.pending.startedAt < 10 * 60000) {
          // still running — the next refresh picks it up
        } else {
          delete cache.pending
          throw new Error(`Apify run ${String(run.status).toLowerCase()}`)
        }
      }
    } catch (e) {
      error = String(e.message || e)
      cache.lastError = error
      cache.failures = (cache.failures || 0) + 1
    }
    cache.nextWake = nextWake(cache, Date.now())
    writeJSON(name, cache)
  }
  error = error || cache.lastError || null
  return {
    cache: cache.data ? cache : null,
    error: error || (cache.data ? null : cache.pending ? "Loading…" : "No data yet"),
    pending: !!cache.pending,
    wake: cache.nextWake || now + 60 * MIN,
  }
}

// ── rendering ────────────────────────────────────────────────
function fmtTime(ms) {
  const df = new DateFormatter()
  if (Date.now() - ms > 20 * 3600000) df.dateFormat = "MMM d, h:mm a"
  else df.useShortTimeStyle()
  return df.string(new Date(ms))
}

function isMapsUrl(u) { return /^https:\/\/(www\.)?google\.[a-z.]{2,6}\/maps[/?]/i.test(u || "") }
function mapsUrl(place, data) {
  if (data && isMapsUrl(data.url)) return data.url
  if (!place) return "scriptable:///run/" + encodeURIComponent(Script.name())
  const name = (data && data.title) || place.name || place.query
  let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`
  const pid = (data && data.placeId) || place.placeId
  if (pid) url += `&query_place_id=${encodeURIComponent(pid)}`
  return url
}

function placeTitle(place, cache) {
  return (cache && cache.data.title) || (place && (place.name || place.query)) || "BusyNess"
}

function addInfo(box, place, cache, error) {
  const primary = Color.dynamic(new Color("#1C1C1E"), Color.white())

  const head = box.addStack()
  head.layoutHorizontally()
  head.centerAlignContent()
  const sym = SFSymbol.named("chart.bar.fill")
  if (sym) {
    const icon = head.addImage(sym.image)
    icon.imageSize = new Size(12, 12)
    icon.tintColor = CORAL
    head.addSpacer(5)
  }
  const title = head.addText(placeTitle(place, cache))
  title.font = Font.semiboldSystemFont(12)
  title.textColor = primary
  title.lineLimit = 2
  title.minimumScaleFactor = 0.8

  box.addSpacer()

  if (!cache) {
    const t = box.addText(error || "No data yet")
    t.font = Font.mediumSystemFont(13)
    t.textColor = GRAY
    t.minimumScaleFactor = 0.7
    box.addSpacer()
    return null
  }

  const st = currentStatus(cache, new Date())

  if (st.hasData) {
    const badge = box.addStack()
    badge.layoutHorizontally()
    badge.centerAlignContent()
    const dot = badge.addText("●")
    dot.font = Font.systemFont(9)
    dot.textColor = st.isLive ? CORAL : GRAY
    badge.addSpacer(3)
    const tag = badge.addText(st.isLive ? "LIVE" : "TYPICAL")
    tag.font = Font.boldSystemFont(9)
    tag.textColor = st.isLive ? CORAL : GRAY
    box.addSpacer(2)
  }

  const status = box.addText(st.label)
  status.font = Font.boldSystemFont(17)
  status.textColor = st.color
  status.lineLimit = 2
  status.minimumScaleFactor = 0.6

  if (st.score !== null) {
    box.addSpacer(2)
    const s = st.liveScore !== null ? `${pctText(st.liveScore)} busy` : `${pctText(st.score)} typical`
    const pct = box.addText(s)
    pct.font = Font.mediumSystemFont(11)
    pct.textColor = GRAY
  }

  box.addSpacer()
  const foot = box.addText(`Updated ${fmtTime(cache.fetchedAt)}${error && error !== "Loading…" ? " · offline" : ""}`)
  foot.font = Font.systemFont(9)
  foot.textColor = GRAY
  foot.lineLimit = 1
  foot.minimumScaleFactor = 0.7
  return st
}

// Over 100% shows how far past the usual peak, e.g. 130 → "+30%".
function pctText(v) { return v > 100 ? `+${v - 100}%` : `${v}%` }

function hourLabel(h) {
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${h < 12 ? "a" : "p"}`
}

// showTag: draw the current % above the current-hour bar.
function drawChart(st, W, H, showTag) {
  const ctx = new DrawContext()
  ctx.size = new Size(W, H)
  ctx.opaque = false
  ctx.respectScreenScale = true

  const series = st.today
  if (!series.length || series.every(e => !e.score)) {
    ctx.setFont(Font.mediumSystemFont(12))
    ctx.setTextColor(GRAY)
    ctx.setTextAlignedCenter()
    ctx.drawTextInRect(st.hasData ? "Closed today" : "No popular times on Google", new Rect(0, H / 2 - 8, W, 16))
    return ctx.getImage()
  }
  const n = series.length
  const topPad = showTag ? 13 : 0
  const labelH = 13, gap = n > 18 ? 2 : 3
  const chartH = H - labelH - 2 - topPad
  const base = topPad + chartH
  const bw = (W - gap * (n - 1)) / n
  const hgt = v => Math.max(2, chartH * Math.min(100, v) / 100)

  const bar = (x, v, color) => {
    const bh = hgt(v)
    const r = Math.min(2.5, bw / 2)
    const p = new Path()
    p.addRoundedRect(new Rect(x, base - bh, bw, bh), r, r)
    ctx.addPath(p)
    ctx.setFillColor(color)
    ctx.fillPath()
  }

  series.forEach((e, i) => {
    const x = i * (bw + gap)
    if (e.hour === st.hour) {
      const v = st.liveScore !== null ? st.liveScore : e.score
      if (st.liveScore === null) bar(x, e.score, CORAL)
      else if (st.liveScore >= e.score) {
        bar(x, st.liveScore, CORAL)                       // live
        bar(x, e.score, new Color("#FFFFFF", 0.25))       // lighter part = usual level
      } else {
        bar(x, e.score, new Color(CORAL_HEX, 0.35))       // usual
        bar(x, st.liveScore, CORAL)                       // live
      }
      if (showTag) {
        ctx.setFont(Font.boldSystemFont(10))
        ctx.setTextColor(st.isLive ? CORAL : GRAY)
        ctx.setTextAlignedCenter()
        const tx = Math.max(0, Math.min(W - 30, x + bw / 2 - 15))
        ctx.drawTextInRect(pctText(v), new Rect(tx, Math.max(0, base - hgt(Math.max(v, e.score)) - 13), 30, 12))
      }
    } else bar(x, e.score, new Color(GRAY_HEX, 0.45))

    if (e.hour % 3 === 0) {
      ctx.setFont(Font.systemFont(9))
      ctx.setTextColor(GRAY)
      ctx.setTextAlignedCenter()
      const lx = Math.max(0, Math.min(W - 24, x + bw / 2 - 12)) // keep edge labels inside the chart
      ctx.drawTextInRect(hourLabel(e.hour), new Rect(lx, base + 2, 24, labelH))
    }
  })
  ctx.setFillColor(new Color(GRAY_HEX, 0.3))
  ctx.fillRect(new Rect(0, base, W, 1))
  return ctx.getImage()
}

// Long names split over two lines: "Planet Fitness Poway Midland" → "Planet Fitness" / "Poway Midland".
// A custom label stays on one line.
function nameLines(place, cache, label) {
  if (label) return [label, null]
  const title = placeTitle(place, cache)
  const words = title.split(/\s+/)
  return words.length >= 4 ? [words.slice(0, -2).join(" "), words.slice(-2).join(" ")] : [title, null]
}

function rightText(stack, text, font, color) {
  const row = stack.addStack()
  row.layoutHorizontally()
  row.addSpacer()
  const t = row.addText(text)
  t.font = font
  t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}

// Apple's widget sizes in points, by portrait screen size: [small/medium height, medium width, large height].
// Only the chart's shape comes from this table. The chart image then scales to
// the widget's real width, so its edges always line up with the text.
const WIDGET_SIZES = {
  "440x956": [170, 364, 382], "430x932": [170, 364, 382], "428x926": [170, 364, 382],
  "414x896": [169, 360, 379], "414x736": [159, 348, 357], "402x874": [158, 338, 354],
  "393x852": [158, 338, 354], "390x844": [158, 338, 354], "375x812": [155, 329, 345],
  "360x780": [155, 329, 345], "375x667": [148, 321, 324], "320x568": [141, 292, 311],
}
function widgetSize(family) {
  const s = Device.screenSize()
  const sw = Math.round(Math.min(s.width, s.height)), sh = Math.round(Math.max(s.width, s.height))
  const t = WIDGET_SIZES[`${sw}x${sh}`] || [Math.round(sw * 0.395), Math.round(sw * 0.846), Math.round(sw * 0.89)]
  return { w: t[1], h: family === "large" ? t[2] : t[0] }
}

const PAD = 16 // Apple's standard widget margin, the same on all four sides

// Name top-left, status top-right, full-width chart along the bottom.
function buildChartWidget(w, place, cache, error, label, family) {
  const size = widgetSize(family)
  const innerW = size.w - PAD * 2
  const headerH = 30, gapH = 10
  // A few points spare so the chart never gets squeezed narrower than the text.
  const chartH = Math.max(60, size.h - PAD * 2 - headerH - gapH - 4)
  const primary = Color.dynamic(new Color("#1C1C1E"), Color.white())
  const head = w.addStack()
  head.layoutHorizontally()
  head.topAlignContent()

  const left = head.addStack()
  left.layoutVertically()
  const [l1, l2] = nameLines(place, cache, label)
  const t1 = left.addText(l1)
  t1.font = Font.semiboldSystemFont(12)
  t1.textColor = primary
  t1.lineLimit = 1
  t1.minimumScaleFactor = 0.75
  if (l2) {
    const t2 = left.addText(l2)
    t2.font = Font.systemFont(11)
    t2.textColor = GRAY
    t2.lineLimit = 1
    t2.minimumScaleFactor = 0.75
  }
  head.addSpacer(8)

  // Each row has a leading spacer, so this column fills the rest of the
  // width and its text sits on the right margin.
  const right = head.addStack()
  right.layoutVertically()

  if (!cache) {
    rightText(right, error || "No data yet", Font.mediumSystemFont(12), GRAY)
    w.addSpacer()
    return
  }
  const st = currentStatus(cache, new Date())
  const offline = error && error !== "Loading…"
  const tag = `● ${st.isLive ? "LIVE" : "TYPICAL"} · ${fmtTime(cache.fetchedAt)}${offline ? " · offline" : ""} ↻`
  const tagText = rightText(right, tag, Font.semiboldSystemFont(10), st.isLive ? CORAL : GRAY)
  tagText.url = refreshUrl() // tap the time to fetch fresh data
  rightText(right, st.label, Font.boldSystemFont(14), st.color)

  w.addSpacer() // push the chart to the bottom margin
  const img = w.addImage(drawChart(st, innerW, chartH, true))
  img.resizable = true // scale to the widget's real inner width
  img.centerAlignImage()
}

function buildWidget(place, res, family, label) {
  const { cache, error } = res
  const w = new ListWidget()
  w.backgroundColor = Color.dynamic(Color.white(), new Color("#1C1C1E"))
  w.setPadding(PAD, PAD, PAD, PAD)
  w.url = mapsUrl(place, cache && cache.data)
  w.refreshAfterDate = new Date(res.wake || Date.now() + 60 * MIN)

  if (family === "small") {
    addInfo(w, place, cache, error)
    return w
  }
  buildChartWidget(w, place, cache, error, label, family)
  return w
}

// ── which place to show ──────────────────────────────────────
// Widget Parameter: blank → current place; a saved place's name or label;
// a Google place ID (ChIJ…); a Google Maps link; or any search text.
function resolvePlace(param) {
  const s = getSettings()
  if (!param) return s.place || null
  const p = param.toLowerCase()
  const all = [s.place, ...s.places].filter(Boolean)
  const hit = all.find(x => [x.name, x.label, x.query].some(v => v && v.toLowerCase() === p))
    || all.find(x => x.name && x.name.toLowerCase().includes(p))
  if (hit) return hit
  return isPlaceId(param) ? { name: param, query: param, placeId: param } : { name: param, query: param }
}

// True for the current place, a saved place, or one a widget has already loaded.
function isKnownPlace(place) {
  const s = getSettings()
  return [s.place, ...s.places].some(x => x && placeKey(x) === placeKey(place)) || fm.fileExists(fm.joinPath(dir, cacheName(place)))
}

function rememberPlace(place) {
  const s = getSettings()
  s.place = place
  s.places = [place, ...s.places.filter(x => placeKey(x) !== placeKey(place))].slice(0, 10)
  saveSettings(s)
}

// ── in-app screens ───────────────────────────────────────────
async function info(title, message, buttons = ["OK"]) {
  const a = new Alert()
  a.title = title
  a.message = message
  buttons.forEach((b, i) => i === buttons.length - 1 && buttons.length > 1 ? a.addCancelAction(b) : a.addAction(b))
  return await a.present()
}

async function validateToken() {
  try {
    const me = await apify("GET", "/users/me")
    return { ok: true, user: (me.data && me.data.username) || "your account" }
  } catch (e) {
    return { ok: false, error: String(e.message || e) }
  }
}

async function onboarding() {
  const i = await info("Welcome to BusyNess",
    "This widget shows how busy a place is right now, using Google's Popular times.\n\n" +
    "It needs a free Apify account. Apify fetches the data for you. The free plan includes $5 a month, " +
    "and this widget is capped to stay under it.\n\nSetup takes about 2 minutes.",
    ["Get started", "I already have a token", "Later"])
  if (i === 2 || i === -1) return false
  if (i === 0) {
    await info("Step 1 of 3 · Create an Apify account",
      "This opens Apify in Safari. Sign up with email or Google. No credit card is needed for the free plan.\n\n" +
      "If Apify emails you a link to verify your address, open it, then come back to Scriptable.", ["Open Apify"])
    // Real Safari, not the in-app browser, so the login from sign-up and email
    // verification carries over to the token page in step 2.
    Safari.open(APIFY_SIGNUP)
    await info("Step 1 of 3 · Create an Apify account", "When your Apify account is ready, tap Next.", ["Next"])
  }
  return await askApiKey(true)
}

async function askApiKey(guided) {
  if (guided) {
    await info("Step 2 of 3 · Copy your API token",
      "This opens your Apify token page in Safari. Log in if it asks. Find \"Personal API tokens\" and tap the copy icon next to your token. It starts with apify_api_.\n\n" +
      "Then come back to Scriptable.", ["Open token page"])
    Safari.open(APIFY_TOKEN_PAGE)
    await info("Step 2 of 3 · Copy your API token", "Copied your token? Tap Next.", ["Next"])
  }
  while (true) {
    const clip = guided ? (Pasteboard.paste() || "").trim() : ""
    const copied = /^apify_api_\w{10,}$/.test(clip) ? clip : null
    const a = new Alert()
    a.title = guided ? "Step 3 of 3 · Paste your token" : "Apify API token"
    a.message = (copied ? "Found a token on your clipboard.\n\n" : "") +
      "It's saved only in this iPhone's Keychain and is sent only to Apify."
    a.addSecureTextField("apify_api_…", copied || "")
    a.addAction("Save")
    if (!guided) a.addAction("Open token page")
    a.addCancelAction("Cancel")
    const r = await a.present()
    if (r === -1) return false
    if (!guided && r === 1) { Safari.open(APIFY_TOKEN_PAGE); continue }
    const v = a.textFieldValue(0).trim()
    if (!v) continue
    const old = hasKey() ? Keychain.get(KEY_API) : null
    Keychain.set(KEY_API, v)
    const check = await validateToken()
    if (check.ok) {
      if (copied && v === copied) Pasteboard.copy("") // don't leave the token on the clipboard
      await info("Token saved", `Connected to Apify as ${check.user}.`)
      return true
    }
    if (old) Keychain.set(KEY_API, old); else Keychain.remove(KEY_API)
    const t = await info("That token didn't work", `${check.error}\n\nCopy it again from the Apify token page.`, ["Try again", "Cancel"])
    if (t !== 0) return false
  }
}

async function choosePlace(current) {
  if (!hasKey()) { await info("Apify token needed", "Add your Apify token first, under \"Apify token\"."); return current }
  while (true) {
    const a = new Alert()
    a.title = "Choose a place"
    a.message = "Search like you would in Google Maps: name and area, e.g. \"Planet Fitness Poway\". You can also paste a Google Maps link.\n\nNot every place has Popular times on Google."
    a.addTextField("Name and area", "")
    a.addAction("Search")
    a.addCancelAction("Cancel")
    if ((await a.present()) === -1) return current
    const text = a.textFieldValue(0).trim()
    if (!text) continue

    let results
    try { results = await searchPlaces(text) }
    catch (e) { await info("Search failed", String(e.message || e)); continue }
    if (!results.length) { await info("No matches", `Nothing found for "${text}". Try adding the city.`); continue }

    const pick = new Alert()
    pick.title = "Which one?"
    pick.message = `Results for "${text}"`
    results.forEach(r => pick.addAction(`${r.name}${r.address ? " — " + r.address : ""}`))
    pick.addAction("Search again")
    pick.addCancelAction("Cancel")
    const i = await pick.presentSheet()
    if (i === -1) return current
    if (i === results.length) continue
    const place = results[i]
    rememberPlace(place)
    return place
  }
}

async function savedPlaces(current) {
  const s = getSettings()
  if (!s.places.length) { await info("Saved places", "You haven't saved any places yet. Use \"Change place\"."); return current }
  const a = new Alert()
  a.title = "Saved places"
  a.message = "Pick one to show it now. To show different places on different widgets, type a place's name in that widget's Parameter."
  s.places.forEach(p => a.addAction(`${placeKey(p) === placeKey(current || {}) ? "✓ " : ""}${p.name}`))
  a.addDestructiveAction("Remove a place…")
  a.addCancelAction("Back")
  const i = await a.presentSheet()
  if (i === -1) return current
  if (i < s.places.length) { rememberPlace(s.places[i]); return s.places[i] }

  const r = new Alert()
  r.title = "Remove which place?"
  s.places.forEach(p => r.addDestructiveAction(p.name))
  r.addCancelAction("Cancel")
  const j = await r.presentSheet()
  if (j === -1) return current
  const gone = s.places[j]
  s.places.splice(j, 1)
  if (s.place && placeKey(s.place) === placeKey(gone)) s.place = s.places[0] || null
  saveSettings(s)
  return s.place
}

async function tokenMenu() {
  const a = new Alert()
  a.title = "Apify token"
  a.message = hasKey() ? "A token is saved in your Keychain." : "No token saved yet."
  a.addAction(hasKey() ? "Replace token" : "Add token")
  a.addAction("Guided setup")
  if (hasKey()) { a.addAction("Test token"); a.addDestructiveAction("Remove token") }
  a.addCancelAction("Back")
  const i = await a.presentSheet()
  if (i === 0) await askApiKey(false)
  else if (i === 1) await onboarding()
  else if (i === 2) {
    const c = await validateToken()
    await info(c.ok ? "Token works" : "Token problem", c.ok ? `Connected to Apify as ${c.user}.` : c.error)
  } else if (i === 3) {
    if ((await info("Remove token?", "The widget will stop updating until you add one again.", ["Remove", "Cancel"])) === 0) Keychain.remove(KEY_API)
  }
}

async function limitsMenu() {
  while (true) {
    const u = getUsage()
    const perMonth = runsPerMonth(CONFIG.refreshMinutes)
    const a = new Alert()
    a.title = "Refresh & limits"
    a.message =
      `This month: ${u.count} runs ≈ $${(u.count * CONFIG.costPerRun).toFixed(2)}\n` +
      (CONFIG.refreshMinutes
        ? `Refresh every ${intervalLabel(CONFIG.refreshMinutes)}, ${hour12(CONFIG.activeStartHour)}–${hour12(CONFIG.activeEndHour)} ` +
          `≈ up to ${perMonth} runs ≈ $${(perMonth * CONFIG.costPerRun).toFixed(2)}/month per place\n`
        : `Fresh data only when you tap ↻ on the widget\n`) +
      `Skips runs while the place is usually closed, and refreshes half as often below 20% battery.\n` +
      `Monthly cap: ${CONFIG.monthlyLimit} runs ≈ $${(CONFIG.monthlyLimit * CONFIG.costPerRun).toFixed(2)}`
    a.addAction("Refresh interval")
    a.addAction("Active hours")
    a.addAction("Monthly cap")
    a.addAction("Reset to defaults")
    a.addCancelAction("Back")
    const i = await a.presentSheet()
    if (i === -1) return
    const s = getSettings()
    s.prefs = s.prefs || {}
    if (i === 0) {
      const opts = [30, 45, 60, 90, 120, 180, 0]
      const p = new Alert()
      p.title = "Refresh interval"
      p.message = "How often to fetch fresh data. Longer saves battery, data and Apify credit. Below 45 min may go over Apify's free $5.\n\n" +
        "\"Only when I tap ↻\" uses the least: the widget shows the usual level and fetches live data only when you tap the time."
      opts.forEach(m => p.addAction(m
        ? `${intervalLabel(m)} ≈ $${(runsPerMonth(m) * CONFIG.costPerRun).toFixed(2)}/month`
        : "Only when I tap ↻"))
      p.addCancelAction("Cancel")
      const j = await p.presentSheet()
      if (j >= 0 && j < opts.length) s.prefs.refreshMinutes = opts[j]
    } else if (i === 1) {
      const p = new Alert()
      p.title = "Active hours"
      p.message = "No Apify runs outside these hours (0–24). Saved data still shows."
      p.addTextField("Start hour", String(CONFIG.activeStartHour))
      p.addTextField("End hour", String(CONFIG.activeEndHour))
      p.addAction("Save")
      p.addCancelAction("Cancel")
      if ((await p.present()) === 0) {
        const st = parseInt(p.textFieldValue(0)), en = parseInt(p.textFieldValue(1))
        if (st >= 0 && en <= 24 && st < en) { s.prefs.activeStartHour = st; s.prefs.activeEndHour = en }
      }
    } else if (i === 2) {
      const p = new Alert()
      p.title = "Monthly cap"
      p.message = `Stop fetching after this many runs a month. Each run ≈ $${CONFIG.costPerRun}. 750 ≈ $4.50.`
      p.addTextField("Runs", String(CONFIG.monthlyLimit))
      p.addAction("Save")
      p.addCancelAction("Cancel")
      if ((await p.present()) === 0) {
        const v = parseInt(p.textFieldValue(0))
        if (v > 0) s.prefs.monthlyLimit = v
      }
    } else if (i === 3) s.prefs = {}
    saveSettings(s)
    loadConfig()
  }
}

function hour12(h) { return h === 0 || h === 24 ? "12 AM" : h === 12 ? "12 PM" : h < 12 ? `${h} AM` : `${h - 12} PM` }
function intervalLabel(m) { return m % 60 === 0 && m > 60 ? `${m / 60} hours` : `${m} min` }
function runsPerMonth(minutes) {
  if (!minutes) return 0
  return Math.round(Math.max(0, CONFIG.activeEndHour - CONFIG.activeStartHour) * 60 / minutes * 30)
}

async function widgetHelp() {
  await info("Add the widget",
    "1. Long-press your Home Screen → + → Scriptable.\n" +
    "2. Pick Small or Medium → Add Widget.\n" +
    "3. Long-press the widget → Edit Widget:\n" +
    `   • Script: ${Script.name()}\n` +
    "   • When Interacting: Open URL (opens Google Maps)\n" +
    "   • Parameter: leave blank for your current place, or type a saved place's name.\n" +
    "     Add \" | Label\" for a short title, e.g. \"Planet Fitness | PF\".\n\n" +
    "To save battery and data, the widget wakes only when something on it changes: new data is due, the hour changes, or a live reading gets old. It sleeps overnight and while the place is usually closed.\n\n" +
    "On the medium widget, tap the time (↻) to fetch fresh data right away.")
}

async function checkUpdates() {
  let code
  try {
    const req = new Request(RAW_URL)
    code = await req.loadString()
    if (req.response && req.response.statusCode !== 200) throw new Error(`GitHub returned ${req.response.statusCode}`)
  }
  catch (e) { await info("Couldn't check", String(e.message || e)); return }
  const m = code.match(/const VERSION = "([\d.]+)"/) // the version in the download
  if (!code.includes(`const REPO = "${REPO}"`) || !code.includes("async function main()")) {
    await info("Couldn't check", "The download didn't look like BusyNess, so nothing was changed.")
    return
  }
  if (!m) { await info("Couldn't check", "The download didn't look like BusyNess."); return }
  const n = m[1].split(".").map(Number), c = VERSION.split(".").map(Number)
  const diff = (n[0] - c[0]) || (n[1] - c[1]) || (n[2] - c[2])
  if (!(diff > 0)) { await info("Up to date", `You have the latest version (${VERSION}).`); return }
  const ok = await info(`Update to ${m[1]}?`, `You have ${VERSION}. Your token, places and settings are kept.`, ["Update", "Cancel"])
  if (ok !== 0) return
  const path = module.filename
  const target = path.includes("/Mobile Documents/") ? FileManager.iCloud() : FileManager.local()
  target.writeString(path, code)
  await info("Updated", "Close this script and run it again to use the new version.")
}

function rawSummary(place) {
  const lines = [`BusyNess ${VERSION} beta debug`]
  if (!place) return lines.concat("No place chosen yet.").join("\n")
  lines.push(`Place: ${place.name || place.query} (${placeKey(place)})`)
  const raw = readJSON(`raw-${placeKey(place)}.json`, null)
  const cache = readJSON(cacheName(place), null)
  if (cache) {
    if (cache.lastError) lines.push(`Last error: ${cache.lastError}`)
    if (cache.pending) lines.push(`Run in progress since ${new Date(cache.pending.startedAt).toLocaleTimeString()}`)
  }
  if (!raw) return lines.concat("No Apify results saved yet. Run \"Refresh now\" first.").join("\n")
  const it = (raw.items || [])[0] || {}
  const hist = it.popularTimesHistogram || {}
  lines.push(
    `Saved ${new Date(raw.at).toLocaleString()} · items: ${(raw.items || []).length}`,
    `title: ${it.title} · placeId: ${it.placeId}`,
    `scrapedAt: ${it.scrapedAt}`,
    `popularTimesLiveText: ${it.popularTimesLiveText}`,
    `popularTimesLivePercent: ${it.popularTimesLivePercent}`,
    `popularTimesHistogram days: ${Object.keys(hist).join(", ") || "(none)"}`,
  )
  // Every day Apify returned, as hour:percent, so it can be compared with Google's chart.
  lines.push(`today is ${DAY_KEYS[new Date().getDay()]} · local hour ${new Date().getHours()}`)
  if (cache) {
    lines.push(
      `next widget wake: ${cache.nextWake ? new Date(cache.nextWake).toLocaleString() : "(not set)"}`,
      `interval: ${intervalMinutes() || "tap only"} min · usually closed now: ${usuallyClosed(cache, Date.now())} · low battery: ${lowBattery()} · face down: ${faceDown()}`,
    )
  }
  for (const [day, arr] of Object.entries(hist)) {
    if (Array.isArray(arr)) lines.push(`${day}: ${arr.map(e => `${e.hour}:${e.occupancyPercent}`).join(" ")}`)
  }
  return lines.join("\n")
}

async function showRaw(place) {
  const text = rawSummary(place)
  Pasteboard.copy(text)
  await QuickLook.present(text, true)
}

async function preview(place, force, family) {
  const res = await loadData(place, force, force ? 60 : 0)
  const w = buildWidget(place, res, family)
  if (family === "small") await w.presentSmall()
  else await w.presentMedium()
  if (force && (res.error || res.pending)) {
    await info(res.pending ? "Still running" : "Couldn't refresh",
      res.pending ? "Apify is still working. Preview again in a minute." : res.error)
  }
}

// Tapping the time on a medium widget runs this script with ?refresh=1.
const QUERY = args.queryParameters || {}
function refreshUrl() {
  const p = args.widgetParameter || ""
  return `scriptable:///run/${encodeURIComponent(Script.name())}?refresh=1${p ? "&param=" + encodeURIComponent(p) : ""}`
}

// Fetch fresh data, show it, then go back to the Home Screen. If the last
// update was under manualRefreshMinutes ago, show what we have instead.
async function quickRefresh(place, label) {
  const c = place ? readJSON(cacheName(place), null) : null
  const ageMin = c && c.fetchedAt ? (Date.now() - c.fetchedAt) / 60000 : Infinity
  const wait = Math.ceil(CONFIG.manualRefreshMinutes - ageMin)
  if (wait > 0) {
    await info("Already up to date", `Updated ${Math.max(0, Math.floor(ageMin))} min ago. You can refresh again in ${wait} min.`)
  }
  const res = await loadData(place, wait <= 0, 60)
  await buildWidget(place, res, "medium", label || null).presentMedium()
  if (typeof App !== "undefined" && App.close) App.close()
}

async function main() {
  // Widget Parameter: "Place" or "Place | Short label"
  const [param, label] = (args.widgetParameter || QUERY.param || "").split("|").map(x => x.trim())

  if (config.runsInWidget) {
    const place = resolvePlace(param)
    const res = await loadData(place, false, 20)
    Script.setWidget(buildWidget(place, res, config.widgetFamily || "small", label || null))
    Script.complete()
    return
  }

  let place = resolvePlace(param)
  if (QUERY.refresh && place && hasKey() && isKnownPlace(place)) { await quickRefresh(place, label); Script.complete(); return }
  if (!hasKey()) await onboarding()
  if (hasKey() && !place) {
    place = await choosePlace(null)
    if (place) {
      await preview(place, true, "medium")
      await widgetHelp()
    }
  }

  while (true) {
    const u = getUsage()
    const a = new Alert()
    a.title = `BusyNess ${VERSION} beta`
    a.message = `Showing: ${place ? place.name || place.query : "no place yet"}\n` +
      `Apify runs this month: ${u.count} / ${CONFIG.monthlyLimit} (≈ $${(u.count * CONFIG.costPerRun).toFixed(2)})`
    const items = [
      ["Refresh now + preview", async () => place ? preview(place, true, "medium") : info("No place yet", "Choose a place first.")],
      ["Preview small", async () => preview(place, false, "small")],
      ["Preview medium", async () => preview(place, false, "medium")],
      ["Change place", async () => { place = await choosePlace(place) }],
      ["Saved places", async () => { place = await savedPlaces(place) }],
      [hasKey() ? "Apify token" : "Set up Apify token", tokenMenu],
      ["Refresh & limits", limitsMenu],
      ["How to add the widget", widgetHelp],
      ["Check for updates", checkUpdates],
      ["Help & source code", async () => Safari.openInApp(REPO_URL, false)],
      ["Debug info (copies it)", async () => showRaw(place)],
    ]
    if (!hasKey() || !place) {
      // nothing works without these two, so put them first
      items.sort((x, y) => (/token|Change place/.test(y[0]) ? 1 : 0) - (/token|Change place/.test(x[0]) ? 1 : 0))
    }
    items.forEach(([t]) => a.addAction(t))
    a.addCancelAction("Done")
    const i = await a.presentSheet()
    if (i === -1) break
    await items[i][1]()
  }
  Script.complete()
}

await main()
