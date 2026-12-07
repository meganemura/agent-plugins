# agent-plugins

meganemura の Claude Code プラグインを 1 つのマーケットプレイスにまとめたものです。

## 入れ方

```
/plugin marketplace add jgraph/drawio-mcp
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
```

## プラグイン

| プラグイン | できること |
| --- | --- |
| [drawio](plugins/drawio) | draw.io の図のためのスキル集です。`drawio-review` は、人が draw.io アプリで編集する `.drawio` 図を、人と一緒にレビューします。エージェントは XML を小さく書き換え、人の保存を見張り、draw.io のマージで消えた値を知らせます。 |

### drawio

draw.io の図のためのスキルをまとめたプラグインです。
今のスキルは `drawio-review` の 1 つです。

#### drawio-review

draw.io は、アプリの外で変わったファイルを自分でマージします。
人とエージェントが同じセルの同じ項目を変えたときや、片方が変えたセルをもう片方が消したとき、draw.io は片方の値だけを残し、何も言いません。
このスキルはエージェントが書いた値を覚えておき、保存のたびに、消えた値を `LOST your <id>.<field>` と知らせます。
エージェントは、どちらの値を残すかを人に聞きます。

このプラグインは、新しい図を描く公式の [draw.io プラグイン](https://github.com/jgraph/drawio-mcp)(`drawio@drawio`)に依存します。
どちらのプラグインも名前は `drawio` なので、コマンドでは `@meganemura` か `@drawio` を付けて区別します。
Claude Code はこのプラグインと一緒に公式のものを入れますが、足してあるマーケットプレイスからしか入れません。
そのため、入れ方では先に `jgraph/drawio-mcp` を足しています。
足していないと、`drawio@meganemura` は入りますが読み込まれません。

見張り役のスクリプトは Node.js で動きます。
依存するパッケージはありません。

## 置き場所

```
.claude-plugin/marketplace.json            マーケットプレイス
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
```
