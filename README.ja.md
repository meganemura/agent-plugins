# agent-plugins

meganemura の Claude Code プラグインを 1 つのマーケットプレイスにまとめたものです。

## 入れ方

```
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
/plugin install notion@meganemura
/plugin install reshape@meganemura
```

## プラグイン

| プラグイン | できること |
| --- | --- |
| [drawio](plugins/drawio) | draw.io の図のためのスキル集です。`drawio-watch` は、人が draw.io アプリで編集する `.drawio` 図を、人と一緒にレビューします。エージェントは XML を小さく書き換え、人の保存を見張り、draw.io のマージで消えた値を知らせます。 |
| drawio-diagrams | 公式の [draw.io プラグイン](https://github.com/jgraph/drawio-mcp)の `drawio` スキルだけを、MCP サーバーなしで入れます。Mermaid か draw.io の XML から新しい `.drawio` 図を描き、PNG・SVG・PDF に書き出します。`drawio` と一緒に入ります。 |
| [notion](plugins/notion) | Notion のためのスキル集です。`notion-watch` は、人が Notion アプリで編集するページを、人と一緒に編集します。エージェントは `ntn` CLI でページを編集し、ページを見張り、人が変えた本文と、人が付けたページコメントを知らせます。 |
| [reshape](plugins/reshape) | 振る舞いを機械で確かめながらアプリの形を変えるためのスキル集です。`shape-first` は、できあがった変更を、振る舞いが同じと示せるリファクタと、最小の振る舞いの変更に分けます。リファクタはレビューなしでマージし、人は振る舞いの変更だけを読みます。 |

### drawio

draw.io の図のためのスキルをまとめたプラグインです。
今のスキルは `drawio-watch` の 1 つです。

#### drawio-watch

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

### notion

Notion のためのスキルをまとめたプラグインです。
今のスキルは `notion-watch` の 1 つです。

#### notion-watch

人が Notion アプリでページを編集し、エージェントは Notion CLI の `ntn` で同じページを編集します。
Notion はエージェントの編集を、サーバー上の稼働中のページに適用します。
draw.io のようなファイルのマージはありません。
それでも、エージェントは人が何を変えたかを知る必要があります。
見張り役は 10 秒ごとにページを取得し、変わるたびに 1 回だけ知らせます。
知らせる内容は、本文の変わった行(`-` と `+` の行)、新しいページコメント、人が解決または削除したコメントです。
エージェントはコメントに、同じディスカッションの中で返事をします。

エージェントは自分で書き込むたびに `mark` を実行します。
そのため、エージェント自身の変更が人の変更として知らされることはありません。
スキルの制限は `SKILL.md` にあります。対象はページ直下のコメントだけで、先頭の 100 件までで、最大 10 秒遅れます。
設計の記録は [docs/notion-watch.md](docs/notion-watch.md) にあります。

見張り役のスクリプトは Node.js と `ntn` で動きます。
トークンは `NOTION_API_TOKEN` か `ntn login` で用意します。
依存するパッケージはありません。

### reshape

振る舞いを機械で確かめながらアプリの形を変えるためのスキルをまとめたプラグインです。
今のスキルは `shape-first` の 1 つです。

#### shape-first

エージェントは、まず変更を作り終えます。
そのあと逆向きに進みます。
新しい形はそのままにして、振る舞いだけを元に戻し、変更前のコードと同じに動くことを検査で示します。
このリファクタはレビューなしでマージします。
残るのは振る舞いの変更だけで、数行のことが多く、人はそこだけを読みます。

スキルはスクリプトを持ちません。
そのプロジェクトの「同じか」の検査の作り方と、信じる前に検査が止めるべきわざと入れたずれを書いています。
Rails アプリでの最初の試しでは、43 行の変更のうち人が読んだのは 13 行でした。
また、テストが見逃した 2 つの断る理由の入れ替わりを、検査が見つけました。

## 置き場所

```
.claude-plugin/marketplace.json            マーケットプレイス
plugins/<plugin>/.claude-plugin/plugin.json
plugins/<plugin>/skills/<skill>/SKILL.md
docs/                                      設計の記録
```

## テスト

```
node --test
```

`notion-watch` のテストは、偽物の `ntn` に対して見張り役を動かします。Notion には接続しません。
