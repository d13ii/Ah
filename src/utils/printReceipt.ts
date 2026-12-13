import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

export interface PrintElementOptions {
  title?: string;
  thermal?: boolean;
}

interface BluetoothRemoteGATTCharacteristicLike {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BluetoothRemoteGATTServiceLike {
  getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLike[]>;
}

interface BluetoothRemoteGATTServerLike {
  connected: boolean;
  connect: () => Promise<BluetoothRemoteGATTServerLike>;
  getPrimaryServices: () => Promise<BluetoothRemoteGATTServiceLike[]>;
}

interface BluetoothDeviceLike {
  name?: string;
  gatt?: BluetoothRemoteGATTServerLike;
}

interface BluetoothNavigatorLike {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<BluetoothDeviceLike>;
  };
}

const THERMAL_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
];

let cachedBtDevice: BluetoothDeviceLike | null = null;
let cachedBtChar: BluetoothRemoteGATTCharacteristicLike | null = null;

/**
 * Prints a specific DOM element cleanly using a dedicated body-level #print-only-root
 * so modal overflow/fixed containers never clip or blank out the print output.
 */
export function printElementById(
  elementId: string,
  options: PrintElementOptions = {}
): boolean {
  const sourceNode = document.getElementById(elementId);
  if (!sourceNode) {
    window.print();
    return false;
  }

  const { title, thermal = false } = options;
  const prevTitle = document.title;

  try {
    const existingRoot = document.getElementById('print-only-root');
    if (existingRoot) existingRoot.remove();

    const printRoot = document.createElement('div');
    printRoot.id = 'print-only-root';
    printRoot.setAttribute('dir', 'rtl');
    if (thermal) {
      printRoot.setAttribute('data-thermal', 'true');
    }

    const cloned = sourceNode.cloneNode(true) as HTMLElement;
    cloned.removeAttribute('id');
    cloned.style.width = thermal ? '76mm' : '100%';
    cloned.style.maxWidth = thermal ? '76mm' : '100%';
    cloned.style.margin = '0 auto';
    cloned.style.border = 'none';
    cloned.style.borderRadius = '0';
    cloned.style.boxShadow = 'none';
    printRoot.appendChild(cloned);

    document.body.appendChild(printRoot);
    document.body.classList.add('is-printing-receipt');
    if (title) document.title = title;

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('is-printing-receipt');
      if (printRoot.parentNode) printRoot.parentNode.removeChild(printRoot);
      if (title) document.title = prevTitle;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 2500);
    return true;
  } catch {
    document.body.classList.remove('is-printing-receipt');
    if (title) document.title = prevTitle;
    window.print();
    return false;
  }
}

export async function renderReceiptPng(elementId: string): Promise<string> {
  const node = document.getElementById(elementId);
  if (!node) {
    throw new Error('لم يتم العثور على نموذج الفاتورة');
  }
  return await toPng(node, {
    backgroundColor: '#ffffff',
    pixelRatio: 2,
    skipFonts: true,
  });
}

export async function buildReceiptPdf(
  elementId: string,
  thermal: boolean
): Promise<jsPDF> {
  const dataUrl = await renderReceiptPng(elementId);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: thermal ? [80, 220] : 'a4',
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const imgProps = pdf.getImageProperties(dataUrl);
  const pdfHeight = (imgProps.height * pageWidth) / imgProps.width;
  pdf.addImage(dataUrl, 'PNG', 0, 0, pageWidth, pdfHeight);
  return pdf;
}

export async function shareOrDownloadReceiptPdf(
  elementId: string,
  filename: string,
  thermal: boolean
): Promise<'shared' | 'downloaded'> {
  const pdf = await buildReceiptPdf(elementId, thermal);
  const blob = pdf.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean;
  };
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: filename.replace(/\.pdf$/i, ''),
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to direct download
    }
  }

  pdf.save(filename);
  return 'downloaded';
}

/**
 * Converts #printable-receipt to crisp 1-bit monochrome ESC/POS GS v 0 raster bytes.
 * Prints sharp Arabic typography and logos on any 58mm (384px) or 80mm (576px) thermal printer.
 */
export async function elementToEscPosRaster(
  elementId: string,
  paperWidthMm: 58 | 80 = 80
): Promise<Uint8Array> {
  const targetWidthPx = paperWidthMm === 58 ? 384 : 576;
  const dataUrl = await renderReceiptPng(elementId);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('تعذر تجهيز صورة الطباعة الحرارية'));
    image.src = dataUrl;
  });

  const scale = targetWidthPx / img.width;
  const targetHeight = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidthPx;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر معالجة صورة الطباعة');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidthPx, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidthPx, targetHeight);

  const imgData = ctx.getImageData(0, 0, targetWidthPx, targetHeight).data;
  const bytesPerRow = targetWidthPx / 8;
  const rasterBytes = new Uint8Array(bytesPerRow * targetHeight);

  for (let y = 0; y < targetHeight; y++) {
    for (let xByte = 0; xByte < bytesPerRow; xByte++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        const idx = (y * targetWidthPx + x) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 175) {
          byteVal |= 1 << (7 - bit);
        }
      }
      rasterBytes[y * bytesPerRow + xByte] = byteVal;
    }
  }

  // ESC @ (init) + GS v 0 (raster bit image) + feed & cut
  const xL = bytesPerRow & 0xff;
  const xH = (bytesPerRow >> 8) & 0xff;
  const yL = targetHeight & 0xff;
  const yH = (targetHeight >> 8) & 0xff;

  const initCmd = [0x1b, 0x40];
  const headerCmd = [0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH];
  const footerCmd = [0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00];

  const output = new Uint8Array(
    initCmd.length + headerCmd.length + rasterBytes.length + footerCmd.length
  );
  output.set(initCmd, 0);
  output.set(headerCmd, initCmd.length);
  output.set(rasterBytes, initCmd.length + headerCmd.length);
  output.set(footerCmd, initCmd.length + headerCmd.length + rasterBytes.length);

  return output;
}

export async function buildRawBtPrintHref(
  elementId: string,
  paperWidthMm: 58 | 80 = 80
): Promise<string> {
  const bytes = await elementToEscPosRaster(elementId, paperWidthMm);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `rawbt:base64,${btoa(binary)}`;
}

async function resolveBluetoothCharacteristic(): Promise<{
  deviceName: string;
  char: BluetoothRemoteGATTCharacteristicLike;
}> {
  if (cachedBtDevice?.gatt?.connected && cachedBtChar) {
    return { deviceName: cachedBtDevice.name || 'طابعة بلوتوث', char: cachedBtChar };
  }

  const nav = navigator as unknown as BluetoothNavigatorLike;
  if (!nav.bluetooth) {
    throw new Error(
      'الطباعة عبر البلوتوث المباشر غير مدعومة داخل هذا المتصفح. استخدم زر "مشاركة للطباعة" أو تطبيق RawBT.'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: THERMAL_SERVICE_UUIDS,
  });

  if (!device.gatt) {
    throw new Error('الطابعة المحددة لا تدعم الاتصال عبر GATT');
  }

  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let foundChar: BluetoothRemoteGATTCharacteristicLike | null = null;
  for (const svc of services) {
    try {
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.writeWithoutResponse || ch.properties.write) {
          foundChar = ch;
          break;
        }
      }
      if (foundChar) break;
    } catch {
      // Skip restricted service
    }
  }

  if (!foundChar) {
    throw new Error('لم يتم العثور على قناة كتابة صالحة في الطابعة');
  }

  cachedBtDevice = device;
  cachedBtChar = foundChar;
  return { deviceName: device.name || 'طابعة بلوتوث', char: foundChar };
}

export async function printViaBluetoothThermal(
  elementId: string,
  paperWidthMm: 58 | 80 = 80
): Promise<string> {
  const { deviceName, char } = await resolveBluetoothCharacteristic();
  const escPosBytes = await elementToEscPosRaster(elementId, paperWidthMm);

  const mtuChunk = 100;
  for (let offset = 0; offset < escPosBytes.length; offset += mtuChunk) {
    const slice = escPosBytes.slice(offset, offset + mtuChunk);
    if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
      await char.writeValueWithoutResponse(slice);
    } else if (char.writeValueWithResponse) {
      await char.writeValueWithResponse(slice);
    } else if (char.writeValue) {
      await char.writeValue(slice);
    }
    await new Promise((r) => window.setTimeout(r, 12));
  }

  return deviceName;
}
