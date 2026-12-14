/**
 * Universal Professional 80mm Thermal Receipt HTML Template Generator.
 * Used across POS Walk-ins, Table Bills, Kitchen KOT Tickets, Z-Reports, and Server Cash-Out slips.
 */

export function generateCustomerReceiptHtml({
  venueName = 'ZEMEN POS',
  receiptTitle = 'CUSTOMER RECEIPT',
  orderNumber = null,
  tableName = 'Walk-in',
  serverName = 'Cashier',
  items = [],
  subtotal = 0,
  tax = 0,
  total = 0,
  paidAmount = null,
  changeDue = null,
  paymentMethod = 'Cash',
  footerText = 'Thank you for dining with us!'
}) {
  const now = new Date();
  const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  const itemsHtml = items.map(item => {
    const qty = parseFloat(item.qty || 1);
    const price = parseFloat(item.price || item.unit_price || 0);
    const lineTotal = (qty * price).toFixed(2);
    return `
      <div style="margin-bottom: 5px;">
        <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 11px;">
          <span>${qty}x ${item.receipt_name || item.name}</span>
          <span>${lineTotal} Nfk</span>
        </div>
        <div style="font-size: 9px; color: #555; padding-left: 14px;">
          @ ${price.toFixed(2)} Nfk each
        </div>
      </div>
    `;
  }).join('');

  return `
    <div style="width: 76mm; max-width: 76mm; margin: 0 auto; padding: 2mm 0; font-family: ui-monospace, Menlo, Monaco, Consolas, monospace; color: #000; font-size: 11px; line-height: 1.35;">
      
      <!-- Establishment Header -->
      <div style="text-align: center; padding-bottom: 8px; border-bottom: 2px dashed #000;">
        <h1 style="font-size: 16px; font-weight: 900; margin: 0 0 2px 0; letter-spacing: 2px;">${venueName.toUpperCase()}</h1>
        <p style="font-size: 9px; margin: 0; text-transform: uppercase; letter-spacing: 1px;">HOSPITALITY TERMINAL</p>
        <p style="font-size: 9px; margin: 2px 0 0 0; color: #333;">Asmara, Eritrea</p>
      </div>

      <!-- Receipt Type & Meta -->
      <div style="text-align: center; padding: 6px 0; border-bottom: 1px dashed #000; font-weight: bold; font-size: 10px; letter-spacing: 1px;">
        *** ${receiptTitle} ***
      </div>

      <div style="padding: 6px 0; border-bottom: 1px dashed #000; font-size: 10px;">
        <div style="display: flex; justify-content: space-between;">
          <span>Date:</span><span>${dateStr}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Server:</span><span style="font-weight: bold;">@${serverName}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Destination:</span><span style="font-weight: bold;">${tableName}</span>
        </div>
        ${orderNumber ? `
          <div style="display: flex; justify-content: space-between;">
            <span>Order #:</span><span>#${orderNumber}</span>
          </div>
        ` : ''}
        ${paymentMethod ? `
          <div style="display: flex; justify-content: space-between;">
            <span>Payment:</span><span style="text-transform: uppercase;">${paymentMethod}</span>
          </div>
        ` : ''}
      </div>

      <!-- Itemized Table Header -->
      <div style="padding: 6px 0 4px 0; display: flex; justify-content: space-between; font-weight: bold; font-size: 10px; border-bottom: 1px solid #000;">
        <span>QTY  ITEM DESCRIPTION</span>
        <span>TOTAL</span>
      </div>

      <!-- Line Items -->
      <div style="padding: 6px 0; border-bottom: 1px dashed #000;">
        ${itemsHtml || '<div style="text-align:center; padding: 4px;">No items</div>'}
      </div>

      <!-- Financial Totals -->
      <div style="padding: 6px 0; font-size: 11px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
          <span>Subtotal:</span>
          <span>${parseFloat(subtotal).toFixed(2)} Nfk</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 10px; color: #333;">
          <span>Sales Tax (15%):</span>
          <span>${parseFloat(tax).toFixed(2)} Nfk</span>
        </div>

        <div style="border: 2px solid #000; padding: 6px; margin: 4px 0; display: flex; justify-content: space-between; font-size: 13px; font-weight: 900;">
          <span>TOTAL DUE:</span>
          <span>${parseFloat(total).toFixed(2)} Nfk</span>
        </div>

        ${paidAmount !== null && paidAmount !== undefined ? `
          <div style="display: flex; justify-content: space-between; margin-top: 4px; font-size: 10px;">
            <span>Tendered:</span>
            <span>${parseFloat(paidAmount).toFixed(2)} Nfk</span>
          </div>
        ` : ''}
        ${changeDue !== null && changeDue !== undefined ? `
          <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: bold;">
            <span>Change Due:</span>
            <span>${parseFloat(changeDue).toFixed(2)} Nfk</span>
          </div>
        ` : ''}
      </div>

      <!-- Footer -->
      <div style="text-align: center; border-top: 2px dashed #000; padding-top: 8px; margin-top: 6px; font-size: 10px;">
        <p style="margin: 0 0 3px 0; font-family: sans-serif;">${footerText}</p>
        <p style="font-weight: bold; margin: 0; font-size: 9px; letter-spacing: 1px;">*** THANK YOU & COME AGAIN ***</p>
      </div>

    </div>
  `;
}

export function generateKitchenTicketHtml({
  venueName = 'ZEMEN POS',
  stationName = 'MAIN KITCHEN',
  tableName = 'Table',
  serverName = 'Staff',
  orderId = null,
  items = []
}) {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const itemsHtml = items.map(item => `
    <div style="padding: 6px 0; border-bottom: 1px dashed #000; display: flex; justify-content: space-between; align-items: center;">
      <span style="font-size: 15px; font-weight: 900; letter-spacing: 1px;">
        [ ${item.qty} ] ${item.name || item.product_name}
      </span>
    </div>
  `).join('');

  return `
    <div style="width: 76mm; max-width: 76mm; margin: 0 auto; padding: 2mm 0; font-family: ui-monospace, Menlo, Monaco, Consolas, monospace; color: #000; line-height: 1.35;">
      
      <!-- Station Header -->
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px;">
        <h1 style="font-size: 17px; font-weight: 900; margin: 0; letter-spacing: 1px;">*** ${stationName.toUpperCase()} ***</h1>
        <p style="font-size: 9px; margin: 2px 0 0 0; text-transform: uppercase;">KITCHEN ORDER TICKET (KOT)</p>
      </div>

      <!-- Prominent Table & Server Banner -->
      <div style="border-bottom: 2px solid #000; padding: 8px 0; margin-bottom: 4px; text-align: center; background: #fff;">
        <div style="font-size: 22px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase;">
          ${tableName}
        </div>
        <div style="font-size: 11px; margin-top: 2px;">
          Server: <strong>@${serverName}</strong> • Time: <strong>${timeStr}</strong>
          ${orderId ? ` • Order: <strong>#${orderId}</strong>` : ''}
        </div>
      </div>

      <!-- Prep Items Checklist -->
      <div style="margin: 6px 0;">
        ${itemsHtml || '<div style="text-align: center;">No prep items</div>'}
      </div>

      <!-- Ticket Bottom -->
      <div style="text-align: center; border-top: 2px dashed #000; padding-top: 6px; margin-top: 6px; font-size: 10px; font-weight: bold;">
        *** PREPARATION COPY ***
      </div>

    </div>
  `;
}