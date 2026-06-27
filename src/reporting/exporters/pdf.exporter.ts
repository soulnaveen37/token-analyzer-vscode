import fs from 'fs/promises';
import path from 'path';
import { IReportExporter, ReportPayload } from '../types.js';
import { logger } from '../../shared/utils/logger.js';

/**
 * PdfExporter
 *
 * Uses Puppeteer (headless Chromium) to open the HTML report and print it
 * to a PDF file. This is the best approach because:
 *  - The HTML report already exists as a beautiful, accurate visualization.
 *  - Chromium's print engine produces pixel-perfect, print-ready PDFs.
 *  - We avoid maintaining a separate "PDF layout" codebase.
 *
 * The flow:
 *   1. HtmlExporter generates report.html
 *   2. PdfExporter launches headless Chrome
 *   3. Chrome navigates to the file:// URL of report.html
 *   4. Chrome prints to PDF with A4 paper settings
 *   5. PDF is saved as report.pdf
 *
 * Why not pdfkit?
 *   pdfkit requires manually positioning every element (x, y coordinates).
 *   This means duplicating all the layout logic. Puppeteer reuses the CSS.
 */
export class PdfExporter implements IReportExporter {
  readonly format = 'pdf';

  async export(payload: ReportPayload, outputDir: string): Promise<string[]> {
    await fs.mkdir(outputDir, { recursive: true });
    const htmlPath = path.join(outputDir, 'report.html');
    const pdfPath = path.join(outputDir, 'report.pdf');

    // Ensure HTML file exists (HtmlExporter must run first)
    const htmlExists = await fs.access(htmlPath).then(() => true).catch(() => false);
    if (!htmlExists) {
      // Generate a minimal HTML inline if not present
      logger.warn('report.html not found. Run html export first. Generating PDF from inline HTML.');
      const { HtmlExporter } = await import('./html.exporter.js');
      const htmlExp = new HtmlExporter();
      await htmlExp.export(payload, outputDir);
    }

    try {
      // Dynamic import so the tool still works if puppeteer is not installed
      const puppeteer = await import('puppeteer');
      const browser = await puppeteer.default.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;
      await page.goto(fileUrl, { waitUntil: 'networkidle0', timeout: 30000 });

      await page.pdf({
        path: pdfPath,
        format: 'A4',
        printBackground: true,
        margin: { top: '1.5cm', bottom: '1.5cm', left: '1.2cm', right: '1.2cm' },
      });

      await browser.close();
      return [pdfPath];
    } catch (err: unknown) {
      logger.error('PDF generation failed. Ensure puppeteer is installed: npm install puppeteer', err as Error);
      return [];
    }
  }
}
