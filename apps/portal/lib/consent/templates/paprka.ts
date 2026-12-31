/**
 * PAPrKA's own consent form: their signed PDF template, filled in at fixed positions.
 * Registered by study id in lib/consent/pdf.ts; every other study gets the generic PDF.
 */
import path from "path"
import { promises as fs } from 'fs';
import {
  PDFDocument,
  rgb,
  StandardFonts,
  PDFPage,
  PDFFont,
} from 'pdf-lib';

const PDF_TEMPLATE = '/public/study/paprka/resources/consent_form.pdf';

const PDF_PAGE: Record<string, number> = {
  date: 1,
  first_name: 1,
  last_name: 1,
  signature: 2,
  'M-Confirmed read': 0,
  'M-Ack vol involvement': 0,
  'M-Ack understand involvement': 0,
  'M-Permission to collect PGHD': 0,
  'M-Permission to create joined dataset': 0,
  'M-Permission to access/work with NJR': 0,
  'M-Agree data in publications': 0,
  'M-Ack regulatory access': 1,
  'M-Agree take part': 1,
  'O-Agree UoM holding data': 1,
  'O-Prize draw': 1,
  'O-Contact future': 1,
  'O-Summary findings': 1,
  'O-Newsletter': 1,
};

type Point = [number, number];
type Rect = [number, number, number, number];

const PDF_COORDS: Record<string, Point | Rect> = {
  date: [400, 715],
  first_name: [75, 715],
  last_name: [230, 715],
  signature: [70, 180, 510, 280],
  'M-Confirmed read': [500, 226],
  'M-Ack vol involvement': [500, 310],
  'M-Ack understand involvement': [500, 386],
  'M-Permission to collect PGHD': [500, 450],
  'M-Permission to create joined dataset': [500, 556],
  'M-Permission to access/work with NJR': [500, 664],
  'M-Agree data in publications': [500, 718],
  'M-Ack regulatory access': [500, 100],
  'M-Agree take part': [500, 150],
  'O-Agree UoM holding data': [500, 260],
  'O-Prize draw': [500, 340],
  'O-Contact future': [500, 400],
  'O-Summary findings': [500, 440],
  'O-Newsletter': [500, 480],
};


function adaptY(page: PDFPage, y: number): number {
  return page.getHeight() - y;
}

function adaptPoint(page: PDFPage, [x, y]: Point) {
  return { x, y: adaptY(page, y) };
}

function drawBezierTick(page: PDFPage, anchor: Point, scale = 1.0, thickness = 2) {
  const [x, yTop] = anchor;
  const y = adaptY(page, yTop) + 16;
  const pathData = 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';
  page.drawSvgPath(pathData, {
    x,
    y,
    borderColor: rgb(0, 0, 0),
    borderWidth: thickness,
    scale: 1,
  });
}

async function drawSignature(
  pdfDoc: PDFDocument,
  page: PDFPage,
  rect: Rect,
  dataUrl: string,
) {
  const bytes = Buffer.from(dataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64');

  // pdf-lib can work out PNG vs JPG automatically
  const img = dataUrl.includes('jpeg') || dataUrl.includes('jpg')
    ? await pdfDoc.embedJpg(bytes)
    : await pdfDoc.embedPng(bytes);

  const [rx0, ry0, rx1, ry1] = rect;
  const rectWidth = rx1 - rx0;
  const rectHeight = ry1 - ry0;

  // Keep aspect ratio & fit inside the rectangle

  const width = Math.min(img.width * 0.75, rectWidth)
  const height = Math.min(img.height * 0.75, rectHeight)

  // const width = img.width * scale;
  // const height = img.height * scale;

  const x = rx0 + (rectWidth - width) / 2;
  const yTopBased = ry0 + (rectHeight - height) / 2;
  const y = adaptY(page, yTopBased + height); // convert to bottom-left
  page.drawImage(img, { x, y, width, height });
}

async function drawText(
  pdfDoc: PDFDocument,
  page: PDFPage,
  pt: Point,
  text: string,
  font?: PDFFont,
) {
  const f = font ?? (await pdfDoc.embedFont(StandardFonts.Helvetica));
  const { x, y } = adaptPoint(page, pt);
  page.drawText(text, { x, y, size: 11, font: f });
}

function getConsentItems(consent: any) {
  const {first_name, last_name, date, signature, consentedAt, ...items} = consent
  return items
}

export async function paprkaConsentPdf(consentData: any): Promise<Uint8Array> {
  const templateBytes = await fs.readFile(path.join(process.cwd(), PDF_TEMPLATE));
  const pdfDoc = await PDFDocument.load(templateBytes);
  const consent = consentData.consent ?? consentData;
  const consentItems = getConsentItems(consent);
  const consentMeta = consent;

  // Tick every selected checkbox
  for (const [key, isChecked] of Object.entries(consentItems)) {
    // Only PAPrKA's own statements have a box on the form
    if (!isChecked || !(key in PDF_PAGE)) continue;

    const page = pdfDoc.getPage(PDF_PAGE[key]);
    drawBezierTick(page, PDF_COORDS[key] as Point);
  }

  // Text fields
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const textFields = [
    'first_name',
    'last_name',
    'date',
  ];
  for (const name of textFields) {
    const page = pdfDoc.getPage(PDF_PAGE[name]);
    await drawText(
      pdfDoc,
      page,
      PDF_COORDS[name] as Point,
      consentMeta[name],
      font,
    );
  }

  // Signature image
  const sigPage = pdfDoc.getPage(PDF_PAGE.signature);
  await drawSignature(
    pdfDoc,
    sigPage,
    PDF_COORDS.signature as Rect,
    consentMeta.signature /* data-URL string */,
  );
  // Serialize
  const output = await pdfDoc.save(); // Uint8Array
  await pdfDoc.flush();
  return output;
}
