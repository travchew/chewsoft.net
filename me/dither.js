const vertex = `attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; uv.y = 1. - uv.y; gl_Position = vec4(p, 0., 1.); }`;
const fragment = `
	precision highp float;
	varying vec2 uv;
	uniform sampler2D video;
	uniform vec2 size;
	uniform vec4 tone;
	uniform float amount, period, cut, rank[17];
	uniform vec2 screen;

	float gray(vec2 at) {
		vec3 c = texture2D(video, at).rgb;
		float luma = dot(c, vec3(.299, .587, .114));
		if (tone.w > .5) {
			luma = .5 * luma + .5 * max(c.r, max(c.g, c.b));
			luma *= step(.133, luma);
		}
		return luma;
	}

	/* even out the dot screen so 25% gray gives 25% white */
	float ranked(float v) {
		float at = clamp(v, 0., .9999) * 16.;
		for (int i = 0; i < 16; i++) if (at < float(i + 1)) return mix(rank[i], rank[i + 1], at - float(i));
		return 1.;
	}

	float toned(vec2 at) {
		vec2 e = 4. / size;
		float g = gray(at);
		float around = (gray(at + vec2(e.x, 0.)) + gray(at - vec2(e.x, 0.)) + gray(at + vec2(0., e.y)) + gray(at - vec2(0., e.y))) * .25;
		g += (g - around) * .9;
		return pow(clamp((g - tone.x) / (tone.y - tone.x), 0., 1.), tone.z);
	}

	void main() {
		/* extra contrast so only real midtones get dots */
		float g = clamp((toned(uv) - cut) * 2.8 + .5, 0., 1.);
		/* dots sit on the screen's own pixels so every pixel is black or white */
		vec2 q = (floor(uv * screen) + .5) * 6.28319 / period;
		float dots = ranked((cos(q.x + q.y) + cos(q.x - q.y)) * .25 + .5);
		vec3 print = vec3(step(clamp(dots, .06, .94), g));

		gl_FragColor = vec4(mix(print, texture2D(video, uv).rgb, amount), 1.);
	}`;
const rank = [0, .041, .084, .132, .184, .242, .308, .386, .5, .614, .692, .758, .816, .868, .916, .959, 1];
const fade = 350;
const dotSize = 5;

function shader(gl, type, source) {
	const s = gl.createShader(type);
	gl.shaderSource(s, source);
	gl.compileShader(s);
	if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
	return s;
}

function createClip(el) {
	const video = el.querySelector("video");
	const canvas = el.querySelector("canvas");
	const gl = canvas.getContext("webgl", { alpha: false });
	if (!gl) throw new Error("webgl is not available");
	const program = gl.createProgram();
	gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vertex));
	gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, fragment));
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	gl.enableVertexAttribArray(0);
	gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
	gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
	for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
	const at = name => gl.getUniformLocation(program, name);
	const [low, high, gamma, stars] = el.dataset.tone.split(",").map(Number);
	const density = el.closest(".pair") ? 2 : 1;
	gl.uniform2f(at("size"), canvas.width / density, canvas.height / density);
	gl.uniform4f(at("tone"), low / 255, high / 255, gamma, stars);
	gl.uniform1fv(at("rank"), rank);
	gl.uniform1f(at("cut"), Number(el.dataset.cut));
	const amountAt = at("amount"), screenAt = at("screen"), periodAt = at("period");
	const clip = { el, video, canvas, visible: false, amount: 0 };

	clip.draw = step => {
		const change = el.classList.contains("on") ? step / fade : -step / fade;
		clip.amount = Math.max(0, Math.min(1, clip.amount + change));
		if (video.readyState < 2) return;
		const width = Math.round(canvas.clientWidth * devicePixelRatio), height = Math.round(canvas.clientHeight * devicePixelRatio);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			gl.viewport(0, 0, width, height);
		}
		gl.uniform2f(screenAt, width, height);
		gl.uniform1f(periodAt, Math.max(4, Math.round(dotSize * devicePixelRatio / 2) * 2));
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
		gl.uniform1f(amountAt, clip.amount);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	};

	const show = on => el.classList.toggle("on", on);
	el.addEventListener("pointerenter", e => e.pointerType === "mouse" && show(true));
	el.addEventListener("pointerleave", e => e.pointerType === "mouse" && show(false));
	el.addEventListener("click", e => e.pointerType !== "mouse" && show());
	el.addEventListener("focus", () => el.matches(":focus-visible") && show(true));
	el.addEventListener("blur", () => show(false));
	return clip;
}

const clips = [...document.querySelectorAll(".clip")].map(createClip);
const seen = new IntersectionObserver(entries => entries.forEach(entry => {
	const clip = clips.find(c => c.el === entry.target);
	clip.visible = entry.isIntersecting;
	/* off screen clips stop to save battery */
	if (clip.visible) clip.video.play().catch(() => {});
	else clip.video.pause();
}), { rootMargin: "200px" });
clips.forEach(clip => seen.observe(clip.el));

const header = document.querySelector("header");
const headerLinks = [...header.querySelectorAll("a")];
const tint = { tone: 1, changed: 0 };
const aside = document.querySelector("aside");
const sampler = new OffscreenCanvas(48, 16).getContext("2d", { willReadFrequently: true });

function overlap(a, b) {
	const x = Math.max(a.left, b.left), y = Math.max(a.top, b.top);
	return { x, y, w: Math.max(0, Math.min(a.right, b.right) - x), h: Math.max(0, Math.min(a.bottom, b.bottom) - y) };
}

/* average brightness of a clip under part of the header, 0 to 1 */
function brightness(canvas, box, part) {
	const scale = canvas.width / box.width;
	sampler.drawImage(canvas, (part.x - box.left) * scale, (part.y - box.top) * scale, part.w * scale, part.h * scale, 0, 0, 48, 16);
	const { data } = sampler.getImageData(0, 0, 48, 16);
	let sum = 0;
	for (let i = 0; i < data.length; i += 4) sum += data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114;
	return sum / (48 * 16 * 255);
}

/* average brightness behind the logo and links together. has to run right after the clips draw, while their pixels can still be read */
function behindHeader() {
	const boxes = clips.filter(c => c.visible).map(c => ({ canvas: c.canvas, box: c.canvas.getBoundingClientRect() }));
	const panel = aside.getBoundingClientRect();
	let sum = 0, total = 0;
	for (const link of headerLinks) {
		const rect = link.getBoundingClientRect(), area = rect.width * rect.height;
		/* red counts as fairly bright and the black panel as dark */
		const dark = overlap(rect, panel);
		sum += .7 * (area - dark.w * dark.h);
		total += area;
		for (const { canvas, box } of boxes) {
			const part = overlap(rect, box);
			if (part.w < 1 || part.h < 1) continue;
			sum -= part.w * part.h * (.7 - brightness(canvas, box, part));
		}
	}
	return sum / total;
}

/* the averaging, the gap between the limits and the pause after a change stop flicker on moving clips */
function tintHeader(now) {
	tint.tone += (behindHeader() - tint.tone) * .25;
	const light = header.classList.contains("light");
	if (now - tint.changed < 800 || (light ? tint.tone < .62 : tint.tone > .46)) return;
	header.classList.toggle("light");
	tint.changed = now;
}

let last = performance.now(), tinted = 0;
requestAnimationFrame(function frame(now) {
	clips.forEach(clip => clip.visible && clip.draw(now - last));
	if (now - tinted > 100) {
		tintHeader(now);
		tinted = now;
	}
	last = now;
	requestAnimationFrame(frame);
});
