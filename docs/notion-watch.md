# notion-watch: design record

`notion-watch` lets an agent and a person edit one Notion page at the same time. The agent edits through the `ntn` CLI. The person edits in the Notion app. A watcher reports each change the person makes, so the agent can react.

The skill copies the shape of `drawio-watch`: a `mark` command, a `follow` command, one report per change, a state folder, and a process that runs under the Monitor tool. This record lists the choices that differ from `drawio-watch` and the alternatives that lost.

## What the watcher reads

Each poll makes two requests:

- `ntn api v1/pages/<id>/markdown` returns the page as Markdown.
- `ntn api v1/comments block_id==<id> page_size==100` returns the comments that are not resolved.

The watcher closes the stdin of each `ntn` call. `ntn api` reads an open stdin as the request body and waits for its end, so a call with an open pipe never returns. The fake `ntn` in the tests waits for stdin in the same way.

A snapshot is the Markdown text and a map from comment id to the discussion, the author, and the text. `follow` compares the snapshot with the one that `mark` stored. The report has the changed lines of the Markdown as `-` and `+` lines, then one line for each new comment and each comment that is gone. The line diff uses a small longest-common-subsequence over the lines between the common head and the common tail.

## Decisions

### 1. Poll with `ntn`. Do not use webhooks.

Notion can send webhooks, and `ntn` can deploy a worker that receives them. A webhook needs a public HTTPS endpoint and a deployed worker. The agent session is local, and the Monitor tool reads the output of a local process. A webhook would need a relay from the endpoint to the local process, which is more parts than the problem needs.

A poll every 10 seconds costs 2 requests. Notion allows about 3 requests per second for each connection, so one watcher uses a small part of the limit. The cost is a delay of up to 10 seconds, which the skill states.

### 2. No check that the agent's values survived

`drawio-watch` reports `LOST your <id>.<field>` when draw.io's merge drops a value that the agent wrote. `notion-watch` has no such check.

draw.io merges a changed file with the person's unsaved state, and the merge can drop a value without a word. Notion works differently. The agent's API edit goes to the live page on the server, and no file-level merge takes place. We expect Notion to keep the agent's edit, but we have not tested it while the person types in the same block. If the person removes text that the agent wrote, or Notion drops it, the report shows a `-` line. The agent sees it there, so a separate check adds little.

### 3. Edit with `update_content` and `insert_content`. Never `replace_content`.

`update_content` replaces text that the agent names with `old_str`, and `insert_content` adds text. Both touch only the part that the agent names. `replace_content` rewrites the whole page. If the person types while the rewrite runs, the rewrite can wipe that text. The skill tells the agent to avoid it.

### 4. Read the page with `ntn api`, not `ntn pages get`

`ntn pages` needs `NOTION_API_TOKEN` today. `ntn api` also works after `ntn login`. The watcher uses `ntn api` for both requests, so one setup works for both ways to sign in.

### 5. `mark` after each own write. Do not filter by the agent's user id.

The watcher cannot tell from a snapshot who made a change. One way is to read the author of each change and drop the ones that the agent's own user made. That works for comments, which carry an author. Page text has no such field: the Markdown response holds a string, a `truncated` flag, and the unknown block ids, so a line has no author. Edits would need a second mechanism, with its own failure modes.

`mark` is one mechanism for both. The agent runs it right after each write, and it stores the page as it is. Everything the agent wrote is then already seen, so the next poll reports only what the person changed after that. `drawio-watch` uses the same mechanism.

The cost is a gap: a change by the person between the agent's write and its `mark` is taken as seen. The skill tells the agent to keep the gap short.

`follow` guards one more race. It reads `seen.json` before the fetch and again after it. If the file changed in between, a `mark` ran during the fetch, and the snapshot may hold the agent's write. `follow` drops that snapshot and compares again on the next poll.

## Limits

- Page-level comments only. The comment list for a page does not include inline comments on blocks.
- The first 100 comments. The watcher ignores `has_more`.
- A change arrives up to 10 seconds after the person makes it.
- A truncated page: the Markdown endpoint can return part of a large page. The report then says that the `-` and `+` lines cover only that part.
- A diff of two very large changed blocks falls back to the whole block as removed and added, so that the table of the diff stays small.

## Tests

The tests run the real watcher script against a fake `ntn` that serves JSON from files in a temporary folder, so they never reach Notion. They test the observable output: the report lines, the one-time error line, and the arguments that reach `ntn`. Run them with `node --test`.
