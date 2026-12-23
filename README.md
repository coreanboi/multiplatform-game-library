# Multiplatform Game Library

Check whether you already own a game before buying it again. This Microsoft Edge extension combines your saved libraries and shows a movable ownership indicator on Steam and Epic Games Store product pages.

## Install in Microsoft Edge

1. Download [Multiplatform Game Library v0.4.1 for Edge](downloads/Multiplatform-Game-Library-0.4.1-Edge.zip?raw=true). If GitHub opens a file preview, click **Download raw file**.
2. Extract the ZIP to a permanent folder. Edge loads the extension from that folder, so keep it in place.
3. In desktop Edge, open `edge://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and select the **extension** folder containing `manifest.json`. If you downloaded the source, open the outer project folder first.
5. Open the **Extensions** menu in the toolbar and select **Multiplatform Game Library**. Pin it for quick access.

No build step or developer API key is required.

## Add your games

Click **Sign in** on a platform card. Sign in directly on the store website in the same Edge profile, then return to the library and click **Sync**. Check the proposed count before confirming. **Manual sync replaces that platform’s saved list**, including manual edits.

| Platform | How to import | What to check |
| --- | --- | --- |
| Steam | Sign in to the Steam Store and click **Sync**. | The extension resolves owned app IDs to game names. Some delisted or region-restricted titles may be missing. |
| GOG | Sign in to GOG and click **Sync**. | The extension reads all available pages of account products. |
| Epic Games | Sign in to Epic and click **Sync**. | The extension follows purchase history pages. Item descriptions can include refunds, gifts, currency and add-ons. |
| Nintendo | Open [US Orders](https://www.nintendo.com/us/orders/) and select **All** or **Digital**. Leave one Orders tab open, then click **Sync**. | The extension clicks **Load more** for you. Review the digital Switch and Switch 2 titles and uncheck non-games before saving. |
| PlayStation | Open **Edit a library or paste titles**, select PlayStation and paste one game per line. | Manual entry only. Click **Save list** when finished. |

Use **Edit a library or paste titles** to correct any platform. Saving a blank list clears that platform. The order-based imports can miss individual games in bundles or games acquired outside the displayed order history.

## Check a game before buying

Refresh any store tabs that were open during installation. Visit a game’s product page on the Steam or Epic website in Edge. The indicator appears on the left. Drag it to move it, click to expand or collapse it, or focus it and use the arrow keys to reposition it.

| Indicator | Meaning |
| --- | --- |
| 🟠 Already owned | The platform badges show where the game matched your saved titles. |
| 🟡 Possible match | Compare the title and edition before buying. |
| 🟢 Green check | No match was found in your saved lists. Click to see which platforms were checked. |
| No libraries saved | Import or enter titles first. |

A green check cannot rule out ownership. Missing imports, translations, bundles and stale data can affect results. Steam app IDs and catalog names help identify localized titles. Cross-store comparisons rely on title matching, so identical names can also produce false matches. The indicator works in Edge, outside the desktop store clients.

## Find duplicates

**All games** counts each normalized title once. **Duplicates** lists titles shared by two or more platforms and shows each platform. **One platform** shows titles found on exactly one platform. Search filters the selected view by game or platform.

For example, a game saved on three platforms contributes one title to **All games** and one entry to **Duplicates**. Case, spacing and most punctuation are ignored. Possible edition matches stay separate.

## Schedule automatic imports

1. Expand **Auto-sync** and choose Steam, GOG, Epic Games or Nintendo in any combination.
2. Enter an interval from 15 to 43,200 minutes. Use 60 for hourly, 1,440 for daily or 10,080 for weekly.
3. Click **Save schedule**. The first run is due after one interval. Click **Run saved schedule now** to try it immediately.
4. Check the next run time and each platform’s last result. To turn scheduling off, clear every checkbox and save.

Auto-sync starts off. It adds titles without deleting saved games and skips the review dialog. Nintendo opens a temporary background Orders tab. Individual exclusions are remembered. Clearing an entire list also clears its exclusions, so disable that platform first if you want the list to stay empty.

The library tab can be closed. Runs may be delayed while Edge is closed or the device is asleep. Disable scheduling before switching store accounts to avoid mixing their libraries.

## Back up, restore and update

- **Back up** — Open **Backup & restore → Download backup**. Keep the unencrypted JSON private. It includes nonempty libraries, Steam IDs, exclusions and saved dates. The Epic TXT export covers only Epic titles.
- **Restore** — Choose **Restore from JSON** and review the platform counts. Confirm to replace the listed libraries. Other platforms, sign-ins and scheduling settings stay unchanged.
- **Update** — Back up first. Replace the files in the same extension folder, open `edge://extensions`, click **Reload** and refresh the library and store tabs. Removing the extension can erase local data.

## Privacy and permissions

The extension stores your library, sync preferences, results and bubble position in the current Edge profile. It uses existing browser sessions to request store data. It has no analytics or separate library server. It does not save store passwords or session cookies.

- **Storage** keeps local data. **Alarms** allows scheduled imports.
- **Store access** lets the extension read library or order data and display matches. Steam catalog lookups send app IDs to Steam. Nintendo and the optional Epic fallback read the relevant account pages.
- Store pages can read information displayed in the ownership indicator. Avoid sharing backups, account screenshots, order numbers, cookies or tokens in public issues.

## Troubleshooting

- **Sync fails** — Check the store’s sign-in in the same Edge profile and the extension’s site access. Retry manually. Store pages and unofficial endpoints can change.
- **Epic titles are missing** — Keep one [Epic Purchases](https://accounts.epicgames.com/account/transactions) tab open. Expand **Edit a library or paste titles** and choose **Read open purchases** for each loaded page. Review the draft and save once.
- **Nintendo stops loading** — Refresh the English US Orders page, select **All** or **Digital** and retry. Leave the page open and avoid changing filters while it loads.
- **No indicator** — Check that you are on a game product page, reload the extension and refresh the page.

## Development

The extension uses Manifest V3 and plain JavaScript. Load the `extension/` directory directly. To run the simulated browser and scheduler tests, use Node.js 22 or later and Playwright.

```sh
npm install --no-save playwright
npx playwright install chromium
node test.cjs
node schedule.test.cjs
```

Set the `CHROMIUM` environment variable to use an existing Chromium executable. Tests simulate store responses and browser extension APIs. They do not require personal accounts.

See [LICENSE](LICENSE) for the MIT terms.
