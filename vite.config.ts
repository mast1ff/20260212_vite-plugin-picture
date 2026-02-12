import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import ssrPlugin from "vite-ssr-components/plugin";
import { picturePlugin } from "./plugins/vite-plugin-picture.js";

export default defineConfig({
	plugins: [cloudflare(), ssrPlugin(), picturePlugin()],
});
