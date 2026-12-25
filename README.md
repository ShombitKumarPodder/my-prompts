# my-prompts

Lost your own question in a long chat? Click it. Uses no tokens.

This small Claude Code plugin adds a side panel that lists every prompt you sent in the chat, newest first, with the time. It reads the chat's log file on your own computer and adds nothing to your prompts.

## What works where

| Where you click | What a click does | Tested |
| --- | --- | --- |
| Desktop app on Linux | The chat jumps to the prompt, after you allow it once | yes, on Zorin OS 18 |
| Desktop app on Mac | Copies the first words, then you press **Cmd+F**, **Cmd+V** | not tested |
| Desktop app on Mac, with the switch on | The chat jumps to the prompt, if its words are nowhere else in the chat (experimental) | on one Mac with macOS 26.6 |
| Desktop app on Windows | Copies the first words, then you press **Ctrl+F**, **Ctrl+V** | not tested |
| Terminal, on any system | The chat scrolls to the prompt, in fullscreen mode | on a Mac only, in a simulated terminal |
| VS Code, on any system | Asks Claude Code to scroll the chat to the prompt | not tested |
| Phone app | Copies the first words, nothing more | not tested |

Where it says "not tested", that goes for the list, search and pins too.

## Install

**Desktop app (Code tab):** click **+** next to the prompt box, then **Plugins**, then **Add marketplace** with `ShombitKumarPodder/my-prompts`, then **Add plugin**.

**At the prompt of a terminal session:**

```
/plugin install my-prompts --marketplace ShombitKumarPodder/my-prompts
```

**From a shell:**

```
claude plugin install my-prompts --marketplace ShombitKumarPodder/my-prompts
```

## Use it

The panel opens with each chat. If you close it, type `/prompts` to bring it back.

- **Search:** type in the box at the top.
- **Pin a prompt:** right-click one of Claude's replies and choose **Pin in My prompts**. The prompt it answers gets a 📌 and turns bold. Click the 📌 to unpin. (The right-click choice is in the desktop app only.)
- **Pin from the list:** click **Show ○ for pinning** to get a ○ beside every prompt, and click one to pin. **Hide ○** takes them away and keeps your pins.
- **Jump in the desktop app on Linux:** click a prompt. The first time, your desktop asks whether to allow remote interaction: allow it, and let it remember. Stay in the Claude window until the chat has moved.
- **Jump in the desktop app on Mac or Windows:** click a prompt, which copies its first words. Then press **Cmd+F**, **Cmd+V** on a Mac, or **Ctrl+F**, **Ctrl+V** on Windows.
- **Jump in a terminal or VS Code:** click a prompt, and the plugin asks Claude Code to scroll straight to it. It presses no keys. If Claude Code refuses, the click copies the first words instead. A terminal scrolls only in fullscreen mode: type `/tui fullscreen` to turn it on.
- **From the phone app:** a click only copies the first words.
- **Prompts with only an image or file** are listed as `[image]` or `[file]`. They have no text to search for, so you can jump to them only in a terminal or VS Code.

## One-click jump on a Mac (experimental)

This is off until you switch it on:

1. In the desktop app, click **+**, then **Plugins**, then **Manage plugins**, then **my-prompts**, and switch on **One-click jump on Mac**. In a terminal, type `/plugin` and choose my-prompts.
2. Click a prompt. If macOS doesn't allow it yet, a message says so: open **System Settings > Privacy & Security > Accessibility** and switch on **Claude**. Then quit Claude and open it again.

A small helper, [`hooks/find-mac.js`](hooks/find-mac.js), then presses **Cmd+F** and **Cmd+V** for you. Those are the only keys it presses, it never presses Enter, and it sends them to the Claude app alone, not to whichever window is in front.

The macOS permission is much broader than this plugin needs: it lets Claude, and whatever Claude runs, control your computer. If you'd rather not allow it, leave the switch off. A click then copies the words, and you press the keys.

## What the Linux permission is for

The desktop app doesn't let plugins scroll the chat, but its own search does. So a small helper, [`hooks/find.py`](hooks/find.py), presses **Ctrl+F** and **Ctrl+V** for you. Those are the only keys it presses, and it never presses Enter.

- The keys go to whichever window is in front.
- Your desktop's permission is saved in the plugin's data folder, in a file only your user account can read. Any program running as you could use that file to press keys too.
- If you say no, a click copies the words and tells you which keys to press.
- It needs `python3` with PyGObject and a desktop that offers the Remote Desktop portal. It was tested on Zorin OS 18 (GNOME 46, Wayland).

## Good to know

- The list checks for changes every 3 seconds.
- Pins are saved on your computer, by the prompt's time and never its text. A fork keeps them. A pin set in one chat shows in its open forks within a few seconds, and so does unpinning.
- These pins are separate from the app's own **Pin as chapter**, which the app doesn't tell plugins about.
- In the desktop app, a jump searches for the prompt's words. If they are in more than one message, as with a short "yes", it can stop at the wrong one. A message warns you then.
- The app also has a built-in list that jumps: press **Ctrl+K**, type `outline` and open **Conversation outline**.
- Nothing leaves your computer. The plugin only reads the current chat's log.
- Version 0.2 marked prompts as chapters instead. That made Claude do a little extra work for every prompt, so it was removed.

## Licence

MIT
