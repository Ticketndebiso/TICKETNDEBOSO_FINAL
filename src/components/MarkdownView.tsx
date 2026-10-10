// src/components/MarkdownView.tsx — affichage du contrat et de l'accord de partenariat (Markdown simple).
// Construit des éléments React (jamais de HTML injecté) : titres, paragraphes, listes, tableaux, citations, gras.
import React from 'react';

/** Texte en ligne : **gras**, *italique*, `code`, \[ \] (crochets échappés). */
function inline(text: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const clean = (t: string) => t.replace(/\\([[\]*_#|\\`])/g, '$1');
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(clean(text.slice(last, m.index)));
    const tok = m[0];
    if (tok.startsWith('**')) out.push(<strong key={`${key}-${i++}`} className="font-bold text-slate-950">{clean(tok.slice(2, -2))}</strong>);
    else if (tok.startsWith('`')) out.push(<code key={`${key}-${i++}`} className="rounded bg-slate-100 px-1 font-mono text-[0.9em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={`${key}-${i++}`}>{clean(tok.slice(1, -1))}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(clean(text.slice(last)));
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());

export const MarkdownView: React.FC<{ source: string; className?: string }> = ({ source, className }) => {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${k++}`;
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const cls = level === 1 ? 'text-lg font-black text-slate-950 mt-2' : level === 2 ? 'text-base font-black text-slate-950 mt-5 border-b border-slate-200 pb-1' : 'text-sm font-black text-slate-900 mt-4';
      const Tag = (`h${Math.min(level + 1, 6)}`) as 'h2';
      blocks.push(<Tag key={key} className={cls}>{inline(h[2], key)}</Tag>);
      i++; continue;
    }
    if (line.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(<blockquote key={key} className="rounded-xl border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-amber-950">{inline(quote.join(' '), key)}</blockquote>);
      continue;
    }
    if (line.trim().startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++]);
      const body = rows.filter(r => !/^\s*\|?\s*:?-{3,}/.test(r));
      const [head, ...rest] = body;
      blocks.push(
        <div key={key} className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead><tr>{cells(head).map((c, j) => <th key={j} className="border border-slate-300 bg-slate-100 px-2 py-1 font-bold">{inline(c, `${key}h${j}`)}</th>)}</tr></thead>
            <tbody>{rest.map((r, ri) => <tr key={ri}>{cells(r).map((c, j) => <td key={j} className="border border-slate-300 px-2 py-1 align-top">{inline(c, `${key}r${ri}c${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={key} className={`${ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}>{items.map((it, j) => <li key={j}>{inline(it, `${key}-${j}`)}</li>)}</List>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|>|\s*\||\s*([-*]|\d+\.)\s+)/.test(lines[i])) para.push(lines[i++].trim());
    blocks.push(<p key={key}>{inline(para.join(' '), key)}</p>);
  }
  return <div className={`space-y-2 text-sm leading-relaxed text-slate-700 ${className || ''}`}>{blocks}</div>;
};
