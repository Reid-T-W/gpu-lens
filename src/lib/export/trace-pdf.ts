"use client";

import { jsPDF } from "jspdf";
import type { EventLog } from "@/lib/sim/events";
import { explainEvent } from "@/lib/explanations/event-explainer";

/**
 * Converts an inline SVG element to a PNG data URL by serializing it,
 * drawing it onto a canvas via an Image, and exporting.
 * This avoids html2canvas limitations with SVG content.
 */
async function svgToDataURL(svgElement: SVGSVGElement): Promise<string | null> {
  // Clone the SVG to avoid mutating the live DOM
  const clone = svgElement.cloneNode(true) as SVGSVGElement;

  // Ensure the SVG has explicit width/height for rendering
  const bbox = svgElement.getBoundingClientRect();
  const width = Math.round(bbox.width * 1.5); // scale for quality
  const height = Math.round(bbox.height * 1.5);

  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  // Inline computed styles for elements that use CSS variables or classes
  // (the canvas won't have access to the page's stylesheets)
  inlineStyles(clone);

  // Serialize to XML string
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);

  // Create a Blob and object URL
  const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  try {
    // Draw onto canvas via Image
    const img = new Image();
    img.width = width;
    img.height = height;

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG image load failed"));
      img.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Fill with dark background (matches the SVG background)
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Recursively inlines computed styles on SVG elements so they render
 * correctly when serialized outside the document context.
 * Focuses on fill, stroke, font, opacity — the properties used in the GPU renderer.
 */
function inlineStyles(element: Element): void {
  if (!(element instanceof SVGElement || element instanceof HTMLElement)) return;

  const computed = window.getComputedStyle(element);
  const style = (element as SVGElement).style;

  // Only inline the properties that matter for our SVG rendering
  const props = [
    "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset",
    "opacity", "font-size", "font-weight", "font-family", "text-anchor",
    "dominant-baseline", "visibility", "display",
  ];

  for (const prop of props) {
    const value = computed.getPropertyValue(prop);
    if (value && value !== "none" && value !== "normal" && value !== "") {
      style.setProperty(prop, value);
    }
  }

  // Recurse into children
  for (const child of Array.from(element.children)) {
    inlineStyles(child);
  }
}

/**
 * Export the simulation trace as a PDF.
 *
 * For each event in the trace:
 * - Shows the event number, cycle, type, and full explanation
 * - Captures a screenshot of the simulation panel at that event
 *
 * Also includes:
 * - Kernel name
 * - Export date
 * - Total event count
 */
export async function exportTracePDF(
  eventLog: EventLog,
  currentIndex: number,
  kernelName: string,
  simulationPanelElement: HTMLElement,
  jumpTo: (index: number) => void
): Promise<void> {
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  const events = eventLog.events.slice(0, currentIndex + 1);
  const exportDate = new Date().toLocaleString();

  // --- Title Page ---
  pdf.setFontSize(24);
  pdf.setTextColor(30, 41, 59); // slate-800
  pdf.text("GPU Simulation Trace", pageWidth / 2, 40, { align: "center" });

  pdf.setFontSize(14);
  pdf.setTextColor(71, 85, 105); // slate-600
  pdf.text(`Kernel: ${kernelName}`, pageWidth / 2, 55, { align: "center" });
  pdf.text(`Exported Events: ${events.length} / ${eventLog.events.length} total`, pageWidth / 2, 65, { align: "center" });
  pdf.text(`Exported: ${exportDate}`, pageWidth / 2, 75, { align: "center" });
  pdf.text(`Total Cycles: ${eventLog.totalCycles}`, pageWidth / 2, 85, { align: "center" });

  // --- Event Pages ---
  for (let i = 0; i < events.length; i++) {
    const event = events[i];

    // Move playback to this event so the simulation panel updates
    jumpTo(i);

    // Wait for React to re-render
    await new Promise((resolve) => setTimeout(resolve, 150));

    // Capture screenshot by serializing the SVG to a canvas
    let imgData: string | null = null;
    try {
      // Find the SVG element inside the panel
      const svgElement = simulationPanelElement.querySelector('svg[data-testid="gpu-renderer-svg"]') as SVGSVGElement | null;
      if (svgElement) {
        imgData = await svgToDataURL(svgElement);
      }
    } catch {
      // If screenshot fails, continue without it
      imgData = null;
    }

    // New page for each event
    pdf.addPage();

    // Event header
    pdf.setFontSize(11);
    pdf.setTextColor(30, 41, 59);
    pdf.text(`Event ${i + 1} / ${events.length}`, margin, margin);
    pdf.setFontSize(9);
    pdf.setTextColor(100, 116, 139); // slate-500
    pdf.text(`Kernel: ${kernelName} | ${exportDate}`, pageWidth - margin, margin, { align: "right" });

    // Event details
    let y = margin + 10;

    pdf.setFontSize(10);
    pdf.setTextColor(30, 41, 59);
    pdf.text(`Type: ${event.type}`, margin, y);
    y += 6;
    pdf.text(`Cycle: ${event.cycle}`, margin, y);
    y += 6;
    if (event.sourceLine !== undefined) {
      pdf.text(`Source Line: ${event.sourceLine + 1}`, margin, y);
      y += 6;
    }

    // Full explanation
    pdf.setFontSize(9);
    pdf.setTextColor(51, 65, 85); // slate-700
    const explanation = explainEvent(event);
    const splitExplanation = pdf.splitTextToSize(explanation, contentWidth);
    pdf.text(splitExplanation, margin, y);
    y += splitExplanation.length * 4 + 4;

    // Screenshot
    if (imgData) {
      const imgY = y + 2;
      const availableHeight = pageHeight - imgY - margin;
      const imgWidth = contentWidth;
      const imgHeight = Math.min(availableHeight, contentWidth * 0.55); // aspect ratio cap
      pdf.addImage(imgData, "PNG", margin, imgY, imgWidth, imgHeight);
    }
  }

  // Save
  const filename = `gpu-trace-${kernelName.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.pdf`;
  pdf.save(filename);
}
