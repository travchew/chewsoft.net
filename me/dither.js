const vertex = `attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; uv.y = 1. - uv.y; gl_Position = vec4(p, 0., 1.); }`;
const fragment = `
	precision highp float;
	varying vec2 uv;
	uniform sampler2D video;
	uniform vec2 size;
	uniform vec4 tone;
	uniform float amount, rank[17];

	float gray(vec2 at) {
		vec3 c = texture2D(video, at).rgb;
		float luma = dot(c, vec3(.299, .587, .114));
		if (tone.w > .5) {
			luma = .5 * luma + .5 * max(c.r, max(c.g, c.b));
			luma *= step(.133, luma);
		}
		return luma;
	}

	float hash(vec2 p) {
		vec3 q = fract(vec3(p.xyx) * .1031);
		q += dot(q, q.yzx + 33.33);
		return fract((q.x + q.y) * q.z);
	}

	/* even out the dot screen so 25% gray gives 25% white */
	float ranked(float v) {
		float at = clamp(v, 0., .9999) * 16.;
		for (int i = 0; i < 16; i++) if (at < float(i + 1)) return mix(rank[i], rank[i + 1], at - float(i));
		return 1.;
	}

	void main() {
		vec2 px = uv * size, e = 4. / size;
		float g = gray(uv);
		float around = (gray(uv + vec2(e.x, 0.)) + gray(uv - vec2(e.x, 0.)) + gray(uv + vec2(0., e.y)) + gray(uv - vec2(0., e.y))) * .25;
		g = tone.w > .5 ? g : g + (g - around) * .9;
		g = pow(clamp((g - tone.x) / (tone.y - tone.x), 0., 1.), tone.z);
		if (tone.w > .5) g = .125 + .875 * g;

		vec2 q = floor(px) * 1.08331 * .70711;
		float dots = ranked((cos(q.x + q.y) + cos(q.x - q.y)) * .25 + .5);
		float grain = (hash(floor(px)) + hash(floor(px) + 71.) - 1.) * .12;
		float ink = step(clamp(dots + grain, .03, .97), g);
		vec3 print = vec3(.55 * ink + .45 * g);

		gl_FragColor = vec4(mix(print, texture2D(video, uv).rgb, amount), 1.);
	}`;
const rank = [0, .041, .084, .132, .184, .242, .308, .386, .5, .614, .692, .758, .816, .868, .916, .959, 1];
const fade = 350;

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
	gl.viewport(0, 0, canvas.width, canvas.height);
	gl.uniform2f(at("size"), canvas.width, canvas.height);
	gl.uniform4f(at("tone"), low / 255, high / 255, gamma, stars);
	gl.uniform1fv(at("rank"), rank);
	const amountAt = at("amount");
	const clip = { el, video, visible: false, amount: 0 };

	clip.draw = step => {
		const change = el.classList.contains("on") ? step / fade : -step / fade;
		clip.amount = Math.max(0, Math.min(1, clip.amount + change));
		if (video.readyState < 2) return;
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

let last = performance.now();
requestAnimationFrame(function frame(now) {
	clips.forEach(clip => clip.visible && clip.draw(now - last));
	last = now;
	requestAnimationFrame(frame);
});
