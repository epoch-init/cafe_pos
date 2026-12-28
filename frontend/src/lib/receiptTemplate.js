/**
 * Universal Template Generator:
 * All prices are tax-inclusive; tax line removed as requested.
 * 'Hospitality Terminal' header removed as requested.
 * Table Number is formatted prominently on both Customer Receipts and Kitchen Order Tickets (KOT).
 * Font size scales dynamically according to fontScale (100% is standard base size).
 * Supports single order numbers across multiple table rounds: 'ORDER #X (Round N)'.
 * All printed templates strictly use English names regardless of UI language selection.
 */

export function generateCustomerReceiptHtml({
  venueName = 'ZEMEN POS',
  receiptTitle = 'CUSTOMER RECEIPT',
  orderNumber = null,
  tableName = 'Walk-in',
  serverName = 'Cashier',
  items = [],
  total = 0,
  paidAmount = null,
  changeDue = null,
  paymentMethod = 'Cash',
  footerText = 'Thank you for dining with us!',
  fontScale = 100
}) {
  const now = new Date();
  const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  const scaleRatio = (fontScale || 100) / 100;
  const baseFontSize = (11 * scaleRatio).toFixed(1);
  const headerFontSize = (14 * scaleRatio).toFixed(1);
  const subFontSize = (9.5 * scaleRatio).toFixed(1);
  const totalFontSize = (13 * scaleRatio).toFixed(1);

  const itemsHtml = items.map(item => {
    const qty = parseFloat(item.qty || 1);
    const price = parseFloat(item.price || item.unit_price || 0);
    const lineTotal = (qty * price).toFixed(2);
    const variant = item.variant_name || item.variant || item.portion_name;
    let displayName = item.receipt_name || item.name || item.product_name || "Item";
    if (variant && !displayName.includes(`(${variant})`)) {
      displayName = `${displayName} (${variant})`;
    }

    return `
      <div style="margin-bottom: 5px; padding: 0 1mm;">
        <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: ${baseFontSize}px;">
          <span>${qty}x ${displayName}</span>
          <span style="font-family: monospace;">${lineTotal} Nfk</span>
        </div>
        <div style="font-size: ${subFontSize}px; color: #444; padding-left: 10px;">
          @ ${price.toFixed(2)} Nfk each
        </div>
      </div>
    `;
  }).join('');

  const cleanTableDisplay = tableName ? (tableName.toLowerCase().includes('table') || tableName.toLowerCase().includes('walk') ? tableName : `Table ${tableName}`) : 'Walk-in';

  return `
    <div style="width: 72mm; max-width: 72mm; margin: 0 auto; padding: 2mm 4mm 10mm 4mm; box-sizing: border-box; font-family: ui-monospace, Menlo, Monaco, Consolas, monospace; color: #000; font-size: ${baseFontSize}px; line-height: 1.35;">
      
      <!-- Establishment Header -->
      <div style="text-align: center; padding-bottom: 8px; border-bottom: 2px dashed #000;">
        <h1 style="font-size: ${headerFontSize}px; font-weight: 900; margin: 0 0 2px 0; letter-spacing: 1.5px;">${venueName.toUpperCase()}</h1>
        <p style="font-size: ${subFontSize}px; margin: 2px 0 0 0; color: #333;">Asmara, Eritrea</p>
      </div>

      <!-- Receipt Title -->
      <div style="text-align: center; padding: 6px 0; border-bottom: 1px dashed #000; font-weight: bold; font-size: ${subFontSize}px; letter-spacing: 1px;">
        *** ${receiptTitle} ***
      </div>

      <!-- Metadata Lines with Prominent Table # -->
      <div style="padding: 6px 1mm; border-bottom: 1px dashed #000; font-size: ${subFontSize}px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
          <span>Date:</span><span>${dateStr}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
          <span>Server:</span><span style="font-weight: bold;">@${serverName}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 2px; font-size: ${baseFontSize}px;">
          <span>Table #:</span><span style="font-weight: 900; text-transform: uppercase;">${cleanTableDisplay}</span>
        </div>
        ${orderNumber ? `
          <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
            <span>Order #:</span><span style="font-weight: bold;">#${orderNumber}</span>
          </div>
        ` : ''}
        ${paymentMethod ? `
          <div style="display: flex; justify-content: space-between;">
            <span>Payment:</span><span style="text-transform: uppercase;">${paymentMethod}</span>
          </div>
        ` : ''}
      </div>

      <!-- Table Header -->
      <div style="padding: 6px 1mm 4px 1mm; display: flex; justify-content: space-between; font-weight: bold; font-size: ${subFontSize}px; border-bottom: 1px solid #000;">
        <span>QTY  ITEM DESCRIPTION</span>
        <span>TOTAL</span>
      </div>

      <!-- Items Section -->
      <div style="padding: 6px 0; border-bottom: 1px dashed #000;">
        ${itemsHtml || '<div style="text-align:center; padding: 4px;">No items</div>'}
      </div>

      <!-- Financial Totals -->
      <div style="padding: 6px 1mm; font-size: ${baseFontSize}px;">
        <div style="border: 1.5px solid #000; padding: 6px; margin: 4px 0; display: flex; justify-content: space-between; font-size: ${totalFontSize}px; font-weight: 900;">
          <span>TOTAL DUE:</span>
          <span>${parseFloat(total).toFixed(2)} Nfk</span>
        </div>

        ${paidAmount !== null && paidAmount !== undefined ? `
          <div style="display: flex; justify-content: space-between; margin-top: 4px; font-size: ${subFontSize}px;">
            <span>Tendered:</span>
            <span>${parseFloat(paidAmount).toFixed(2)} Nfk</span>
          </div>
        ` : ''}
        ${changeDue !== null && changeDue !== undefined ? `
          <div style="display: flex; justify-content: space-between; font-size: ${subFontSize}px; font-weight: bold;">
            <span>Change Due:</span>
            <span>${parseFloat(changeDue).toFixed(2)} Nfk</span>
          </div>
        ` : ''}
      </div>

      <!-- Footer -->
      <div style="text-align: center; border-top: 2px dashed #000; padding-top: 8px; margin-top: 6px; padding-bottom: 12mm; font-size: ${subFontSize}px;">
        <p style="margin: 0 0 3px 0; font-family: sans-serif;">${footerText}</p>
        <p style="font-weight: bold; margin: 0; letter-spacing: 1px;">*** THANK YOU & COME AGAIN ***</p>
      </div>

    </div>
  `;
}

export function generateKitchenTicketHtml({
  venueName = 'ZEMEN POS',
  stationName = 'MAIN KITCHEN',
  tableName = '',
  serverName = 'Staff',
  orderId = null,
  roundNumber = null,
  items = [],
  printPrices = true,
  fontScale = 100
}) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const scaleRatio = (fontScale || 100) / 100;
  const itemFontSize = (14 * scaleRatio).toFixed(1);
  const titleFontSize = (16 * scaleRatio).toFixed(1);
  const orderFontSize = (17 * scaleRatio).toFixed(1);
  const tableFontSize = (18 * scaleRatio).toFixed(1);
  const subFontSize = (9.5 * scaleRatio).toFixed(1);
  const totalFontSize = (14 * scaleRatio).toFixed(1);

  let cleanStation = (stationName || '').trim();
  if (!cleanStation || cleanStation.toLowerCase().includes('general prep')) {
    cleanStation = venueName;
  }

  const rawTable = tableName || "Walk-in";
  const cleanTableDisplay = rawTable.toLowerCase().includes('table') || rawTable.toLowerCase().includes('walk') ? rawTable : `Table ${rawTable}`;

  let roundTotal = 0.0;
  const itemsHtml = items.map(item => {
    const qty = parseFloat(item.qty || 1);
    const price = parseFloat(item.price || item.unit_price || 0);
    const lineTotal = qty * price;
    roundTotal += lineTotal;

    const variant = item.variant_name || item.variant || item.portion_name;
    let displayName = item.receipt_name || item.name || item.product_name || "Item";
    if (variant && !displayName.includes(`(${variant})`)) {
      displayName = `${displayName} (${variant})`;
    }

    return `
      <div style="padding: 6px 1mm; border-bottom: 1px dashed #000;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: ${itemFontSize}px; font-weight: 900; letter-spacing: 0.5px;">
            [ ${qty} ] ${displayName}
          </span>
          ${printPrices && price > 0 ? `
            <span style="font-size: ${itemFontSize}px; font-weight: 900; font-family: monospace;">
              ${lineTotal.toFixed(2)} Nfk
            </span>
          ` : ''}
        </div>
        ${printPrices && price > 0 ? `
          <div style="font-size: ${subFontSize}px; color: #333; padding-left: 14px; margin-top: 2px;">
            @ ${price.toFixed(2)} Nfk each
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  return `
    <div style="width: 72mm; max-width: 72mm; margin: 0 auto; padding: 2mm 4mm 10mm 4mm; box-sizing: border-box; font-family: ui-monospace, Menlo, Monaco, Consolas, monospace; color: #000; line-height: 1.35;">
      
      <!-- Station Header -->
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px;">
        <h1 style="font-size: ${titleFontSize}px; font-weight: 900; margin: 0; letter-spacing: 1px;">*** ${cleanStation.toUpperCase()} ***</h1>
        <p style="font-size: ${subFontSize}px; margin: 2px 0 0 0; text-transform: uppercase;">KITCHEN ORDER TICKET (KOT)</p>
      </div>

      <!-- Order # and Prominent Table Number Banner -->
      <div style="border-bottom: 2px solid #000; padding: 6px 0; margin-bottom: 4px; text-align: center;">
        <div style="font-size: ${orderFontSize}px; font-weight: 900; color: #000; margin: 1px 0; letter-spacing: 1px;">
          ORDER #${orderId || '—'}${roundNumber && parseInt(roundNumber) > 1 ? ` (Round ${roundNumber})` : ''}
        </div>
        <div style="font-size: ${tableFontSize}px; font-weight: 900; color: #000; margin: 2px 0; text-transform: uppercase;">
          ${cleanTableDisplay.toUpperCase()}
        </div>
        <div style="font-size: ${subFontSize}px; margin-top: 2px;">
          Server: <strong>@${serverName}</strong> • Time: <strong>${timeStr}</strong>
        </div>
      </div>

      <!-- Prep Items Checklist -->
      <div style="margin: 4px 0;">
        ${itemsHtml || '<div style="text-align: center; padding: 8px;">No prep items</div>'}
      </div>

      <!-- Round Total Box on KOT -->
      ${printPrices && roundTotal > 0 ? `
        <div style="padding: 8px 1mm 4px 1mm; border-top: 1px solid #000; border-bottom: 2px solid #000; margin-top: 6px; display: flex; justify-content: space-between; align-items: center; font-weight: 900; font-size: ${totalFontSize}px;">
          <span>ROUND TOTAL:</span>
          <span style="font-family: monospace;">${roundTotal.toFixed(2)} Nfk</span>
        </div>
      ` : ''}

      <!-- Ticket Bottom -->
      <div style="text-align: center; border-top: 2px dashed #000; padding-top: 6px; margin-top: 6px; padding-bottom: 10mm; font-size: ${subFontSize}px; font-weight: bold;">
        *** PREPARATION COPY ***
      </div>

    </div>
  `;
}

export function generateThermalZReportPreviewHtml({
  venueName = 'Zemen Lounge',
  zReportData = null,
  printedBy = 'Admin',
  fontScale = 100
}) {
  if (!zReportData) return '';
  const now = new Date();
  const f = zReportData.financials || {};
  const emp = zReportData.employee;
  const scopeStr = emp ? `@${emp.username} (${emp.role?.toUpperCase()})` : 'TOTAL VENUE AGGREGATE';

  const scaleRatio = (fontScale || 100) / 100;
  const baseFontSize = (11 * scaleRatio).toFixed(1);
  const headerFontSize = (14 * scaleRatio).toFixed(1);
  const subFontSize = (9.5 * scaleRatio).toFixed(1);
  const totalFontSize = (12 * scaleRatio).toFixed(1);

  const formatRow = (left, right) => {
    return `<div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
      <span>${left}</span>
      <span style="font-weight: bold; font-family: monospace;">${right}</span>
    </div>`;
  };

  const sortedItems = [...(zReportData.items_sold || [])].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '')
  );

  const voidedOrders = zReportData.voided_orders || [];

  return `
    <div style="width: 72mm; max-width: 72mm; margin: 0 auto; padding: 2mm 3mm 10mm 3mm; box-sizing: border-box; font-family: ui-monospace, Menlo, Monaco, Consolas, monospace; color: #000; font-size: ${baseFontSize}px; line-height: 1.35;">
      
      <!-- Header -->
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px;">
        <h1 style="font-size: ${headerFontSize}px; font-weight: 900; margin: 0 0 2px 0; letter-spacing: 1px;">${venueName.toUpperCase()}</h1>
        <div style="font-size: ${subFontSize}px; font-weight: bold;">Z-REPORT (SHIFT FINANCIAL AUDIT)</div>
      </div>

      <!-- Scope / Details -->
      <div style="border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px; font-size: ${subFontSize}px;">
        <div>Shift: #${zReportData.shift_id} (${zReportData.shift_name})</div>
        <div>Opened: ${new Date(zReportData.opened_at).toLocaleString()}</div>
        <div>Printed: ${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} by @${printedBy}</div>
        <div>Scope: <strong>${scopeStr}</strong></div>
      </div>

      <!-- Financial Totals -->
      <div style="border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px;">
        ${formatRow('Gross Sales:', `${parseFloat(f.gross_sales || 0).toFixed(2)} Nfk`)}
        ${parseFloat(f.voids || 0) > 0 ? formatRow('Voids / Deductions:', `-${parseFloat(f.voids).toFixed(2)} Nfk`) : ''}
        ${formatRow('Net Sales:', `${parseFloat(f.net_sales || 0).toFixed(2)} Nfk`)}
        ${parseFloat(f.expenses || 0) > 0 ? formatRow('Logged Expenses:', `-${parseFloat(f.expenses).toFixed(2)} Nfk`) : ''}
        <div style="border-top: 1px solid #000; margin-top: 4px; padding-top: 4px; font-size: ${totalFontSize}px; font-weight: 900;">
          ${formatRow('EXPECTED DRAWER:', `${parseFloat(f.expected_drawer || 0).toFixed(2)} Nfk`)}
        </div>
      </div>

      <!-- Items Sold (Alphabetical English Only) -->
      <div style="border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px;">
        <div style="text-align: center; font-weight: bold; font-size: ${subFontSize}px; margin-bottom: 4px;">-- ITEMS SOLD (ALPHABETICAL) --</div>
        <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: ${subFontSize}px; border-bottom: 1px solid #000; margin-bottom: 4px; padding-bottom: 2px;">
          <span>QTY  ITEM</span>
          <span>TOTAL</span>
        </div>
        ${sortedItems.map(item => `
          <div style="display: flex; justify-content: space-between; margin-bottom: 2px; font-size: ${subFontSize}px;">
            <span style="max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.quantity}x ${item.name}</span>
            <span style="font-family: monospace;">${parseFloat(item.total_price).toFixed(2)} Nfk</span>
          </div>
        `).join('') || '<div style="text-align: center; font-size: 10px;">No items sold</div>'}
      </div>

      <!-- Voided Orders Section -->
      ${voidedOrders.length > 0 ? `
        <div style="border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px;">
          <div style="text-align: center; font-weight: bold; font-size: ${subFontSize}px; margin-bottom: 4px;">-- VOIDED ORDERS INSPECTION --</div>
          ${voidedOrders.map(v => `
            <div style="margin-bottom: 3px; font-size: ${subFontSize}px;">
              <div style="display: flex; justify-content: space-between; font-weight: bold;">
                <span>Order #${v.id} (@${v.server})</span>
                <span style="font-family: monospace;">-${parseFloat(v.amount).toFixed(2)} Nfk</span>
              </div>
              <div style="font-size: 9px; color: #444; padding-left: 6px;">Reason: ${v.reason || 'Unspecified'}</div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <!-- Footer -->
      <div style="text-align: center; font-size: ${subFontSize}px; font-weight: bold; padding-top: 4px;">
        *** END OF SHIFT Z-REPORT ***
      </div>

    </div>
  `;
}

export function generateZReportA4Html({
  venueName = 'Zemen Lounge',
  zReportData = null,
  userName = 'Admin'
}) {
  if (!zReportData) return '';
  const now = new Date();
  const f = zReportData.financials || {};
  const isAllStaff = !zReportData.employee;
  const scopeTitle = isAllStaff ? 'TOTAL VENUE AGGREGATE' : `@${zReportData.employee.username} (${zReportData.employee.role.toUpperCase()})`;

  const sortedItems = [...(zReportData.items_sold || [])].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '')
  );

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; line-height: 1.5;">
      
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e5e7eb; padding-bottom: 16px; margin-bottom: 20px;">
        <div>
          <h1 style="font-size: 24px; font-weight: 900; margin: 0; color: #111827;">${venueName.toUpperCase()}</h1>
          <p style="font-size: 12px; color: #6b7280; margin: 2px 0 0 0;">Asmara, Eritrea • Official Financial & Operational Shift Statement</p>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 16px; font-weight: 800; color: #f97316;">SHIFT Z-REPORT #${zReportData.shift_id}</div>
          <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">Generated: ${now.toLocaleDateString()} ${now.toLocaleTimeString()}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; background: #f9fafb; padding: 12px 16px; border-radius: 12px; border: 1px solid #e5e7eb; margin-bottom: 24px; font-size: 11px;">
        <div><span style="color: #6b7280; display: block;">Shift Name:</span><strong>${zReportData.shift_name}</strong></div>
        <div><span style="color: #6b7280; display: block;">Audit Scope:</span><strong style="color: #f97316;">${scopeTitle}</strong></div>
        <div><span style="color: #6b7280; display: block;">Shift Opened:</span><strong>${new Date(zReportData.opened_at).toLocaleString()}</strong></div>
        <div><span style="color: #6b7280; display: block;">Shift Status:</span><strong>${zReportData.is_active ? '● ACTIVE' : 'CLOSED'}</strong></div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px;">
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Gross Sales</div>
          <div style="font-size: 18px; font-weight: 900; color: #111827; margin-top: 4px;">$${f.gross_sales?.toFixed(2)} Nfk</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Comps & Voids</div>
          <div style="font-size: 18px; font-weight: 900; color: #ef4444; margin-top: 4px;">-$${f.voids?.toFixed(2)} Nfk</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Net Revenue</div>
          <div style="font-size: 18px; font-weight: 900; color: #10b981; margin-top: 4px;">$${f.net_sales?.toFixed(2)} Nfk</div>
        </div>
        <div style="border: 2px solid #f97316; border-radius: 12px; padding: 12px; background: #fffaf5;">
          <div style="font-size: 10px; color: #ea580c; font-weight: 700; text-transform: uppercase;">Expected Cash Drawer</div>
          <div style="font-size: 18px; font-weight: 900; color: #ea580c; margin-top: 4px;">$${f.expected_drawer?.toFixed(2)} Nfk</div>
        </div>
      </div>

      <div style="margin-bottom: 24px;">
        <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin-bottom: 8px; color: #374151;">
          Alphabetical Items Sold Breakdown (${sortedItems.length})
        </h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #f3f4f6; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-align: left;">
              <th style="padding: 8px 10px;">Item Description</th>
              <th style="padding: 8px 10px; text-align: right;">Unit Price</th>
              <th style="padding: 8px 10px; text-align: right;">Quantity Sold</th>
              <th style="padding: 8px 10px; text-align: right;">Total (Nfk)</th>
            </tr>
          </thead>
          <tbody>
            ${sortedItems.map(item => `
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 7px 10px; font-weight: 600;">${item.name}</td>
                <td style="padding: 7px 10px; text-align: right; color: #6b7280;">$${item.unit_price?.toFixed(2)}</td>
                <td style="padding: 7px 10px; text-align: right; font-weight: 700;">${item.quantity}</td>
                <td style="padding: 7px 10px; text-align: right; font-weight: 800; color: #f97316;">$${item.total_price?.toFixed(2)} Nfk</td>
              </tr>
            `).join('') || '<tr><td colspan="4" style="text-align: center; padding: 12px; color: #6b7280;">No products sold in this scope.</td></tr>'}
          </tbody>
        </table>
      </div>

      <!-- AUDITOR INSPECTION: VOIDED ORDERS SECTION -->
      <div style="margin-bottom: 24px; border: 1.5px solid #ef4444; border-radius: 12px; padding: 14px; background: #fffcfc;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin: 0; color: #b91c1c;">
            📋 Auditor Inspection: Voided Orders (${zReportData.voided_orders?.length || 0})
          </h3>
          <span style="font-size: 10px; color: #b91c1c; font-weight: bold;">Cross-reference against surrendered kitchen chits</span>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #fee2e2; border-top: 1px solid #f87171; border-bottom: 1px solid #f87171; text-align: left;">
              <th style="padding: 6px 8px; width: 60px; text-align: center;">Chit [✓]</th>
              <th style="padding: 6px 8px;">Order #</th>
              <th style="padding: 6px 8px;">Server</th>
              <th style="padding: 6px 8px;">Destination</th>
              <th style="padding: 6px 8px;">Stated Void Reason</th>
              <th style="padding: 6px 8px; text-align: right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(zReportData.voided_orders || []).map(v => `
              <tr style="border-bottom: 1px solid #fecaca;">
                <td style="padding: 6px 8px; text-align: center; font-family: monospace; font-size: 13px;">[ &nbsp; ]</td>
                <td style="padding: 6px 8px; font-weight: bold;">#${v.id}</td>
                <td style="padding: 6px 8px;">@${v.server}</td>
                <td style="padding: 6px 8px; font-weight: 600;">${v.destination}</td>
                <td style="padding: 6px 8px; color: #4b5563;">${v.reason}</td>
                <td style="padding: 6px 8px; text-align: right; font-weight: bold; color: #dc2626;">-$${v.amount?.toFixed(2)} Nfk</td>
              </tr>
            `).join('') || '<tr><td colspan="6" style="text-align: center; padding: 10px; color: #15803d; font-weight: bold;">No voided orders recorded in this shift.</td></tr>'}
          </tbody>
        </table>
      </div>

      <!-- Audit Signatures -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 36px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 11px;">
        <div>
          <div style="color: #6b7280; margin-bottom: 26px;">Audit Reconciled By: <strong>@${userName}</strong></div>
          <div style="border-top: 1px solid #9ca3af; width: 85%; padding-top: 4px; color: #6b7280;">Auditor / General Manager Signature</div>
        </div>
        <div>
          <div style="color: #6b7280; margin-bottom: 26px;">Physical Paper Chits Verified:</div>
          <div style="border-top: 1px solid #9ca3af; width: 85%; padding-top: 4px; color: #6b7280;">Surrendered Chits Match Total Voids</div>
        </div>
      </div>

    </div>
  `;
}

export function generateProductAuditA4Html({
  venueName = 'Zemen Lounge',
  reportData = null,
  dateRange = {}
}) {
  if (!reportData) return '';
  const now = new Date();
  const prod = reportData.product || {};
  const sum = reportData.summary || {};
  const variants = reportData.variant_breakdown || [];
  const sales = reportData.recent_sales || [];

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; line-height: 1.5;">
      
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e5e7eb; padding-bottom: 16px; margin-bottom: 20px;">
        <div>
          <h1 style="font-size: 24px; font-weight: 900; margin: 0; color: #111827;">${(venueName || 'Zemen POS').toUpperCase()}</h1>
          <p style="font-size: 12px; color: #6b7280; margin: 2px 0 0 0;">Product Inventory & Sales Audit Statement</p>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 16px; font-weight: 800; color: #f97316;">${prod.name || 'Product'}</div>
          <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">Period: ${dateRange.start_date || '—'} → ${dateRange.end_date || '—'}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px;">
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Inventory Remaining</div>
          <div style="font-size: 18px; font-weight: 900; color: ${prod.is_low_stock ? '#ef4444' : '#10b981'}; margin-top: 4px;">
            ${Number(sum.current_stock || 0).toFixed(2)} units
          </div>
          ${prod.is_low_stock ? '<span style="font-size: 9px; color: #ef4444; font-weight: bold;">⚠️ Low Stock Alert</span>' : ''}
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Quantity Sold</div>
          <div style="font-size: 18px; font-weight: 900; color: #111827; margin-top: 4px;">${sum.total_quantity_sold || 0} portions</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Gross Revenue</div>
          <div style="font-size: 18px; font-weight: 900; color: #f97316; margin-top: 4px;">${Number(sum.total_revenue || 0).toFixed(2)} Nfk</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Gross Profit</div>
          <div style="font-size: 18px; font-weight: 900; color: #10b981; margin-top: 4px;">${Number(sum.total_profit || 0).toFixed(2)} Nfk</div>
        </div>
      </div>

      ${variants.length > 0 ? `
        <div style="margin-bottom: 24px;">
          <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin-bottom: 8px; color: #374151;">
            Portions & Serving Sizes Performance
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
            <thead>
              <tr style="background: #f3f4f6; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-align: left;">
                <th style="padding: 8px 10px;">Portion Name</th>
                <th style="padding: 8px 10px; text-align: right;">Unit Price</th>
                <th style="padding: 8px 10px; text-align: right;">Qty Sold</th>
                <th style="padding: 8px 10px; text-align: right;">Revenue</th>
              </tr>
            </thead>
            <tbody>
              ${variants.map(v => `
                <tr style="border-bottom: 1px solid #e5e7eb;">
                  <td style="padding: 7px 10px; font-weight: 600;">${v.variant_name}</td>
                  <td style="padding: 7px 10px; text-align: right; color: #6b7280;">${Number(v.unit_price || 0).toFixed(2)} Nfk</td>
                  <td style="padding: 7px 10px; text-align: right; font-weight: 700;">${v.quantity_sold || 0}</td>
                  <td style="padding: 7px 10px; text-align: right; font-weight: 800; color: #f97316;">${Number(v.revenue || 0).toFixed(2)} Nfk</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      <div style="margin-bottom: 30px;">
        <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin-bottom: 8px; color: #374151;">
          Recent Order Transactions (${sales.length})
        </h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #f3f4f6; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-align: left;">
              <th style="padding: 8px 10px;">Order #</th>
              <th style="padding: 8px 10px;">Date & Time</th>
              <th style="padding: 8px 10px;">Server</th>
              <th style="padding: 8px 10px;">Destination</th>
              <th style="padding: 8px 10px;">Portion</th>
              <th style="padding: 8px 10px; text-align: right;">Qty</th>
              <th style="padding: 8px 10px; text-align: right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${sales.map(s => `
              <tr style="border-bottom: 1px solid #e5e7eb;">
                <td style="padding: 6px 10px; font-weight: 700;">#${s.sale_id}</td>
                <td style="padding: 6px 10px; color: #6b7280;">${new Date(s.created_at).toLocaleString()}</td>
                <td style="padding: 6px 10px;">@${s.server_username}</td>
                <td style="padding: 6px 10px; font-weight: 600;">${s.destination}</td>
                <td style="padding: 6px 10px;">${s.portion_name}</td>
                <td style="padding: 6px 10px; text-align: right; font-weight: 700;">${s.qty}</td>
                <td style="padding: 6px 10px; text-align: right; font-weight: 800; color: #f97316;">$${Number(s.subtotal || 0).toFixed(2)} Nfk</td>
              </tr>
            `).join('') || '<tr><td colspan="7" style="text-align: center; padding: 12px; color: #6b7280;">No transactions recorded.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div style="text-align: center; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 10px; color: #9ca3af;">
        ${venueName} • Certified Management Audit Document • Generated ${now.toLocaleString()}
      </div>

    </div>
  `;
}

export function generateTableAuditA4Html({
  venueName = 'Zemen Lounge',
  reportData = null,
  dateRange = {}
}) {
  if (!reportData) return '';
  const now = new Date();
  const tbl = reportData.table || {};
  const sum = reportData.summary || {};
  const shift = reportData.selected_shift;
  const topItems = reportData.top_items || [];
  const serverActivity = reportData.server_activity || [];
  const orders = reportData.orders || [];

  const scopeLabel = shift
    ? `Shift #${shift.id}: ${shift.name} (${new Date(shift.datetime_opened).toLocaleString()})`
    : `Period: ${dateRange.start_date || '—'} → ${dateRange.end_date || '—'}`;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; line-height: 1.5;">
      
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e5e7eb; padding-bottom: 16px; margin-bottom: 20px;">
        <div>
          <h1 style="font-size: 24px; font-weight: 900; margin: 0; color: #111827;">${(venueName || 'Zemen POS').toUpperCase()}</h1>
          <p style="font-size: 12px; color: #6b7280; margin: 2px 0 0 0;">Table Performance & Turnover Audit Statement</p>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 18px; font-weight: 800; color: #f97316;">TABLE: ${tbl.name || 'Table'}</div>
          <div style="font-size: 11px; color: #6b7280; margin-top: 2px;">${scopeLabel}</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px;">
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Total Revenue</div>
          <div style="font-size: 18px; font-weight: 900; color: #f97316; margin-top: 4px;">${Number(sum.total_revenue || 0).toFixed(2)} Nfk</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Orders Served</div>
          <div style="font-size: 18px; font-weight: 900; color: #111827; margin-top: 4px;">${sum.total_orders || 0} seatings</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Average Ticket</div>
          <div style="font-size: 18px; font-weight: 900; color: #10b981; margin-top: 4px;">${Number(sum.avg_ticket || 0).toFixed(2)} Nfk</div>
        </div>
        <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px;">
          <div style="font-size: 10px; color: #6b7280; font-weight: 700; text-transform: uppercase;">Table Status</div>
          <div style="font-size: 16px; font-weight: 900; color: ${sum.currently_occupied ? '#ea580c' : '#15803d'}; margin-top: 4px;">
            ${sum.currently_occupied ? `Occupied (${Number(sum.active_running_total || 0).toFixed(2)} Nfk)` : 'Free'}
          </div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px;">
        <div>
          <h3 style="font-size: 12px; font-weight: 800; text-transform: uppercase; margin-bottom: 8px; color: #374151;">
            Top Items Ordered at this Table (${topItems.length})
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
            <thead>
              <tr style="background: #f3f4f6; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-align: left;">
                <th style="padding: 6px 8px;">Item</th>
                <th style="padding: 6px 8px; text-align: right;">Qty</th>
                <th style="padding: 6px 8px; text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${topItems.map(it => `
                <tr style="border-bottom: 1px solid #e5e7eb;">
                  <td style="padding: 5px 8px; font-weight: 600;">${it.name}</td>
                  <td style="padding: 5px 8px; text-align: right;">${it.qty}</td>
                  <td style="padding: 5px 8px; text-align: right; font-weight: 700; color: #f97316;">${Number(it.revenue || 0).toFixed(2)} Nfk</td>
                </tr>
              `).join('') || '<tr><td colspan="3" style="text-align: center; padding: 8px; color: #6b7280;">No data recorded.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div>
          <h3 style="font-size: 12px; font-weight: 800; text-transform: uppercase; margin-bottom: 8px; color: #374151;">
            Staff Service Breakdown (${serverActivity.length})
          </h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
            <thead>
              <tr style="background: #f3f4f6; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-align: left;">
                <th style="padding: 6px 8px;">Server</th>
                <th style="padding: 6px 8px; text-align: right;">Orders</th>
                <th style="padding: 6px 8px; text-align: right;">Total Sales</th>
              </tr>
            </thead>
            <tbody>
              ${serverActivity.map(s => `
                <tr style="border-bottom: 1px solid #e5e7eb;">
                  <td style="padding: 5px 8px; font-weight: 600;">@${s.username}</td>
                  <td style="padding: 5px 8px; text-align: right;">${s.orders}</td>
                  <td style="padding: 5px 8px; text-align: right; font-weight: 700; color: #10b981;">${Number(s.revenue || 0).toFixed(2)} Nfk</td>
                </tr>
              `).join('') || '<tr><td colspan="3" style="text-align: center; padding: 8px; color: #6b7280;">No data recorded.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div style="margin-bottom: 30px;">
        <h3 style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin-bottom: 8px; color: #374151;">
          Table Order Audit Trail (${orders.length})
        </h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #f3f4f6; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-align: left;">
              <th style="padding: 8px 10px;">Order #</th>
              <th style="padding: 8px 10px;">Date & Time</th>
              <th style="padding: 8px 10px;">Server</th>
              <th style="padding: 8px 10px;">Payment</th>
              <th style="padding: 8px 10px;">Items Ordered</th>
              <th style="padding: 8px 10px; text-align: right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${orders.map(o => `
              <tr style="border-bottom: 1px solid #e5e7eb; ${o.is_void ? 'background:#fff1f2;' : ''}">
                <td style="padding: 6px 10px; font-weight: 700;">#${o.id} ${o.is_void ? '<span style="color:#e11d48;font-size:9px;">[VOID]</span>' : ''}</td>
                <td style="padding: 6px 10px; color: #6b7280;">${new Date(o.created_at).toLocaleString()}</td>
                <td style="padding: 6px 10px;">@${o.server_username}</td>
                <td style="padding: 6px 10px; text-transform: uppercase;">${o.payment_method}</td>
                <td style="padding: 6px 10px; max-width: 200px;">${(o.items || []).map(i => `${i.qty}x ${i.name}`).join(', ')}</td>
                <td style="padding: 6px 10px; text-align: right; font-weight: 800; color: ${o.is_void ? '#e11d48' : '#f97316'};">${Number(o.total || 0).toFixed(2)} Nfk</td>
              </tr>
            `).join('') || '<tr><td colspan="6" style="text-align: center; padding: 12px; color: #6b7280;">No orders recorded for this table in this range.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div style="text-align: center; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 10px; color: #9ca3af;">
        ${venueName} • Certified Management Audit Document • Generated ${now.toLocaleString()}
      </div>

    </div>
  `;
}