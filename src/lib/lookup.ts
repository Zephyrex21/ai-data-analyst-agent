import { MAX_ACCEPTED_SIZE_BYTES, type ParsedCsv } from "./csv";
import { createEngineFile } from "./engineFile";

// Match original strings before DuckDB type inference, preserving IDs such as "001".
export function planLookup(left: ParsedCsv, right: ParsedCsv, key: string, lookup: string) {
  if (!left.columns.some(c => c.name === key) || !right.columns.some(c => c.name === lookup))
    throw new Error("Select a key from each dataset.");
  const index = new Map<string, Record<string, string>>();
  for (const row of right.rows) {
    const value = row[lookup];
    if (!value?.trim()) throw new Error("The lookup key contains blank values.");
    if (index.has(value)) throw new Error("Choose a unique lookup key. Duplicate matches would multiply rows.");
    index.set(value, row);
  }
  const fields = right.columns.filter(c => c.name !== lookup);
  if (!fields.length) throw new Error("The lookup needs at least one additional column.");
  if (left.totalRows * fields.length > 1000000) throw new Error("Join would add too many cells. Reduce the lookup columns.");
  const names = new Set(left.columns.map(c => c.name.toLowerCase()));
  const added = fields.map(c => {
    let name = "lookup_" + c.name;
    while (names.has(name.toLowerCase())) name = "lookup_" + name;
    names.add(name.toLowerCase());
    return { ...c, name };
  });
  let matches = 0;
  let size = 0;
  for (const row of left.rows) {
    const match = index.get(row[key]);
    if (!match) continue;
    matches++;
    for (const c of fields) size += match[c.name]?.length ?? 0;
    if (size > MAX_ACCEPTED_SIZE_BYTES) throw new Error("Joined data exceeds 25 MB.");
  }
  if (!matches) throw new Error("No exact matches. Check the selected keys.");
  return {
    matches, added,
    apply() {
      const rows = left.rows.map(row => {
        const match = index.get(row[key]);
        const result = { ...row };
        added.forEach((c,i) => { result[c.name] = match?.[fields[i].name] ?? ""; });
        return result;
      });
      const file = createEngineFile({ ...left, columns: [...left.columns, ...added], rows },
        new File([], left.fileName.replace(/\.[^.]+$/, "") + "-joined.csv"));
      if (file.size > MAX_ACCEPTED_SIZE_BYTES) throw new Error("Joined data exceeds 25 MB.");
      return file;
    },
  };
}
