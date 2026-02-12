/**
 * vite-plugin-picture
 *
 * Astro の <Picture> ライクな画像最適化を Vite で実現するプラグイン。
 * sharp を使ってビルド時に avif / webp を生成し、
 * dev 時はオンザフライで変換してキャッシュする。
 *
 * Usage:
 *   import hero from './images/hero.jpg?picture'
 *   import hero from './images/hero.jpg?picture&w=400,800&fmt=avif,webp'
 */

import type { Plugin, ViteDevServer, ResolvedConfig } from "vite";
import sharp from "sharp";
import { resolve, join, dirname, basename, extname, relative } from "node:path";
import { readFile } from "node:fs/promises";
import { copyFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

/**
 * Types
 */

type ImageFormat = "avif" | "webp";

export interface PicturePluginOptions {
	/** 生成するフォーマット */
	formats?: ImageFormat[];
	/** 生成する幅 (defualt: [480, 768, 1024, 1536]) */
	widths?: number[];
	/** フォーマットごとの品質 0-100 */
	quality?: Partial<Record<ImageFormat, number>>;
}

export interface PictureSource {
	type: string; // e.g. "image/avif"
	srcset: string; // e.g. "/img/hero-480.ab12cd34.avif 480, ..."
}

export interface PictureData {
	src: string;
	width: number;
	height: number;
	sources: PictureSource[];
}

/**
 * Constatns
 */

const IMAGE_REGEX = /\.(jpe?g|png|gif|tiff?|webp)$/i;
const VIRTUAL_PREFIX = "\0picture:";

const DEFAULTS: Required<PicturePluginOptions> = {
	formats: ["avif", "webp"],
	widths: [480, 768, 1024, 1536],
	quality: {
		avif: 50,
		webp: 75,
	},
};

/**
 * Plugin
 */

export const picturePlugin = (userOptions?: PicturePluginOptions): Plugin => {
	const options = { ...DEFAULTS, ...userOptions };
	let config: ResolvedConfig;
	let root = "";
	let isBuild = false;

	// 開発用キャッシュ (filepath:format:width -> Buffer)
	const devCache = new Map<string, Buffer>();
	// ビルド時に emitFile した参照 ID（環境ごとにリセット）
	let emittedRefIds: string[] = [];

	return {
		name: "vite-plugin-picture",
		enforce: "pre",

		configResolved(resolved) {
			config = resolved;
			root = resolved.root;
			isBuild = resolved.command === "build";
		},

		buildStart() {
			emittedRefIds = [];
		},

		/**
		 * Dev Server: オンザフライ画像変換
		 */
		configureServer(server: ViteDevServer) {
			// 画像ファイル変更時にキャッシュを無効化
			server.watcher.on("change", (file) => {
				if (IMAGE_REGEX.test(file)) {
					for (const key of devCache.keys()) {
						if (key.startsWith(`${file}:`)) {
							devCache.delete(key);
						}
					}
				}
			});

			server.middlewares.use(async (req, res, next) => {
				const url = req.url;
				if (!url?.startsWith("/@picture/")) return next();

				// URL: /@picture/{format}/{width}/{relative-path}
				const stripped = url.slice("/@picture/".length);
				const [_format, widthStr, ...pathParts] = stripped.split("/");
				const format = _format as ImageFormat;
				const width = Number.parseInt(widthStr, 10);
				const relativePath = decodeURIComponent(pathParts.join("/"));
				const filePath = join(root, relativePath);

				// キャッシュ
				const cacheKey = `${filePath}:${format}:${width}`;
				let buffer = devCache.get(cacheKey);
				if (!buffer) {
					try {
						buffer = await sharp(filePath)
							.resize(width)
							[format]({ quality: options.quality[format] ?? 75 })
							.toBuffer();
						devCache.set(cacheKey, buffer);
					} catch {
						return next();
					}

					res.setHeader("Content-Type", `image/${format}`);
					res.setHeader("Cache-Control", "public, max-age=86400");
					res.end(buffer);
				}
			});
		},

		/**
		 * Resolve: ?picture 付きインポートを仮想モジュールに変換
		 */
		resolveId(source, importer) {
			if (!source.includes("?")) return null;
			const [rawPath, query] = source.split("?");
			const params = query.split("&");
			if (!params.includes("picture")) return null;
			if (!IMAGE_REGEX.test(rawPath)) return null;

			let absolutePath: string;
			if (rawPath.startsWith("/")) {
				absolutePath = join(root, rawPath);
			} else if (importer) {
				absolutePath = resolve(dirname(importer.replace(/\0/g, "")), rawPath);
			} else {
				return null;
			}

			return `${VIRTUAL_PREFIX}${absolutePath}?${query}`;
		},

		/**
		 * Load: 画像メタデータと変換済みアセットの生成
		 */
		async load(id) {
			if (!id.startsWith(VIRTUAL_PREFIX)) return null;

			const raw = id.slice(VIRTUAL_PREFIX.length);
			const queryIndex = raw.indexOf("?");
			const absolutePath = queryIndex >= 0 ? raw.slice(0, queryIndex) : raw;
			const query = queryIndex >= 0 ? raw.slice(queryIndex + 1) : "";

			// クエリパラメータで個別に上書き可能
			const params = new URLSearchParams(query);
			const formats: ImageFormat[] = params.has("fmt")
				? // biome-ignore lint/style/noNonNullAssertion:
					(params.get("fmt")!.split(",") as ImageFormat[])
				: options.formats;
			const widths = params?.has("w")
				? // biome-ignore lint/style/noNonNullAssertion:
					params
						.get("w")!
						.split(",")
						.map(Number)
				: options.widths;

			// 元画像のメタデータ取得
			const meta = await sharp(absolutePath).metadata();
			const originalWidth = meta.width;
			const originalHeight = meta.height;

			// 元画像を超えない幅だけ使用し、元サイズも含める
			const effectiveWidths = widths.filter((w) => w <= originalWidth);
			if (!effectiveWidths.includes(originalWidth)) {
				effectiveWidths.push(originalWidth);
			}
			effectiveWidths.sort((a, b) => a - b);

			const relativePath = relative(root, absolutePath);
			const name = basename(absolutePath, extname(absolutePath));

			// Dev mode: オンザフライ変換用の URL を生成するだけ
			if (!isBuild) {
				const sources: PictureSource[] = formats.map((format) => ({
					type: `image/${format}`,
					srcset: effectiveWidths
						.map(
							(width) =>
								`/@picture/${format}/${width}/${encodeURIComponent(relativePath)} ${width}w`,
						)
						.join(", "),
				}));

				const data: PictureData = {
					src: `/${relativePath}`,
					width: originalWidth,
					height: originalHeight,
					sources,
				};
				return `export default ${JSON.stringify(data)}`;
			}

			// Build mode: Vite のアセットパイプラインに乗せて出力する
			// emitFile({ fileName }) + __VITE_ASSET__ で importedAssets に自動追跡され、
			// マニフェスト経由で任意のフレームワークプラグインが正しく処理できる
			const content = await readFile(absolutePath);
			const hash = createHash("md5").update(content).digest("hex").slice(0, 8);

			const sources: PictureSource[] = [];
			for (const format of formats) {
				const parts: string[] = [];

				for (const width of effectiveWidths) {
					const buffer = await sharp(absolutePath)
						.resize(width)
						[format]({ quality: options.quality[format] ?? 75 })
						.toBuffer();

					const fileName = `_image/${name}-${width}.${hash}.${format}`;
					const refId = this.emitFile({
						type: "asset",
						fileName,
						source: buffer,
					});
					emittedRefIds.push(refId);
					parts.push(`__VITE_ASSET__${refId}__ ${width}w`);
				}

				sources.push({
					type: `image/${format}`,
					srcset: parts.join(", "),
				});
			}

			// フォールバック: 元フォーマットの元サイズ
			const fallbackFileName = `_image/${name}-${originalWidth}.${hash}${extname(absolutePath)}`;
			const fallbackRefId = this.emitFile({
				type: "asset",
				fileName: fallbackFileName,
				source: content,
			});
			emittedRefIds.push(fallbackRefId);

			const data: PictureData = {
				src: `__VITE_ASSET__${fallbackRefId}__`,
				width: originalWidth,
				height: originalHeight,
				sources,
			};
			return `export default ${JSON.stringify(data)}`;
		},

		/**
		 * WriteBundle: server 環境で emit されたアセットを client 出力先にコピー。
		 * client 環境では不要（そのまま正しい場所に出力される）。
		 * Environment API 非対応の Vite ではスキップ。
		 */
		writeBundle(options) {
			if (emittedRefIds.length === 0) return;
			if (this.environment?.config.consumer === "client") return;

			const clientOutDir = config.environments?.client?.build?.outDir;
			if (!clientOutDir || !options.dir) return;

			const clientDir = resolve(root, clientOutDir);
			for (const refId of emittedRefIds) {
				const fileName = this.getFileName(refId);
				const src = join(options.dir, fileName);
				const dest = join(clientDir, fileName);
				mkdirSync(dirname(dest), { recursive: true });
				copyFileSync(src, dest);
			}
		},
	};
};
