export interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options: {
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{
    name: string;
    createWritable: () => Promise<{ write: (data: string | Blob) => Promise<void>; close: () => Promise<void> }>;
  }>;
}

export type FileSaveOutcome =
  | { status: 'SAVED'; fileName: string }
  | { status: 'DOWNLOAD_STARTED'; fileName: string };

/** 去掉在 Windows 上非法的文件名字符，避免建议文件名被浏览器截断 */
export function safeFileName(name: string, extension = 'json'): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '-').trim();
  return `${cleaned === '' ? 'trade-cost' : cleaned}.${extension}`;
}

export function downloadText(fileName: string, text: string, mime = 'application/json'): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function saveTextOrDownload(options: {
  suggestedName: string;
  text: string;
  mime: string;
  description: string;
  extension: string;
}): Promise<FileSaveOutcome> {
  const picker = (window as SaveFilePickerWindow).showSaveFilePicker;
  if (picker !== undefined) {
    const handle = await picker.call(window, {
      suggestedName: options.suggestedName,
      types: [{ description: options.description, accept: { [options.mime]: [options.extension] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(options.text);
    await writable.close();
    return { status: 'SAVED', fileName: handle.name };
  }
  downloadText(options.suggestedName, options.text, options.mime);
  return { status: 'DOWNLOAD_STARTED', fileName: options.suggestedName };
}

export async function saveBlobOrDownload(options: {
  suggestedName: string;
  blob: Blob;
  mime: string;
  description: string;
  extension: string;
}): Promise<FileSaveOutcome> {
  const picker = (window as SaveFilePickerWindow).showSaveFilePicker;
  if (picker !== undefined) {
    const handle = await picker.call(window, {
      suggestedName: options.suggestedName,
      types: [{ description: options.description, accept: { [options.mime]: [options.extension] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(options.blob);
    await writable.close();
    return { status: 'SAVED', fileName: handle.name };
  }
  downloadBlob(options.suggestedName, options.blob);
  return { status: 'DOWNLOAD_STARTED', fileName: options.suggestedName };
}

export async function writeBillFile(
  name: string,
  text: string,
  mime: string,
): Promise<'SAVED' | 'DOWNLOAD_STARTED'> {
  const description =
    name === 'COCUDTT-recent-projects-internal.json'
      ? '内部最近项目缓存原文'
      : name.endsWith('container-cost-pair.json')
        ? '项目账单配对文件'
        : '独立账单文件';
  const result = await saveTextOrDownload({
    suggestedName: name,
    text,
    mime,
    description,
    extension: '.json',
  });
  return result.status;
}

export async function writeFeeTaxFile(
  name: string,
  data: string | Uint8Array<ArrayBuffer>,
  mime: string,
): Promise<'SAVED' | 'DOWNLOAD_STARTED'> {
  const blob = new Blob([data], { type: mime });
  const extension = '.' + name.split('.').pop()!;
  const result = await saveBlobOrDownload({
    suggestedName: name,
    blob,
    mime,
    description: '内部成分附件与恢复资料',
    extension,
  });
  return result.status;
}
