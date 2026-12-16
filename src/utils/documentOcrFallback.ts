import type {
  ScannedChallanFields,
  ScannedInsuranceFields,
  ScannedRcFields,
} from '../types/carvo';

function matchFirst(text: string, patterns: RegExp[]): string {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      return m[1].replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

export function parseDocumentText(
  rawText: string,
  docType: 'rc' | 'insurance' | 'challan',
  source: 'tesseract_ocr' | 'pdf_text'
):
  | { docType: 'rc'; data: ScannedRcFields }
  | { docType: 'insurance'; data: ScannedInsuranceFields }
  | { docType: 'challan'; data: ScannedChallanFields } {
  const upper = rawText.toUpperCase();

  if (docType === 'rc') {
    const regMatch = upper.match(/\b([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{1,4})\b/);
    const yearMatch = upper.match(/\b(20[0-2]\d|199\d)\b/);
    const ownerSerialMatch = upper.match(
      /(?:OWNER\s*(?:SR|SERIAL|NO)?\s*[:\-]?\s*)([1-4])/i
    );
    const chassisMatch = upper.match(
      /(?:CHASSIS\s*(?:NO)?\s*[:\-]?\s*[A-Z0-9]*)([A-Z0-9]{5})\b/
    );
    const engineMatch = upper.match(
      /(?:ENGINE\s*(?:NO)?\s*[:\-]?\s*[A-Z0-9]*)([A-Z0-9]{5})\b/
    );

    const fuelType = upper.includes('DIESEL')
      ? 'Diesel'
      : upper.includes('CNG')
        ? 'CNG'
        : upper.includes('ELECTRIC') || upper.includes('EV')
          ? 'Electric'
          : upper.includes('HYBRID')
            ? 'Hybrid'
            : upper.includes('PETROL')
              ? 'Petrol'
              : '';

    return {
      docType: 'rc',
      data: {
        registrationNumber: regMatch
          ? regMatch[1].replace(/\s+/g, ' ').trim()
          : '',
        ownerName: matchFirst(rawText, [
          /(?:Owner(?:'s)? Name|Name)\s*[:\-]\s*([A-Za-z .]{3,40})/i,
        ]),
        ownerSerial: ownerSerialMatch ? ownerSerialMatch[1] : '1',
        makerModel: matchFirst(rawText, [
          /(?:Maker(?:'s)? Name|Model|Maker\/Model)\s*[:\-]\s*([A-Za-z0-9 \-()/]{3,45})/i,
        ]),
        registrationYear: yearMatch ? yearMatch[1] : '',
        fuelType,
        chassisLast5: chassisMatch ? chassisMatch[1] : '',
        engineLast5: engineMatch ? engineMatch[1] : '',
        financerHypothecation: matchFirst(rawText, [
          /(?:Hypothecated To|Financer|HPA)\s*[:\-]\s*([A-Za-z0-9 .&\-]{3,45})/i,
        ]),
        extractionSource: source,
      },
    };
  }

  if (docType === 'insurance') {
    const policyType = upper.includes('THIRD')
      ? 'Third-Party'
      : upper.includes('STANDALONE')
        ? 'Standalone OD'
        : upper.includes('COMPREHENSIVE') || upper.includes('PACKAGE')
          ? 'Comprehensive'
          : '';
    const expiryMatch = rawText.match(
      /(?:Valid Upto|Expiry|To Date|Midnight of)\s*[:\-]?\s*(\d{1,2}[\/\-][A-Za-z0-9]{2,3}[\/\-]\d{2,4})/i
    );

    return {
      docType: 'insurance',
      data: {
        insurerName: matchFirst(rawText, [
          /([A-Za-z ]+(?:General Insurance|Insurance Co\.?|Lombard|ERGO|Allianz|Acko|Digit))/i,
        ]),
        policyNumber: matchFirst(rawText, [
          /(?:Policy\s*(?:No|Number)\s*[:\-]?\s*)([A-Z0-9\/\-]{6,30})/i,
        ]),
        policyType,
        expiryDate: expiryMatch ? expiryMatch[1] : '',
        extractionSource: source,
      },
    };
  }

  const fineMatch = rawText.match(
    /(?:Rs\.?|INR|₹|Amount|Fine)\s*[:\-]?\s*(\d{2,6})/i
  );
  const dateMatch = rawText.match(
    /(\d{1,2}[\/\-][A-Za-z0-9]{2,3}[\/\-]\d{2,4})/
  );
  const status =
    upper.includes('PAID') || upper.includes('DISPOSED')
      ? 'Paid'
      : upper.includes('PENDING') || upper.includes('UNPAID')
        ? 'Pending'
        : 'Unknown';

  return {
    docType: 'challan',
    data: {
      challanNumber: matchFirst(rawText, [
        /(?:Challan\s*(?:No|Number|ID)\s*[:\-]?\s*)([A-Z0-9\-]{6,30})/i,
      ]),
      date: dateMatch ? dateMatch[1] : '',
      offense: matchFirst(rawText, [
        /(?:Offen[cs]e|Violation)\s*[:\-]\s*([^\n]{4,70})/i,
      ]),
      fineAmountInr: fineMatch ? Number(fineMatch[1]) || 0 : 0,
      status,
      extractionSource: source,
    },
  };
}

async function extractTextOrCanvasFromPdf(
  file: File
): Promise<{ text: string; canvasBlob: Blob | null }> {
  const pdfjs = await import('pdfjs-dist');
  // Point PDF.js worker to the bundled module worker URL resolved by Vite
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  try {
    let extractedText = '';
    const maxPages = Math.min(pdf.numPages, 3);
    for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const pageStr = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      extractedText += `${pageStr}\n`;
    }

    if (extractedText.replace(/\s+/g, '').length >= 24) {
      return { text: extractedText, canvasBlob: null };
    }

    // Scanned image-only PDF: render page 1 to canvas for Tesseract OCR
    const page1 = await pdf.getPage(1);
    const viewport = page1.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { text: extractedText, canvasBlob: null };
    }

    await page1.render({ canvasContext: ctx, canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    canvas.width = 0;
    canvas.height = 0;
    return { text: extractedText, canvasBlob: blob };
  } finally {
    await loadingTask.destroy();
  }
}

export async function runOfflineOcrFallback(
  file: File,
  docType: 'rc' | 'insurance' | 'challan'
): Promise<
  | { docType: 'rc'; data: ScannedRcFields }
  | { docType: 'insurance'; data: ScannedInsuranceFields }
  | { docType: 'challan'; data: ScannedChallanFields }
> {
  if (file.type === 'application/pdf') {
    const { text, canvasBlob } = await extractTextOrCanvasFromPdf(file);
    if (text.replace(/\s+/g, '').length >= 24) {
      return parseDocumentText(text, docType, 'pdf_text');
    }
    if (canvasBlob) {
      const Tesseract = await import('tesseract.js');
      const objectUrl = URL.createObjectURL(canvasBlob);
      try {
        const result = await Tesseract.recognize(objectUrl, 'eng');
        return parseDocumentText(result.data.text || '', docType, 'tesseract_ocr');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }
    return parseDocumentText(text, docType, 'pdf_text');
  }

  const Tesseract = await import('tesseract.js');
  const objectUrl = URL.createObjectURL(file);

  try {
    const result = await Tesseract.recognize(objectUrl, 'eng');
    return parseDocumentText(result.data.text || '', docType, 'tesseract_ocr');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
