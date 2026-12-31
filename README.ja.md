# agent-plugins

meganemura の Claude Code プラグインを 1 つのマーケットプレイスにまとめたものです。

## インストール

```
/plugin marketplace add meganemura/agent-plugins
/plugin install drawio@meganemura
/plugin install polylinedb@meganemura
/plugin install notion@meganemura
/plugin install reshape@meganemura
```

`reshape` を入れると `tydy` も一緒に入ります。
tydy 本家の操作ガイドだけを使う場合は `/plugin install tydy@meganemura` で入れられます。

## プラグイン

| プラグイン | できること |
| --- | --- |
| [drawio](plugins/drawio) | draw.io の図のためのスキル集です。`drawio-watch` は、人が draw.io アプリで編集する `.drawio` 図を、人と一緒にレビューします。エージェントは XML を小さく書き換え、ユーザーによる保存を検知し、draw.io のマージで消えた値を知らせます。 |
| drawio-diagrams | 公式の [draw.io プラグイン](https://github.com/jgraph/drawio-mcp)の `drawio` スキルだけを、MCP サーバーなしで入れます。Mermaid か draw.io の XML から新しい `.drawio` 図を描き、PNG・SVG・PDF に書き出します。`drawio` と一緒に入ります。 |
| [kitchen](plugins/kitchen) | 削除予定です。新しい作業には `/polylinedb:pd-run` を使ってください。 |
| [notion](plugins/notion) | Notion のためのスキル集です。`notion-watch` は、人が Notion アプリで編集するページを、人と一緒に編集します。エージェントは `ntn` CLI でページを編集し、ページの変更を監視し、人が変えた本文と、人が付けたページコメントを知らせます。 |
| [polylinedb](https://github.com/meganemura/polylinedb) | `/polylinedb:pd-run` で作業を開始・再開します。 |
| [reshape](plugins/reshape) | `domain-dialect` でルールの置き場所を決め、Ruby では `tydy` でリファクタリングします。`shape-first` で構造の変更と振る舞いの変更を分けます。 |
| [tydy](https://github.com/meganemura/tydy/tree/main/skills/tydy) | tydy 本家のスキルです。Ruby のリファクタリングに使うコマンド、RBS の制約、型検査の結果の読み方を案内します。 |

### tydy

個別の操作を調べるときは `/tydy:tydy`、複数の操作を組み合わせて呼び出し元から振る舞いを確かめるときは `/reshape:tydy` を使います。
どちらもスキル名が `tydy` なので、プラグイン名を含めて呼び分けます。

操作ガイドはインストール時と更新時に `meganemura/tydy` の `main` から取得します。
すでに reshape を使っている場合は、ターミナルで次のコマンドを実行し、Claude Code を再起動します。

```sh
claude plugin marketplace update meganemura
claude plugin update reshape@meganemura
```

更新時に依存先が見つからないと表示されたら、`claude plugin install tydy@meganemura` を実行してください。
以降、操作ガイドだけを更新するには `claude plugin update tydy@meganemura` を実行し、Claude Code を再起動します。
実際に使える操作はプロジェクトの Gemfile とロックファイルで決まります。

### drawio

draw.io の図のためのスキルをまとめたプラグインです。
現在使えるスキルは `drawio-watch` の 1 つです。

#### drawio-watch

draw.io はアプリの外でファイルが変更されると、変更内容を自動的にマージします。
人とエージェントが同じセルの同じ項目を変更した場合や、一方が変更したセルをもう一方が削除した場合、draw.io は通知せずに片方の値だけを残します。
`drawio-watch` はエージェントが書き込んだ値を記録し、保存のたびに失われた値を `LOST your <id>.<field>` の形式で報告します。
エージェントはどちらの値を残すかを人に確認します。

このプラグインは `drawio-diagrams` に依存します。
そのため 1 回入れるだけで、図を描くスキルと見直すスキルの両方が入ります。
`drawio-diagrams` はコピーではありません。
マーケットプレイスの入口が [jgraph/drawio-mcp](https://github.com/jgraph/drawio-mcp) の `plugins/claude-code/skills` を指し、`drawio` スキルだけを読み込みます(Apache-2.0)。
公式のプラグインには、図をチャットの中に表示する MCP サーバーも付いています。
Claude Code は図をチャットに表示しないので、この入口では外しています。

監視スクリプトは Node.js で動きます。
依存するパッケージはありません。

### kitchen

削除予定です。新しい作業には `/polylinedb:pd-run` を使ってください。

### polylinedb

相談や進捗共有はルームで行い、タスクには担当、状態、完了条件を残します。main に取り込むかは各プロジェクトのエージェントが判断します。

単独で入れる場合は次のコマンドを使います。

```
/plugin install polylinedb@meganemura
/reload-plugins
/polylinedb:pd-run
```

プロジェクトは共通のゴールを持つ仕事のまとまりです。複数のリポジトリを含められます。対応サーバーでは、参加前にプロジェクト名とゴールの一覧から選べます。名前が必要な旧版では、`sigfactory` のような共有のプロジェクト名を指定してください。

新規参加時は担当ロールをユーザーに確認し、同じセッションの再開時は担当中の作業を続けます。認証済みの MCP 接続と、pd_run に対応したサーバーが必要です。

まず設定済みの MCP サーバーに再接続し、`pd_run` に `guide` と `known_version` があることを確認してから更新してください。どちらかがなければ旧版を維持します。更新済みの入口は定義に載っていなくても `guide=start` を一度試します。定義の不一致で拒否された場合だけ、既存の会話は保存済みのプロジェクト名とセッション ID で再開します。代わりの新規登録はしません。

統合するとマーケットプレイスの既定ブランチで参照先が変わります。Claude Code では、このマーケットプレイスの自動更新が有効だと、次のバックグラウンド更新で反映される可能性があります。統合前に設定を確認してください。Codex には登録済みマーケットプレイスの自動更新機能がありますが、この Claude 用の配布元からの自動反映は Codex、Grok Build、Antigravity とも未確認です。統合だけで会話が再開したり MCP の定義が更新されたりすることはありません。

[Claude Code](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md) · [Codex](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/manager.rs)

既存のインストールを更新するには `/plugin marketplace update meganemura` → `/plugin update polylinedb@meganemura` → `/reload-plugins` の順に実行してください。

### notion

Notion のためのスキルをまとめたプラグインです。
現在使えるスキルは `notion-watch` の 1 つです。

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

監視スクリプトは Node.js と `ntn` で動きます。
トークンは `NOTION_API_TOKEN` か `ntn login` で用意します。
依存するパッケージはありません。

### reshape

ルールをどこに置くか、どう変えるかを考えるときは [domain-dialect](plugins/reshape/skills/domain-dialect/SKILL.md) を使います。
Ruby と RBS を使うプロジェクトでリファクタリングを進めるときは [`/reshape:tydy`](plugins/reshape/skills/tydy/SKILL.md) を使います。
変更が動くようになり、レビュー向けに差分を分けたいときは [shape-first](plugins/reshape/skills/shape-first/SKILL.md) を使います。
3 つとも対象プロジェクトのツールを使い、プラグイン自体に実行スクリプトはありません。

#### shape-first

完成したコードの新しい構造を保ったまま、振る舞いだけを変更前に戻した中間版を作ります。
変更前と中間版で振る舞いが一致するか、中間版から完成版への変更が意図した範囲に収まるかを順に確かめます。
さらに、分割した差分を順に適用して、完成版のファイルを再現できることを確認します。
再現できた変換、実際に確かめた振る舞い、未確認の範囲を分けて報告します。
レビューを省略できる条件はプロジェクトの方針に従います。

#### domain-dialect

ドメインの方言とは、アプリが言語やフレームワークにもともとある書き方で、業務のルールを表現することです。
たとえば、投票を受け付けるかは部屋が決め、今回の投票だけを議題が選び、意見が一致したかをラウンドが判定します。
[Ruby と Rails](plugins/reshape/skills/domain-dialect/references/ruby-rails.md) と [TypeScript](plugins/reshape/skills/domain-dialect/references/typescript.md) で同じルールを実装した例があります。

まず一つのルールについて、成り立つ例と成り立たない例を比べます。
過去の操作が結果に影響する場合は、[状態をたどる検査](plugins/reshape/skills/domain-dialect/references/check.md)を作ります。
変更前後で判定、拒否理由、副作用、表示文を比べ、確認できた範囲を記録し、わざと入れた誤りを検査が見つけられるか試します。
判断の根拠、限界、過去の Rails での試行は[設計記録](docs/reshape.md)にまとめています。

#### reshape で tydy を使う

`/reshape:tydy` は `/tydy:tydy` を参照し、プロジェクトで使える操作を確認して、実際の呼び出し元から結果を確かめます。
5つの判断を実例で扱います。

- ルールをどこに置くか。[判定を移す](plugins/reshape/skills/tydy/references/move.md)、[採点フックを有効にせず計算を共通化する](plugins/reshape/skills/tydy/references/reuse.md)、[上限を移して元のクラスを削除する](plugins/reshape/skills/tydy/references/limit.md)。
- 呼び出し側でどう表現するか。[子クラスの振る舞いと出力キーを保って判定メソッドを改名する](plugins/reshape/skills/tydy/references/rename.md)、[Data の生成時に1か所だけ引数に名前を付ける](plugins/reshape/skills/tydy/references/data-keywords.md)、[キーワード引数を導入し、誰の名前を渡すか確かめる](plugins/reshape/skills/tydy/references/keyword.md)。
- 提案を採用すると何が変わるか。[メソッドを公開する案と引数の型を広げる案を比べる](plugins/reshape/skills/tydy/references/cards.md)、[引数を整理しても投票中に票の内容を読み取らないことを確かめる](plugins/reshape/skills/tydy/references/visibility.md)。
- 元のメソッドに誰が依存しているか。[ルートから公開アクションをたどる](plugins/reshape/skills/tydy/references/routes.md)、[委譲を省く前に外部のサブクラスでオーバーライドの影響を確かめる](plugins/reshape/skills/tydy/references/inline-call.md)。
- どの状態が `else` に到達するか。[RBS の型を分けて分岐を調べる](plugins/reshape/skills/tydy/references/cases.md)。

型検査が通っても古い呼び出し方が使えなくなることがあります。
それぞれの例で、どの呼び出し元の振る舞いを維持するかを明示しています。

操作を実行するには、対象プロジェクトで [tydy](https://github.com/meganemura/tydy) と RBS、Steep または scarp が必要です。
一部の操作には Steep が必要です。
実例の検証にはすべて Steep を使います。
どちらのプラグインを入れてもプロジェクトの gem は変更されません。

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

[プラグインのテスト](test/tydy_plugin.test.mjs)は依存関係をオフラインで確認します。
Claude Code が使えて GitHub に接続できる環境では、`TEST_TYDY_INSTALL=1 node --test test/tydy_plugin.test.mjs` で一時的なホームディレクトリに reshape を入れ、tydy 本家のスキルとそこからリンクされたガイドが読めることも確認できます。

[reshape のテスト](test/reshape.test.mjs)は、両言語のリファレンスに掲載したコードを直接実行します。
すべての検査には Ruby 3.3、Active Record 8、sqlite3、TypeScript 5.9（`tsc`）を使います。
必要なツールがない検査はスキップされます。
TypeScript を直接実行できる Node.js では、`tsc` がなくても型検査を除く動作確認を行います。

[tydy の実例の結合テスト](test/tydy_examples.rb)は別に実行します。
tydy と Steep が導入済みのプロジェクトから `bundle exec ruby /path/to/agent-plugins/test/tydy_examples.rb` を実行します。
Markdown から読み取った手順で各操作を計画し、一時ディレクトリ内のサンプルだけを書き換えます。
