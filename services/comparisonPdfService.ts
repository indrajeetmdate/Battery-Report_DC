import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COLORS, LOGO_URL, STAMP_URL } from '../constants';
import { BatteryComparisonInput, ComparisonMetrics } from './comparisonService';

const loadImage = (url: string): Promise<{ data: string; width: number; height: number } | null> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = url;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      resolve({ data: canvas.toDataURL('image/png'), width: img.width, height: img.height });
    };
    img.onerror = () => resolve(null);
  });
};

const formatINR = (val: number) => `Rs. ${val.toLocaleString('en-IN')}`;

export const generateComparisonPDF = async (
  input: BatteryComparisonInput,
  metrics: ComparisonMetrics
) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;

  const [logoResult, stampResult] = await Promise.all([loadImage(LOGO_URL), loadImage(STAMP_URL)]);

  // Header
  const headerY = 12;
  if (logoResult) {
    const ratio = logoResult.width / logoResult.height;
    const w = ratio >= 1 ? 26 : 26 * ratio;
    const h = ratio < 1 ? 26 : 26 / ratio;
    doc.addImage(logoResult.data, 'PNG', margin, headerY, w, h);
  } else {
    doc.setTextColor(COLORS.primary);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('DC ENERGY', margin, headerY + 10);
  }

  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor('#1A1C19');
  doc.text('Battery Value Comparison', margin + 34, headerY + 11);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor('#666666');
  doc.text(
    `Prepared for: ${input.company_name}${input.customer_name ? ` (${input.customer_name})` : ''}`,
    margin + 34,
    headerY + 18
  );

  const lineY = headerY + 28;
  doc.setDrawColor(COLORS.secondary);
  doc.setLineWidth(0.6);
  doc.line(margin, lineY, pageWidth - margin, lineY);

  let yPos = lineY + 10;

  // Pack Summary
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor('#1A1C19');
  doc.text(
    `Specification: ${input.voltage}V  ${input.capacity}Ah  (${metrics.energyWh.toLocaleString('en-IN')} Wh)   |   Quantity: ${input.quantity}   |   DC Chemistry: ${input.chemistry}`,
    margin,
    yPos
  );
  yPos += 8;

  // Highlighted Comparison Table
  const theirWarrantyText =
    input.their_warranty_years && input.their_warranty_years > 0
      ? `${input.their_warranty_years} Year${input.their_warranty_years > 1 ? 's' : ''}`
      : 'Not Specified';

  const theirPerYearText =
    metrics.theirCostPerYear !== null ? `${formatINR(metrics.theirCostPerYear)} / yr` : 'N/A';

  autoTable(doc, {
    startY: yPos,
    head: [['Comparison Metric', 'DC Energy (Recommended)', 'Your Current Battery']],
    body: [
      ['Unit Price', `${formatINR(metrics.dcUnitCost)} + GST`, formatINR(metrics.theirUnitCost)],
      [`Total Cost (${input.quantity}x)`, `${formatINR(metrics.dcTotalCost)} + GST`, formatINR(metrics.theirTotalCost)],
      ['Total Warranty', metrics.dcWarrantyLabel, theirWarrantyText],
      ['Cost per Warranty Year', `${formatINR(metrics.dcCostPerYear)} / yr`, theirPerYearText],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [26, 28, 25],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 10,
      minCellHeight: 10,
    },
    bodyStyles: {
      fontSize: 10,
      cellPadding: 4,
      textColor: [40, 40, 40],
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [245, 247, 244] },
      1: { fontStyle: 'bold', fillColor: [237, 247, 224], textColor: [64, 110, 24] },
      2: { fillColor: [254, 242, 242], textColor: [153, 27, 27] },
    },
    margin: { left: margin, right: margin },
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  if (metrics.annualSavings !== null && metrics.annualSavings > 0) {
    doc.setFillColor(237, 247, 224);
    doc.roundedRect(margin, yPos, pageWidth - margin * 2, 16, 3, 3, 'F');
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor('#4A7C1C');
    doc.text(
      `You save ${formatINR(metrics.annualSavings)} every year of warranty with DC Energy ${input.chemistry}!`,
      pageWidth / 2,
      yPos + 10,
      { align: 'center' }
    );
    yPos += 24;
  } else {
    yPos += 6;
  }

  // Subtle Pro-Rata Fine Print
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor('#666666');
  doc.text(`DC Energy ${input.chemistry} Pro-Rata Schedule (Fine Print):`, margin, yPos);
  yPos += 4;

  autoTable(doc, {
    startY: yPos,
    head: [['Period', 'Duration', 'Pro-Rata Time Range', 'Customer Pays']],
    body: metrics.proRataSchedule.map((p) => [p.period, p.duration, p.range, p.customerPays]),
    theme: 'plain',
    headStyles: { fontSize: 7.5, textColor: [110, 110, 110], fontStyle: 'bold', cellPadding: 1.5 },
    bodyStyles: { fontSize: 7.5, textColor: [120, 120, 120], cellPadding: 1.5 },
    margin: { left: margin, right: margin },
  });

  // Stamp & Footer
  if (stampResult) {
    doc.addImage(stampResult.data, 'PNG', pageWidth - margin - 26, pageHeight - 40, 24, 24);
  }

  const footerY = pageHeight - 10;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor('#777777');
  doc.text('www.cnergy.co.in  |  +91 89563 40980', margin, footerY);
  doc.text('info@cnergy.co.in', pageWidth - margin, footerY, { align: 'right' });

  const safeCompany = (input.company_name || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`DC_Energy_Comparison_${safeCompany}.pdf`);
};
