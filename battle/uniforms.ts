import type { NationId } from '../engine/types';

export interface Uniform {
  coat: string;
  trousers: string;
  legs: string;
  hat: string;
  shape: 'spiked' | 'kepi' | 'cap' | 'soft';
  leather: string;
  /** Flag bands: vertical, horizontal, or the British crosses. */
  flag: { bands: 'vertical' | 'horizontal' | 'union'; colours: string[] };
}

const BLACK = '#2b241d';
const BROWN = '#6b4526';

/** Service dress at the outbreak; from 1915 France changes to horizon blue. */
const UNIFORMS: Record<NationId, Uniform> = {
  france: { coat: '#4d6390', trousers: '#c0392e', legs: '#22242c', hat: '#5b6f9b', shape: 'kepi', leather: BLACK, flag: { bands: 'vertical', colours: ['#27418f', '#f2f0e8', '#c4302b'] } },
  germany: { coat: '#6f7d6e', trousers: '#677465', legs: '#4a3524', hat: '#7f836c', shape: 'spiked', leather: BROWN, flag: { bands: 'horizontal', colours: ['#1c1c1c', '#f2f0e8', '#c4302b'] } },
  uk: { coat: '#a08a55', trousers: '#978150', legs: '#8d7a4c', hat: '#a99460', shape: 'cap', leather: '#b39a62', flag: { bands: 'union', colours: ['#223a80', '#f2f0e8', '#c4302b'] } },
  italy: { coat: '#8b967e', trousers: '#848f78', legs: '#6e7864', hat: '#8f9a82', shape: 'kepi', leather: '#5e6555', flag: { bands: 'vertical', colours: ['#2f7d46', '#f2f0e8', '#c4302b'] } },
  austria: { coat: '#8b9db4', trousers: '#8394aa', legs: '#75859a', hat: '#8fa1b8', shape: 'soft', leather: BROWN, flag: { bands: 'horizontal', colours: ['#c4302b', '#f2f0e8', '#c4302b'] } },
  russia: { coat: '#a3a06b', trousers: '#8f8b5c', legs: '#2a2420', hat: '#a5a26d', shape: 'cap', leather: BROWN, flag: { bands: 'horizontal', colours: ['#f2f0e8', '#27418f', '#c4302b'] } },
  serbia: { coat: '#948762', trousers: '#8b7e5b', legs: '#5a4630', hat: '#94875f', shape: 'soft', leather: BROWN, flag: { bands: 'horizontal', colours: ['#c4302b', '#27418f', '#f2f0e8'] } },
  belgium: { coat: '#3a4668', trousers: '#7d8494', legs: '#26262b', hat: '#2f3a58', shape: 'cap', leather: BLACK, flag: { bands: 'vertical', colours: ['#1c1c1c', '#e0b23a', '#c4302b'] } },
};

export function uniformOf(nation: NationId, year: number): Uniform {
  const uniform = UNIFORMS[nation];
  if (nation !== 'france' || year < 1915) return uniform;
  const horizon = '#6d8cad';
  return { ...uniform, coat: horizon, trousers: '#64829f', legs: '#5a7793', hat: horizon, leather: BROWN };
}
