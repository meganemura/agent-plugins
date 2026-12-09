---
name: notion-watch
description: "Edit a Notion page with a person who edits it in the Notion app: make small edits with ntn, watch for the person's text changes and page comments, and answer them."
---

# Edit a Notion page with a person

The person edits the page in the Notion app while you edit it through the `ntn` CLI. The watcher polls the page and reports each change the person makes: page text and page comments.

You need `ntn`, a connection that is shared to the page, and a token: `NOTION_API_TOKEN` or `ntn login`. The connection needs the read comment capability.

The watcher is `${CLAUDE_SKILL_DIR}/scripts/notion-watch.mjs`. `<page>` is a page id or a Notion URL. Its state goes in `.notion-watch/<page-id>/`: add `.notion-watch/` to `.gitignore`.

## Start

1. Accept the page as it is now: `node ${CLAUDE_SKILL_DIR}/scripts/notion-watch.mjs mark <page> .notion-watch/<page-id>`
2. Start the watch with the Monitor tool, once per session: `node ${CLAUDE_SKILL_DIR}/scripts/notion-watch.mjs follow <page> .notion-watch/<page-id>`. It prints one report each time the person changes the page.

## Each round

1. Read the page: `ntn api v1/pages/<page-id>/markdown`.
2. Edit it with small changes. Use the `update_content` command with `old_str` and `new_str` to change text. Use `insert_content` to add text. Run `ntn api v1/pages/{page_id}/markdown -X PATCH --docs` for the body shape.
   Never use `replace_content`. It rewrites the whole page and can wipe what the person types at the same time.
3. Right after each write, run `mark` again. This covers every write: an edit, and a comment you post. If you skip it, the report shows your own change as the person's.
4. Tell the person what you changed, then end the turn.
5. When a report arrives, read it:
   - `-` and `+` lines: the person's text edits. A `-` line is a line that is gone. A `+` line is a line that is new. A replaced line shows as a pair. Answer them.
   - `comment <discussion-id> by <user-id>: "<text>"`: a new comment, usually a question. Reply in the same discussion: `ntn api v1/comments -d '{"discussion_id":"<discussion-id>","markdown":"<reply>"}'`. Then run `mark`.
   - `edited comment ...`: the person changed a comment you already saw.
   - `resolved or deleted comment ...`: the person closed the discussion. Do nothing.
6. Run `mark` again after you act on a report.

## Limits

- The watcher sees page-level comments only. Inline comments on a block are not in the list that it reads, and it does not report them.
- It reads the first 100 comments of the page. It ignores the rest.
- A change arrives up to 10 seconds after the person makes it.
- A change that the person makes between your write and your `mark` is taken as seen. Run `mark` right after the write.
- A truncated page: the report says so. The `+` and `-` lines cover only the part that Notion returned.
- `ntn failed: <reason>` means a poll failed. It prints once and the watcher keeps polling. `ntn works again.` means it recovered. A `mark` that fails exits with the same error: fix the cause, then run it again.
