# agent-plugins

Claude Code plugins by meganemura, in one plugin marketplace.

## Install

```
/plugin marketplace add jgraph/drawio-mcp
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
```

## Plugins

| Plugin | What it does |
| --- | --- |
| [drawio](plugins/drawio) | Skills for draw.io diagrams. `drawio-review` reviews a `.drawio` diagram with a person who edits it in the draw.io app: the agent makes small XML edits, watches for the person's saves, and reports each value that draw.io's merge dropped. |

### drawio

The plugin holds the skills for draw.io diagrams. It has one skill now, `drawio-review`.

#### drawio-review

draw.io merges changes that arrive from outside the app. When the person and the agent change the same field of a cell, or one side deletes a cell the other side changed, draw.io keeps one value and says nothing. The skill keeps a list of the values the agent wrote, and after each save it reports `LOST your <id>.<field>` for a value that is gone. The agent then asks the person which value to keep.

The plugin depends on the official [draw.io plugin](https://github.com/jgraph/drawio-mcp) (`drawio@drawio`), which draws new diagrams. Both plugins are named `drawio`; add `@meganemura` or `@drawio` to name one in a command. Claude Code installs the official plugin with this one, but only from a marketplace you have added. That is why the install steps add `jgraph/drawio-mcp` first. Without it, `drawio@meganemura` installs and does not load.

The watcher needs Node.js. It has no dependencies.

## Layout

```
.claude-plugin/marketplace.json            the marketplace
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
```

[Japanese](README.ja.md)
