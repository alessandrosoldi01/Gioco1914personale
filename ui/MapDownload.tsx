import { useEffect, useState } from 'react';
import { LIBRARY_BYTES } from '../map/library';
import type { World } from '../map/world';
import { text } from './text';

type State = 'checking' | 'idle' | 'running' | 'interrupted' | 'full' | 'done';

const megabytes = (bytes: number) => Math.round(bytes / 1e6);
const size = megabytes(LIBRARY_BYTES);

export function MapDownload({ world }: { world: World | null }) {
  const [state, setState] = useState<State>('checking');
  const [bytes, setBytes] = useState(0);

  useEffect(() => {
    void world?.storedBytes().then(
      (stored) => {
        setBytes(stored);
        setState(stored === LIBRARY_BYTES ? 'done' : stored > 0 ? 'interrupted' : 'idle');
      },
      () => setState('idle'),
    );
  }, [world]);

  const start = async () => {
    setState('running');
    try {
      await world!.download(setBytes);
      setState('done');
    } catch (error) {
      setState(String(error).includes('Quota') ? 'full' : 'interrupted');
    }
  };

  const done = megabytes(bytes);
  const line = {
    checking: '',
    idle: text('maps_missing', { size }),
    running: text('maps_progress', { done, size }),
    interrupted: text('maps_interrupted', { done, size }),
    full: text('maps_full', { size }),
    done: text('maps_stored'),
  }[state];

  return (
    <div className="foot">
      <p>
        <strong>{text('maps')}</strong> {line}
        {state === 'running' && <progress value={bytes} max={LIBRARY_BYTES} />}
      </p>
      {(state === 'idle' || state === 'interrupted' || state === 'full') && (
        <button className="link" onClick={() => void start()}>
          {text(state === 'idle' ? 'maps_download' : 'maps_resume')}
        </button>
      )}
    </div>
  );
}
