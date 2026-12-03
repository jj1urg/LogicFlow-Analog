import { ProjectDocument } from './types';

export function resolveOpenTabIds(project: ProjectDocument): string[] {
  const sheetIds = Object.keys(project.sheets);
  if (project.openTabIds) {
    const valid = project.openTabIds.filter((id) => Boolean(project.sheets[id]));
    if (
      project.activeSheetId &&
      project.sheets[project.activeSheetId] &&
      !valid.includes(project.activeSheetId)
    ) {
      return [...valid, project.activeSheetId];
    }
    return valid;
  }
  return sheetIds;
}

export function reorderIdList(
  ids: string[],
  fromId: string,
  toId: string,
  position: 'before' | 'after',
): string[] {
  if (fromId === toId) return ids;
  const fromIdx = ids.indexOf(fromId);
  const toIdx = ids.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1) return ids;
  const without = ids.filter((id) => id !== fromId);
  const targetIdx = without.indexOf(toId);
  const insertAt = position === 'before' ? targetIdx : targetIdx + 1;
  without.splice(insertAt, 0, fromId);
  return without;
}
