// How much larger than normal the site is drawn on this screen (1 on laptops and phones; see the html rule in
// app/globals.css). Multiply pixel sizes that are set from code by this, so they grow with everything else.
export const remScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
