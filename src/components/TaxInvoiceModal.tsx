"use client";

import { useState } from "react";
import {
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  Printer,
  Sparkles,
  X,
} from "lucide-react";
import { calculateNights, formatDateShort, formatDateTime, formatINR } from "@/lib/utils";
import { formatPdfAmount, loadImageMeta } from "@/lib/pdf-helpers";

export type TaxInvoiceExtra = {
  id: string;
  description: string;
  category?: string;
  amount: number;
};

export type TaxInvoiceData = {
  invoiceNumber: string;
  organizationName?: string | null;
  hotelName: string;
  hotelLogoUrl?: string | null;
  hotelGstin?: string | null;
  hotelCity?: string | null;
  hotelPhone?: string | null;
  bookingCode?: string | null;
  roomNumber?: string | null;
  roomType?: string | null;
  guestName?: string | null;
  guestPhone?: string | null;
  guestEmail?: string | null;
  guestCompanyName?: string | null;
  guestGstin?: string | null;
  guestSignatureDataUrl?: string | null;
  checkInExpected?: string | null;
  checkOutExpected?: string | null;
  nights?: number | null;
  nightlyRate?: number | null;
  adults?: number | null;
  children?: number | null;
  issuedAt?: string | null;
  roomSubtotal: number;
  extrasSubtotal: number;
  extraCharges?: TaxInvoiceExtra[];
  discount: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  paymentMode: string;
  advancePaid?: number | null;
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function twoDigitToWords(num: number): string {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  if (num < 20) return ones[num];
  return `${tens[Math.floor(num / 10)]}${num % 10 ? ` ${ones[num % 10]}` : ""}`;
}

function intToIndianWords(n: number): string {
  if (n <= 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const hundred = Math.floor((n % 1_000) / 100);
  const remainder = n % 100;

  if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${twoDigitToWords(hundred)} Hundred`);
  if (remainder > 0) parts.push(twoDigitToWords(remainder));
  return parts.join(" ");
}

function amountToRupeesWords(amount: number): string {
  const safe = Math.max(0, amount);
  const whole = Math.floor(safe);
  const paise = Math.round((safe - whole) * 100);
  const rupeesText = `Rupees ${intToIndianWords(whole)}`;
  if (paise > 0) {
    return `${rupeesText} and ${twoDigitToWords(paise)} Paise Only`;
  }
  return `${rupeesText} Only`;
}

function computeInvoiceBreakdown(inv: TaxInvoiceData) {
  const taxableAmount = Math.max(
    0,
    inv.roomSubtotal + inv.extrasSubtotal - inv.discount
  );
  const totalGst = Number((inv.cgstAmount + inv.sgstAmount).toFixed(2));
  const gstPct =
    taxableAmount > 0
      ? Number(((totalGst / taxableAmount) * 100).toFixed(2))
      : 0;
  const halfGstPct = Number((gstPct / 2).toFixed(2));
  const nights =
    inv.nights && inv.nights > 0
      ? inv.nights
      : inv.checkInExpected && inv.checkOutExpected
        ? calculateNights(
            new Date(inv.checkInExpected),
            new Date(inv.checkOutExpected)
          )
        : null;
  const stayLabel =
    inv.checkInExpected && inv.checkOutExpected
      ? `${formatDateShort(inv.checkInExpected)} -> ${formatDateShort(inv.checkOutExpected)}`
      : null;

  return {
    taxableAmount,
    totalGst,
    gstPct,
    halfGstPct,
    nights,
    stayLabel,
    amountInWords: amountToRupeesWords(inv.totalAmount),
  };
}

function printCleanTaxInvoice(inv: TaxInvoiceData) {
  if (typeof document === "undefined") return;
  const breakdown = computeInvoiceBreakdown(inv);
  const issuedStr = inv.issuedAt
    ? formatDateTime(inv.issuedAt)
    : formatDateTime(new Date());

  const extrasRowsHtml =
    inv.extraCharges && inv.extraCharges.length > 0
      ? inv.extraCharges
          .map(
            (c) => `
          <tr>
            <td>
              <div class="item-title">${escapeHtml(c.description)}</div>
              ${
                c.category
                  ? `<div class="item-sub">${escapeHtml(c.category.replace("_", " "))}</div>`
                  : ""
              }
            </td>
            <td class="muted">Extra Service</td>
            <td class="num">${escapeHtml(formatINR(c.amount))}</td>
          </tr>`
          )
          .join("")
      : inv.extrasSubtotal > 0
        ? `
          <tr>
            <td>
              <div class="item-title">Extra Services &amp; Amenities</div>
            </td>
            <td class="muted">Add-on Charges</td>
            <td class="num">${escapeHtml(formatINR(inv.extrasSubtotal))}</td>
          </tr>`
        : "";

  const roomDetails = [
    inv.roomNumber ? `Room #${inv.roomNumber}` : null,
    inv.roomType ? inv.roomType : null,
    breakdown.nights
      ? `${breakdown.nights} Night${breakdown.nights > 1 ? "s" : ""}`
      : null,
    inv.nightlyRate && inv.nightlyRate > 0
      ? `@ ${formatINR(inv.nightlyRate)}/night`
      : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const hotelMetaParts = [
    inv.hotelCity || null,
    inv.hotelPhone ? `Ph: ${inv.hotelPhone}` : null,
    inv.hotelGstin ? `GSTIN: ${inv.hotelGstin}` : null,
  ].filter(Boolean);

  const logoHtml = inv.hotelLogoUrl
    ? `<div class="logo-box"><img src="${escapeHtml(inv.hotelLogoUrl)}" alt="Hotel Logo" /></div>`
    : `<div class="logo-fallback">${escapeHtml(
        inv.hotelName.slice(0, 2).toUpperCase()
      )}</div>`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice-${escapeHtml(inv.invoiceNumber)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #121312;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.45;
    }
    .sheet {
      width: 100%;
      max-width: 780px;
      margin: 0 auto;
      border: 1px solid #d6d3cd;
      border-radius: 12px;
      overflow: hidden;
      background: #ffffff;
    }
    .accent-bar {
      height: 6px;
      background: #648237;
      width: 100%;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding: 20px 24px 18px;
      background: #fafaf8;
      border-bottom: 1px solid #e5e3dc;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .logo-box {
      width: 54px;
      height: 54px;
      border-radius: 12px;
      border: 1px solid #dcd9d0;
      background: #ffffff;
      padding: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      flex-shrink: 0;
    }
    .logo-box img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .logo-fallback {
      width: 54px;
      height: 54px;
      border-radius: 12px;
      background: #121312;
      color: #b8d882;
      font-weight: 800;
      font-size: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .org-name {
      margin: 0 0 2px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #536c2c;
    }
    .hotel-name {
      margin: 0;
      font-size: 19px;
      font-weight: 800;
      color: #121312;
      letter-spacing: -0.02em;
    }
    .hotel-meta {
      margin: 3px 0 0;
      font-size: 11px;
      color: #5a5f58;
    }
    .inv-badge-wrap {
      text-align: right;
    }
    .inv-pill {
      display: inline-block;
      background: #121312;
      color: #b8d882;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.12em;
      padding: 4px 10px;
      border-radius: 6px;
      text-transform: uppercase;
    }
    .inv-no {
      margin: 6px 0 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 800;
      color: #121312;
    }
    .inv-sub {
      margin: 2px 0 0;
      font-size: 11px;
      color: #5a5f58;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      padding: 18px 24px;
    }
    .info-card {
      border: 1px solid #e7e5df;
      border-radius: 10px;
      padding: 12px 14px;
      background: #fcfcfb;
    }
    .info-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #648237;
      margin: 0 0 6px;
    }
    .info-title {
      font-size: 13.5px;
      font-weight: 700;
      color: #121312;
      margin: 0 0 3px;
    }
    .info-line {
      margin: 2px 0;
      font-size: 11px;
      color: #4f544d;
    }
    .table-wrap {
      padding: 0 24px 18px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #e5e3dc;
      border-radius: 8px;
      overflow: hidden;
    }
    thead th {
      background: #f4f5f0;
      border-bottom: 1px solid #dcd9d0;
      border-right: 1px solid #e5e3dc;
      padding: 9px 12px;
      text-align: left;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #4b5149;
    }
    thead th:last-child { border-right: 0; text-align: right; }
    tbody td {
      padding: 10px 12px;
      border-bottom: 1px solid #efede7;
      border-right: 1px solid #f0eee9;
      vertical-align: top;
      font-size: 11.5px;
    }
    tbody td:last-child { border-right: 0; }
    .item-title { font-weight: 700; color: #121312; }
    .item-sub { font-size: 10.5px; color: #6b7068; margin-top: 2px; }
    .muted { color: #5a5f58; font-size: 11px; }
    .num {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-weight: 600;
      white-space: nowrap;
    }
    .summary-area {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      padding: 0 24px 20px;
    }
    .words-box {
      flex: 1;
      border: 1px dashed #c8d7ad;
      background: #f6f9f0;
      border-radius: 10px;
      padding: 11px 13px;
    }
    .words-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #496027;
      margin: 0 0 3px;
    }
    .words-val {
      margin: 0;
      font-size: 11.5px;
      font-weight: 700;
      color: #121312;
    }
    .pay-status {
      margin-top: 6px;
      font-size: 10.5px;
      color: #496027;
      font-weight: 600;
    }
    .totals-box {
      width: 280px;
      border: 1px solid #e5e3dc;
      border-radius: 10px;
      overflow: hidden;
    }
    .tot-row {
      display: flex;
      justify-content: space-between;
      padding: 7px 12px;
      font-size: 11.5px;
      border-bottom: 1px solid #f0eee9;
    }
    .tot-row span:last-child {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-weight: 600;
    }
    .tot-row.disc { color: #536c2c; }
    .tot-grand {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 12px;
      background: #121312;
      color: #ffffff;
      font-size: 13px;
      font-weight: 800;
    }
    .tot-grand span:last-child {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #b8d882;
      font-size: 14px;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      padding: 16px 24px 18px;
      border-top: 1px solid #e5e3dc;
      background: #fafaf8;
      font-size: 10.5px;
      color: #6b7068;
    }
    .signatures {
      display: flex;
      align-items: flex-end;
      gap: 28px;
      flex-shrink: 0;
    }
    .sign-line {
      text-align: center;
      min-width: 160px;
    }
    .sign-img-wrap {
      height: 52px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding-bottom: 3px;
    }
    .sign-img-wrap img {
      max-height: 50px;
      max-width: 185px;
      width: auto;
      height: auto;
      object-fit: contain;
    }
    .sign-line .rule {
      width: 160px;
      border-bottom: 1px solid #b5b2a8;
      margin-bottom: 4px;
      margin-left: auto;
      margin-right: auto;
    }
    .sign-blank {
      height: 52px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="accent-bar"></div>
    <div class="header">
      <div class="brand">
        ${logoHtml}
        <div>
          ${
            inv.organizationName
              ? `<p class="org-name">${escapeHtml(inv.organizationName)}</p>`
              : ""
          }
          <h1 class="hotel-name">${escapeHtml(inv.hotelName)}</h1>
          ${
            hotelMetaParts.length > 0
              ? `<p class="hotel-meta">${escapeHtml(hotelMetaParts.join(" • "))}</p>`
              : `<p class="hotel-meta">Hospitality Tax Invoice</p>`
          }
        </div>
      </div>
      <div class="inv-badge-wrap">
        <span class="inv-pill">Tax Invoice</span>
        <p class="inv-no">#${escapeHtml(inv.invoiceNumber)}</p>
        ${
          inv.bookingCode
            ? `<p class="inv-sub">Ref: ${escapeHtml(inv.bookingCode)}</p>`
            : ""
        }
        <p class="inv-sub">Issued: ${escapeHtml(issuedStr)}</p>
      </div>
    </div>

    <div class="grid-2">
      <div class="info-card">
        <p class="info-label">Billed To</p>
        <p class="info-title">${escapeHtml(inv.guestName || "Guest")}</p>
        ${
          inv.guestPhone
            ? `<p class="info-line">Phone: ${escapeHtml(inv.guestPhone)}</p>`
            : ""
        }
        ${
          inv.guestEmail
            ? `<p class="info-line">Email: ${escapeHtml(inv.guestEmail)}</p>`
            : ""
        }
        ${
          inv.guestCompanyName
            ? `<p class="info-line">${escapeHtml(inv.guestCompanyName)}${
                inv.guestGstin ? ` • GSTIN ${escapeHtml(inv.guestGstin)}` : ""
              }</p>`
            : ""
        }
      </div>

      <div class="info-card">
        <p class="info-label">Stay &amp; Settlement</p>
        <p class="info-title">${escapeHtml(
          inv.roomNumber ? `Room #${inv.roomNumber}` : "Assigned Room"
        )}${inv.roomType ? ` (${escapeHtml(inv.roomType)})` : ""}</p>
        ${
          breakdown.stayLabel
            ? `<p class="info-line">Stay: ${escapeHtml(breakdown.stayLabel)}${
                breakdown.nights
                  ? ` (${breakdown.nights} Night${breakdown.nights > 1 ? "s" : ""})`
                  : ""
              }</p>`
            : ""
        }
        ${
          inv.adults
            ? `<p class="info-line">Guests: ${inv.adults} Adult${
                inv.adults > 1 ? "s" : ""
              }${inv.children ? `, ${inv.children} Child` : ""}</p>`
            : ""
        }
        <p class="info-line">Payment Mode: <strong>${escapeHtml(
          inv.paymentMode
        )}</strong></p>
      </div>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Particulars</th>
            <th>Details</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <div class="item-title">Room Accommodation Charges</div>
              ${
                roomDetails
                  ? `<div class="item-sub">${escapeHtml(roomDetails)}</div>`
                  : ""
              }
            </td>
            <td class="muted">${
              breakdown.nights
                ? `${breakdown.nights} Night${breakdown.nights > 1 ? "s" : ""}`
                : "Stay Tariff"
            }</td>
            <td class="num">${escapeHtml(formatINR(inv.roomSubtotal))}</td>
          </tr>
          ${extrasRowsHtml}
        </tbody>
      </table>
    </div>

    <div class="summary-area">
      <div class="words-box">
        <p class="words-label">Amount Chargeable (In Words)</p>
        <p class="words-val">${escapeHtml(breakdown.amountInWords)}</p>
        <p class="pay-status">Paid in full via ${escapeHtml(
          inv.paymentMode
        )} • GST ${breakdown.gstPct}% Included</p>
      </div>

      <div class="totals-box">
        <div class="tot-row">
          <span>Taxable Value</span>
          <span>${escapeHtml(formatINR(breakdown.taxableAmount))}</span>
        </div>
        ${
          inv.discount > 0
            ? `<div class="tot-row disc">
                <span>Discount</span>
                <span>-${escapeHtml(formatINR(inv.discount))}</span>
              </div>`
            : ""
        }
        <div class="tot-row">
          <span>CGST (${breakdown.halfGstPct}%)</span>
          <span>${escapeHtml(formatINR(inv.cgstAmount))}</span>
        </div>
        <div class="tot-row">
          <span>SGST (${breakdown.halfGstPct}%)</span>
          <span>${escapeHtml(formatINR(inv.sgstAmount))}</span>
        </div>
        <div class="tot-grand">
          <span>Total Paid</span>
          <span>${escapeHtml(formatINR(inv.totalAmount))}</span>
        </div>
      </div>
    </div>

    <div class="footer">
      <div>
        <strong>Thank you for staying with ${escapeHtml(
          inv.hotelName
        )}!</strong><br />
        ${
          inv.organizationName
            ? `<span>Operated by ${escapeHtml(inv.organizationName)}</span><br />`
            : ""
        }Computer-generated tax invoice powered by Duocore StayOS.
      </div>
      <div class="signatures">
        <div class="sign-line">
          ${
            inv.guestSignatureDataUrl
              ? `<div class="sign-img-wrap"><img src="${escapeHtml(
                  inv.guestSignatureDataUrl
                )}" alt="Guest Signature" /></div>`
              : `<div class="sign-blank"></div>`
          }
          <div class="rule"></div>
          <span>Guest Signature</span>
        </div>
        <div class="sign-line">
          <div class="sign-blank"></div>
          <div class="rule"></div>
          <span>Authorized Signatory</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const prevTitle = document.title;
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "820px";
  iframe.style.height = "1120px";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.title = prevTitle;
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 300);
  };

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    document.title = `Invoice-${inv.invoiceNumber}`;
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener("afterprint", cleanup, { once: true });
    win.focus();
    win.print();
    window.setTimeout(cleanup, 2500);
  };

  const imgs = Array.from(doc.querySelectorAll("img"));
  let printed = false;
  const runOnce = () => {
    if (printed) return;
    printed = true;
    triggerPrint();
  };

  Promise.all(
    imgs.map((im) => {
      const waitComplete = im.complete
        ? Promise.resolve()
        : new Promise<void>((res) => {
            im.addEventListener("load", () => res(), { once: true });
            im.addEventListener("error", () => res(), { once: true });
          });
      return waitComplete.then(() =>
        typeof im.decode === "function" ? im.decode().catch(() => {}) : undefined
      );
    })
  )
    .then(() => window.setTimeout(runOnce, 60))
    .catch(() => window.setTimeout(runOnce, 60));

  window.setTimeout(runOnce, 600);
}

async function downloadTaxInvoicePdf(inv: TaxInvoiceData) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const breakdown = computeInvoiceBreakdown(inv);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  // Header Banner
  doc.setFillColor(250, 250, 248);
  doc.setDrawColor(225, 222, 215);
  doc.roundedRect(margin, 12, pageWidth - margin * 2, 28, 2.5, 2.5, "FD");
  doc.setFillColor(100, 130, 55);
  doc.rect(margin, 39.2, pageWidth - margin * 2, 0.8, "F");

  let textX = margin + 5;
  if (inv.hotelLogoUrl) {
    const logoMeta = await loadImageMeta(inv.hotelLogoUrl);
    if (logoMeta) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(214, 211, 205);
      doc.roundedRect(margin + 4, 16, 18, 18, 2, 2, "FD");
      try {
        const innerMax = 15;
        const aspect = logoMeta.width / Math.max(1, logoMeta.height);
        const w = aspect >= 1 ? innerMax : innerMax * aspect;
        const h = aspect >= 1 ? innerMax / aspect : innerMax;
        doc.addImage(
          inv.hotelLogoUrl,
          logoMeta.ext === "jpeg" ? "JPEG" : "PNG",
          margin + 4 + (18 - w) / 2,
          16 + (18 - h) / 2,
          w,
          h
        );
        textX = margin + 26;
      } catch {
        // Ignore image error
      }
    }
  }

  if (inv.organizationName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 130, 55);
    doc.text(inv.organizationName.toUpperCase(), textX, 17.5);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(18, 19, 18);
  doc.text(inv.hotelName, textX, inv.organizationName ? 23.5 : 22);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 95, 88);
  const hotelSub = [
    inv.hotelCity || null,
    inv.hotelPhone ? `Ph: ${inv.hotelPhone}` : null,
    inv.hotelGstin ? `GSTIN: ${inv.hotelGstin}` : null,
  ]
    .filter(Boolean)
    .join(" | ");
  doc.text(
    hotelSub || "Hospitality Tax Invoice",
    textX,
    inv.organizationName ? 29.5 : 28
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(100, 130, 55);
  doc.text("TAX INVOICE", pageWidth - margin - 4, 20, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(18, 19, 18);
  doc.text(`#${inv.invoiceNumber}`, pageWidth - margin - 4, 26, {
    align: "right",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(90, 95, 88);
  const issuedStr = inv.issuedAt
    ? formatDateTime(inv.issuedAt)
    : formatDateTime(new Date());
  doc.text(`Issued: ${issuedStr}`, pageWidth - margin - 4, 31.5, {
    align: "right",
  });
  if (inv.bookingCode) {
    doc.text(`Ref: ${inv.bookingCode}`, pageWidth - margin - 4, 36, {
      align: "right",
    });
  }

  // Billed To & Stay Summary
  const cardY = 46;
  const colW = (pageWidth - margin * 2 - 6) / 2;
  doc.setFillColor(252, 252, 251);
  doc.setDrawColor(230, 228, 222);
  doc.roundedRect(margin, cardY, colW, 26, 2, 2, "FD");
  doc.roundedRect(margin + colW + 6, cardY, colW, 26, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 130, 55);
  doc.text("BILLED TO", margin + 4, cardY + 6);
  doc.text("STAY & SETTLEMENT", margin + colW + 10, cardY + 6);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(18, 19, 18);
  doc.text(inv.guestName || "Guest", margin + 4, cardY + 12);
  doc.text(
    inv.roomNumber ? `Room #${inv.roomNumber}` : "Assigned Room",
    margin + colW + 10,
    cardY + 12
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(79, 84, 77);
  if (inv.guestPhone) doc.text(`Phone: ${inv.guestPhone}`, margin + 4, cardY + 17);
  if (inv.guestCompanyName) {
    doc.text(
      `${inv.guestCompanyName}${inv.guestGstin ? ` (${inv.guestGstin})` : ""}`,
      margin + 4,
      cardY + 22
    );
  }
  if (breakdown.stayLabel) {
    doc.text(
      `${breakdown.stayLabel}${breakdown.nights ? ` (${breakdown.nights}N)` : ""}`,
      margin + colW + 10,
      cardY + 17
    );
  }
  doc.text(`Payment Mode: ${inv.paymentMode}`, margin + colW + 10, cardY + 22);

  // Itemized Charges Table
  const rows: (string | number)[][] = [
    [
      `Room Accommodation${inv.roomNumber ? ` (Room #${inv.roomNumber})` : ""}`,
      breakdown.nights
        ? `${breakdown.nights} Night${breakdown.nights > 1 ? "s" : ""}`
        : "Stay Tariff",
      formatPdfAmount(inv.roomSubtotal),
    ],
  ];

  if (inv.extraCharges && inv.extraCharges.length > 0) {
    for (const c of inv.extraCharges) {
      rows.push([
        c.description,
        c.category ? c.category.replace("_", " ") : "Extra Service",
        formatPdfAmount(c.amount),
      ]);
    }
  } else if (inv.extrasSubtotal > 0) {
    rows.push([
      "Extra Services & Amenities",
      "Add-on Charges",
      formatPdfAmount(inv.extrasSubtotal),
    ]);
  }

  autoTable(doc, {
    startY: cardY + 32,
    margin: { left: margin, right: margin },
    head: [["Particulars", "Details", "Amount"]],
    body: rows,
    theme: "grid",
    headStyles: {
      fillColor: [244, 245, 240],
      textColor: [75, 81, 73],
      fontSize: 8,
      fontStyle: "bold",
    },
    styles: {
      fontSize: 8.5,
      textColor: [18, 19, 18],
      cellPadding: 3,
      lineColor: [228, 226, 220],
    },
    columnStyles: {
      2: { halign: "right", fontStyle: "bold" },
    },
  });

  const afterTableY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? cardY + 60;

  const summaryRows: [string, string][] = [
    ["Taxable Value", formatPdfAmount(breakdown.taxableAmount)],
  ];
  if (inv.discount > 0) {
    summaryRows.push(["Discount", `-${formatPdfAmount(inv.discount)}`]);
  }
  summaryRows.push(
    [`CGST (${breakdown.halfGstPct}%)`, formatPdfAmount(inv.cgstAmount)],
    [`SGST (${breakdown.halfGstPct}%)`, formatPdfAmount(inv.sgstAmount)],
    [`Total Paid (${inv.paymentMode})`, formatPdfAmount(inv.totalAmount)]
  );

  autoTable(doc, {
    startY: afterTableY + 5,
    margin: { left: pageWidth - margin - 82, right: margin },
    body: summaryRows,
    theme: "grid",
    styles: {
      fontSize: 8.5,
      cellPadding: 2.6,
      lineColor: [228, 226, 220],
    },
    columnStyles: {
      0: { fontStyle: "bold", textColor: [75, 81, 73] },
      1: { halign: "right", fontStyle: "bold", textColor: [18, 19, 18] },
    },
    didParseCell(data) {
      if (data.row.index === summaryRows.length - 1) {
        data.cell.styles.fillColor = [18, 19, 18];
        data.cell.styles.textColor =
          data.column.index === 1 ? [184, 216, 130] : [255, 255, 255];
      }
    },
  });

  const totalsFinalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? afterTableY + 40;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(73, 96, 39);
  doc.text("Amount Chargeable (In Words):", margin, afterTableY + 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(18, 19, 18);
  const wordLines = doc.splitTextToSize(breakdown.amountInWords, 88);
  doc.text(wordLines, margin, afterTableY + 16);

  const footerY = Math.max(totalsFinalY + 18, 252);
  doc.setDrawColor(225, 222, 215);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  // Guest Signature (if captured) & Authorized Signatory
  const sigBaselineY = footerY + 18;
  const guestSigX = pageWidth - margin - 96;
  const authSigX = pageWidth - margin - 40;

  if (inv.guestSignatureDataUrl) {
    const sigMeta = await loadImageMeta(inv.guestSignatureDataUrl);
    if (sigMeta) {
      try {
        const maxW = 44;
        const maxH = 15;
        const aspect = sigMeta.width / Math.max(1, sigMeta.height);
        let w = maxW;
        let h = maxW / Math.max(0.1, aspect);
        if (h > maxH) {
          h = maxH;
          w = maxH * aspect;
        }
        doc.addImage(
          inv.guestSignatureDataUrl,
          sigMeta.ext === "jpeg" ? "JPEG" : "PNG",
          guestSigX + (46 - w) / 2,
          sigBaselineY - h - 1,
          w,
          h
        );
      } catch {
        // Ignore signature render error
      }
    }
  }

  doc.setDrawColor(180, 177, 168);
  doc.line(guestSigX, sigBaselineY, guestSigX + 46, sigBaselineY);
  doc.line(authSigX, sigBaselineY, pageWidth - margin, sigBaselineY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(18, 19, 18);
  doc.text(`Thank you for staying with ${inv.hotelName}!`, margin, footerY + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(107, 112, 104);
  if (inv.organizationName) {
    doc.text(`Operated by ${inv.organizationName}`, margin, footerY + 10.5);
  }
  doc.text(
    "Computer-generated GST tax invoice • Powered by Duocore StayOS",
    margin,
    footerY + (inv.organizationName ? 15 : 11)
  );
  doc.text("Guest Signature", guestSigX + 23, sigBaselineY + 4.5, {
    align: "center",
  });
  doc.text("Authorized Signatory", pageWidth - margin - 20, sigBaselineY + 4.5, {
    align: "center",
  });

  doc.save(`Invoice-${inv.invoiceNumber}.pdf`);
}

export function TaxInvoiceModal({
  invoice,
  onClose,
}: {
  invoice: TaxInvoiceData;
  onClose: () => void;
}) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const breakdown = computeInvoiceBreakdown(invoice);
  const issuedStr = invoice.issuedAt
    ? formatDateTime(invoice.issuedAt)
    : formatDateTime(new Date());

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      await downloadTaxInvoicePdf(invoice);
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92svh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-stone-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Charcoal Invoice Header */}
        <div className="border-b border-stone-200 bg-[#121312] px-5 py-4 text-white sm:px-6 sm:py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {invoice.hotelLogoUrl ? (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={invoice.hotelLogoUrl}
                    alt={invoice.hotelName}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#7c9a4d]/40 bg-[#648237]/25 text-[#b8d882]">
                  <Building2 className="h-6 w-6" />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#648237]/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#b8d882]">
                    <CheckCircle2 className="h-3 w-3" />
                    Tax Invoice
                  </span>
                  {invoice.organizationName && (
                    <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
                      {invoice.organizationName}
                    </span>
                  )}
                  {invoice.hotelGstin && (
                    <span className="font-mono text-[10.5px] text-stone-400">
                      GSTIN: {invoice.hotelGstin}
                    </span>
                  )}
                </div>
                <h3 className="mt-1 truncate text-base font-bold text-white sm:text-lg">
                  {invoice.hotelName}
                </h3>
                {(invoice.hotelCity || invoice.hotelPhone) && (
                  <p className="truncate text-[11px] text-stone-400">
                    {[
                      invoice.hotelCity,
                      invoice.hotelPhone ? `Ph: ${invoice.hotelPhone}` : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-start gap-3">
              <div className="text-right">
                <p className="font-mono text-xs font-bold text-[#b8d882] sm:text-sm">
                  #{invoice.invoiceNumber}
                </p>
                {invoice.bookingCode && (
                  <p className="font-mono text-[10.5px] text-stone-400">
                    Ref: {invoice.bookingCode}
                  </p>
                )}
                <p className="mt-0.5 text-[10.5px] text-stone-400">
                  {issuedStr}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close invoice"
                className="rounded-lg p-1.5 text-stone-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-4 p-4 sm:p-6">
          {/* Guest & Stay Summary */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-stone-200 bg-[#fafaf8] p-3.5 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#536c2c]">
                Billed To
              </p>
              <p className="mt-1 text-sm font-bold text-[#121312]">
                {invoice.guestName || "Guest"}
              </p>
              {invoice.guestPhone && (
                <p className="mt-0.5 font-mono text-[11px] text-stone-600">
                  {invoice.guestPhone}
                </p>
              )}
              {invoice.guestEmail && (
                <p className="mt-0.5 truncate text-[11px] text-stone-500">
                  {invoice.guestEmail}
                </p>
              )}
              {invoice.guestCompanyName && (
                <p className="mt-1 text-[11px] font-medium text-stone-700">
                  {invoice.guestCompanyName}
                  {invoice.guestGstin ? ` • GSTIN ${invoice.guestGstin}` : ""}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#fafaf8] p-3.5 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#536c2c]">
                Stay &amp; Settlement
              </p>
              <p className="mt-1 text-sm font-bold text-[#121312]">
                {invoice.roomNumber
                  ? `Room #${invoice.roomNumber}`
                  : "Assigned Room"}
                {invoice.roomType ? ` (${invoice.roomType})` : ""}
              </p>
              {breakdown.stayLabel && (
                <p className="mt-0.5 text-[11px] text-stone-600">
                  {breakdown.stayLabel}
                  {breakdown.nights
                    ? ` • ${breakdown.nights} Night${breakdown.nights > 1 ? "s" : ""}`
                    : ""}
                </p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md bg-[#f2f6ea] px-2 py-0.5 font-bold text-[#496027]">
                  Paid via {invoice.paymentMode}
                </span>
                {invoice.adults ? (
                  <span className="text-stone-500">
                    {invoice.adults} Adult{invoice.adults > 1 ? "s" : ""}
                    {invoice.children ? `, ${invoice.children} Child` : ""}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="overflow-hidden rounded-2xl border border-stone-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-stone-200 bg-[#fafaf8] text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                <tr className="divide-x divide-stone-200">
                  <th className="px-4 py-2.5">Particulars</th>
                  <th className="px-4 py-2.5">Details</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                <tr className="divide-x divide-stone-100">
                  <td className="px-4 py-2.5 font-semibold text-[#121312]">
                    Room Accommodation
                  </td>
                  <td className="px-4 py-2.5 text-stone-500">
                    {[
                      invoice.roomNumber ? `#${invoice.roomNumber}` : null,
                      breakdown.nights
                        ? `${breakdown.nights} Night${breakdown.nights > 1 ? "s" : ""}`
                        : null,
                      invoice.nightlyRate && invoice.nightlyRate > 0
                        ? `@ ${formatINR(invoice.nightlyRate)}/N`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" • ") || "Stay Tariff"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-[#121312]">
                    {formatINR(invoice.roomSubtotal)}
                  </td>
                </tr>

                {invoice.extraCharges && invoice.extraCharges.length > 0 ? (
                  invoice.extraCharges.map((c) => (
                    <tr key={c.id} className="divide-x divide-stone-100">
                      <td className="px-4 py-2 font-medium text-[#121312]">
                        {c.description}
                      </td>
                      <td className="px-4 py-2 text-[11px] text-stone-500">
                        {c.category
                          ? c.category.replace("_", " ")
                          : "Extra Service"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right font-mono font-semibold text-[#121312]">
                        {formatINR(c.amount)}
                      </td>
                    </tr>
                  ))
                ) : invoice.extrasSubtotal > 0 ? (
                  <tr className="divide-x divide-stone-100">
                    <td className="px-4 py-2.5 font-medium text-[#121312]">
                      Extra Services &amp; Amenities
                    </td>
                    <td className="px-4 py-2.5 text-stone-500">
                      Add-on Charges
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-[#121312]">
                      {formatINR(invoice.extrasSubtotal)}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {/* Totals & Amount in Words */}
          <div className="grid gap-3 sm:grid-cols-[1fr_250px] sm:items-stretch">
            <div className="flex flex-col justify-between rounded-2xl border border-dashed border-[#cde0ad] bg-[#f7faf2] p-3.5 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#496027]">
                  Amount In Words
                </p>
                <p className="mt-1 font-bold text-[#121312]">
                  {breakdown.amountInWords}
                </p>
              </div>
              <p className="mt-2 text-[11px] text-[#536c2c]">
                Settled via <strong>{invoice.paymentMode}</strong> • Total GST{" "}
                {breakdown.gstPct}%
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white text-xs">
              <div className="space-y-1.5 p-3">
                <div className="flex justify-between text-stone-600">
                  <span>Taxable Value</span>
                  <span className="font-mono font-semibold text-[#121312]">
                    {formatINR(breakdown.taxableAmount)}
                  </span>
                </div>
                {invoice.discount > 0 && (
                  <div className="flex justify-between text-[#536c2c]">
                    <span>Discount</span>
                    <span className="font-mono font-semibold">
                      -{formatINR(invoice.discount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-stone-600">
                  <span>CGST ({breakdown.halfGstPct}%)</span>
                  <span className="font-mono font-semibold text-[#121312]">
                    {formatINR(invoice.cgstAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>SGST ({breakdown.halfGstPct}%)</span>
                  <span className="font-mono font-semibold text-[#121312]">
                    {formatINR(invoice.sgstAmount)}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between bg-[#121312] px-3 py-2.5 text-white">
                <span className="text-xs font-bold">Total Paid</span>
                <span className="font-mono text-sm font-bold text-[#b8d882]">
                  {formatINR(invoice.totalAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Guest Signature & Signatory Preview */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-stone-200 bg-[#fafaf8] px-4 py-3 text-xs">
            <div className="flex flex-col items-start justify-end">
              {invoice.guestSignatureDataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={invoice.guestSignatureDataUrl}
                  alt="Guest Signature"
                  className="mb-1 h-14 max-w-[190px] object-contain"
                />
              ) : (
                <div className="h-14" />
              )}
              <div className="w-44 border-t border-stone-300 pt-1 text-[10.5px] font-semibold text-stone-500">
                Guest Signature
              </div>
            </div>

            <div className="flex flex-col items-end justify-end">
              <div className="h-14" />
              <div className="w-44 border-t border-stone-300 pt-1 text-right text-[10.5px] font-semibold text-stone-500">
                Authorized Signatory
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-stone-100 pt-3">
            <button
              type="button"
              onClick={() => printCleanTaxInvoice(invoice)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#121312] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-stone-800"
            >
              <Printer className="h-4 w-4 text-[#b8d882]" />
              Print Tax Invoice
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
            >
              {downloadingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#648237]" />
              ) : (
                <Download className="h-4 w-4 text-[#648237]" />
              )}
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#648237] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#536c2c]"
            >
              <Sparkles className="h-4 w-4" />
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
