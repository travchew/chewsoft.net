const photoBlur = document.querySelector("#photo-ink feGaussianBlur"), photoGain = document.querySelector("#photo-ink feFuncR");

function setBleed(id, blur, strength) {
	const edge = document.querySelector(`#${id} feFuncA`);
	/* the sharpening follows the blur, a fixed one turns small text jagged */
	const slope = Math.max(1, 4.36 * blur * devicePixelRatio), cut = Math.max(.5 - .102 * strength, .5 / slope);
	document.querySelector(`#${id} feGaussianBlur`).setAttribute("stdDeviation", blur);
	edge.setAttribute("slope", slope);
	edge.setAttribute("intercept", .5 - slope * cut);
}

/* the look at 1512px, a macbook in fullscreen, is the baseline. smaller windows take some of it away */
function scaleInk() {
	const unit = innerWidth / (innerWidth <= 700 ? 680 : 1920);
	const strength = Math.min(1, innerWidth / 1512);
	const blur = 1.02 * unit * strength;
	setBleed("text-ink", blur, strength);
	/* the header text never changes size, so only the strength counts */
	setBleed("nav-ink", 1.02 * 1512 / 1920 * strength, strength);
	photoBlur.setAttribute("stdDeviation", blur);
	photoGain.setAttribute("slope", 1 + .21 * strength);
}

addEventListener("resize", scaleInk);
scaleInk();
