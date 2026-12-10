import { createContext, useContext } from 'react';
import type { Manifest } from '../manifest/types';

export interface FilmData {
  manifest: Manifest;
  /** true = draw grey placeholders instead of captured media (Preview only). */
  placeholders: boolean;
}

export const FilmContext = createContext<FilmData | null>(null);

export const useFilm = (): FilmData => {
  const value = useContext(FilmContext);
  if (!value) throw new Error('useFilm: rendered outside FilmContext.Provider');
  return value;
};
