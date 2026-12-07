# agent-plugins

Claude Code plugins by meganemura, in one plugin marketplace.

## Install

```
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
```

## Plugins

| Plugin | What it does |
| --- | --- |
| [drawio](plugins/drawio) | Skills for draw.io diagrams. `drawio-review` reviews a `.drawio` diagram with a person who edits it in the draw.io app: the agent makes small XML edits, watches for the person's saves, and reports each value that draw.io's merge dropped. |
| drawio-diagrams | The `drawio` skill of the official [draw.io plugin](https://github.com/jgraph/drawio-mcp), without its MCP server. It draws a new `.drawio` diagram from Mermaid or draw.io XML and exports PNG, SVG, or PDF. `drawio` installs it. |

### drawio

The plugin holds the skills for draw.io diagrams. It has one skill now, `drawio-review`.

#### drawio-review

draw.io merges changes that arrive from outside the app. When the person and the agent change the same field of a cell, or one side deletes a cell the other side changed, draw.io keeps one value and says nothing. The skill keeps a list of the values the agent wrote, and after each save it reports `LOST your <id>.<field>` for a value that is gone. The agent then asks the person which value to keep.

The plugin depends on `drawio-diagrams`, so one install gives the agent a skill that draws a diagram and a skill that reviews it. `drawio-diagrams` is not a copy: the marketplace entry points at `plugins/claude-code/skills` in [jgraph/drawio-mcp](https://github.com/jgraph/drawio-mcp) and loads only its `drawio` skill (Apache-2.0). The official plugin also brings an MCP server that shows diagrams inline in a chat; Claude Code does not show them inline, so this entry leaves it out.

The watcher needs Node.js. It has no dependencies.

## Layout

```
.claude-plugin/marketplace.json            the marketplace
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
```

[Japanese](README.ja.md)
