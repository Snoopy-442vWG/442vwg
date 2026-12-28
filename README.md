# 442d Virtual Wing website

`site/` is the website. `discord/` reads the wing's Discord server. `.github/workflows/website.yml` runs that about every 30 minutes and puts the site online.

## Setup status (28 December 2026)

Website address: https://snoopy-442vwg.github.io/442vwg/

**Done**

- [x] Public repository `Snoopy-442vWG/442vwg` created, with `main` as its main branch.
- [x] Settings, Pages: Source set to **GitHub Actions**.
- [x] All website files uploaded, including `.github/workflows/website.yml`.
- [x] Role names in `discord/config.json` checked against Discord screenshots. All match except `151st Command` and `2nd Command`, which have not been seen in a screenshot yet.

Until the secrets below are added, the site runs on its sample missions and roster, marked "Sample data".

**Next steps**

1. Create the Discord bot (section 1 below).
2. In **Settings, Secrets and variables, Actions**, add `DISCORD_BOT_TOKEN` and `DISCORD_GUILD_ID` (section 2, step 3). Put the token only there.
3. In Discord, check that the roles `151st Command` and `2nd Command` are spelled exactly that way. A misspelled role stops the sync, but the site stays up.
4. In **Actions**, open **Website** and choose **Run workflow** (section 2, step 5). When the run is green, the "Sample data" notes disappear and the site shows live missions and the roster.
5. Check the site for anything private, including past months in the calendar, before announcing it.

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

## 3. What appears under Upcoming missions/events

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

### Colors on the missions list and calendar

- **Green:** `[Training]` ATOs. **Red:** `[Operation]` ATOs. **Blue:** everything from the calendar channel (meetings, interviews, classes).
- If an ATO has neither label, its type from an earlier run is kept. Failing that, the DKS **Server** field decides it (`servers` in `discord/config.json`: `442 vWG DS1` is training, `442 vWG DS2` combat), then the map (`maps` in the same file). Server and map names are not published.

## Media photos

You choose every photo by hand. Nothing is pulled from Discord.

1. On GitHub, open `site`, then `media`, and choose **Add file**, then **Upload files**.
2. Name each file like this before uploading (both parts optional): `2026-12-20 Close air support over Germany - Snoopy.jpg`. The date sorts the gallery, the words become the caption, and the part after ` - ` is the credit.
3. Choose **Commit changes**. The photo appears on the site within a few minutes.

JPG, PNG and WebP work, up to 25 MB each. The site makes smaller copies automatically. To remove a photo, open it in `site/media`, choose the trash icon and commit. Anything in this public repository stays in its history, so only upload photos the member agreed to share.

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

## If it fails

The site keeps its last good version, and the reason is in the **Actions** log.

- **401**: the token is wrong or was reset.
- **403**: Server Members Intent is off, the bot is not in the server, or it cannot read a channel.
- **Posts arrived empty**: Message Content Intent is off.
- **Can see 0 channels**: the bot lacks permission for that channel.
- **Found 0 roles**: a role name in `discord/config.json` does not match Discord.

