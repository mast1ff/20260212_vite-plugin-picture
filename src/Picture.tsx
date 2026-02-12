/**
 * <Picture> — Hono JSX 用の画像コンポーネント
 *
 * Astro の <Picture> と同じように <picture> + <source> + <img> を出力する。
 * vite-plugin-picture が返す PictureData をそのまま渡せばOK。
 *
 * Usage:
 *   import { Picture } from './components/Picture'
 *   import hero from './images/hero.jpg?picture'
 *
 *   <Picture image={hero} alt="ヒーロー画像" />
 */

import type { FC } from "hono/jsx";
import type { PictureData } from "../plugins/vite-plugin-picture";

export interface PictureProps {
	/** vite-plugin-picture から取得した画像データ */
	image: PictureData;
	/** alt テキスト（必須） */
	alt: string;
	/** レスポンシブの sizes 属性 */
	sizes?: string;
	/** CSS クラス（<img> に付与） */
	class?: string;
	/** <picture> 要素の CSS クラス */
	pictureClass?: string;
	/** loading 属性 */
	loading?: "lazy" | "eager";
	/** decoding 属性 */
	decoding?: "async" | "auto" | "sync";
	/** fetchpriority 属性 (LCP 画像に "high" を指定) */
	fetchpriority?: "high" | "low" | "auto";
	/** <img> に追加する任意の属性 */
	style?: string;
}

export const Picture: FC<PictureProps> = ({
	image,
	alt,
	sizes = "100vw",
	class: className,
	pictureClass,
	loading = "lazy",
	decoding = "async",
	fetchpriority,
	style,
}) => {
	return (
		<picture class={pictureClass}>
			{image.sources.map((source) => (
				// biome-ignore lint/correctness/useJsxKeyInIterable: Hono JSX
				<source type={source.type} srcset={source.srcset} sizes={sizes} />
			))}
			<img
				src={image.src}
				width={image.width}
				height={image.height}
				alt={alt}
				class={className}
				loading={loading}
				decoding={decoding}
				fetchpriority={fetchpriority}
				style={style}
			/>
		</picture>
	);
};
