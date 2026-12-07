---
name: drawio-review
description: "Review a .drawio diagram with a person who edits it in the draw.io app: make small XML edits, watch for their saves, and catch edits draw.io's merge dropped."
---

# Review a .drawio diagram with a person

The person edits the file in draw.io. draw.io merges outside changes itself, but it drops a value without a word when both sides changed the same field, or when one side deleted the cell. This skill catches that.

To draw a new diagram, use the official `drawio` plugin, which this plugin installs with it. This skill is for the rounds after that.

The watcher is `${CLAUDE_SKILL_DIR}/scripts/drawio-watch.mjs`. Its state goes in `<file>.review/`: add that folder to `.gitignore`.

## Start

1. Accept the file as it is now: `node ${CLAUDE_SKILL_DIR}/scripts/drawio-watch.mjs mark <file> <file>.review`
2. Start the watch with the Monitor tool, once per session: `node ${CLAUDE_SKILL_DIR}/scripts/drawio-watch.mjs follow <file> <file>.review`. It prints one report each time the person saves.

## Each round

1. Change the file with small XML edits that find a cell by its id. Keep every cell id. Never rewrite the whole file, and never edit by line number: draw.io reformats the file when it saves, so a line edit can cut a cell in half.
2. Right after the write, mark the values you wrote: `node ${CLAUDE_SKILL_DIR}/scripts/drawio-watch.mjs mark <file> <file>.review '{"<id>":{"text":"<label>"}}'`
   Fields: `text`, `style`, `geometry` (`x,y,width,height`), `source`, `target`. Do not mark the text of your notes: the person answers in them.
   `mark` refuses a file whose tags do not match. Fix it before draw.io syncs it, or draw.io drops the broken cells.
3. Tell the person what you changed, then end the turn.
4. When a report arrives, read it:
   - `changed`, `added`, `removed`: the person's edits. Answer them.
   - `LOST your <id>.<field>`: draw.io dropped your value. Ask the person which value to keep. Do not write it again without asking.
5. After the question is settled, run `mark` again with the values that stand.

## Comments

- A comment is a note shape (`shape=note`) with an arrow to the cell it is about.
- The person answers in the same note. A note whose text starts with `[x] ` is resolved: remove it.

## What the person sees in draw.io

- With autosave off, a red bar says the file changed. Clicking it brings your edit in and keeps their unsaved edits. Saving after a change asks Cancel, Overwrite or Merge: Merge keeps both sides.
- When your edit returns the file to an older state, for example you remove a note you just added, draw.io asks Synchronize or Overwrite, and Overwrite is the default. Tell the person to pick Synchronize. If they pick Overwrite, the report shows your edit undone.
