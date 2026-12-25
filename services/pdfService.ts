
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import QRCode from 'qrcode';
import { BatterySpecs, ProcessedData } from '../types';
import { COLORS, LOGO_URL, STAMP_URL, DATASHEET_TEMPLATE_URL } from '../constants';

// Helper to load and downscale image so PDF stays compact (KBs instead of MBs)
// Automatically falls back to /api/proxy-image if direct CORS loading fails
const loadImage = (url: string, maxDim: number = 220, triedProxy: boolean = false): Promise<{ data: string, width: number, height: number } | null> => {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.src = url;
        img.onload = () => {
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const targetW = Math.max(1, Math.round(img.width * scale));
            const targetH = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(img, 0, 0, targetW, targetH);
            resolve({
                data: canvas.toDataURL('image/png'),
                width: targetW,
                height: targetH
            });
        };
        img.onerror = async () => {
            if (!triedProxy && !url.startsWith('/api/proxy-image') && (url.startsWith('http://') || url.startsWith('https://'))) {
                const proxied = await loadImage(`/api/proxy-image?url=${encodeURIComponent(url)}`, maxDim, true);
                resolve(proxied);
                return;
            }
            console.warn(`Failed to load image: ${url}`);
            resolve(null);
        };
    });
};

export interface GeneratedPdfSpecs {
    voltage?: number;
    capacity?: number;
    energyWh?: number;
    weight?: number;
    chemistry?: 'LFP' | 'NMC';
}

export interface GeneratedPdfResult {
    pdfUrl?: string;
    unitId: string;
    sizeBytes: number;
    savedToServer: boolean;
    specs?: GeneratedPdfSpecs;
}

const parsePositiveFloat = (val?: string | number | null): number | undefined => {
    if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : undefined;
    if (!val) return undefined;
    const match = String(val).match(/([0-9]+(?:\.[0-9]+)?)/);
    if (!match) return undefined;
    const parsed = parseFloat(match[1]);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

export const generatePDF = async (
    specs: BatterySpecs,
    data: ProcessedData,
    chartElementIds: string[],
    documentType: 'report' | 'datasheet' = 'report'
): Promise<GeneratedPdfResult> => {
    const isDatasheet = documentType === 'datasheet';
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
    });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;

    const logoResult = await loadImage(LOGO_URL, 220);
    const stampResult = await loadImage(STAMP_URL, 220);
    const templateResult = isDatasheet ? await loadImage(DATASHEET_TEMPLATE_URL, 1600) : null;
    const productImageResult = isDatasheet && specs.productImageUrl?.trim()
        ? await loadImage(specs.productImageUrl.trim(), 1200)
        : null;

    // Generate QR Code
    let qrCodeDataUrl = "";
    let coverQrDataUrl = "";
    try {
        qrCodeDataUrl = await QRCode.toDataURL(data.fileName, { width: 120, margin: 0 });
        if (isDatasheet) {
            coverQrDataUrl = await QRCode.toDataURL(data.fileName, {
                width: 240,
                margin: 0,
                color: { dark: '#78AD3E', light: '#00000000' }
            });
        }
    } catch (e) {
        console.warn("Failed to generate QR code", e);
    }

    // ================= COVER PAGE (Datasheet Only) =================
    if (isDatasheet) {
        if (templateResult) {
            doc.addImage(templateResult.data, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
        } else {
            doc.setFillColor(234, 232, 221);
            doc.rect(0, 0, pageWidth, pageHeight, 'F');
        }

        // Top-right QR Code
        if (coverQrDataUrl) {
            doc.addImage(coverQrDataUrl, 'PNG', pageWidth - 33, 6, 25, 25, undefined, 'FAST');
        }

        // Series Title ("CNERCELL LFP SERIES" / "CNERCELL NMC SERIES")
        doc.setFontSize(24);
        doc.setFont("helvetica", "bold");
        const prefixText = "CNERCELL ";
        const seriesSuffix = `${specs.chemistry} SERIES`;
        const totalTitleW = doc.getTextWidth(prefixText) + doc.getTextWidth(seriesSuffix);
        const startTitleX = (pageWidth - totalTitleW) / 2;

        doc.setTextColor("#2D312E");
        doc.text(prefixText, startTitleX, 58);
        doc.setTextColor(COLORS.primary);
        doc.text(seriesSuffix, startTitleX + doc.getTextWidth(prefixText), 58);

        // Voltage & Capacity Subtitle ("60.8V 30Ah")
        doc.setTextColor("#2D312E");
        doc.text(`${specs.nominalVoltage}V ${specs.ratedCapacity}Ah`, pageWidth / 2, 70, { align: 'center' });

        // Product Image centered in main red box area
        if (productImageResult) {
            const boxX = 35;
            const boxY = 90;
            const boxW = pageWidth - 70; // 140mm
            const boxH = 144;
            const imgRatio = productImageResult.width / productImageResult.height;
            const boxRatio = boxW / boxH;
            let drawW = boxW;
            let drawH = boxH;
            if (imgRatio > boxRatio) {
                drawH = boxW / imgRatio;
            } else {
                drawW = boxH * imgRatio;
            }
            const drawX = boxX + (boxW - drawW) / 2;
            const drawY = boxY + (boxH - drawH) / 2;
            doc.addImage(productImageResult.data, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');
        }

        doc.addPage();
    }

    // --- Header Function ---
    const addHeader = (isFirstPage: boolean = false) => {
        const headerY = 10;
        const targetSize = 25; // Matching QR Code Size approx

        // 1. Logo (Left) - Force size to match QR Code area roughly
        if (logoResult) {
            // Keep aspect ratio but fit within box
            const ratio = logoResult.width / logoResult.height;
            const w = ratio >= 1 ? targetSize : targetSize * ratio;
            const h = ratio < 1 ? targetSize : targetSize / ratio;
            doc.addImage(logoResult.data, 'PNG', margin, headerY, w, h, undefined, 'FAST');
        } else {
            doc.setTextColor(COLORS.primary);
            doc.setFontSize(14);
            doc.setFont("helvetica", "bold");
            doc.text("DC ENERGY", margin, headerY + 8);
        }

        // 2. Title - "Cnercell [LFP/NMC] series"
        // Style: "Cnercell" (Dark Grey/Black), "LFP series" (Green)
        // Font: Bold, Large
        const titleX = margin + 40;
        const titleY = headerY + 12;

        doc.setFontSize(24);
        doc.setFont("helvetica", "bold");

        // "Cnercell"
        doc.setTextColor("#41463F"); // Dark Grey
        doc.text("Cnercell", titleX, titleY);

        // "LFP series" or "NMC series"
        const seriesText = ` ${specs.chemistry} series`;
        const cnercellWidth = doc.getTextWidth("Cnercell");

        doc.setTextColor(COLORS.primary); // Green
        doc.text(seriesText, titleX + cnercellWidth, titleY);

        // 3. QR Code (Right top on Page 1)
        if (isFirstPage && qrCodeDataUrl) {
            doc.addImage(qrCodeDataUrl, 'PNG', pageWidth - margin - targetSize, headerY, targetSize, targetSize, undefined, 'FAST');
        }

        // Line
        const lineY = headerY + targetSize + 5;
        doc.setDrawColor(COLORS.secondary);
        doc.setLineWidth(0.5);
        doc.line(margin, lineY, pageWidth - margin, lineY);

        return lineY;
    };

    // --- Footer Function ---
    const addFooter = (pageNumber: number) => {
        const footerY = pageHeight - 10;

        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(COLORS.text); // Greyish text

        // Website (Left)
        doc.text("www.cnergy.co.in", margin, footerY);

        // Page Number (Center)
        doc.text(`Page ${pageNumber}`, pageWidth / 2, footerY, { align: 'center' });

        // Email (Right)
        doc.text("info@cnergy.co.in", pageWidth - margin, footerY, { align: 'right' });
    };

    // --- Style Helpers ---
    const sharedTableOptions = {
        theme: 'grid' as const,
        headStyles: {
            fillColor: [51, 51, 51],
            textColor: [255, 255, 255],
            fontStyle: 'bold' as 'bold',
            halign: 'left' as 'left',
            valign: 'middle' as 'middle',
            minCellHeight: 10,
            fontSize: 10
        },
        bodyStyles: {
            textColor: COLORS.text,
            fontSize: 10,
            cellPadding: 3,
            valign: 'middle' as 'middle',
            lineColor: [200, 200, 200],
            lineWidth: 0.1
        },
        columnStyles: {
            // Column 0: Light Green Background, Bold Text
            0: { width: 80, fillColor: [237, 247, 224], fontStyle: 'bold' },
            // Column 1: White Background
            1: { fillColor: [255, 255, 255] }
        },
        margin: { left: margin, right: margin }
    };

    // ================= PAGE 1 (Overview — Page 2 in Datasheet mode) =================
    let yPos = isDatasheet ? 20 : addHeader(true) + 15;

    // 1. PRODUCT OVERVIEW
    doc.setFontSize(16);
    doc.setTextColor(COLORS.text);
    doc.setFont("helvetica", "normal");
    doc.text(`1. Product Overview: `, margin, yPos);

    doc.setTextColor(COLORS.primary);
    doc.setFont("helvetica", "bold");
    doc.text(data.fileName, margin + 55, yPos);
    yPos += 10;

    const prismaticTypes = ['50Ah', '100Ah', '105Ah', '230Ah', '628Ah'];
    const cylindricalTypes = ['18650', '21700', '26650', '32700', '32140'];
    let terminalType = specs.terminalType || "Spot Welded Nickel / M6 Bolted";
    if (!isDatasheet && specs.cellType) {
        if (prismaticTypes.includes(specs.cellType)) terminalType = "M6 Bolted";
        else if (cylindricalTypes.includes(specs.cellType)) terminalType = "Spot Welded Nickel";
    }

    let dimensionsStr = specs.dimensions || "(L) x (W) x (H) mm";
    if (specs.length && specs.width && specs.height) {
        dimensionsStr = `${specs.length} (L) x ${specs.width} (W) x ${specs.height} (H) mm`;
    }

    const energy = (specs.nominalVoltage * specs.ratedCapacity).toFixed(0);
    const trace = !isDatasheet && data.traceability?.found ? data.traceability : undefined;
    const bmsSummaryText = trace && trace.bms.length > 0
        ? trace.bms.map(b => {
            const make = b.makeModel ? ` (${b.makeModel.trim()})` : '';
            const sn = b.serials.length > 0 ? ` [${b.serials.join(', ')}]` : '';
            return `${b.name}${make}${sn}`;
        }).join('; ')
        : undefined;

    const chemistryDisplay = isDatasheet
        ? (specs.chemistry === 'LFP'
            ? 'Lithium Iron Phosphate (LiFePO4)'
            : 'Nickel Manganese Cobalt (NMC)')
        : specs.chemistry;

    const applicationDisplay = isDatasheet
        ? ((specs.applications && specs.applications.length > 0)
            ? specs.applications.join(', ')
            : 'Inverters, UPS, Pumps, Solar Storage')
        : ((specs.applications && specs.applications.length > 0)
            ? specs.applications.join(' / ')
            : 'Custom');

    const bmsRow = isDatasheet
        ? [["BMS", specs.bms || "Manufactured in India (Hardware)"]]
        : (bmsSummaryText ? [["BMS Used", bmsSummaryText]] : []);

    const specData = [
        ["Battery Chemistry", chemistryDisplay],
        ["Cells", specs.cellType || "32700/100Ah"],
        ...bmsRow,
        ["Nominal Voltage", `${specs.nominalVoltage} V`],
        ["Application", applicationDisplay],
        ["Configuration", `${specs.series}S ${specs.parallel}P`],
        ["Nominal Capacity", `${specs.ratedCapacity} Ah`],
        ["Usable Energy", `${energy} Wh`],
        ["Maximum Continuous\nDischarge (Charge) Current", "1C (0.5C)"],
        ["Charging", "CC-CV"],
        ["Terminal Type", terminalType],
        ["Dimensions", dimensionsStr],
        ["Weight", specs.weight || "numeric entry kg"],
        ["Cycle Life (80% DOD)", `${specs.ratedLifeCycle} Cycles`],
        ["Warranty Period", isDatasheet ? specs.warrantyPeriod : specs.warrantyPeriod + " *"],
    ];

    autoTable(doc, {
        startY: yPos,
        head: [['Parameter', 'Value']],
        body: specData,
        ...sharedTableOptions
    });

    // Page 1 Footer Note
    const finalY = (doc as any).lastAutoTable.finalY + 10;
    if (finalY < pageHeight - 25) {
        doc.setFontSize(8);
        doc.setFont("helvetica", "italic");
        doc.setTextColor(COLORS.accent);
        const termsText = isDatasheet
            ? `*Life at 25°C, 0.5C charge/discharge\n**Terms and Conditions apply: https://www.cnergy.co.in/#/terms`
            : `*Life at 25°C, 0.5C charge/discharge\n**Terms and Conditions apply`;
        doc.text(termsText, margin, finalY);
    }


    // ================= PAGE 2: Graphics & Summary =================
    doc.addPage();
    yPos = 20; // Simple top margin for subsequent pages

    // 2. PERFORMANCE GRAPHICS
    doc.setFontSize(16);
    doc.setTextColor(COLORS.text);
    doc.setFont("helvetica", "normal");
    doc.text("2. Performance Graphics", margin, yPos);
    yPos += 10;

    // Charts (2x2)
    const chartWidth = (pageWidth - (margin * 2.5)) / 2;
    const chartHeight = 55;
    let chartBottomY = yPos;

    for (let i = 0; i < chartElementIds.length; i++) {
        const el = document.getElementById(chartElementIds[i]);
        if (el) {
            try {
                const canvas = await html2canvas(el, { scale: 1.5, backgroundColor: '#ffffff' });
                const imgData = canvas.toDataURL('image/jpeg', 0.78);

                const col = i % 2;
                const row = Math.floor(i / 2);

                const x = margin + (col * (chartWidth + margin / 2));
                const y = yPos + (row * (chartHeight + 10));

                doc.addImage(imgData, 'JPEG', x, y, chartWidth, chartHeight, undefined, 'FAST');

                if (i === chartElementIds.length - 1) {
                    chartBottomY = y + chartHeight + 15;
                }
            } catch (e) {
                console.error("Chart capture failed", e);
            }
        }
    }

    yPos = chartBottomY;

    // 3. TEST SUMMARY (Skipped in Datasheet mode)
    if (!isDatasheet && data.loopSummary.length > 0) {
        doc.setFontSize(16);
        doc.setTextColor(COLORS.text);
        doc.setFont("helvetica", "normal");
        doc.text("3. Test Summary", margin, yPos);
        yPos += 6;

        const excludedTerms = ['capacity attenuation', 'charge and discharge efficiency', 'device id', 'cycle number'];

        const formatTime = (val: string | number) => {
            if (typeof val !== 'string') return val;
            // Expected format HH:MM:SS or similar
            const parts = val.split(':');
            if (parts.length >= 2) {
                const h = parseInt(parts[0], 10);
                const m = parseInt(parts[1], 10);
                return `${h} Hour ${m} Min`;
            }
            return val;
        };

        const loopBody = data.loopSummary
            .filter(l => !excludedTerms.some(term => l.metric.toLowerCase().includes(term)))
            .map(l => {
                let val = l.value;
                let metric = l.metric;

                // Energy Unit Conversion (kWh -> Wh)
                if (metric.toLowerCase().includes('charging energy') || metric.toLowerCase().includes('discharging energy')) {
                    const numVal = parseFloat(String(val));
                    if (!isNaN(numVal)) {
                        // Check if it's likely kWh (small number < 100 for typical modules, or just based on instruction)
                        // Prompt says: "values and heading... in Wh not in KWh". Assuming input is kWh.
                        val = (numVal * 1000).toFixed(2) + " Wh";
                    }
                    // Update Heading/Metric Name
                    metric = metric.replace(/\(kWh\)/i, '(Wh)').replace(/kWh/i, 'Wh');
                }

                if (metric.toLowerCase().includes('time')) {
                    val = formatTime(val);
                }
                return [metric, val];
            });

        autoTable(doc, {
            startY: yPos,
            head: [['Metric', 'Result']],
            body: loopBody,
            ...sharedTableOptions
        });
    }

    // ================= SECTION 4 (Optional): BMS & Cell-Level Test Data (Skipped in Datasheet mode) =================
    let nextSectionNum = isDatasheet ? 3 : 4;
    if (!isDatasheet && trace && (trace.bms.length > 0 || trace.cells.length > 0)) {
        const traceMargin = 10;
        doc.addPage();
        yPos = 13;

        doc.setFontSize(14);
        doc.setTextColor(COLORS.text);
        doc.setFont("helvetica", "normal");
        doc.text(`${nextSectionNum}. BMS & Cell Traceability Data`, traceMargin, yPos);
        nextSectionNum += 1;
        yPos += 6;

        if (trace.bms.length > 0) {
            doc.setFontSize(9.5);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(COLORS.primary);
            doc.text("BMS Used", traceMargin, yPos);
            yPos += 2.5;

            const bmsBody = trace.bms.map(b => [
                b.name || 'BMS',
                b.makeModel?.trim() || '-',
                b.serials.length > 0
                    ? b.serials.join(', ')
                    : (b.rawTokens && b.rawTokens.length > 0 ? b.rawTokens.join(', ') : 'Assigned'),
                b.invoiceNumber || '-'
            ]);

            autoTable(doc, {
                startY: yPos,
                head: [['BMS Model / Name', 'Make / Brand', 'Serial / Unit ID', 'Batch Invoice']],
                body: bmsBody,
                theme: 'grid' as const,
                headStyles: {
                    fillColor: [51, 51, 51] as [number, number, number],
                    textColor: [255, 255, 255] as [number, number, number],
                    fontStyle: 'bold' as const,
                    fontSize: 7.5,
                    cellPadding: 1.5,
                },
                bodyStyles: {
                    textColor: COLORS.text,
                    fontSize: 7.5,
                    cellPadding: 1.5,
                    lineColor: [200, 200, 200] as [number, number, number],
                    lineWidth: 0.1,
                },
                columnStyles: {
                    0: { fillColor: [237, 247, 224] as [number, number, number], fontStyle: 'bold' as const },
                },
                margin: { left: traceMargin, right: traceMargin, top: 12, bottom: 14 },
            });

            yPos = (doc as any).lastAutoTable.finalY + 5;
        }

        if (trace.cells.length > 0) {
            if (yPos > pageHeight - 40) {
                doc.addPage();
                yPos = 13;
            }
            doc.setFontSize(9.5);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(COLORS.primary);
            doc.text(`Cell-Level Test Data (${trace.cells.length} Cells)`, traceMargin, yPos);
            yPos += 4;

            if (trace.summary) {
                const parts: string[] = [];
                if (trace.summary.avgCapacityAh !== null) {
                    parts.push(`Capacity Avg: ${trace.summary.avgCapacityAh} Ah (Range: ${trace.summary.minCapacityAh ?? '-'} to ${trace.summary.maxCapacityAh ?? '-'} Ah)`);
                }
                if (trace.summary.avgResistance !== null) {
                    parts.push(`IR Avg: ${trace.summary.avgResistance} mOhm`);
                }
                if (trace.summary.avgVoltage !== null) {
                    parts.push(`Voltage Avg: ${trace.summary.avgVoltage} V`);
                }
                if (parts.length > 0) {
                    doc.setFontSize(7.5);
                    doc.setFont("helvetica", "normal");
                    doc.setTextColor(COLORS.accent);
                    doc.text(parts.join('  |  '), traceMargin, yPos);
                    yPos += 3.5;
                }
            }

            const cellBody = trace.cells.map((c, idx) => {
                const rawBatch = `${c.batchName}${c.makeModel ? ` (${c.makeModel.trim()})` : ''}`;
                const batchLabel = rawBatch.length > 34 ? `${rawBatch.slice(0, 31)}...` : rawBatch;
                return [
                    String(idx + 1),
                    c.serialNumber,
                    batchLabel,
                    c.capacityFormatted || '-',
                    c.resistance !== null && c.resistance !== undefined ? `${c.resistance} mOhm` : '-',
                    c.voltage !== null && c.voltage !== undefined ? `${c.voltage} V` : '-',
                    c.grade ? `Grade ${c.grade}` : '-',
                ];
            });

            // Compact single-line rows (~4.2mm/row) fit >= 45 rows on page 1 and 55+ rows on continuation pages
            autoTable(doc, {
                startY: yPos,
                head: [['#', 'Cell Serial Number', 'Cell Batch / Make', 'Capacity', 'IR (mOhm)', 'Voltage (V)', 'Grade']],
                body: cellBody,
                theme: 'grid' as const,
                headStyles: {
                    fillColor: [51, 51, 51] as [number, number, number],
                    textColor: [255, 255, 255] as [number, number, number],
                    fontStyle: 'bold' as const,
                    fontSize: 7.5,
                    cellPadding: { top: 1.2, bottom: 1.2, left: 1.2, right: 1.2 },
                    minCellHeight: 5.2,
                },
                bodyStyles: {
                    textColor: COLORS.text,
                    fontSize: 6.8,
                    cellPadding: { top: 0.65, bottom: 0.65, left: 1.2, right: 1.2 },
                    minCellHeight: 4.0,
                    overflow: 'ellipsize' as const,
                    lineColor: [210, 210, 210] as [number, number, number],
                    lineWidth: 0.1,
                },
                columnStyles: {
                    0: { cellWidth: 8, halign: 'center' as const, fillColor: [248, 250, 246] as [number, number, number] },
                    1: { cellWidth: 36, fontStyle: 'bold' as const, fillColor: [237, 247, 224] as [number, number, number] },
                    2: { cellWidth: 58 },
                    3: { cellWidth: 36 },
                    4: { cellWidth: 18 },
                    5: { cellWidth: 18 },
                    6: { cellWidth: 16 },
                },
                margin: { left: traceMargin, right: traceMargin, top: 12, bottom: 14 },
            });
        }
    }

    // ================= FINAL SECTION: Features & Protection =================
    doc.addPage();
    yPos = 20;

    // NOTABLE FEATURES
    doc.setFontSize(16);
    doc.setTextColor(COLORS.text);
    doc.setFont("helvetica", "normal");
    doc.text(`${nextSectionNum}. Notable Features`, margin, yPos);
    nextSectionNum += 1;
    yPos += 8;

    const chemistryFeature = specs.chemistry === 'LFP'
        ? "Ultra safe Lithium Iron Phosphate chemistry (no thermal run-away)"
        : "High Energy Density Nickel Manganese Cobalt (NMC) chemistry";

    const features = [
        `High lifespan: > ${specs.ratedLifeCycle} cycles`,
        "Deep discharge allowed up to 100%",
        chemistryFeature,
        "Embedded BMS (Battery Management System)",
        "No Lead, no rare earths, no acid, no degassing",
        "Excellent temperature robustness (-20 °C up to +60 °C)",
        "Flexible deployment: Used by packs in parallel",
        "Very low self discharge (<3 % per month)",
        "Lead-acid Comparison: About 50 % lighter, 40% smaller, and up to 180% capacity."
    ];

    doc.setFontSize(10);
    doc.setTextColor(COLORS.text);
    features.forEach(feat => {
        doc.text(`• ${feat}`, margin + 5, yPos);
        yPos += 5;
    });
    yPos += 10;

    // 5. PROTECTION PARAMETERS
    doc.setFontSize(16);
    doc.text(`${nextSectionNum}. Protection Parameters`, margin, yPos);
    nextSectionNum += 1;
    yPos += 8;

    // Logic for Protection Values according to LFP and NMC BMS
    // LFP BMS: Overcharge 3.65V/cell, Over-discharge 2.50V/cell
    // NMC BMS: Overcharge 4.25V/cell, Over-discharge 2.80V/cell
    const isLFP = specs.chemistry === 'LFP';
    const overChargePerCell = isLFP ? 3.65 : 4.25;
    const overDischargePerCell = isLFP ? 2.50 : 2.80;

    const totalOverCharge = (overChargePerCell * specs.series).toFixed(1);
    const totalOverDischarge = (overDischargePerCell * specs.series).toFixed(1);

    const ratedCurrent = specs.ratedCapacity; // Assume 1C
    const protectionCurrent = (ratedCurrent * 1.0).toFixed(0);
    const chargeCurrent = (ratedCurrent * 0.5).toFixed(0);

    const protectionData = [
        ["Protection Function", "Threshold/Specification"], // Header row embedded or use Head
        ["Overcharge Protection (Pack)", `${totalOverCharge}±0.2V`],
        ["Over-discharge Protection (Pack)", `${totalOverDischarge}±0.2V`],
        ["Short Circuit Protection", isDatasheet ? "10-500µs response" : "Yes"],
        ["Over-current Discharge (charge)", `${protectionCurrent}A (${chargeCurrent}A)`],
        ["Charge Temperature Range", "0°C to 45°C"],
        ["Discharge Temperature Range", "-20°C to 60°C"],
        ["Optimal Storage Temperature", "15°C to 35°C"],
        [isDatasheet ? "Cell Balance Current" : "Cell Balancing", isDatasheet ? "30±10mA" : "Yes (Passive)"]
    ];

    // Remove first row from data for autoTable head
    const pBody = protectionData.slice(1);

    autoTable(doc, {
        startY: yPos,
        head: [['Protection Function', 'Threshold/Specification']],
        body: pBody,
        ...sharedTableOptions
    });

    yPos = (doc as any).lastAutoTable.finalY + 15;

    // 6. CUSTOMISATION
    doc.setFontSize(16);
    doc.text(`${nextSectionNum}. Customisation`, margin, yPos);
    yPos += 8;

    doc.setFontSize(10);
    const customText = doc.splitTextToSize(
        "A range of customisation options are available to suit unique requirements. " +
        "Customers may select the integration of a smart BMS with advanced monitoring " +
        "(e.g. Bluetooth, RS485/CAN support, app connectivity), system displays for real-time status, " +
        "or bespoke enclosure modifications. These upgrades are provided at additional cost and can " +
        "be tailored to specific project needs in consultation with our technical team.",
        pageWidth - (margin * 2)
    );
    doc.text(customText, margin, yPos);


    // Final Warranty (Above Footer)
    const warrantyY = pageHeight - 35; // Moved up to clear footer area significantly
    doc.setFontSize(10);
    doc.setTextColor(COLORS.primary);
    doc.setFont("helvetica", "bold");
    doc.text("Warranty Statement:", margin, warrantyY);

    doc.setFontSize(9);
    doc.setTextColor(COLORS.text);
    doc.setFont("helvetica", "normal");
    doc.text(`${specs.warrantyPeriod} standard limited warranty applies to this product.\nSee full terms at www.cnergy.co.in`, margin + 37, warrantyY);

    // Stamp - Only for Test Reports, omitted on Datasheets
    if (!isDatasheet) {
        if (stampResult) {
            const stampSize = 25;
            // Position right aligned, vertically centered with text block roughly
            doc.addImage(stampResult.data, 'PNG', pageWidth - margin - stampSize - 10, warrantyY - 5, stampSize, stampSize, undefined, 'FAST');
        } else {
            doc.text("[Authorized QC Stamp]", pageWidth - margin - 50, warrantyY);
        }
    }

    const totalPages = doc.getNumberOfPages();
    for (let p = isDatasheet ? 2 : 1; p <= totalPages; p++) {
        doc.setPage(p);
        addFooter(p);
    }

    const unitId = trace?.unitId || data.fileName || (isDatasheet ? 'Battery_Datasheet' : 'Battery_Report');
    const pdfBlob = doc.output('blob');
    doc.save(`${data.fileName || (isDatasheet ? 'Battery_Datasheet' : 'Battery_Report')}.pdf`);

    const resolvedSpecs: GeneratedPdfSpecs = {
        voltage: parsePositiveFloat(specs.nominalVoltage),
        capacity: parsePositiveFloat(specs.ratedCapacity),
        energyWh: parsePositiveFloat(energy),
        weight: parsePositiveFloat(specs.weight),
        chemistry: specs.chemistry,
    };

    if (isDatasheet) {
        return {
            unitId,
            sizeBytes: pdfBlob.size,
            savedToServer: false,
            specs: resolvedSpecs,
        };
    }

    // Auto-upload generated PDF to server storage and link to finished_goods
    try {
        const qs = new URLSearchParams({
            unitId,
            fileName: data.fileName || '',
            fgId: trace?.finishedGoodId || '',
            voltage: resolvedSpecs.voltage !== undefined ? String(resolvedSpecs.voltage) : '',
            capacity: resolvedSpecs.capacity !== undefined ? String(resolvedSpecs.capacity) : '',
            energy: resolvedSpecs.energyWh !== undefined ? String(resolvedSpecs.energyWh) : '',
            weight: resolvedSpecs.weight !== undefined ? String(resolvedSpecs.weight) : '',
            chemistry: resolvedSpecs.chemistry || '',
        });
        const uploadRes = await fetch(`/api/save-report-pdf?${qs.toString()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/pdf' },
            body: pdfBlob,
        });
        if (uploadRes.ok) {
            const uploadJson = await uploadRes.json();
            return {
                pdfUrl: uploadJson.pdfUrl,
                unitId: uploadJson.unitId || unitId,
                sizeBytes: uploadJson.sizeBytes || pdfBlob.size,
                savedToServer: Boolean(uploadJson.success),
                specs: resolvedSpecs,
            };
        }
    } catch (uploadErr) {
        console.warn('Auto-saving report PDF to server failed:', uploadErr);
    }

    return {
        unitId,
        sizeBytes: pdfBlob.size,
        savedToServer: false,
        specs: resolvedSpecs,
    };
};

