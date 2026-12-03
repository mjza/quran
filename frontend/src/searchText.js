function normalizeSearchText(text) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ٱ/g, "ا")
    .toLowerCase();
}

export function findSearchTextMatches(text, query) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return [];
  }

  let normalizedText = "";
  const sourceOffsets = [];
  let sourceOffset = 0;
  for (const character of text) {
    const sourceStart = sourceOffset;
    sourceOffset += character.length;
    const normalizedCharacter = normalizeSearchText(character);
    normalizedText += normalizedCharacter;
    for (let index = 0; index < normalizedCharacter.length; index += 1) {
      sourceOffsets.push({ start: sourceStart, end: sourceOffset });
    }
  }

  const matches = [];
  let normalizedStart = 0;
  while (normalizedStart < normalizedText.length) {
    const matchStart = normalizedText.indexOf(normalizedQuery, normalizedStart);
    if (matchStart < 0) {
      break;
    }
    const matchEnd = matchStart + normalizedQuery.length;
    const sourceStart = sourceOffsets[matchStart]?.start;
    let sourceEnd = sourceOffsets[matchEnd - 1]?.end;
    while (sourceEnd < text.length) {
      const nextCharacter = String.fromCodePoint(text.codePointAt(sourceEnd));
      if (!/\p{M}/u.test(nextCharacter)) {
        break;
      }
      sourceEnd += nextCharacter.length;
    }
    if (sourceStart !== undefined && sourceEnd !== undefined) {
      matches.push({ start: sourceStart, end: sourceEnd });
    }
    normalizedStart = matchEnd;
  }

  return matches;
}
