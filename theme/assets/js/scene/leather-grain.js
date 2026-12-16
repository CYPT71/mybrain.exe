(() => {
// Leather grain for the library's bindings: one 96 px tile drawn once in a canvas (no image file),
// handed to CSS as --leather-grain. Dark pores and light pebbles, both translucent, so the
// binding colour underneath stays the binding colour.
const size = 96;
const canvas = document.createElement("canvas");
canvas.width = canvas.height = size;
const context = canvas.getContext("2d");
if (!context) return;
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const image = context.createImageData(size, size);
for (let index = 0; index < size * size; index += 1) {
  const value = random();
  const offset = index * 4;
  if (value < .16) image.data.set([20, 8, 2, Math.round(30 + random() * 40)], offset); // pore
  else if (value > .9) image.data.set([255, 236, 200, Math.round(12 + random() * 22)], offset); // pebble catching light
}
context.putImageData(image, 0, 0);
// A few creases, as in worn binding leather, kept inside the tile so it repeats without seams.
context.strokeStyle = "rgba(20, 8, 2, .12)";
context.lineWidth = .6;
for (let crease = 0; crease < 9; crease += 1) {
  const x = 24 + random() * 48;
  const y = 24 + random() * 48;
  context.beginPath();
  context.moveTo(x, y);
  context.quadraticCurveTo(x + (random() - .5) * 24, y + (random() - .5) * 24, x + (random() - .5) * 40, y + (random() - .5) * 40);
  context.stroke();
}
document.documentElement.style.setProperty("--leather-grain", `url("${canvas.toDataURL("image/png")}")`);
})();
