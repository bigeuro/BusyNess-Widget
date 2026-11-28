# Security policy

## Reporting a problem

If you find a security issue in BusyNess Widget, please use GitHub's **private vulnerability reporting**: go to the **Security** tab of this repo and choose **Report a vulnerability**. Please don't open a public issue for it.

Don't include your Apify token or any other secret in a report.

## What the script can access

- **Your Apify token:** stored in the iOS Keychain and sent only to `https://api.apify.com` in an `Authorization` header.
- **Network:** `api.apify.com` for data, and `raw.githubusercontent.com` only when you tap **Check for updates**.
- **Clipboard:** read once during guided setup to find a copied token, then cleared. Written to when you tap **Debug info**, which doesn't include the token.
- **Files:** a `busyness` folder in Scriptable's local documents, for settings and cached busyness numbers.

## Supported versions

Only the latest version on the `main` branch gets fixes. Use **Check for updates** in the app to get it.
