const crypto = require('crypto');
const mongoose = require('mongoose');
const TaskPhoto = require('../models/TaskPhoto');

const BUCKET_NAME = 'task_photos';

function getPhotoBucket() {
  if (!mongoose.connection || !mongoose.connection.db) {
    throw new Error('Database connection is not ready for photo storage.');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: BUCKET_NAME,
  });
}

/**
 * Inspect binary magic bytes to determine real image type (ignores client Content-Type / filename).
 * Supports JPEG, PNG, and WebP only.
 */
function detectImageMimeType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function storePrivatePhoto({ buffer, mimeType, studentId, taskId, classId }) {
  const bucket = getPhotoBucket();
  const randomKey = crypto.randomBytes(24).toString('hex');

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(randomKey, {
      contentType: mimeType,
      metadata: {
        studentId: String(studentId),
        taskId: String(taskId),
        classId: String(classId),
        mimeType,
        sizeBytes: buffer.length,
        uploadedAt: new Date(),
      },
    });

    uploadStream.on('error', reject);
    uploadStream.on('finish', async () => {
      try {
        const photoDoc = await TaskPhoto.create({
          gridFsId: uploadStream.id,
          randomKey,
          student: studentId,
          task: taskId,
          classId,
          mimeType,
          sizeBytes: buffer.length,
        });
        resolve(photoDoc);
      } catch (err) {
        await bucket.delete(uploadStream.id).catch(() => {});
        reject(err);
      }
    });

    uploadStream.end(buffer);
  });
}

function openPhotoDownloadStream(gridFsId) {
  const bucket = getPhotoBucket();
  return bucket.openDownloadStream(gridFsId);
}

async function deleteStoredPhoto(photoDoc) {
  if (!photoDoc) return;
  const bucket = getPhotoBucket();
  await bucket.delete(photoDoc.gridFsId).catch(() => {});
  await TaskPhoto.deleteOne({ _id: photoDoc._id });
}

module.exports = {
  BUCKET_NAME,
  detectImageMimeType,
  storePrivatePhoto,
  openPhotoDownloadStream,
  deleteStoredPhoto,
  getPhotoBucket,
};
