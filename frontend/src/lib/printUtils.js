/**
 * Standalone printing & PDF engine supporting dual formats:
 * 1. printReceipt: Compact 80mm continuous thermal receipt format with 4-sided margins.
 *    Proportionally scales typography according to the configured fontScale percentage.
 * 2. printReport: Standard A4 portrait format with 15mm executive document margins for management reports.
 */

export function getUniqueFileTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const timeStr = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${dateStr}_${timeStr}_${rand}`;
}

export function generateUniqueFileName(prefix, extension = 'pdf') {
  const cleanPrefix = (prefix || 'Document').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ts = getUniqueFileTimestamp();
  return `${cleanPrefix}_${ts}.${extension}`;
}

/**
 * Prints compact 80mm thermal receipts (Customer Receipt, Table Settlement, Kitchen KOT, Server Slip).
 * Scales iframe typography dynamically according to fontScale percentage.
 */
export function printReceipt(title, htmlContent, fontScale = 100) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '80mm';
  iframe.style.height = '600px';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const cleanTitle = (title || 'Receipt').replace(/[^a-zA-Z0-9_-]/g, '_');
  const scaleRatio = (fontScale || 100) / 100;
  const baseFontSize = (11 * scaleRatio).toFixed(1);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>${cleanTitle}</title>
        <style id="page-style">
          @page {
            size: 80mm 200mm;
            margin: 0;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
            font-size: ${baseFontSize}px !important;
            box-sizing: border-box;
            width: 72mm;
          }
          * {
            box-sizing: border-box;
            color: #000000 !important;
            background: transparent !important;
          }
        </style>
      </head>
      <body>
        <div id="receipt-container" style="width: 72mm; max-width: 72mm; margin: 0 auto; padding: 2mm 4mm 6mm 4mm;">
          ${htmlContent}
        </div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      const container = doc.getElementById('receipt-container');
      const scrollHeightPx = container ? container.scrollHeight : doc.body.scrollHeight;

      // Convert pixel height to millimeters (1px ≈ 0.264583 mm) and pad for tear line
      const heightMm = Math.max(45, Math.ceil(scrollHeightPx * 0.264583) + 8);

      const styleEl = doc.getElementById('page-style');
      if (styleEl) {
        styleEl.innerHTML = `
          @page {
            size: 80mm ${heightMm}mm !important;
            margin: 0 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 72mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
            font-size: ${baseFontSize}px !important;
          }
          * {
            box-sizing: border-box !important;
            color: #000000 !important;
            background: transparent !important;
          }
        `;
      }

      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (e) {
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  }, 250);
}

/**
 * Prints managerial reports in standard A4 portrait format (Z-Reports, Table History, Product Audits).
 */
export function printReport(title, htmlContent) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '210mm';
  iframe.style.height = '297mm';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const cleanTitle = (title || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_');

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>${cleanTitle}</title>
        <style>
          @page {
            size: A4 portrait !important;
            margin: 12mm 15mm 15mm 15mm !important;
          }
          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            background: #ffffff;
            color: #111827;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-size: 12px;
            line-height: 1.45;
            box-sizing: border-box;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        </style>
      </head>
      <body>
        <div style="width: 100%; max-width: 180mm; margin: 0 auto;">
          ${htmlContent}
        </div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 2500);
  }, 300);
}