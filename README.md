<table border="0">
  <tr>
    <td align="center" valign="middle"><img src="assets/discord-symbol.svg" alt="Discord logo" width="48" height="36"></td>
    <td align="center" valign="middle"><strong>×</strong></td>
    <td align="center" valign="middle" bgcolor="#302E2B"><img src="assets/chesscom-logo.svg" alt="Chess.com logo" width="138"></td>
    <td valign="middle"><h1>Chess.com Discord RPC</h1></td>
  </tr>
</table>

Show your Chess.com game as a Discord Rich Presence activity. The project uses a small local Node.js bridge and a browser extension for Microsoft Edge or Chromium-based browsers.

> Unofficial community project. It is not affiliated with or endorsed by Chess.com or Discord.

The official Discord and Chess.com marks above are shown unmodified to identify the services this project integrates with. They remain the property of their respective owners.

## Features

- Shows an active Chess.com game in Discord
- Displays the game mode and your visible rating when the page exposes them
- Shows whose turn it is, the clock, your color, and the opponent
- Returns to an idle activity after a game ends
- Connects to a local bridge at `127.0.0.1:3020`
- Uses a 128 MB V8 old-space limit for the Node.js server
- Can start automatically when you sign in to Windows
- Adds a chess-knight tray menu to pause, resume, start, or stop the bridge

## Screenshots

Save the images in the `screenshots/` folder with the filenames below. The images will appear here after you add them.

### Discord activity

Show the Discord profile activity during a game, including the game mode and Elo when available. Crop or blur private messages and unrelated server details.

File: `screenshots/01-discord-activity.png`

![Discord activity during a Chess.com game](screenshots/01-discord-activity.png)

### Chess.com game

Show a Bullet or Blitz game page with the board and time control visible. Hide usernames or other account details if you prefer.

File: `screenshots/02-chesscom-game.png`

![Chess.com game page with the board and time control](screenshots/02-chesscom-game.png)

### Browser extension

Show the Chess.com Discord RPC extension enabled in your browser's extension manager. Crop out unrelated extensions and personal browser information.

File: `screenshots/03-browser-extension.png`

![Enabled browser extension](screenshots/03-browser-extension.png)

### System tray controls

Show the green chess-knight icon and its menu in the Windows notification area. Include the server status and pause/resume options.

File: `screenshots/04-system-tray-menu.png`

![Chess.com Discord RPC system tray menu](screenshots/04-system-tray-menu.png)

## Requirements

- Windows 10 or 11
- Node.js LTS
- Discord Desktop running on the same computer
- Microsoft Edge or another Chromium browser

## Setup

1. Install Node.js LTS.
2. Open a terminal in this repository and install dependencies:

   ```powershell
   npm install
   ```

3. Start Discord Desktop.
4. Start the bridge:

   ```powershell
   npm start
   ```

5. Open your browser's extension manager, such as `edge://extensions` in Edge or `chrome://extensions` in Chrome, and enable **Developer mode**.
6. Choose **Load unpacked** and select this repository's `extension` folder.
7. Open a Chess.com game. Discord should show the activity while the bridge is running.

## Start automatically on Windows

Run this once from PowerShell in the repository folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-startup.ps1
```

The installer builds the small tray app on first use and creates a Startup shortcut. The shortcut starts the tray app and bridge when you sign in. Right-click the green chess-knight icon in the notification area to open its menu. The launcher avoids starting a second server copy. Remove **Chess.com Discord RPC** from your Windows Startup folder to disable automatic startup.

The tray menu can pause or resume the Discord activity while leaving the server running, or stop and start the server. Choosing **Exit tray app** closes only the tray menu. The server keeps running until you stop it or sign out.

## Configure the activity language

Edit `config.json` and set `language` to one of the included locale names, such as `en`, `de`, `es`, `fr`, `ja`, `pl`, `pt`, `ru`, or `tr`.

## Development

Run the syntax checks with:

```powershell
npm test
```

The game bridge and tray-control endpoint bind only to `127.0.0.1`, so they are available to this computer and are not exposed as network services. The extension sends visible game information to the local bridge. It does not request or read your Chess.com password.

Chess.com may change its page structure. If game mode, rating, or game detection stops working, the selectors in `extension/content.js` may need an update.

The mode is taken from the displayed starting time control, not the clock's remaining time. This project labels controls under two minutes as `Bullet`, controls from two through five minutes as `Blitz`, and longer controls as `Rapid`. If Chess.com does not expose a readable time control, the activity uses the neutral label `Live Chess`.

## Maintainer

**pizzathegoat**
