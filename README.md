# TODO

ブラウザで動くシンプルな TODO アプリです。依存パッケージはなく、データはブラウザの localStorage に保存されます。

**公開ページ: https://ozaki-yohei.github.io/todo/**

`main` にプッシュすると、GitHub Actions がテストを実行し、通れば GitHub Pages に自動でデプロイします（`.github/workflows/pages.yml`）。

## 使い方

Node.js 18 以上が必要です。

```sh
npm start
```

表示された URL（既定では http://127.0.0.1:3000 ）をブラウザで開きます。ポートを変えるときは `PORT=8080 npm start` のように指定します。

> `index.html` をファイルとして直接開くと、ブラウザの制約で JavaScript モジュールを読み込めないため動きません。

## できること

- タスクの追加（Enter または「追加」ボタン）
- 完了・未完了の切り替え、「すべて完了にする」
- 編集：タイトルをダブルクリックするか鉛筆ボタン。Enter で保存、Esc でキャンセル、空にして保存すると削除
- 削除：直後に表示される「元に戻す」で元の位置に復元（完了済みの一括削除も同様）
- 絞り込み：すべて / 未完了 / 完了済み（URL のハッシュ `#/active` などに対応）
- 残り件数と達成率の表示
- 自動保存。同じブラウザの別タブとも同期
- 日本語入力に対応（変換を確定する Enter でタスクが追加・保存されない）
- キーボード操作・スクリーンリーダー・ダークモード・スマートフォン表示に対応

## テスト

```sh
npm test
```

Node.js 組み込みのテストランナー（`node:test`）で、TODO のロジック・保存処理・開発サーバーをテストします。

## 構成

```
public/
  index.html      画面
  styles.css      見た目（ライト / ダーク）
  js/todo.js      TODO を操作する純粋関数（DOM に依存しない）
  js/storage.js   localStorage への読み書き
  js/app.js       画面の描画とイベント処理
server.js         public/ を配信する依存なしの開発用サーバー
test/             テスト
```
