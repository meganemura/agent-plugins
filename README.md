# agent-plugins

Claude Code plugins by meganemura, in one plugin marketplace.

## Install

```
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
/plugin install polylinedb@meganemura
/plugin install notion@meganemura
/plugin install reshape@meganemura
```

Installing `reshape` also installs `tydy`. To get just the upstream guide, use `/plugin install tydy@meganemura`.

## Plugins

| Plugin | What it does |
| --- | --- |
| [drawio](plugins/drawio) | Skills for draw.io diagrams. `drawio-watch` reviews a `.drawio` diagram with a person who edits it in the draw.io app: the agent makes small XML edits, watches for the person's saves, and reports each value that draw.io's merge dropped. |
| drawio-diagrams | The `drawio` skill of the official [draw.io plugin](https://github.com/jgraph/drawio-mcp), without its MCP server. It draws a new `.drawio` diagram from Mermaid or draw.io XML and exports PNG, SVG, or PDF. `drawio` installs it. |
| [kitchen](plugins/kitchen) | Scheduled for removal. Use `/polylinedb:pd-run` for new work. |
| [notion](plugins/notion) | Skills for Notion. `notion-watch` edits a Notion page with a person who edits it in the Notion app: the agent edits the page with the `ntn` CLI, watches the page, and reports each text change and each page comment the person makes. |
| [polylinedb](https://github.com/meganemura/polylinedb) | Start or resume team work with `/polylinedb:pd-run`. |
| [reshape](plugins/reshape) | Place domain rules with domain-dialect, refactor typed Ruby with tydy and separate structural edits from behavior changes with shape-first. |
| [tydy](https://github.com/meganemura/tydy/tree/main/skills/tydy) | The tydy project's own guide to Ruby refactoring commands, RBS constraints and checker output. |

### tydy

Use `/tydy:tydy` for an individual operation. Use `/reshape:tydy` to plan a sequence and check what callers observe.
Use the full names because both skills have the short name `tydy`.

The marketplace reads the skill from `meganemura/tydy` on `main` at install or update time.
For an existing reshape installation, run these commands in a terminal and restart Claude Code.

```sh
claude plugin marketplace update meganemura
claude plugin update reshape@meganemura
```

If the update reports an unresolved dependency, run `claude plugin install tydy@meganemura`.
For later changes to the guide alone, run `claude plugin update tydy@meganemura` and restart Claude Code.
The project's Gemfile and lockfile still determine which operations you can run.

### drawio

The plugin holds the skills for draw.io diagrams. It has one skill now, `drawio-watch`.

#### drawio-watch

draw.io merges changes that arrive from outside the app. When the person and the agent change the same field of a cell, or one side deletes a cell the other side changed, draw.io keeps one value and says nothing. The skill keeps a list of the values the agent wrote, and after each save it reports `LOST your <id>.<field>` for a value that is gone. The agent then asks the person which value to keep.

The plugin depends on `drawio-diagrams`, so one install gives the agent a skill that draws a diagram and a skill that reviews it. `drawio-diagrams` is not a copy: the marketplace entry points at `plugins/claude-code/skills` in [jgraph/drawio-mcp](https://github.com/jgraph/drawio-mcp) and loads only its `drawio` skill (Apache-2.0). The official plugin also brings an MCP server that shows diagrams inline in a chat; Claude Code does not show them inline, so this entry leaves it out.

The watcher needs Node.js. It has no dependencies.

### kitchen

Scheduled for removal. Use `/polylinedb:pd-run` for new work.

### polylinedb

Coordinate in rooms. Keep ownership, status and acceptance checks on tasks. Each project agent decides whether to merge to main.

To install the plugin on its own, run these commands.

```
/plugin install polylinedb@meganemura
/reload-plugins
/polylinedb:pd-run
```

A project is a shared goal across one or more repositories. Name it directly or choose by goal. With project discovery enabled, the assistant can list project names and short goals before registration. If the server still requires a project name, give the shared name, such as `sigfactory`.

New sessions ask you to choose a role. Resuming the same session continues its current assignment. Configure an authenticated MCP connection to a server with pd_run support.

Reconnect to the configured MCP server first. Confirm that `pd_run` lists `guide` and `known_version`, then update the plugin. If either is missing, keep the current installation. An already updated client tries `guide=start` even if unlisted. On schema rejection only, an existing conversation can resume with its saved project and session ID. Never register a replacement.

Merging changes the SHA on the marketplace default branch. Claude Code can pick it up on the next background refresh if auto-update is enabled for this marketplace. Check the marketplace setting before merging. Codex supports background upgrades of configured marketplaces, but we have not verified automatic adoption of this Claude marketplace in Codex, Grok Build or Antigravity. A merge does not itself restart a session or refresh its MCP schema.

[Claude Code](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md) · [Codex](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/manager.rs)

For an existing installation, run `/plugin marketplace update meganemura` → `/plugin update polylinedb@meganemura` → `/reload-plugins`.

### notion

The plugin holds the skills for Notion. It has one skill now, `notion-watch`.

#### notion-watch

The person edits a Notion page in the Notion app, and the agent edits the same page with the Notion CLI `ntn`. Notion applies the agent's edit to the live page on the server. No file merge like draw.io's takes place. The agent still needs to know what the person changed. The watcher polls the page every 10 seconds. It prints one report for each change: the changed lines of the page text as `-` and `+` lines, a new page comment, and a comment that the person resolved or deleted. The agent answers a comment in the same discussion.

The agent runs `mark` after each of its own writes, so its own changes never show up as the person's. The skill limits are in `SKILL.md`: page-level comments only, the first 100 comments, and a delay of up to 10 seconds. The design record is [docs/notion-watch.md](docs/notion-watch.md).

The watcher needs Node.js and `ntn`, with a token in `NOTION_API_TOKEN` or from `ntn login`. It has no dependencies.

### reshape

Use [domain-dialect](plugins/reshape/skills/domain-dialect/SKILL.md) while placing or changing a rule.
Use [`/reshape:tydy`](plugins/reshape/skills/tydy/SKILL.md) to carry out the refactoring in a typed Ruby project.
Use [shape-first](plugins/reshape/skills/shape-first/SKILL.md) when the change works and you want to split it for review.
All three use the project's own tools. The plugin ships no runtime.

#### shape-first

Start with the finished change. Keep the new structure and restore the old behavior inside it.
Compare that intermediate version to the original, then check that only the intended behavior changes in the final step.
Reapply both patches to verify that they reproduce the finished files.
The report separates replayable edits, observed behavior and remaining uncertainty. Review exemptions follow the project's policy.

#### domain-dialect

A domain dialect is how an app expresses its rules in the language and framework it already uses.
For example, the room decides whether voting is open, the story selects this round's cards and the round decides whether the players agree.
The [Ruby and Rails](plugins/reshape/skills/domain-dialect/references/ruby-rails.md) and [TypeScript](plugins/reshape/skills/domain-dialect/references/typescript.md) examples implement the same rules.

Start with a rule and a counterexample. When history matters, [build a stateful check](plugins/reshape/skills/domain-dialect/references/check.md).
Compare decisions, refusal reasons, effects and rendered sentences on both versions. Report the limits of the comparison and test it with deliberate mistakes.
The [design record](docs/reshape.md) explains the evidence, trade-offs and earlier Rails trials.

#### Using tydy with reshape

The `/reshape:tydy` skill consults `/tydy:tydy`, checks the commands available in the project and tests the result through real callers.
The examples cover five decisions.

- Where does the rule belong? [Move a predicate](plugins/reshape/skills/tydy/references/move.md), [share a calculation without activating a scoring hook](plugins/reshape/skills/tydy/references/reuse.md) or [move a limit and retire its old owner](plugins/reshape/skills/tydy/references/limit.md).
- How should callers express it? [Rename a predicate while preserving subclass behavior and exported keys](plugins/reshape/skills/tydy/references/rename.md), [label one Data constructor call](plugins/reshape/skills/tydy/references/data-keywords.md) or [introduce a keyword and check which name belongs there](plugins/reshape/skills/tydy/references/keyword.md).
- What would a suggestion change? [Compare a public delegate with a wider interface](plugins/reshape/skills/tydy/references/cards.md) or [check that simplifying arguments keeps hidden votes unread](plugins/reshape/skills/tydy/references/visibility.md).
- Who relies on the old method? [Follow a route to its public action](plugins/reshape/skills/tydy/references/routes.md) or [test an external override before bypassing a wrapper](plugins/reshape/skills/tydy/references/inline-call.md).
- Which states reach the fallback? [Separate two RBS types and inspect a case](plugins/reshape/skills/tydy/references/cases.md).

A successful type check can still leave an old caller broken. Each example names the contract it checks.

To run the operations, the project needs [tydy](https://github.com/meganemura/tydy), RBS and Steep or scarp.
Some operations require Steep. All examples use Steep. Installing either plugin leaves the project's gems alone.

## Layout

```
.claude-plugin/marketplace.json            the marketplace
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
docs/                                      design records
```

## Test

```
node --test
```

The tests of `notion-watch` run the watcher against a fake `ntn`. They never reach Notion.

The [plugin test](test/tydy_plugin.test.mjs) checks the dependency offline.
With Claude Code and GitHub access, `TEST_TYDY_INSTALL=1 node --test test/tydy_plugin.test.mjs` also installs reshape in a temporary home and checks the upstream skill and its linked guides.

The [reshape tests](test/reshape.test.mjs) execute the examples in the two language references.
For the full run put Ruby 3.3 with Active Record 8 and sqlite3, and TypeScript 5.9 (`tsc`), on PATH.
Without these, unavailable checks are reported as skipped or as runtime-only on Node versions that support TypeScript.

The [tydy exercises](test/tydy_examples.rb) have a separate integration test. From a project whose bundle includes tydy and Steep, run `bundle exec ruby /path/to/agent-plugins/test/tydy_examples.rb`.
It reads the Markdown, plans each operation and writes to temporary projects only.

---

[Japanese](README.ja.md)
