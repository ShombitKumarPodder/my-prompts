# my-prompts

A small Claude Code plugin for people who lose their own questions in long chats. A side panel lists every prompt you sent in the chat, newest first, with the time. **It uses no tokens**: it reads the chat's log file on your own computer and adds nothing to your prompts.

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
- **Jump to a prompt:** click it, which copies its first words. Then press **Ctrl+F** (**Cmd+F** on a Mac) and paste. The app's own search takes you there.

## Good to know

- One click can't do the whole jump, because the desktop app doesn't let plugins scroll the chat.
- Very short prompts such as "yes" can match in many places.
- The app also has a built-in list that jumps: press **Ctrl+K**, type `outline` and open **Conversation outline**.
- Nothing leaves your computer. The plugin only reads the current chat's log.
- Version 0.2 marked prompts as chapters instead. That made Claude do a little extra work for every prompt, so it was removed.

## Licence

MIT
