// The MP4 stores colour above a matching opacity mask. Decode both from
// one frame so even browsers without transparent video keep them in sync.
export function paintAxel(video: HTMLVideoElement, surface: HTMLCanvasElement) {
  const buffer = document.createElement("canvas");
  const w = surface.width;
  const h = surface.height;
  buffer.width = w;
  buffer.height = 2 * h;
  const source = buffer.getContext("2d", { willReadFrequently: true });
  const output = surface.getContext("2d");
  if (!source || !output) return null;

  let last = -1;
  return () => {
    if (video.readyState < 2 || video.currentTime === last) return;
    last = video.currentTime;
    source.drawImage(video, 0, 0, w, 2 * h);
    const image = source.getImageData(0, 0, w, 2 * h);
    const pixels = image.data;
    const offset = w * h * 4;
    for (let i = 0; i < offset; i += 4) {
      const alpha = pixels[offset + i];
      pixels[i + 3] = alpha < 10 ? 0 : alpha > 245 ? 255 : alpha;
    }
    output.putImageData(image, 0, 0, 0, 0, w, h);
  };
}
