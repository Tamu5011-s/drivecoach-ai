/* AIコーチのコメントを書く中継サーバー（Cloudflare Worker）。
   ゲーム（GitHub Pages）から運転の点数を受け取り、Claude にコメントを書いてもらって返す。
   ・APIキーはここ（Cloudflare の秘密の設定）にだけ置く。ブラウザには絶対に出さない。
   ・ゲームから受け取るのは「点数と回数」だけ。文章は受け取らず、ここで質問文を組み立てる
     （このサーバーが、ほかの人に「タダで使えるAI」として悪用されないように）。
   ・決めたサイト（ALLOWED_ORIGINS）からしか使えないようにする。 */
import Anthropic from "@anthropic-ai/sdk";

export interface Env {
  ANTHROPIC_API_KEY: string; // npx wrangler secret put ANTHROPIC_API_KEY で入れる
  ALLOWED_ORIGINS: string; // 使ってよいサイト（カンマ区切り）。wrangler.toml
}

/* ゲームから来てよい項目（これ以外は捨てる） */
const GENRES: Record<string, string> = {
  handle: "ハンドルさばき",
  speed: "スピード感",
  pedal: "ペダルさばき",
  turn: "曲がり方",
  rules: "交通ルール",
  safe: "車間・安全",
};
const TYPES: Record<string, string> = {
  meister: "安全運転マイスター",
  boso: "平地の暴徒",
  kame: "慎重すぎるカメさん",
  balance: "バランス型ドライバー",
  snake: "くねくね蛇行ドライバー",
  speedy: "スピード狂の卵",
  nonbiri: "のんびりカメさん",
  jajauma: "じゃじゃ馬ペダル使い",
  winker: "ウインカー忘れの風来坊",
  signal: "信号ブレイカー",
  sekkachi: "車間ギリギリのせっかちさん",
};
const THEMES: Record<string, string> = {
  pedal: "ペダル操作",
  speed: "スピード調整",
  lane: "車線キープ",
  turn: "右折・左折",
  dist: "車間距離",
};
const COUNTS: Record<string, string> = {
  harsh: "急なアクセル・ブレーキ（回）",
  sigRun: "赤信号で交差点に入った（回）",
  stopRun: "「止まれ」で止まらなかった（回）",
  hits: "まわりの車とぶつかった（回）",
  noSig: "ウインカーなしで曲がった（回）",
  fastTurn: "速いまま曲がった（回）",
  turns: "曲がった回数",
  overSec: "制限速度オーバー（秒）",
  wrongSec: "右側（逆走）を走った（秒）",
  tailSec: "前の車に近づきすぎた（秒）",
};

const num = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : null;

/* 受け取ったデータを、決めた形だけに整える（知らない項目・へんな値は捨てる） */
function clean(b: any) {
  const g: string[] = [];
  for (const k of Object.keys(GENRES)) {
    const s = num(b?.g?.[k], 0, 100);
    g.push(GENRES[k] + "：" + (s === null ? "今回はチェックなし" : s + "点"));
  }
  const c: string[] = [];
  for (const k of Object.keys(COUNTS)) {
    const v = num(b?.c?.[k], 0, 999);
    if (v !== null) c.push(COUNTS[k] + "：" + v);
  }
  const type = TYPES[String(b?.ty)] ?? null;
  const theme = Array.isArray(b?.focus) ? b.focus.map((k: unknown) => THEMES[String(k)]).filter(Boolean).slice(0, 2) : [];
  const sec = num(b?.sec, 0, 3600);
  return { g, c, type, theme, done: b?.done === true, sec };
}

const SYSTEM =
  "あなたは、運転練習アプリ「DriveCoach AI」のやさしい運転コーチです。" +
  "練習を終えた人に、結果を見てコメントを書きます。読むのは、運転にブランクがある人や、運転がはじめての人です。\n" +
  "書き方：\n" +
  "・日本語で、3〜4文、全部で150字くらい。むずかしい言葉は使わず、話しかけるように。\n" +
  "・まず、点数がいちばん高いジャンルを具体的にほめる。\n" +
  "・次に、点数がいちばん低いジャンルについて、次の練習でやることを1つだけ、具体的に伝える（例：「交差点の30mくらい手前でアクセルを離す」）。\n" +
  "・運転タイプの名前に、軽くふれてもよい。\n" +
  "・最後は、前向きな一言でしめる。\n" +
  "・見出し、箇条書き、記号での強調、絵文字は使わない。コメントの文章だけを書く。";

function cors(origin: string, ok: boolean): HeadersInit {
  return ok
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
    : { Vary: "Origin" };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get("Origin") ?? "";
    const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);
    const ok = allowed.includes(origin);
    const h = cors(origin, ok);
    if (req.method === "OPTIONS") return new Response(null, { status: ok ? 204 : 403, headers: h });
    if (!ok) return new Response("forbidden", { status: 403, headers: h });
    if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: h });

    const text = await req.text();
    if (text.length > 4000) return new Response("too large", { status: 413, headers: h });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return new Response("bad json", { status: 400, headers: h });
    }
    const d = clean(body);
    const prompt =
      "今回の練習の結果です。この人へのコメントを書いてください。\n\n" +
      "運転タイプ：" + (d.type ?? "（なし）") + "\n" +
      "今日のテーマ：" + (d.theme.length ? d.theme.join("・") : "（なし）") + "\n" +
      "ルート：" + (d.done ? "ゴールまで走りきった" : "途中で終了した") + "\n" +
      (d.sec !== null ? "走った時間：" + d.sec + "秒\n" : "") +
      "\nジャンルごとの点数（100点満点）\n" + d.g.join("\n") +
      (d.c.length ? "\n\n運転の記録\n" + d.c.join("\n") : "");

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    try {
      const res = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 4000,
        output_config: { effort: "low" }, // 短いコメントなので、考えすぎない
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default", // 万一ことわられたときは、別のモデルが書く
        system: SYSTEM,
        messages: [{ role: "user", content: prompt }],
      });
      if (res.stop_reason === "refusal") return Response.json({ comment: null }, { headers: h });
      let comment = "";
      for (const block of res.content) if (block.type === "text") comment += block.text;
      return Response.json({ comment: comment.trim().slice(0, 400) || null }, { headers: h });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return Response.json({ comment: null, error: "busy" }, { status: 429, headers: h });
      if (e instanceof Anthropic.APIError) return Response.json({ comment: null, error: "api" }, { status: 502, headers: h });
      return Response.json({ comment: null, error: "unknown" }, { status: 500, headers: h });
    }
  },
};
