# Getting your Apify API token

BusyNess uses [Apify](https://apify.com) to read Google's Popular times for you. You need your own free Apify account and its API token. The BusyNess script walks you through these steps when you first run it. This page covers the same steps in more detail.

**Do it all on your iPhone.** The script opens the Apify pages in Safari, so you stay logged in from sign-up to the token page, and the token ends up on the phone's clipboard, where the script finds it. If you already signed up on a computer, just log in to Apify on your phone at step 2.

## 1. Create a free account

1. Go to [console.apify.com/sign-up](https://console.apify.com/sign-up).
2. Sign up with email, Google or GitHub.
3. If Apify emails you a verification link, open it on the phone. It opens in Safari, the same place you signed up.
4. You're put on the **Free** plan, which includes **$5 of usage every month**. No credit card is needed.

## 2. Copy your token

1. Go to [console.apify.com/settings/integrations](https://console.apify.com/settings/integrations), or **Settings → API & Integrations** in the Apify Console.
2. Under **Personal API tokens**, tap the **copy** icon next to your default token. It starts with `apify_api_`.

## 3. Add it to BusyNess

1. Run **BusyNess** in Scriptable.
2. On the "Paste your token" screen, the script finds the copied token on your clipboard. If it doesn't, paste it into the field.
3. Tap **Save**. The script checks the token with Apify. If it works, you'll see "Connected to Apify as *your username*".

The token is saved in your iPhone's **Keychain**. It never leaves your phone except in requests to Apify, and the script clears it from the clipboard afterward.

## Keep your token private

- Don't post your token in an issue, a screenshot or a chat. Anyone with it can use your Apify credit.
- If it leaks, go to the token page, delete or regenerate the token, and add the new one in BusyNess: **Apify token → Replace token**.

## Check your usage

- **In BusyNess:** the menu shows this month's runs and the estimated cost. **Refresh & limits** shows more detail.
- **In Apify:** [console.apify.com/billing](https://console.apify.com/billing) shows your real usage. Apify's numbers are the source of truth. The script's figure is an estimate.

## Troubleshooting

| Message | What to do |
|---|---|
| "User was not found or authentication token is not valid" | The token is wrong or was regenerated. Copy it again and use **Apify token → Replace token**. |
| "Monthly run limit reached" | The script's monthly cap was hit. It starts again next month, or you can raise the cap in **Refresh & limits**. |
| "Monthly usage hard limit exceeded" or a similar Apify message | Your Apify free credit is used up for the month. |
| "No popular times on Google" | Google has no busyness data for this place. Try a bigger or busier place. |
| The token page asks you to log in | Log in with the same account you signed up with. If you signed up with Google, tap "Sign in with Google". |
| Stuck on "Loading…" | The Apify run is still going. The widget picks up the result on its next refresh, usually within 5 minutes. |
