const blurs = document.querySelectorAll("[data-blur]");

/* the bleed grows with the page, like everything else */
function scaleInk() {
	const unit = innerWidth / (innerWidth <= 700 ? 680 : 1920);
	blurs.forEach(blur => blur.setAttribute("stdDeviation", blur.dataset.blur * unit));
}

addEventListener("resize", scaleInk);
scaleInk();
