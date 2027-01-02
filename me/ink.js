const textBlur = document.querySelector("#text-ink feGaussianBlur"), textEdge = document.querySelector("#text-ink feFuncA");
const photoBlur = document.querySelector("#photo-ink feGaussianBlur"), photoGain = document.querySelector("#photo-ink feFuncR");

/* the look at 1512px, a macbook in fullscreen, is the baseline */
function scaleInk() {
	/* page size sets the blur next to the text, smaller windows then take some of it away */
	const unit = innerWidth / (innerWidth <= 700 ? 680 : 1920);
	const strength = Math.min(1, innerWidth / 1512);
	const blur = 1.02 * unit * strength;
	textBlur.setAttribute("stdDeviation", blur);
	photoBlur.setAttribute("stdDeviation", blur);
	photoGain.setAttribute("slope", 1 + .21 * strength);
	/* the sharpening follows the blur, a fixed one turns small text jagged */
	const slope = Math.max(1, 4.36 * blur * devicePixelRatio), cut = Math.max(.5 - .102 * strength, .5 / slope);
	textEdge.setAttribute("slope", slope);
	textEdge.setAttribute("intercept", .5 - slope * cut);
}

addEventListener("resize", scaleInk);
scaleInk();
