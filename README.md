# BusyNess Widget

> **Beta (0.1.x).** It works, but expect rough edges and changes before 1.0. See the [changelog](CHANGELOG.md) for what's new, and please report problems in [Issues](https://github.com/bigeuro/BusyNess-Widget/issues).

An iPhone Home Screen widget that shows how busy a place is **right now**, using Google Maps' *Popular times* and *Live* data. Use it for your gym, a coffee shop, a store or any place that has Popular times on Google.

It's a single [Scriptable](https://scriptable.app) script, free and open source. Each person uses their own free [Apify](https://apify.com) account to fetch the data, so there's no server, no subscription and no shared API key.

| Medium widget | Small widget |
|---|---|
| Place name, a LIVE tag with the update time, the status ("Busier than usual") and today's hourly chart. The current hour is highlighted. | Place name, LIVE or TYPICAL, the status, the % busy and the update time. |

- **Status color:** red when it's more than 10 points busier than usual, green when it's more than 10 points quieter.
- **Above 100%:** shown as **+XX%**, how far past the place's usual peak it is.
- **Tap:** opens the place in Google Maps.
- **Tap the time (↻) on the medium widget:** fetches fresh data right away, shows it, then returns to your Home Screen. To save Apify runs, it waits until 10 minutes after the last update. Before then, it tells you how long is left and shows what it has.
- **No live reading:** Google sometimes leaves it out, mostly at quiet times. The widget then shows the typical level for this hour and tags it TYPICAL.
- **Offline:** keeps showing the last data it got and marks it "offline".
- **Easy on battery and data:** the widget wakes only when something on it changes. It sleeps overnight and while the place is usually closed, asks Apify for just the numbers it needs, and fetches half as often below 20% battery.

## Install

You need an iPhone with **Scriptable** ([App Store](https://apps.apple.com/app/scriptable/id1405459188), free). Everything happens on the phone, so you don't need a computer.

<img src="docs/media/install-demo.gif" alt="Animated walkthrough: copy the installer, paste it into Scriptable, connect a free Apify account, choose a place, and add the widget to the Home Screen" width="480" height="480">

### Option A: install page (easiest)

On your iPhone, open **[bigeuro.github.io/BusyNess-Widget](https://bigeuro.github.io/BusyNess-Widget/)**. It has buttons to copy the installer and open Scriptable.

Reading this on a computer? Scan this with your iPhone camera to open the install page there:

<img src="docs/qr.svg" alt="QR code for the install page" width="160" height="160">

### Option B: installer by hand

1. Open Scriptable and tap **+** to make a new script.
2. Paste this in and tap ▶:

   ```js
   const url = "https://raw.githubusercontent.com/bigeuro/BusyNess-Widget/main/BusyNess.js"
   const req = new Request(url)
   const code = await req.loadString()
   if (req.response.statusCode !== 200 || !code.includes("BusyNess Widget")) throw new Error("Download failed. Try again later.")
   let fm; try { fm = FileManager.iCloud(); fm.documentsDirectory() } catch (e) { fm = FileManager.local() }
   const path = fm.joinPath(fm.documentsDirectory(), "BusyNess.js")
   const a = new Alert(); a.addAction("OK")
   if (fm.fileExists(path)) { a.title = "Already installed"; a.message = "A script named BusyNess already exists, so nothing was changed. Use its Check for updates instead." }
   else { fm.writeString(path, code); a.title = "Installed"; a.message = "Open the BusyNess script to set it up. You can delete this installer." }
   await a.present()
   ```

3. A **BusyNess** script appears in your list. You can delete the installer.

### Option C: copy the whole script

Open [`BusyNess.js`](BusyNess.js), tap **Raw**, and copy all of it. In Scriptable, tap **+**, paste, and name the script **BusyNess**.

## Set up (about 2 minutes)

Run **BusyNess** in Scriptable. It walks you through three steps:

1. **Create a free Apify account.** It opens the Apify sign-up page in Safari. No credit card is needed. If Apify emails you a verification link, open it, then switch back to Scriptable.
2. **Copy your Apify API token.** It opens the token page in Safari, where you're still logged in. Tap the copy icon next to your token, then switch back to Scriptable.
3. **Paste the token.** The script finds it on your clipboard, checks it with Apify, saves it in your iPhone's Keychain and clears it from the clipboard.

Then **choose a place**: search by name and area (e.g. `Planet Fitness Poway`), or paste a Google Maps link, and pick the right match.

More detail on the Apify part: [docs/APIFY_SETUP.md](docs/APIFY_SETUP.md).

## Add the widget

1. Long-press your Home Screen → **+** → **Scriptable**.
2. Pick **Small** or **Medium** → **Add Widget**.
3. Long-press the widget → **Edit Widget**:
   - **Script:** BusyNess
   - **When Interacting:** Open URL (a tap opens Google Maps)
   - **Parameter:** leave it blank to show your current place.

**More than one place:** every place you choose is saved, up to 10. To show a different place on a second widget, type that place's name in its **Parameter**. Add ` | Label` for a short title, e.g. `Planet Fitness | PF`. The Parameter also accepts a Google place ID (`ChIJ…`) or any search text.

## The app menu

Run BusyNess in Scriptable at any time to:

- **Refresh now + preview:** fetch fresh data and show the medium widget.
- **Change place / Saved places:** search for a new place, switch between saved ones, or remove them.
- **Apify token:** replace, test or remove your token, or run the guided setup again.
- **Refresh & limits:** refresh interval (30 min to 3 hours, or only when you tap ↻), active hours and monthly cap.
- **Check for updates:** downloads the latest version from this repo. Your token, places and settings are kept.
- **Debug info:** shows the last result and any error, and copies it so you can paste it into an issue.

## Cost

Each refresh is one Apify run of the [Google Maps Scraper](https://apify.com/compass/crawler-google-places), about **$0.006**. A place search in the picker is about one run too. Apify's free plan includes **$5 of usage a month**.

| Refresh every | Runs a month (5 AM–10 PM) | About |
|---|---|---|
| 30 min | ~1,020 | $6.10, over the free $5 |
| 45 min | ~680 | $4.10 |
| **60 min (default)** | ~510 | **$3.10** |
| 90 min | ~340 | $2.00 |
| 120 min | ~255 | $1.50 |
| 3 hours | ~170 | $1.00 |
| Only when I tap ↻ | only your taps | about $0.006 a tap |

These are the most it will use. No runs happen while the place is usually closed, so a place that closes early uses less. These figures are for one place. Each extra place shown on a widget adds its own runs. The script stops fetching at **750 runs a month (≈ $4.50)** so you stay inside the free plan. You can change the cap in **Refresh & limits**. Apify's prices can change, so check your usage in the [Apify Console](https://console.apify.com/billing).

Between fetches, the widget redraws from saved data only when something on it changes, such as the hour. That costs no Apify credit.

## Privacy

- Your Apify token is stored in the iOS **Keychain** on your phone. It's sent only to `api.apify.com`.
- Your places and the cached data are stored in Scriptable's local folder on your phone.
- The script talks only to Apify and, for **Check for updates**, to `raw.githubusercontent.com`. There's no analytics or tracking.
- The cache keeps only the busyness numbers. Reviews, photos and other details from Google aren't saved.

## Security

- **Install only from this repo.** A changed copy of the script could read your Apify token. Scriptable's Keychain is shared by all your Scriptable scripts, so only run scripts you trust.
- **Your token is never shown or copied.** It isn't in the debug info. The setup clears it from the clipboard after saving it.
- **Every Apify run is capped** at 3 minutes and $0.50, the lowest cost cap Apify allows. A normal run costs about $0.006. The widget also stops for the month at your monthly cap.
- **Updates happen only when you tap Check for updates.** The script checks that the download is BusyNess before replacing itself, and keeps your token, places and settings.
- **Tapping the time** can only refresh a place your widgets already show. A link from somewhere else can't start a new search.
- **If your token leaks,** regenerate it in the [Apify Console](https://console.apify.com/settings/integrations) and add the new one under **Apify token → Replace token**.

Found a security problem? See [SECURITY.md](SECURITY.md).

## Limits and disclaimer

- Google doesn't offer an official API for Popular times. The data comes from Apify scraping public Google Maps pages, which may go against Google's Terms of Service. You use it with your own Apify account, at your own risk.
- If Google changes its pages, the scraper can break until Apify fixes it.
- Small or new places may have no Popular times on Google. The widget then says so.
- Built for iPhone. On iPad, the layout works but isn't tuned.

This project isn't affiliated with Google, Apify or Scriptable.

## Contributing

Issues and pull requests are welcome. When you report a problem, include the text from **Debug info**, but remove anything personal first.

## License

[MIT](LICENSE)
