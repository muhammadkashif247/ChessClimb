// Display names for openings as the API sends them (spec 16 §3.1). Only whole words change.
const POSSESSIVE: Record<string, string> = {
  Kings: "King's",
  Queens: "Queen's",
  Petrovs: "Petrov's",
  Alekhines: "Alekhine's",
  Owens: "Owen's",
  Philidors: "Philidor's",
};

const PATTERN = new RegExp(`\\b(${Object.keys(POSSESSIVE).join('|')})\\b`, 'g');

export function tidyOpeningName(name: string): string {
  return name.replace(PATTERN, (word) => POSSESSIVE[word] ?? word);
}
