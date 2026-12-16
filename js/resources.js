function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isSeparator(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

/** Turn resources.md into sections the library can render as cards. */
export function parseResources(markdown) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const sections = [];
  let section = { title: "Overview", blocks: [] };
  let table = null;

  const flushTable = () => {
    if (!table) return;
    section.blocks.push(table);
    table = null;
  };

  const pushSection = () => {
    flushTable();
    if (section.blocks.length || section.title !== "Overview") sections.push(section);
  };

  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      const cells = splitRow(line);
      if (isSeparator(cells)) continue;
      if (!table) table = { type: "table", headers: null, rows: [] };
      if (!table.headers) table.headers = cells;
      else table.rows.push(cells);
      continue;
    }
    flushTable();

    if (line.startsWith("# ")) continue;
    if (line.startsWith("## ")) {
      pushSection();
      section = { title: line.slice(3).trim(), blocks: [] };
      continue;
    }
    if (line.startsWith("### ")) {
      section.blocks.push({ type: "h", text: line.slice(4).trim() });
      continue;
    }
    if (line.startsWith("- ")) {
      section.blocks.push({ type: "item", text: line.slice(2).trim() });
      continue;
    }
    if (!line.trim()) continue;
    section.blocks.push({ type: "p", text: line.trim() });
  }
  pushSection();
  return sections;
}
