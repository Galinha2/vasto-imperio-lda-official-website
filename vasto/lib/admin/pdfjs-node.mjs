import pdfjs from "pdfjs-dist/legacy/build/pdf.js";
import worker from "pdfjs-dist/legacy/build/pdf.worker.js";

if (!globalThis.pdfjsWorker) globalThis.pdfjsWorker = worker;

export default pdfjs;
