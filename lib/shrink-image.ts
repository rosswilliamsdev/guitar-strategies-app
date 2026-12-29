const MAX_SIDE = 800;

/**
 * Turns a chosen picture into a small JPEG. Phone photos are often larger than
 * the server accepts, and drawing a new image also drops hidden details such as
 * where it was taken. Runs in the browser, and rejects files it can't read.
 */
export async function shrinkImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas isn't available");
    // JPEG has no transparency, which would turn black
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("Couldn't convert the picture");
    return new File([blob], "picture.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
