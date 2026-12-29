# 442d Virtual Wing website

`site/` is the website. `discord/` reads the wing's Discord server. `.github/workflows/website.yml` runs that about every 30 minutes and puts the site online.

## Setup status (29 December 2026)

Website address: https://www.442virtualwing.com (https://442virtualwing.com and the old https://snoopy-442vwg.github.io/442vwg/ both forward to it).

**Done**

- [x] Public repository `Snoopy-442vWG/442vwg`, with Pages set to **GitHub Actions**.
- [x] Discord bot created and invited with View Channels and Read Message History only. Server Members and Message Content intents on.
- [x] Bot can read #ato and #calendar. Secrets `DISCORD_BOT_TOKEN` and `DISCORD_GUILD_ID` added.
- [x] Role names fixed. The site is live with real missions and roster, updating every 30 minutes.
- [x] Domain `442virtualwing.com` bought at Namecheap, five DNS records added (see "Own web address" below) and set as the custom domain `www.442virtualwing.com` in Settings, Pages.
- [x] DNS check passed and **Enforce HTTPS** is on.

**Next steps**

1. Confirm the contact email Namecheap sent, if you haven't, or the domain can be suspended.
2. Update the bot's description in the Discord Developer Portal to use the new address.
3. Check the site for anything private, including past months in the calendar, then announce it.

## Own web address

The domain is registered at Namecheap (Advanced DNS, Host Records). These five must be the only host records, with Nameservers left on Namecheap BasicDNS:

| Type | Host | Value |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `snoopy-442vwg.github.io` |

The custom domain itself is set in Settings, Pages, not in a file, because the site is deployed by the workflow.

## Banner picture

The banner is `site/img/hero.webp`, about 1800 by 1120 pixels, shown as it is. Replace it with a WebP file of the same name. Keep the main subject near the middle: phones show only the middle third of the width, and the bottom of the picture fades into the title.

## 1. Create the Discord bot

1. Go to https://discord.com/developers/applications and choose **New Application**.
2. On the **Bot** page, turn on **Server Members Intent** and **Message Content Intent**. Leave Presence Intent off.
3. Choose **Reset Token** and copy the token. Treat it like a password: never post it in Discord, in chat or in any file here.
4. On the **OAuth2** page, build an invite with the `bot` scope and only these permissions: **View Channels** and **Read Message History**. Open the link and add the bot to the server.
5. If #ato or #calendar is private, open that channel's permissions and allow the bot to **View Channel** and **Read Message History**. Do not give it any other private channel.
6. In Discord, turn on Developer Mode (Settings, Advanced), right-click the server name and choose **Copy Server ID**.

## 2. Put the site on GitHub

1. Create a **public** repository with `main` as its main branch, and upload everything in this folder. If `.github` is missing after the upload, choose **Add file, Create new file**, name it `.github/workflows/website.yml` and paste in that file's text.
2. In **Settings, Pages**, set the source to **GitHub Actions**.
3. In **Settings, Secrets and variables, Actions**, add two repository secrets: `DISCORD_BOT_TOKEN` and `DISCORD_GUILD_ID`.
4. Check that each `role` in `discord/config.json` matches a Discord role name. Capital letters do not matter, but spelling and plurals do.
5. In **Actions**, open **Website** and choose **Run workflow**.

Until the secrets are added, the site runs with its sample data.

## 3. What appears under Upcoming sorties/events

Nobody has to post differently. The site reads two channels:

- **#ato (DKS):** each op's name, start time, units, and each flight's aircraft and task, such as `A10C · FERRY`. A flight with no task shows its aircraft alone, and any task containing "test" is left off. The title label sets the type:
  - `[Training]` shows as a training sortie (green), `[Operation]` as a combat sortie (red). The label itself is not shown.
  - `[ARCHIVED]` keeps the op as a past event, with the name and type it had before DKS archived it.
  - `[STOOD DOWN]` removes the op from the site.
  - Ops titled `DISREGARD`, and archived ops with no seats filled, are left out.
- **#calendar (Apollo):** title and start time of every event, shown in blue. Two settings in `discord/config.json` apply:
  - `calendarHide`: posts with exactly these titles are skipped: `442 vWG Thursday Flight Night` and `442 vWG Sunday Flight Night`, because #ato already covers flight nights.
  - `calendarRename`: any title containing "interview" shows as "Recruiting interview", so applicants are not named in public.

Each post is tracked by its Discord message ID and read again on every run, so edits show up within about 30 minutes. The scheduled time decides whether an event is upcoming or past.

The calendar button shows upcoming **and past** events. Past events stay, even if the Discord post is later deleted. An event is removed when:

- DKS marks it `[STOOD DOWN]` (to cancel an op, take it off the board in DKS), or
- its post was deleted before its start time.

The first run also adds past events from 1 October 2026 onward, as set by `historyStart` in `discord/config.json`. Anything earlier is left out. Check titles since that date for private details first.

Pilot names, RSVPs and RSVP notes, attendees, event creators, descriptions, seats, server names, links and planning notes are never copied. **Titles in both channels are public,** so keep private details out of them.

### ATO text

For upcoming ATOs, the text a planner writes under the ATO title (down to "Open in DKS") shows under the squadrons in the Upcoming sorties/events list. Links, mentions, emoji, timestamps and any line mentioning a password are removed. Past and archived ATOs keep no text, because the data file is public and old posts hold planning notes. Anything written there is public, so leave names and internal notes out.

### At a glance and recruiting tags

The strip under the banner counts pilots on the roster and the average sorties per month since October 2026 (one pilot on one ATO = one sortie, taken from the larger of "seats filled" and "attending" on each DKS post), and shows the next posted sortie (or the next Thursday/Sunday flight night if none is posted). It updates itself from the Discord data.

The green "Recruiting" and grey "Recruiting closed" tags on the Units and Training cards are set by hand in `site/index.html` (`rec open` or `rec closed`).

The link preview picture is `site/img/share.jpg` (1200 by 630). It uses the address https://www.442virtualwing.com. Discord and other apps keep old previews for a while, so a new picture can take a day or so to show there.

### Flight-night placeholders

The calendar view shows "442 vWG Thursday Flight Night" and "442 vWG Sunday Flight Night" at 7:00 PM Eastern on every upcoming Thursday and Sunday, outlined with a dashed line. A placeholder disappears as soon as an ATO (training or combat sortie) is posted for that night. Placeholders never appear in the Upcoming sorties/events list. To change the nights or the time, edit the `nights` and `at19` lines in `site/index.html`.

### Colors on the missions list and calendar

- **Green:** `[Training]` ATOs. **Red:** `[Operation]` ATOs. **Blue:** everything from the calendar channel (meetings, interviews, classes).
- If an ATO has neither label, its type from an earlier run is kept. Failing that, the DKS **Server** field decides it (`servers` in `discord/config.json`: `442 vWG DS1` is training, `442 vWG DS2` combat), then the map (`maps` in the same file). Server and map names are not published.

## Media photos

You choose every photo by hand. Nothing is pulled from Discord.

1. On GitHub, open `site`, then `media`, and choose **Add file**, then **Upload files**.
2. Name each file like this before uploading (both parts optional): `2026-12-20 Close air support over Germany - Snoopy.jpg`. The date sorts the gallery, the words become the caption, and the part after ` - ` is the credit.
3. Choose **Commit changes**. The photo appears on the site within a few minutes.

JPG, PNG and WebP work, up to 25 MB each. The site makes smaller copies automatically. To remove a photo, open it in `site/media`, choose the trash icon and commit. Anything in this public repository stays in its history, so only upload photos the member agreed to share.

## Custom Art (folder site/noseart)

Works the same way as Media, from the `site/noseart` folder. Name files like `2026-12-20 Hog Wild - Snoopy.png`: the date sorts the gallery (newest first), the words become the title and the part after ` - ` is the member's callsign. PNGs with a transparent background stay transparent, and the whole artwork is shown without cropping. Until the first file is added, the section says nose art is coming soon.

## Roster

- A member is listed if they have one of the unit roles. Labels under each patch come from `statuses`: `{"role": "Discord role name", "status": "Label", "unit": "76th vFS"}`. With `unit`, the label shows only on that squadron's entry; without it, on every entry. A member with several matching roles shows them all, in the order listed (now Sq Command Team, then Flight Examiner, then Student). Anyone who is not on a squadron command team, a Student or a Flight Examiner in a squadron gets "Line Pilot" (`lineLabel`). The roster lists each squadron's command team first, then flight examiners, then line pilots, then students, each in alphabetical order.
- The site shows the **server nickname**, unit, aircraft and status. Members with no nickname are skipped.
- `callsignPattern` removes a unit ending, so `Hawg.76vFS` and `Hawg.76vFS/757vAS` both show as `Hawg`. Change it if nicknames use another format.
- Everything in this repository is public, including past versions of the roster.

### Name patches

- Each pilot in the 76th vFS, 757th vAS, 151st vARB and 2nd vGSAB gets an embroidered name patch with their callsign, made automatically on every deploy by `scripts/patches.py`. A pilot in two units gets one entry per unit.
- A unit gets patches when its entry in `discord/config.json` has a `patch` setting: the blank template image in `patches/templates/`, the `nameBox` area where the name goes (pixels on the template), and the thread `color`. Units without one show a plain card.
- Members with the wing's `Command Team` Discord role (`wingCommand` in `discord/config.json`) also get a Wing Command name tag, shown under the 442 vWG shield when "All units" is selected, labeled "WG Command Team".
- A unit's `patch` can list `variants`: a role patch that replaces the squadron patch when the member has that label, such as the 76th Command patch for "Command Team".
- Template size and placement must match. Send a blank patch with the emblem and aircraft already stitched on to add another unit.
- The patch images are made fresh on every deploy and are never committed.
- `patches/blanks/39vRQS-blank.png` and `39vRQS-command-blank.png` are the 39th vRQS blanks (Discord role `39th Command`), saved for when it replaces the 757th vAS. It isn't used yet.
- Name font: Oswald Bold (SIL Open Font License, see `patches/fonts/OFL-Oswald.txt`).

## Versions table (NOTAMs and Open Mod Manager)

The FAQ answer "Which versions of DCS World and mods is the Wing currently using?" has two tables, refreshed on every run:

**DCS World and tools** comes from the NOTAMs channel. The bot only reads code blocks that start with `NOTAM` and only looks for DCS World, SRS, JAFDTC and DART (listed under `notams` in `discord/config.json`). The newest NOTAM with a version number after the item's name wins, for example "SRS UPDATED (2.5.0.1)". Upper or lower case, spaces and hyphens don't matter. Lines with "mission" are skipped. The Digital Kneeboard Simulator row is fixed in the page and links to the DKS website.

**Required mods** comes from the Wing's two Open Mod Manager repository files, split into DCS Root and the Saved Games folder, each sorted with All members mods first, then by squadron, then by name. Optional packages are left out.

- The repository addresses are the GitHub secrets `OMM_REPO_DCS` and `OMM_REPO_SAVEDGAMES` (the full address of each `.omx` file). They are never written to a file or the run log.
- Names come from each package's OMM identity. A leading "(ALL)" shows as All members and "(76_vFS)" as 76 vFS; any package with "Optional" in it is left out. Rename a package in OMM to change how it shows.
- If the NOTAMs channel or a repository can't be read, the rest of the run still works, a warning shows in the log and the site keeps the last list.

## Membership FAQ

The FAQ opens in a pop-up window from the **FAQ** buttons in the banner and in Fly with us. A link to `https://www.442virtualwing.com/#faq` opens the site with the FAQ showing, which is handy for Discord.

Culture and expectations works the same way: the **Culture** buttons open `<dialog id="cxdlg">`, and `https://www.442virtualwing.com/#culture` opens it directly.

To change a question, edit `site/index.html`: each question is a `<details>` block inside `<dialog id="faqdlg">`, with the question in `<summary>` and the answer in the `<p>` after it. Keep server logins, passwords, internal channel names and document links out of it, because the site is public.

## If it fails

The site keeps its last good version, and the reason is in the **Actions** log.

- **401**: the token is wrong or was reset.
- **403**: Server Members Intent is off, the bot is not in the server, or it cannot read a channel.
- **Posts arrived empty**: Message Content Intent is off.
- **Can see 0 channels**: the bot lacks View Channel or Read Message History on that channel.
- **Role names don't match**: the error lists every role name in `discord/config.json` that does not match Discord exactly.
- **Fetching artifact metadata failed** or **Found 0 artifacts**: a GitHub timing hiccup. The workflow waits a minute and retries once by itself. If both tries fail, start a fresh run (Actions, Website, Run workflow) rather than Re-run jobs, which gives **Multiple artifacts named github-pages**.
- **DNS check unsuccessful** in Settings, Pages: check the five Namecheap records above, wait 30 to 60 minutes and choose Check again.

Each failed run emails you, and the schedule retries every 30 minutes.

## Roster and calendar settings

- The roster shows the server nickname up to the first dot (`Snoopy.76vFS` shows as Snoopy). Members without a server nickname are left off.
- Members whose nickname contains RETIRED are left off (`skipNicknamesWith`).
- Calendar posts whose exact title is in `calendarHide` are hidden. Apollo's "REMINDER: Event starting" posts are always skipped (`calendarSkipStarting`).

