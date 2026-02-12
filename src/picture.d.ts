/**
 * ?picture 付きインポートの型定義
 *
 * tsconfig.json の "include" にこのファイルを含めてください。
 */

declare module "*?picture" {
	const data: import("../plugins/vite-plugin-picture").PictureData;
	export default data;
}

declare module "*&picture" {
	const data: import("../plugins/vite-plugin-picture").PictureData;
	export default data;
}
