# agent-plugins

meganemura の Claude Code プラグインを 1 つのマーケットプレイスにまとめたものです。

## 入れ方

```
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
```

## プラグイン

| プラグイン | できること |
| --- | --- |
| [drawio](plugins/drawio) | draw.io の図のためのスキル集です。`drawio-review` は、人が draw.io アプリで編集する `.drawio` 図を、人と一緒にレビューします。エージェントは XML を小さく書き換え、人の保存を見張り、draw.io のマージで消えた値を知らせます。 |
| drawio-diagrams | 公式の [draw.io プラグイン](https://github.com/jgraph/drawio-mcp)の `drawio` スキルだけを、MCP サーバーなしで入れます。Mermaid か draw.io の XML から新しい `.drawio` 図を描き、PNG・SVG・PDF に書き出します。`drawio` と一緒に入ります。 |

### drawio

draw.io の図のためのスキルをまとめたプラグインです。
今のスキルは `drawio-review` の 1 つです。

#### drawio-review

draw.io は、アプリの外で変わったファイルを自分でマージします。
人とエージェントが同じセルの同じ項目を変えたときや、片方が変えたセルをもう片方が消したとき、draw.io は片方の値だけを残し、何も言いません。
このスキルはエージェントが書いた値を覚えておき、保存のたびに、消えた値を `LOST your <id>.<field>` と知らせます。
エージェントは、どちらの値を残すかを人に聞きます。

このプラグインは `drawio-diagrams` に依存します。
そのため 1 回入れるだけで、図を描くスキルと見直すスキルの両方が入ります。
`drawio-diagrams` はコピーではありません。
マーケットプレイスの入口が [jgraph/drawio-mcp](https://github.com/jgraph/drawio-mcp) の `plugins/claude-code/skills` を指し、`drawio` スキルだけを読み込みます(Apache-2.0)。
公式のプラグインには、図をチャットの中に表示する MCP サーバーも付いています。
Claude Code は図をチャットに表示しないので、この入口では外しています。

見張り役のスクリプトは Node.js で動きます。
依存するパッケージはありません。

## 置き場所

```
.claude-plugin/marketplace.json            マーケットプレイス
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
```
