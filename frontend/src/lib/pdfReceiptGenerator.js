/**
 * Zero-dependency, client-side vector PDF 1.4 generator for 80mm thermal receipts.
 * Builds compliant PDF byte streams that open natively in Acrobat, Chrome, iOS, and Android.
 */

function escapePdfString(str) {
  return (str || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function generateReceiptPdfBytes({
  venueName = 'ZEMEN POS',
  tableName = 'Walk-in',
  serverName = 'Cashier',
  saleId = null,
  items = [],
  subtotal = 0,
  tax = 0,
  total = 0,
  footerText = 'Thank you for dining with us!'
}) {
  const now = new Date();
  const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  // 80mm standard receipt width in PostScript points: 80mm = ~226.77 points
  const pageWidth = 226;
  const itemHeight = items.length * 24;
  const pageHeight = Math.max(380, 240 + itemHeight);

  const leftMargin = 14;
  const rightMargin = 212;
  const usableWidth = rightMargin - leftMargin; // 198 pt

  // Monospace character width: Courier char width is exactly 0.6 * fontSize
  const getCharWidth = (fontSize) => fontSize * 0.6;

  let stream = '';

  const writeText = (text, x, y, font = 'F1', size = 8.5) => {
    stream += `BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfString(text)}) Tj ET\n`;
  };

  const writeCentered = (text, y, font = 'F1', size = 8.5) => {
    const textWidth = text.length * getCharWidth(size);
    const x = Math.max(leftMargin, leftMargin + (usableWidth - textWidth) / 2);
    writeText(text, x, y, font, size);
  };

  const writeRow = (leftText, rightText, y, font = 'F1', size = 8.5) => {
    writeText(leftText, leftMargin, y, font, size);
    const rightWidth = rightText.length * getCharWidth(size);
    const x = rightMargin - rightWidth;
    writeText(rightText, x, y, font, size);
  };

  const drawDashedLine = (y) => {
    stream += `[2 2] 0 d 0.5 w ${leftMargin} ${y.toFixed(2)} m ${rightMargin} ${y.toFixed(2)} l S [] 0 d\n`;
  };

  let curY = pageHeight - 24;

  // 1. Establishment Header
  writeCentered(venueName.toUpperCase(), curY, 'F2', 12);
  curY -= 14;
  writeCentered('HOSPITALITY RECEIPT', curY, 'F2', 8);
  curY -= 11;
  writeCentered('Asmara, Eritrea', curY, 'F1', 7.5);
  curY -= 12;

  drawDashedLine(curY);
  curY -= 12;

  // 2. Metadata Lines
  writeRow('Date:', dateStr, curY, 'F1', 7.5);
  curY -= 11;
  writeRow('Server:', `@${serverName}`, curY, 'F1', 7.5);
  curY -= 11;
  writeRow('Destination:', tableName, curY, 'F2', 7.5);
  if (saleId) {
    curY -= 11;
    writeRow('Receipt #:', `REC-${saleId}`, curY, 'F1', 7.5);
  }
  curY -= 10;

  drawDashedLine(curY);
  curY -= 12;

  // 3. Items Header
  writeRow('ITEM', 'QTY  PRICE   TOTAL', curY, 'F2', 7.5);
  curY -= 11;

  // 4. Line Items
  items.forEach((item) => {
    const qty = parseFloat(item.qty || 1);
    const price = parseFloat(item.price || 0);
    const lineTotal = (qty * price).toFixed(2);
    const qtyPriceStr = `${qty}x @${price.toFixed(2)}`;

    // Truncate long product names to fit gracefully
    const maxChars = 22;
    const nameStr = item.receipt_name.length > maxChars
      ? item.receipt_name.substring(0, maxChars - 2) + '..'
      : item.receipt_name;

    writeText(nameStr, leftMargin, curY, 'F2', 8);
    curY -= 10;

    writeRow(`  ${qtyPriceStr}`, `${lineTotal} Nfk`, curY, 'F1', 7.5);
    curY -= 11;
  });

  curY -= 2;
  drawDashedLine(curY);
  curY -= 14;

  // 5. Totals Section
  writeRow('Subtotal:', `${subtotal.toFixed(2)} Nfk`, curY, 'F1', 8);
  curY -= 11;
  writeRow('Sales Tax (15%):', `${tax.toFixed(2)} Nfk`, curY, 'F1', 8);
  curY -= 14;

  // Bold Grand Total Box
  stream += `0.75 w ${leftMargin} ${(curY - 4).toFixed(2)} ${usableWidth} 18 re S\n`;
  writeText('TOTAL DUE:', leftMargin + 4, curY, 'F2', 9.5);
  const totalStr = `${total.toFixed(2)} Nfk`;
  const totalWidth = totalStr.length * getCharWidth(9.5);
  writeText(totalStr, rightMargin - totalWidth - 4, curY, 'F2', 9.5);
  curY -= 20;

  // 6. Footer Note
  drawDashedLine(curY);
  curY -= 14;
  writeCentered(footerText, curY, 'F1', 7);
  curY -= 10;
  writeCentered('*** THANK YOU FOR VISITING ***', curY, 'F2', 7.5);

  // Build PDF 1.4 Object Structure
  const objects = [];
  const addObject = (content) => {
    objects.push(content);
    return objects.length;
  };

  const objCatalog = addObject(`<< /Type /Catalog /Pages 2 0 R >>`);
  const objPages = addObject(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>`);
  const objPage = addObject(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
    `/Resources << /Font << ` +
    `/F1 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> ` +
    `/F2 << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> ` +
    `>> >> /Contents 4 0 R >>`
  );
  const objContents = addObject(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);

  // Assemble with exact byte offsets for standard xref compliance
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
  const bytes = generateReceiptPdfBytes(receiptData);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const destName = (receiptData.tableName || 'WalkIn').replace(/\s+/g, '_');
  const fileName = `Receipt_${destName}_${Date.now()}.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}