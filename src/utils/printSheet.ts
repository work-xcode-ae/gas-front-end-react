import { useEffect } from 'react';

/**
 * R2-07: prints the report on screen (the element with class «print-sheet») as clean A4 pages.
 * The sheet used to be printed in place: inside the page layout, right-to-left in every language, with the on-screen scroll width
 * (900px) that is wider than the page — so columns were cut and moved away from their headers.
 * Now a copy of the sheet is placed directly under <body> while printing and everything else is hidden. The table takes the
 * page width, so every header stays above its column; the header row repeats on each page and rows are never split.
 * Works for the print button and for Ctrl+P / «Save as PDF». `landscape` is for reports with many columns.
 */
export function useSheetPrint(landscape: boolean) {
  useEffect(() => {
    let host: HTMLElement | null = null, style: HTMLStyleElement | null = null;
    const clean = () => { host?.remove(); style?.remove(); host = style = null; };
    const before = () => {
      clean();
      const sheet = document.querySelector('.print-sheet');
      if (!sheet) return;
      host = document.createElement('div');
      host.className = 'print-host';
      host.dir = getComputedStyle(sheet).direction;
      host.appendChild(sheet.cloneNode(true));
      style = document.createElement('style');
      style.textContent = css(landscape);
      document.head.appendChild(style);
      document.body.appendChild(host);
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', clean);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', clean); clean(); };
  }, [landscape]);
}

const css = (landscape: boolean) => `
.print-host { display: none; }
@media print {
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; height: auto !important; overflow: visible !important; }
  body > *:not(.print-host) { display: none !important; }
  body > .print-host { display: block !important; width: 100%; }
  .print-host * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .print-host .print-sheet { position: static !important; width: 100% !important; padding: 0 !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; visibility: visible !important; }
  .print-host .no-print { display: none !important; }
  .print-host .ant-table-container, .print-host .ant-table-content, .print-host .ant-table-wrapper, .print-host .ant-table { overflow: visible !important; }
  .print-host .ant-table-container::before, .print-host .ant-table-container::after { display: none !important; }
  .print-host table { width: 100% !important; min-width: 0 !important; table-layout: fixed !important; border-collapse: collapse !important; }
  .print-host thead { display: table-header-group; }
  .print-host tfoot, .print-host .ant-table-summary { display: table-row-group !important; }
  .print-host tr { break-inside: avoid; }
  .print-host .ant-table-cell { padding: 4px 6px !important; font-size: 10.5px !important; white-space: normal !important; overflow-wrap: anywhere; position: static !important; }
  .print-host .ant-table-cell .ant-typography { font-size: inherit !important; }
  .print-host .ant-tag { font-size: 9.5px !important; line-height: 16px !important; margin: 0 !important; padding: 0 5px !important; white-space: normal !important; }
}`;
