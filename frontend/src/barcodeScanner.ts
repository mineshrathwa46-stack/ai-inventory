import { BrowserMultiFormatReader } from '@zxing/browser';
import {
  BarcodeFormat,
  ChecksumException,
  DecodeHintType,
  FormatException,
  NotFoundException,
  Result
} from '@zxing/library';

// Fewer formats = faster and fewer false/missed reads.
// Retail products are almost always EAN/UPC; CODE_128/CODE_39 cover custom shop labels.
// Add CODABAR, CODE_93 or ITF back only if you really use them.
const productBarcodeFormats = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39
];

export function createProductBarcodeReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>([
    // NOTE: do not enable TRY_HARDER. It rotates every frame, which creates extra canvases
    // and throws "Could not create a Canvas element" in some browsers.
    [DecodeHintType.POSSIBLE_FORMATS, productBarcodeFormats]
  ]);
  return new BrowserMultiFormatReader(hints);
}

// Use these with reader.decodeFromConstraints(cameraConstraints, videoElement, callback)
// Rear camera + high resolution. Low resolution is the #1 reason barcodes are not read.
export const cameraConstraints: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 }
  }
};

export function isCameraSupported(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext;
}

// For the "click Scan" flow: decode one frame from the live <video>.
// Throws a plain Error if the video has no frame yet (videoWidth === 0).
export function decodeVideoFrame(reader: BrowserMultiFormatReader, video: HTMLVideoElement): Result {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error('VIDEO_NOT_READY');
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('CANVAS_UNSUPPORTED');
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return reader.decodeFromCanvas(canvas);
}

export function getCameraErrorMessage(error: unknown): string {
  // Insecure origin (http://192.168.x.x) => navigator.mediaDevices is undefined
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
    return 'Camera scanning requires a secure connection (HTTPS or localhost) and a supported browser.';
  }
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera permission is blocked. Allow camera access in your browser and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The camera is already in use by another app. Close it and try again.';
  }
  if (name === 'OverconstrainedError') {
    return 'This camera does not support the requested settings. Try again or use another camera.';
  }
  return `Could not start the camera scanner${name ? ` (${name})` : ''}. Check camera permission and try again.`;
}

export function getBarcodeCaptureErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'VIDEO_NOT_READY') {
    return 'Camera is still starting. Wait a second and try again.';
  }
  // zxing exceptions don't reliably expose error.name (minified builds), so use instanceof
  if (
    error instanceof NotFoundException ||
    error instanceof ChecksumException ||
    error instanceof FormatException
  ) {
    return 'Barcode not clear in this frame. Center it in the box, hold steady, then click Scan again.';
  }
  return 'Could not read this frame. Improve the lighting, center the barcode, and try again.';
}