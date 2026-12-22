# my-prompts

A small Claude Code plugin for people who lose their own questions in long chats. A side panel lists every prompt you sent in the chat, newest first, with the time. On Linux, click one and the chat jumps to it. **It uses no tokens**: it reads the chat's log file on your own computer and adds nothing to your prompts.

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
- **Jump to a prompt on Linux:** click it. The first time, your desktop asks whether to allow remote interaction: allow it, and let it remember. Stay in the Claude window until the chat has moved.
- **Jump on Mac or Windows:** click it, which copies its first words. Then press **Cmd+F** or **Ctrl+F** and paste.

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
- Very short prompts such as "yes" can match in many places.
- The app also has a built-in list that jumps: press **Ctrl+K**, type `outline` and open **Conversation outline**.
- Nothing leaves your computer. The plugin only reads the current chat's log.
- Version 0.2 marked prompts as chapters instead. That made Claude do a little extra work for every prompt, so it was removed.

## Licence

MIT
