/**
 * Zero-dependency client-side vector PDF 1.4 generator for 80mm thermal receipts and kitchen tickets.
 * Dynamically scales all PDF typography points, line heights, and page bounds according to fontScale.
 * 100% is standard; 80% to 150% produces noticeably smaller or larger PDF receipts.
 */
import { generateUniqueFileName } from './printUtils';

function escapePdfString(str) {
  return (str || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

const getStoredReceiptScale = () => {
  if (typeof localStorage !== 'undefined') {
    const val = localStorage.getItem('receipt_font_scale') || localStorage.getItem('font_scale');
    if (val) {
      const parsed = parseInt(val, 10);
      if (!isNaN(parsed) && parsed >= 70 && parsed <= 150) {
        return parsed;
      }
    }
  }
  return 100;
};

export function generateReceiptPdfBytes({
  venueName = 'ZEMEN POS',
  tableName = 'Walk-in',
  serverName = 'Cashier',
  saleId = null,
  items = [],
  total = 0,
  paidAmount = null,
  changeDue = null,
  paymentMethod = 'Cash',
  footerText = 'Thank you for dining with us!',
  fontScale = null
}) {
  const now = new Date();
  const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  const effectiveScale = fontScale ? parseInt(fontScale, 10) : getStoredReceiptScale();
  const scale = Math.max(70, Math.min(150, effectiveScale || 100)) / 100;

  // 80mm paper width in PostScript points (72 points = 1 inch, 80mm = ~226.77pt)
  const pageWidth = 226;
  const leftMargin = 12;
  const rightMargin = 214;
  const usableWidth = rightMargin - leftMargin;

  // Dynamically calculate required page height based on items and scale
  const estimatedContentHeight = Math.ceil(
    (165 + items.length * 24 + (paidAmount !== null ? 22 : 0) + (saleId ? 11 : 0)) * scale + 35
  );
  const pageHeight = Math.max(Math.ceil(220 * scale), estimatedContentHeight);

  const getCharWidth = (fontSize) => fontSize * 0.58;
  let stream = '';

  const writeText = (text, x, y, font = 'F1', size = 8.5) => {
    stream += `BT /${font} ${size.toFixed(2)} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfString(text)}) Tj ET\n`;
  };

  const writeCentered = (text, y, font = 'F1', size = 8.5) => {
    const textWidth = text.length * getCharWidth(size);
    const x = Math.max(leftMargin, leftMargin + (usableWidth - textWidth) / 2);
    writeText(text, x, y, font, size);
  };

  const writeRow = (leftText, rightText, y, font = 'F1', size = 8.5, rightFont = null) => {
    writeText(leftText, leftMargin, y, font, size);
    const rightWidth = rightText.length * getCharWidth(size);
    const x = rightMargin - rightWidth;
    writeText(rightText, x, y, rightFont || font, size);
  };

  const drawDashedLine = (y) => {
    stream += `[2 2] 0 d 0.5 w ${leftMargin} ${y.toFixed(2)} m ${rightMargin} ${y.toFixed(2)} l S [] 0 d\n`;
  };

  // Font sizes scaled proportionally
  const titleSize = 12 * scale;
  const subSize = 7.5 * scale;
  const metaSize = 7.5 * scale;
  const metaBoldSize = 8.5 * scale;
  const headerSize = 7.5 * scale;
  const itemNameSize = 8.5 * scale;
  const itemDetailSize = 7.5 * scale;
  const totalSize = 9.5 * scale;
  const footerSize = 7 * scale;

  let curY = pageHeight - 16 * scale;

  // Venue Title & Location
  writeCentered(venueName.toUpperCase(), curY, 'F2', titleSize);
  curY -= 13 * scale;
  writeCentered('Asmara, Eritrea', curY, 'F1', subSize);
  curY -= 11 * scale;

  drawDashedLine(curY);
  curY -= 10 * scale;

  // Metadata
  writeRow('Date:', dateStr, curY, 'F1', metaSize);
  curY -= 10 * scale;
  writeRow('Server:', `@${serverName}`, curY, 'F1', metaSize);
  curY -= 10 * scale;

  const rawTable = tableName || 'Walk-in';
  const tableLabel = rawTable.toLowerCase().includes('table') || rawTable.toLowerCase().includes('walk') ? rawTable : `Table ${rawTable}`;
  writeRow('Table #:', tableLabel.toUpperCase(), curY, 'F2', metaBoldSize);
  curY -= 10 * scale;

  if (saleId) {
    writeRow('Order #:', `#${saleId}`, curY, 'F1', metaSize);
    curY -= 10 * scale;
  }

  writeRow('Payment:', paymentMethod.toUpperCase(), curY, 'F1', metaSize);
  curY -= 9 * scale;

  drawDashedLine(curY);
  curY -= 10 * scale;

  // Header
  writeRow('ITEM', 'QTY   PRICE   TOTAL', curY, 'F2', headerSize);
  curY -= 10 * scale;

  // Items
  items.forEach((item) => {
    const qty = parseFloat(item.qty || 1);
    const price = parseFloat(item.price || item.unit_price || 0);
    const lineTotal = (qty * price).toFixed(2);
    const itemName = item.receipt_name || item.name;

    const maxChars = Math.max(16, Math.floor(usableWidth / getCharWidth(itemNameSize)) - 2);
    const nameStr = itemName.length > maxChars ? itemName.substring(0, maxChars - 2) + '..' : itemName;

    writeText(nameStr, leftMargin, curY, 'F2', itemNameSize);
    curY -= 9 * scale;

    writeRow(`  ${qty}x @${price.toFixed(2)}`, `${lineTotal} Nfk`, curY, 'F1', itemDetailSize);
    curY -= 10 * scale;
  });

  drawDashedLine(curY);
  curY -= 12 * scale;

  // Total Due Box
  const boxHeight = 16 * scale;
  stream += `0.75 w ${leftMargin} ${(curY - 3 * scale).toFixed(2)} ${usableWidth} ${boxHeight.toFixed(2)} re S\n`;
  writeText('TOTAL DUE:', leftMargin + 4, curY, 'F2', totalSize);
  const totalStr = `${total.toFixed(2)} Nfk`;
  const totalWidth = totalStr.length * getCharWidth(totalSize);
  writeText(totalStr, rightMargin - totalWidth - 4, curY, 'F2', totalSize);
  curY -= 18 * scale;

  // Tendered & Change (if present)
  if (paidAmount !== null && paidAmount !== undefined) {
    writeRow('Tendered:', `${parseFloat(paidAmount).toFixed(2)} Nfk`, curY, 'F1', metaSize);
    curY -= 10 * scale;
  }
  if (changeDue !== null && changeDue !== undefined && parseFloat(changeDue) >= 0) {
    writeRow('Change Due:', `${parseFloat(changeDue).toFixed(2)} Nfk`, curY, 'F2', metaBoldSize);
    curY -= 10 * scale;
  }

  drawDashedLine(curY);
  curY -= 11 * scale;

  // Footer Message
  writeCentered(footerText, curY, 'F1', footerSize);
  curY -= 9 * scale;
  writeCentered('*** THANK YOU & COME AGAIN ***', curY, 'F2', subSize);

  const objects = [];
  const addObject = (content) => {
    objects.push(content);
    return objects.length;
  };

  addObject(`<< /Type /Catalog /Pages 2 0 R >>`);
  addObject(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>`);
  addObject(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
    `/Resources << /Font << ` +
    `/F1 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> ` +
    `/F2 << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> ` +
    `>> >> /Contents 4 0 R >>`
  );
  addObject(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);

  let body = `%PDF-1.4\n%âãÏÓ\n`;
  const xrefOffsets = [];

  for (let i = 0; i < objects.length; i++) {
    xrefOffsets.push(body.length);
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const startXref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += `0000000000 65535 f \n`;

  for (let i = 0; i < xrefOffsets.length; i++) {
    body += `${xrefOffsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }

  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  return new TextEncoder().encode(body);
}

export function generateKitchenTicketPdfBytes({
  venueName = 'ZEMEN POS',
  stationName = 'MAIN KITCHEN',
  tableName = 'Table',
  serverName = 'Staff',
  items = [],
  fontScale = null
}) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const effectiveScale = fontScale ? parseInt(fontScale, 10) : getStoredReceiptScale();
  const scale = Math.max(70, Math.min(150, effectiveScale || 100)) / 100;

  const pageWidth = 226;
  const leftMargin = 12;
  const rightMargin = 214;
  const usableWidth = rightMargin - leftMargin;

  const pageHeight = Math.max(Math.ceil(200 * scale), Math.ceil((120 + items.length * 20) * scale));

  const getCharWidth = (fontSize) => fontSize * 0.58;
  let stream = '';

  const writeText = (text, x, y, font = 'F1', size = 8.5) => {
    stream += `BT /${font} ${size.toFixed(2)} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfString(text)}) Tj ET\n`;
  };

  const writeCentered = (text, y, font = 'F1', size = 8.5) => {
    const textWidth = text.length * getCharWidth(size);
    const x = Math.max(leftMargin, leftMargin + (usableWidth - textWidth) / 2);
    writeText(text, x, y, font, size);
  };

  const drawLine = (y, lineWidth = 1) => {
    stream += `${lineWidth} w ${leftMargin} ${y.toFixed(2)} m ${rightMargin} ${y.toFixed(2)} l S\n`;
  };

  let curY = pageHeight - 16 * scale;

  writeCentered(`*** ${stationName.toUpperCase()} ***`, curY, 'F2', 12 * scale);
  curY -= 12 * scale;
  writeCentered('KITCHEN ORDER TICKET (KOT)', curY, 'F1', 7.5 * scale);
  curY -= 10 * scale;
  drawLine(curY, 1.5);
  curY -= 14 * scale;

  const cleanTable = tableName ? (tableName.toLowerCase().includes('table') || tableName.toLowerCase().includes('walk') ? tableName : `Table ${tableName}`) : 'Walk-in';
  writeCentered(cleanTable.toUpperCase(), curY, 'F2', 14 * scale);
  curY -= 12 * scale;
  writeCentered(`Server: @${serverName} • Time: ${timeStr}`, curY, 'F1', 8 * scale);
  curY -= 10 * scale;
  drawLine(curY, 1);
  curY -= 14 * scale;

  items.forEach((item) => {
    const qty = item.qty || 1;
    const name = item.name || item.product_name || item.receipt_name;
    writeText(`[ ${qty} ] ${name}`, leftMargin, curY, 'F2', 10 * scale);
    curY -= 16 * scale;
  });

  drawLine(curY, 0.5);
  curY -= 14 * scale;
  writeCentered('*** PREPARATION COPY ***', curY, 'F2', 8 * scale);

  const objects = [];
  const addObject = (content) => {
    objects.push(content);
    return objects.length;
  };

  addObject(`<< /Type /Catalog /Pages 2 0 R >>`);
  addObject(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>`);
  addObject(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
    `/Resources << /Font << ` +
    `/F1 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> ` +
    `/F2 << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> ` +
    `>> >> /Contents 4 0 R >>`
  );
  addObject(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);

  let body = `%PDF-1.4\n%âãÏÓ\n`;
  const xrefOffsets = [];

  for (let i = 0; i < objects.length; i++) {
    xrefOffsets.push(body.length);
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const startXref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += `0000000000 65535 f \n`;

  for (let i = 0; i < xrefOffsets.length; i++) {
    body += `${xrefOffsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }

  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  return new TextEncoder().encode(body);
}

export function downloadReceiptPdf(receiptData) {
  const effectiveData = {
    ...receiptData,
    fontScale: receiptData.fontScale || receiptData.receiptFontScale || getStoredReceiptScale()
  };
  const bytes = generateReceiptPdfBytes(effectiveData);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const destName = (receiptData.tableName || 'WalkIn').replace(/\s+/g, '_');
  const fileName = generateUniqueFileName(`Receipt_${destName}`);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}