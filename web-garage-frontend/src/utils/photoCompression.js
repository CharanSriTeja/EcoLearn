const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode photo.'));
        } else {
          resolve(blob);
        }
      },
      type,
      quality
    );
  });
}

/**
 * Re-encodes a student-selected image through HTML5 canvas resized to <= 1600px
 * on the long edge at JPEG quality 0.8, stripping EXIF/GPS metadata cleanly.
 */
export async function compressAndStripPhoto(file, { maxSide = 1600, quality = 0.8 } = {}) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (!srcWidth || !srcHeight) {
    throw new Error('Selected image appears empty or corrupted.');
  }

  const scale = Math.min(1, maxSide / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable to process photos.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  if (blob.size > MAX_UPLOAD_BYTES) {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.65);
  }
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('Compressed photo is still larger than 3 MB. Please try a smaller photo.');
  }

  return {
    blob,
    width: targetWidth,
    height: targetHeight,
    sizeBytes: blob.size,
  };
}
