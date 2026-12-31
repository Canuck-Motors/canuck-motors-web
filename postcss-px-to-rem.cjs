// Turns fixed px sizes into rem at build time (16px = 1rem), so everything grows together when
// app/globals.css raises the root text size on large screens. Nothing changes at the normal 16px.
// Left alone: hairlines (3px and under), media queries, animations, transforms and background patterns,
// because those are matched to drawings or to each other.
const SKIP = /^(transform|translate|background|mask|-webkit-mask|stroke|filter|backdrop-filter|perspective|content|src|--tw-(translate|blur|backdrop|content))/;
const PX = /(url\([^)]*\)|"[^"]*"|'[^']*')|(?<![\w-])(-?\d*\.?\d+)px\b/g;

module.exports = () => ({
  postcssPlugin: "px-to-rem",
  Declaration(decl) {
    if (!decl.value.includes("px") || SKIP.test(decl.prop)) return;
    if (decl.parent?.parent?.type === "atrule" && /keyframes$/.test(decl.parent.parent.name)) return;
    if (decl.parent?.selector === "html" || decl.parent?.selector === ":root") return;
    const value = decl.value.replace(PX, (all, skip, n) => (skip || Math.abs(n) <= 3 ? all : `${+(n / 16).toFixed(5)}rem`));
    if (value !== decl.value) decl.value = value;
  },
});
module.exports.postcss = true;
