export interface FormulaSymbolExplanation {
  symbol: string;
  meaning: string;
  source: "context" | "glossary";
}

const SYMBOL_GLOSSARY: Record<string, string> = {
  "∑": "Summation — adds together every indexed term in the sequence.",
  "∫": "Integral — accumulates continuous quantity over an interval or domain.",
  "∂": "Partial derivative — rate of change with respect to one variable, holding others fixed.",
  "∇": "Gradient / nabla — vector of partial derivatives pointing in steepest ascent.",
  "√": "Square root — principal non-negative value whose square equals the radicand.",
  "≈": "Approximately equal to.",
  "≤": "Less than or equal to.",
  "≥": "Greater than or equal to.",
  "≠": "Not equal to.",
  "∈": "Belongs to (is an element of a set).",
  "→": "Maps to / tends toward.",
  "α": "Alpha — typically a learning rate, weight, or significance threshold.",
  "β": "Beta — typically a momentum coefficient, exponent, or secondary weight.",
  "γ": "Gamma — typically a discount or scaling factor.",
  "λ": "Lambda — regularization strength, decay rate, or wavelength.",
  "σ": "Sigma — standard deviation or sigmoid activation function.",
  "μ": "Mu — mean / expected value of a distribution.",
  "θ": "Theta — model parameters or angle.",
  "π": "Pi (~3.14159) — ratio of a circle's circumference to its diameter.",
  "softmax": "Softmax — normalizes raw scores into a probability distribution summing to 1.",
  "\\sum": "Summation (∑) — sums indexed terms across the given bounds.",
  "\\int": "Integral (∫) — accumulates continuous area or probability mass.",
  "\\sqrt": "Square root (√) — principal root of the expression inside braces.",
  "\\frac": "Fraction — numerator over denominator.",
  "\\top": "Matrix transpose — swaps rows and columns to align inner dimensions.",
  "Q": "Query matrix — encodes what each token is searching for.",
  "K": "Key matrix — encodes what information each token advertises.",
  "V": "Value matrix — holds the content aggregated after attention weighting.",
  "d_k": "Key vector dimension — scaling √d_k keeps dot products numerically stable.",
  "E": "Energy — total energy represented by the system.",
  "m": "Mass — inertial or rest mass of the object.",
  "c": "Speed of light in vacuum (~3.0 × 10⁸ m/s).",
  "R": "Retention score or reward measure.",
  "t": "Time elapsed or discrete step index.",
  "S": "Memory stability — how slowly recall decays over time.",
  "a": "First term or leg length.",
  "b": "Second term or leg length.",
  "n": "Sample count or sequence length.",
};

function findContextMeaning(symbol: string, context: string): string | null {
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`\\bwhere\\s+${escaped}\\s+(?:is|denotes|represents|=)\\s+([^.,;\\n]{3,80})`, "i"),
    new RegExp(`\\b${escaped}\\s+(?:denotes|represents|is)\\s+([^.,;\\n]{3,80})`, "i"),
    new RegExp(`\\(${escaped}\\s*[:=]\\s*([^)]{3,60})\\)`, "i"),
  ];
  for (const pat of patterns) {
    const match = context.match(pat);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function decodeFormulaSymbols(
  equation: string,
  surroundingContext: string,
): FormulaSymbolExplanation[] {
  const results: FormulaSymbolExplanation[] = [];
  const seen = new Set<string>();

  const candidates = new Set<string>();
  const latexTokens = equation.match(/\\[A-Za-z]+|d_k|softmax|[A-Za-z]|[∑∫∂∇√≈≤≥≠∈→αβγλσμθπ]/g) ?? [];
  for (const tok of latexTokens) {
    candidates.add(tok);
  }

  for (const sym of candidates) {
    if (seen.has(sym)) continue;
    const contextMeaning = findContextMeaning(sym, surroundingContext);
    if (contextMeaning) {
      seen.add(sym);
      results.push({ symbol: sym, meaning: contextMeaning, source: "context" });
      continue;
    }
    const glossaryMeaning = SYMBOL_GLOSSARY[sym];
    if (glossaryMeaning) {
      seen.add(sym);
      results.push({ symbol: sym, meaning: glossaryMeaning, source: "glossary" });
    }
  }

  if (results.length === 0) {
    results.push({
      symbol: equation.trim().slice(0, 18),
      meaning: "Symbolic expression derived directly from this passage. Switch to Peek Original Page to inspect original typesetting.",
      source: "glossary",
    });
  }

  return results;
}
