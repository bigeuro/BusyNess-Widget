# Changelog

BusyNess Widget is in beta. Versions are 0.1.x until the first stable release, 1.0.0. Get the latest one with **Check for updates** in the app.

> **Renumbered on 2026-11-27.** The first beta releases were numbered 1.0.0 to 1.1.2 by mistake. They're listed below under their beta numbers. If your copy says 1.x, **Check for updates** won't offer 0.1.3, because it only installs higher numbers. Reinstall once with the installer in the README. Your token, places and settings are kept.

## 0.1.5 · 2026-11-30

Set up entirely on your iPhone, with no computer needed.

- **New:** an install page at [bigeuro.github.io/BusyNess-Widget](https://bigeuro.github.io/BusyNess-Widget/), with buttons to copy the installer and open Scriptable. On a computer, it shows a QR code that opens the page on your iPhone. The README has the QR code too.
- **Changed:** the Apify sign-up and token pages open in Safari instead of Scriptable's built-in browser. Your login now carries over from sign-up and email verification to the token page, so you don't have to log in again or switch to a computer. Each step waits for you to come back to Scriptable.

## 0.1.4 · 2026-11-28

Uses less battery, data and Apify credit, especially while you're not using your phone.

- **Changed:** the widget wakes only when something on it changes: new data is due, the hour changes, or a live reading gets too old to show. Before, it woke every 15 minutes, day and night.
- **Changed:** it sleeps overnight (outside active hours) and while the place is usually closed, and wakes again when the place usually opens.
- **Changed:** no Apify runs while Google shows 0% for this hour, since there's no live reading to get then.
- **Changed:** Apify sends only the few fields the widget uses, instead of the whole place record. The same goes for place search.
- **Changed:** below 20% battery and not charging, it fetches half as often.
- **Changed:** no runs while the phone is lying face down, if iOS reports that to widgets.
- **Changed:** after repeated failures, it waits longer between tries: 15, 30, 60, then 120 minutes.
- **New:** refresh intervals of 3 hours and "Only when I tap ↻". With tap-only, the widget shows the usual level and fetches live data only when you tap the time.
- **New:** Debug info lists every day's hourly busyness, the next widget wake, and the battery-saving checks.

## 0.1.3 · 2026-11-27

- **Fixed:** place search and refreshing failed with "Maximum cost per run is less than the allowed minimum of $0.50". Each Apify run is now capped at $0.50, the lowest cap Apify accepts. A normal run costs about $0.006.
- **Changed:** renumbered as a beta (0.1.x). The app menu and README now say "beta".

## 0.1.2 · 2026-11-27 (shipped as 1.1.1)

- **Security:** each Apify run is capped at 3 minutes and a maximum cost. The actor's own default lets a stuck run go on for days.
- **Security:** tapping the widget only ever opens a Google Maps link.
- **Security:** a refresh link can only refresh a place your widgets already show. It can't start a new search.
- **Security:** the clipboard is read only during guided setup, and the token is cleared from it afterward.
- **Security:** the cache keeps only busyness numbers. Reviews, photos and other details from Google aren't saved.
- **Security:** Check for updates and the installer check that the download is BusyNess before writing anything. The installer won't overwrite an existing script.
- **Changed:** tapping the time fetches fresh data only once the last update is at least 10 minutes old. Before that, it tells you how long is left.
- **Docs:** added a Security section to the README and a `SECURITY.md` with private reporting.

## 0.1.1 · 2026-11-27 (shipped as 1.1.0)

- **New:** tap the time (↻) on the medium widget to fetch fresh data right away. It shows the result, then returns to the Home Screen.

## 0.1.0 · 2026-11-27 (shipped as 1.0.0)

- First public release.
- Guided setup: create a free Apify account, copy the API token, paste it. The token is checked and saved in the iOS Keychain.
- Place search by name and area, or by pasting a Google Maps link. Up to 10 saved places, and a widget Parameter can show any of them.
- Small and medium widgets: LIVE or TYPICAL status, today's hourly chart, red or green when busier or quieter than usual, +XX% when above the usual peak.
- Medium widget fitted to Apple's widget sizes for each iPhone, with even margins on all sides.
- Refresh and limits settings: refresh interval, active hours and a monthly run cap that stays inside Apify's free $5.
- Check for updates, debug info, and an MIT license.
