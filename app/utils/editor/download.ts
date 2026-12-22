export function downloadFile(href: string, name = '') {
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  try {
    downloadFile(url, name);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
