export function neighbouringRow<Row>(before: readonly Row[], after: readonly Row[], gone: Row): Row | undefined {
  const stays = (row: Row): boolean => after.includes(row);
  return before.slice(before.indexOf(gone) + 1).find(stays) ?? before.findLast(stays) ?? after[0];
}
