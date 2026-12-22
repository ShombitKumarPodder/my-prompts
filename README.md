# my-prompts

A small Claude Code plugin for people who lose their own questions in long chats. It marks every prompt you send as a **chapter**, titled with the time and your first words (`14:06 tell me about India and AI`), so your prompts collect in the Claude desktop app's own chapter list.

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

## Find your prompts

Hover over the faint dashes at the left edge of the chat to open **Session chapters**.

## Known problem

The jump itself belongs to the app, not to this plugin. On the one computer it has been tried on (Linux), marking chapters works, but clicking a chapter was reported not to move the chat. If that happens to you, the app has another way: press **Ctrl+K**, type `outline`, open **Conversation outline** and pick a message.

## Good to know

- Each prompt you type costs a little extra usage, because Claude makes one small extra call to mark the chapter.
- The plugin asks Claude to mark the chapter, so one can occasionally be missed.
- Older prompts, slash commands and messages sent by other plugins are not marked.
- Up to about 200 characters of each prompt are repeated in the chapter's title and summary, inside the same chat. The plugin sends nothing anywhere else.

## Licence

MIT
