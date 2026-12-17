# AIコーチのコメント用 中継サーバー

AIコーチの練習の結果画面に出る「🤖 AIコーチのコメント」を、Claude（Anthropic のAI）に書いてもらうための小さなサーバーです。
Cloudflare Workers（無料枠あり）で動かします。

## なぜ中継サーバーがいるの？

AIを使うには「APIキー」（お金がかかる合言葉）が必要です。ゲームの中に書くと、GitHub Pages で誰でも見られてしまい、勝手に使われます。
そこで、APIキーはこのサーバーにだけ置いて、ゲームからはこのサーバーに「点数と回数」だけを送ります。

- 送るのは点数と回数だけ（名前などの個人情報は送らない）
- サーバーは決めたサイト（`wrangler.toml` の `ALLOWED_ORIGINS`）からしか使えない
- 文章は受け取らず、サーバーの中で質問文を組み立てる（ほかの用途に悪用されにくい）

## 動かし方

1. **Node.js** を入れる（https://nodejs.org の LTS 版）
2. **Anthropic のアカウント**を作って、APIキーを作る（https://platform.claude.com ）
   - claude.ai とは別のアカウントです。クレジット（お金）のチャージが必要です
   - 使いすぎ防止に、Console の「Limits」で月の上限を小さく（例：5ドル）しておくと安心
3. **Cloudflare のアカウント**を作る（https://dash.cloudflare.com 、無料）
4. このフォルダで、次を順番に実行する

```powershell
cd ai-worker
npm install
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

   - `secret put` のときに、2で作ったAPIキーを貼りつけます（このキーは Cloudflare にだけ保存されます）
   - `deploy` が終わると `https://drivecoach-ai-comment.〇〇.workers.dev` のようなURLが出ます

5. ゲームの `coach.js` の `const AI_URL='';` に、そのURLを書く
6. `index.html` の `?v=` の数字を全部1つ増やして、GitHub にプッシュ

これで、AIコーチの練習が終わると、結果画面にAIのコメントが出ます。
サーバーにつながらないときは、コメントの欄が出ないだけで、ほかの結果はいつもどおり出ます。

## お金について

使うモデルは、安くて速い Claude Haiku 5.5 です。コメント1回でだいたい0.05円くらい（1000回で50円くらい）です（質問文が短く、答えも150字くらいのため）。
上の「月の上限」を設定しておけば、それ以上はかかりません。

もっと上手な文章にしたくなったら、`src/index.ts` の `model: "claude-haiku-5-5"` を `"claude-sonnet-5-5"`（約1円）や `"claude-opus-5-5"`（約2円）に変えて、もう一度 `npx wrangler deploy` します。
