# agent-plugins

Claude Code plugins by meganemura, in one plugin marketplace.

## Install

```
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
/plugin install notion@meganemura
/plugin install reshape@meganemura
```

## Plugins

| Plugin | What it does |
| --- | --- |
| [drawio](plugins/drawio) | Skills for draw.io diagrams. `drawio-watch` reviews a `.drawio` diagram with a person who edits it in the draw.io app: the agent makes small XML edits, watches for the person's saves, and reports each value that draw.io's merge dropped. |
| drawio-diagrams | The `drawio` skill of the official [draw.io plugin](https://github.com/jgraph/drawio-mcp), without its MCP server. It draws a new `.drawio` diagram from Mermaid or draw.io XML and exports PNG, SVG, or PDF. `drawio` installs it. |
| [notion](plugins/notion) | Skills for Notion. `notion-watch` edits a Notion page with a person who edits it in the Notion app: the agent edits the page with the `ntn` CLI, watches the page, and reports each text change and each page comment the person makes. |
| [reshape](plugins/reshape) | Skills for reshaping an app while a machine checks its behavior. `shape-first` splits a finished change into a refactoring shown to keep behavior, which merges without review, and the smallest behavior change, which a person reads. `domain-dialect` builds a project's own check that the app's domain dialect, the domain said in the grammar of its language and framework, changed only where a change meant them to. |

### drawio

The plugin holds the skills for draw.io diagrams. It has one skill now, `drawio-watch`.

#### drawio-watch

draw.io merges changes that arrive from outside the app. When the person and the agent change the same field of a cell, or one side deletes a cell the other side changed, draw.io keeps one value and says nothing. The skill keeps a list of the values the agent wrote, and after each save it reports `LOST your <id>.<field>` for a value that is gone. The agent then asks the person which value to keep.

The plugin depends on `drawio-diagrams`, so one install gives the agent a skill that draws a diagram and a skill that reviews it. `drawio-diagrams` is not a copy: the marketplace entry points at `plugins/claude-code/skills` in [jgraph/drawio-mcp](https://github.com/jgraph/drawio-mcp) and loads only its `drawio` skill (Apache-2.0). The official plugin also brings an MCP server that shows diagrams inline in a chat; Claude Code does not show them inline, so this entry leaves it out.

The watcher needs Node.js. It has no dependencies.

### notion

The plugin holds the skills for Notion. It has one skill now, `notion-watch`.

#### notion-watch

The person edits a Notion page in the Notion app, and the agent edits the same page with the Notion CLI `ntn`. Notion applies the agent's edit to the live page on the server. No file merge like draw.io's takes place. The agent still needs to know what the person changed. The watcher polls the page every 10 seconds. It prints one report for each change: the changed lines of the page text as `-` and `+` lines, a new page comment, and a comment that the person resolved or deleted. The agent answers a comment in the same discussion.

The agent runs `mark` after each of its own writes, so its own changes never show up as the person's. The skill limits are in `SKILL.md`: page-level comments only, the first 100 comments, and a delay of up to 10 seconds. The design record is [docs/notion-watch.md](docs/notion-watch.md).

The watcher needs Node.js and `ntn`, with a token in `NOTION_API_TOKEN` or from `ntn login`. It has no dependencies.

### reshape

The plugin holds skills for changing an app's shape while a machine checks its behavior. It has two skills, `shape-first` and `domain-dialect`.

#### shape-first

The agent finishes a change first. Then it works backwards: it keeps the new shape and puts the old behavior back, and shows by a check that the result behaves like the code before the change. That refactoring merges without review. What is left is the behavior change, often a few lines, and a person reads only that part.

The skill ships no script. It says how to build the project's own sameness check, and which seeded slips the check must stop before anyone trusts it. In a first run on a Rails app, a person read 13 lines of a 43-line change, and the check found a swapped pair of refusals that the tests missed.

#### domain-dialect

A DSL invents a language, and a domain language is what people say to each other. The dialect is between them: the programming language and the framework stay as they are, and the app says its domain in their grammar. An aggregate answers a command with done, a refusal with a reason, or a decision, and a person reads a sentence for it. The skill says how to build one project's deterministic check of that dialect. The check asks every command in every situation a person can tell apart, compares the answers with the last commit, and stops a change whose answers moved outside its stated intent. It also stops a new word with no meaning, an old word said in a new kind of place, a reason with no sentence, and a small slip in a changed line that no test notices.

The skill ships no script. It lists what to build, ten seeded mistakes the check must stop before anyone trusts it, and what went wrong in earlier builds. In a first run on a Rails app, two agents that had only this skill each wrote a check of about 1,000 lines. Each check asked the whole dialect in under 30 seconds and stopped three mistakes seeded by someone else.

Two references come with the skill, one for Ruby and Rails and one for TypeScript. Each one shows how to write domain code in the dialect: which form the language already has for each thing the domain says (a state, a command, a refusal, a value, a decision), the same rule written in the framework's words and in the dialect, and the names that are not the domain's. The Ruby code ran and the TypeScript code compiles under `strict`.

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

[Japanese](README.ja.md)
