export const SHORT_NAME_MAX = 4;

export const collapseSpaces = (s: string) => s.replace(/\s+/g, " ").trim();

/** Case-insensitive key for comparing club names (Turkish casing rules). */
export const nameKey = (s: string) => collapseSpaces(s).toLocaleLowerCase("tr-TR");

export function suggestShortName(clubName: string): string {
  const firstWord = collapseSpaces(clubName).split(" ")[0] ?? "";
  const letters = firstWord.replace(/[^\p{L}\p{N}]/gu, "");
  return letters.slice(0, 3).toLocaleUpperCase("tr-TR");
}

export function cleanShortName(value: string): string {
  return value
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLocaleUpperCase("tr-TR")
    .slice(0, SHORT_NAME_MAX);
}
