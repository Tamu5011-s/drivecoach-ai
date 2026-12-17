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

5. ゲームの `ai.js` の `const AI_URL='';` に、そのURLを書く（最後の / はつけない）
6. `index.html` の `?v=` の数字を全部1つ増やして、GitHub にプッシュ

これで、次の4つが本物のAIで動きます。URLが空のあいだは、`ai.js` の `AI_DEMO=true` により、ルールで作った「デモ」の返事が出ます（欄に「デモ」の印がつきます。つなぐと印は消えます）。
- 結果のコメント（/comment）：AIコーチの練習が終わると、結果画面にAIのコメントが出る
- AIへの質問（/ask）：結果画面で、運転のことを質問できる（1回の練習につき3問・1問60字まで）
- 問診の自由記入（/fear）：不安を自由に書くと、AIが読んで練習メニューに入れる（100字まで。同じ文なら聞き直さない）
- 成長のふり返り（/review）：AIコーチの練習が3回分たまると、ホームのカードにボタンが出る（同じ記録なら聞き直さない）

サーバーにつながらないときは、AIの欄が出ないだけで、ほかの結果はいつもどおり出ます。

## お金について

使うモデルは、安くて速い Claude Haiku 5.5 です。1回あたり、コメント約0.05円・質問約0.07円・問診約0.04円・ふり返り約0.08円くらいです。1人が1日しっかり遊んでも1円かかりません。
上の「月の上限」を設定しておけば、それ以上はかかりません。

もっと上手な文章にしたくなったら、`src/index.ts` の `model: "claude-haiku-5-5"` を `"claude-sonnet-5-5"`（約1円）や `"claude-opus-5-5"`（約2円）に変えて、もう一度 `npx wrangler deploy` します。
