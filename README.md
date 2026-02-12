# vite-plugin-picture

Astro の `<Picture>` ライクな画像最適化を Vite + Hono アプリケーションで実現するプラグイン。
ビルド時に sharp を使って AVIF / WebP を自動生成し、開発時はオンザフライで変換・キャッシュする。

## Features

- `?picture` クエリ付きインポートで画像を最適化
- AVIF・WebP フォーマットを自動生成
- 複数幅のレスポンシブ画像を一括生成（デフォルト: 480, 768, 1024, 1536px）
- 開発時はオンザフライ変換 + インメモリキャッシュ
- ビルド時は Vite アセットパイプラインに統合（マニフェスト対応）
- Hono JSX 用 `<Picture>` コンポーネント付属
- Cloudflare Workers Environment API 対応

## Tech Stack

- [Hono](https://hono.dev/) — Web フレームワーク
- [Vite](https://vite.dev/) — ビルドツール
- [sharp](https://sharp.pixelplumbing.com/) — 画像処理
- [Cloudflare Workers](https://workers.cloudflare.com/) — デプロイ先

## Getting Started

```bash
# 依存関係のインストール
npm install

# 開発サーバー起動
npm run dev

# ビルド
npm run build

# ローカルプレビュー（ビルド + Wrangler）
npm run preview

# Cloudflare Workers にデプロイ
npm run deploy
```

## Usage

### 画像のインポート

`?picture` クエリを付けて画像をインポートすると、最適化されたデータが返る。

```tsx
// デフォルト設定で最適化
import hero from './images/hero.jpg?picture'

// 幅とフォーマットを指定
import hero from './images/hero.jpg?w=400,800&fmt=avif,webp&picture'
```

### Picture コンポーネント

```tsx
import { Picture } from './Picture'
import hero from './images/hero.jpg?picture'

app.get('/', (c) => {
  return c.render(
    <Picture
      image={hero}
      alt="ヒーロー画像"
      sizes="(max-width: 600px) 100vw, 600px"
      loading="lazy"
    />
  )
})
```

出力される HTML:

```html
<picture>
  <source type="image/avif" srcset="hero-480.avif 480w, hero-800.avif 800w" sizes="..." />
  <source type="image/webp" srcset="hero-480.webp 480w, hero-800.webp 800w" sizes="..." />
  <img src="hero.jpg" width="1000" height="630" alt="ヒーロー画像" loading="lazy" decoding="async" />
</picture>
```

### Vite 設定

```ts
// vite.config.ts
import { picturePlugin } from './plugins/vite-plugin-picture'

export default defineConfig({
  plugins: [
    picturePlugin()
    // または、オプション付き:
    // picturePlugin({ formats: ['webp'], widths: [640, 1280], quality: { webp: 80 } })
  ],
})
```

## Plugin Options

| オプション | 型 | デフォルト | 説明 |
|---|---|---|---|
| `formats` | `("avif" \| "webp")[]` | `["avif", "webp"]` | 生成するフォーマット |
| `widths` | `number[]` | `[480, 768, 1024, 1536]` | 生成するレスポンシブ幅 |
| `quality` | `{ avif?: number; webp?: number }` | `{ avif: 50, webp: 75 }` | フォーマットごとの品質 (0-100) |

## Query Parameters

インポート時にクエリパラメータでプラグイン設定を上書きできる。

| パラメータ | 例 | 説明 |
|---|---|---|
| `picture` | `?picture` | 画像最適化を有効化（必須） |
| `w` | `&w=400,800` | 生成する幅をカンマ区切りで指定 |
| `fmt` | `&fmt=avif,webp` | 生成するフォーマットをカンマ区切りで指定 |

## Picture Component Props

| Prop | 型 | デフォルト | 説明 |
|---|---|---|---|
| `image` | `PictureData` | — | `?picture` インポートで取得した画像データ（必須） |
| `alt` | `string` | — | alt テキスト（必須） |
| `sizes` | `string` | `"100vw"` | レスポンシブの sizes 属性 |
| `class` | `string` | — | `<img>` 要素の CSS クラス |
| `pictureClass` | `string` | — | `<picture>` 要素の CSS クラス |
| `loading` | `"lazy" \| "eager"` | `"lazy"` | 読み込み戦略 |
| `decoding` | `"async" \| "auto" \| "sync"` | `"async"` | デコード方法 |
| `fetchpriority` | `"high" \| "low" \| "auto"` | — | LCP 画像に `"high"` を指定 |
| `style` | `string` | — | インラインスタイル |

## How It Works

### 開発モード

1. `?picture` 付きインポートを仮想モジュールとして解決
2. `/@picture/{format}/{width}/{path}` 形式の URL を生成
3. 開発サーバーのミドルウェアが sharp でオンザフライ変換
4. インメモリキャッシュで再変換を抑制（ファイル変更時に自動無効化）

### ビルドモード

1. sharp で全フォーマット × 全幅の画像を生成
2. `emitFile()` で Vite アセットパイプラインに出力（ハッシュ付きファイル名）
3. `__VITE_ASSET__` 参照によりマニフェストで自動追跡
4. server 環境で出力されたアセットを client 出力先に自動コピー（Cloudflare Workers 対応）

## Project Structure

```txt
├── plugins/
│   └── vite-plugin-picture.ts   # Vite プラグイン本体
├── src/
│   ├── index.tsx                # Hono アプリケーション
│   ├── Picture.tsx              # <Picture> コンポーネント
│   ├── renderer.tsx             # Hono JSX レンダラー設定
│   ├── picture.d.ts             # ?picture インポートの型定義
│   ├── style.css
│   └── static/                  # デモ用画像
├── vite.config.ts
├── wrangler.jsonc
├── tsconfig.json
└── package.json
```
