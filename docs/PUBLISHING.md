# Publishing & Distribution Guide

## Free Channels ($0)

### 1. Firefox Add-ons (AMO) — Step by Step (`$0`)

Mozilla signs and hosts Firefox extensions for free. You can choose **Listed** (public in Firefox Add-ons search) or **Unlisted** (signed `.xpi` you can distribute directly on GitHub Releases).

1. **Build and verify the package locally:**
   ```bash
   npm run verify
   npm run package
   # Builds:
   #   dist/skimcode-chromium.zip
   #   dist/skimcode-gecko.xpi
   #   dist/skimcode-reader.zip
   npx web-ext lint --source-dir extension
   ```
   (`web-ext lint` passes with **0 errors, 0 notices, 0 warnings** for both Desktop Firefox `140.0+` and Firefox for Android `142.0+`.)
2. **Create a free Mozilla Add-ons Developer account:**
   - Go to [addons.mozilla.org/developers](https://addons.mozilla.org/developers/) and sign in / register with a Mozilla account (2FA required).
3. **Submit a new add-on:**
   - Click **Submit a New Add-on**.
   - Choose **On this site** (recommended: public store listing on AMO for desktop + Android, automatic updates handled by Mozilla) or **On your own** (signed `.xpi` for self-distribution; requires an `update_url` for auto-updates).
   - Upload `dist/skimcode-gecko.xpi` (note: if AMO says `skimcode@local` is already taken, change `browser_specific_settings.gecko.id` in `extension/manifest.json` to a unique email-style ID like `skimcode@<your-handle>.github.io` and rebuild).
   - Automated validation passes (`manifest.json` sets `gecko.strict_min_version: "140.0"`, `gecko_android.strict_min_version: "142.0"`, and `data_collection_permissions: { required: ["none"] }`).
4. **Source code question:**
   - When asked *"Does your add-on require source code to be reviewed?"*, choose **No**—`extension/` ships readable, unminified vanilla JavaScript with zero bundlers.
5. **Fill out the listing metadata (for Listed):**
   - **Name:** `SkimCode`
   - **Summary:** `Reformat webpage prose on demand into indented, syntax-highlighted clauses.`
   - **Categories:** `Appearance` or `Productivity`
   - **Privacy Policy:** Paste or link `PRIVACY.md` (e.g., from your GitHub repo or GitHub Pages URL).
   - **Notes for Reviewer:**
     > SkimCode runs 100% locally with zero network requests. It uses `activeTab` and `scripting` only when the user clicks the toolbar button (or triggers `Alt+Shift+S`), and `storage` to save UI preferences locally.
   - **Screenshots:** Attach 1–2 clean before/after screenshots (`1280×800`).
6. **Submit for review:** Automated signing typically completes in minutes (or ~1–2 days if flagged for human review).

---

### 2. Microsoft Edge Add-ons — Step by Step (`$0`)

Edge accepts Chromium Manifest V3 packages and has no developer fee.

1. **Register on Microsoft Partner Center (free):**
   - Sign in at [partner.microsoft.com/dashboard/microsoftedge/overview](https://partner.microsoft.com/dashboard/microsoftedge/overview) and enroll in the Microsoft Edge program (individual developer account is `$0`).
2. **Create new extension:**
   - Click **Create new extension** and upload `dist/skimcode-chromium.zip`.
3. **Properties & Privacy:**
   - Category: `Productivity` or `Accessibility`.
   - Privacy Policy URL: link to your `PRIVACY.md` on GitHub / GitHub Pages.
   - Declare **no user data collected**.
4. **Store listing & Notes for certification:**
   - Add `128×128` icon (`extension/icons/icon-128.png`), `1280×800` screenshots, and a plain-text description explaining what SkimCode does (avoid API jargon like `Shadow DOM` or `activeTab` in user-facing copy).
   - In **Notes for certification**, note that formatting only activates when clicking the toolbar icon (`Alt+Shift+S`) and works offline with zero external requests.
5. **Publish:** Review typically takes 3–7 business days.

---

### 3. GitHub Repository, CI, Pages & `skills.sh` (`$0`)

1. Push the repository publicly to GitHub:
   - `.github/workflows/ci.yml` runs `npm run verify` and attaches `dist/` artifacts automatically.
- `.github/workflows/release.yml` publishes `dist/skimcode-chromium.zip`, `dist/skimcode-gecko.xpi`, and `dist/skimcode-reader.zip` to GitHub Releases on `v*` tags.
- `.github/workflows/pages.yml` deploys `reader/` and `PRIVACY.md` to GitHub Pages (`https://kamal-v8.github.io/skimcode/`).
2. Index on `skills.sh` directly from GitHub:
   ```bash
   npx skills add kamal-v8/skimcode
   ```

---

## Pending / Paid Later (Cost-Gated)

### Chrome Web Store (`$5 USD` one-time registration fee)

Deferred until you decide to pay Google's one-time verification fee. When ready:

1. Pay the `$5` developer registration fee at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) and enable 2FA.
2. Upload `dist/skimcode-chromium.zip`.
3. Fill out:
   - **Single purpose:** `Reformats prose on the current webpage into indented, syntax-highlighted clauses on demand.`
   - **Permission justifications:**
     - `activeTab`: `Temporarily reads and reformats text blocks only on the active tab when the user clicks the extension.`
     - `scripting`: `Injects the local formatting script into the current tab only when triggered by the user.`
     - `storage`: `Saves the user's display preferences (indentation, font, anchors) locally.`
   - **Privacy tab:** Check no data collection, link your live `PRIVACY.md` URL, and ensure no mention of trademarked third-party names in title/tags.
4. Add `1280×800` screenshot(s) and `440×280` small promo tile, then submit.

### Other Paid Channels (Skipped)
- **Safari / Apple App Store:** `$99 USD/year`
- **Custom Domain:** `~$10–$15/year` (GitHub / GitHub Pages URLs work for free)
