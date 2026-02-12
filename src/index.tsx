/// <reference path="./picture.d.ts" />
import { Hono } from "hono";
import { renderer } from "./renderer";
import image from "./static/1000x630.jpg?w=400,800&fmt=webp,avif&picture";
import { Picture } from "./Picture";

const app = new Hono();

app.use(renderer);

app.get("/", (c) => {
	return c.render(
		<>
			<h1>Hello!</h1>
			<Picture
				image={image}
				alt="サンプル画像"
				sizes="(max-width: 600px) 100vw, 600px"
				loading="lazy"
			/>
		</>,
	);
});

export default app;
