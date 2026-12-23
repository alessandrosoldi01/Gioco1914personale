/** Frame-time statistics, kept free of the DOM so they can be tested. */

export interface FrameSummary {
  /** Frames per second over the whole recording. */
  average: number;
  /** Lowest rate found in any half-second window. */
  lowest: number;
  /** Index of the frame that closes that window. */
  lowestFrame: number;
  /** Longest single pause, in milliseconds. */
  longestPause: number;
}

const WINDOW_MS = 500;

/** `times` are increasing timestamps in milliseconds, one per drawn frame. */
export function summarizeFrames(times: readonly number[]): FrameSummary | null {
  const first = times[0];
  const last = times[times.length - 1];
  if (first === undefined || last === undefined || last - first < WINDOW_MS) return null;

  let longestPause = 0;
  let lowest = Infinity;
  let lowestFrame = 0;
  let start = 0;
  for (let end = 1; end < times.length; end++) {
    const now = times[end]!;
    longestPause = Math.max(longestPause, now - times[end - 1]!);
    // Shortest run of frames that still covers a full window.
    while (now - times[start + 1]! >= WINDOW_MS) start++;
    const span = now - times[start]!;
    const rate = ((end - start) * 1000) / span;
    if (span >= WINDOW_MS && rate < lowest) {
      lowest = rate;
      lowestFrame = end;
    }
  }
  return {
    average: ((times.length - 1) * 1000) / (last - first),
    lowest,
    lowestFrame,
    longestPause,
  };
}

/** Next pixel ratio after a slow stretch, or the same value if already at the floor. */
export function lowerPixelRatio(current: number): number {
  return Math.max(1, Math.round((current - 0.5) * 2) / 2);
}
