import { useEffect, useRef } from 'react';
import source from '../CREDITS.md?raw';
import { text } from './text';

/** CREDITS.md uses only headings, paragraphs and bare links, so this is all it needs. */
function Line({ line }: { line: string }) {
  if (line.startsWith('# ')) return null;
  if (line.startsWith('## ')) return <h3>{line.slice(3)}</h3>;
  const url = /^https?:\/\/\S+$/.exec(line)?.[0];
  if (url) {
    return (
      <p>
        <a href={url} target="_blank" rel="noreferrer">
          {url.replace(/^https?:\/\//, '')}
        </a>
      </p>
    );
  }
  return <p>{line}</p>;
}

export function Credits({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="credits" onClose={onClose}>
      <header>
        <h2>{text('credits')}</h2>
        <button className="link" onClick={() => dialog.current?.close()}>
          {text('close')}
        </button>
      </header>
      {source
        .split('\n')
        .filter(Boolean)
        .map((line, i) => (
          <Line key={i} line={line} />
        ))}
    </dialog>
  );
}
