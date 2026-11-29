const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { HttpError } = require("../middleware");

const UPLOAD_FOLDER = path.join(__dirname, "../../uploads");
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const ALLOWED_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function saveDocument(dataUrl) {
  const match = /^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl);
  if (!match) {
    throw new HttpError(400, "The uploaded file could not be read.");
  }

  const mimeType = match[1].toLowerCase();
  const extension = ALLOWED_TYPES[mimeType];
  if (!extension) {
    throw new HttpError(400, "Upload a JPG, PNG, WEBP or PDF file.");
  }

  const fileBuffer = Buffer.from(match[2], "base64");
  if (fileBuffer.length === 0) {
    throw new HttpError(400, "The uploaded file is empty.");
  }
  if (fileBuffer.length > MAX_FILE_BYTES) {
    throw new HttpError(400, "The file is too large. The limit is 5 MB.");
  }

  fs.mkdirSync(UPLOAD_FOLDER, { recursive: true });
  const fileName = crypto.randomBytes(16).toString("hex") + "." + extension;
  fs.writeFileSync(path.join(UPLOAD_FOLDER, fileName), fileBuffer);

  return { fileName, mimeType };
}

function getDocumentPath(fileName) {
  const safeName = path.basename(fileName);
  const fullPath = path.join(UPLOAD_FOLDER, safeName);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return fullPath;
}

module.exports = { saveDocument, getDocumentPath, UPLOAD_FOLDER };
