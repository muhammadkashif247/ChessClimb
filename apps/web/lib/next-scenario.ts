import type { ScenarioItem, ScenariosResponse } from './types';

// The first scenario, in list order, that is not passed yet and is not the one just played. Null when none is left.
export function nextUnpassed(data: ScenariosResponse, currentId: string): ScenarioItem | null {
  for (const group of data.groups) {
    for (const item of group.items) {
      if (item.id !== currentId && item.best_status !== 'passed') return item;
    }
  }
  return null;
}
