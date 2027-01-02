import {estimateFocus,type ImageFocus} from "./smartCrop";
// Image element decoding also covers browsers without the createImageBitmap decoder.
export async function imageDimensions(blob: Blob): Promise<{ width: number; height: number; focus?:ImageFocus }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      try { return { width: bitmap.width, height: bitmap.height, focus:estimateFocus(bitmap,bitmap.width,bitmap.height) }; }
      finally { bitmap.close(); }
    } catch { /* try the browser's native image decoder */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw Error("이미지 크기 확인 실패");
    return { width: image.naturalWidth, height: image.naturalHeight, focus:estimateFocus(image,image.naturalWidth,image.naturalHeight) };
  } finally { URL.revokeObjectURL(url); }
}
