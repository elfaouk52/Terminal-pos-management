import {useState} from 'react';
import {Download} from 'lucide-react';
import {t, useLanguage} from './i18n';

export type ReportRows = (string | number | undefined)[][];

export async function reportWorkbook(title: string, rows: ReportRows, rightToLeft: boolean) {
  const module = await import('exceljs');
  const {Workbook} = module.default || module;
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet(title, {views: [{state: 'frozen', ySplit: 1, rightToLeft}]});
  const [headers, ...records] = rows;
  sheet.columns = headers.map(header => ({header: String(header ?? ''), width: Math.max(20, String(header ?? '').length + 4)}));
  sheet.addRows(records);
  sheet.getRow(1).font = {bold: true};
  sheet.autoFilter = {from: {row: 1, column: 1}, to: {row: 1, column: headers.length}};
  return workbook.xlsx.writeBuffer();
}

export function downloadWorkbook(buffer:Buffer | ArrayBuffer, filename:string){
  const url = URL.createObjectURL(new Blob([buffer as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ReportExport({filename, title, count, getRows}: {
  filename: string;
  title: string;
  count: number;
  getRows: () => ReportRows;
}) {
  const language = useLanguage();
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);

  const [confirmation,setConfirmation]=useState('');
  async function download() {
    setConfirmation('');
    setExporting(true);
    setFailed(false);
    try {
      const rows=getRows();
      const buffer = await reportWorkbook(t(title), rows, language === 'ar');
      downloadWorkbook(buffer,filename);
      setConfirmation(t('Download started')+' · '+filename+' ('+(rows.length-1)+')');
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

  return <div>
    <button type="button" disabled={!count || exporting} onClick={download}>
      <Download size={16}/> {t(exporting ? 'Preparing report…' : 'Export Excel report')}
    </button>
    {confirmation&&<small role="status" className="export-receipt">{confirmation}</small>}
    {failed && <small role="alert">{t('Could not export the report. Try again.')}</small>}
  </div>;
}
