/** Shared types for the AI budget planner (questionnaire → plan). */

export type AnswerValue = number | string | string[] | boolean;
export type Answers = Record<string, AnswerValue | undefined>;

export type SectionId =
  | 'about'
  | 'household'
  | 'housing'
  | 'utilities'
  | 'food'
  | 'transport'
  | 'health'
  | 'family'
  | 'debt'
  | 'lifestyle'
  | 'savings'
  | 'style';

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

export type QuestionType = 'amount' | 'number' | 'single' | 'multi' | 'yesno' | 'text';

export interface Question {
  id: string;
  section: SectionId;
  text: string;
  help?: string;
  type: QuestionType;
  options?: Option[];
  /** Shown after an amount field, e.g. "per month", "per year". */
  suffix?: string;
  /** Preset category whose 3-month average is offered as a one-tap suggestion. */
  hist?: string;
  /** Question comes from the AI follow-up round (only the AI sees its answer). */
  ai?: boolean;
  showIf?: (a: Answers) => boolean;
}

/** What the app already knows about the person; used to pre-fill and to ground the plan. */
export interface PlannerContext {
  /** Average monthly income over the last few months with income logged (0 = none). */
  avgIncome: number;
  age?: number;
  dependents?: number;
  /** Monthly EMIs already tracked under Liabilities. */
  homeEmi: number;
  vehicleEmi: number;
  otherEmi: number;
  /** Monthly SIP amount already running. */
  sipTotal: number;
  /** Average monthly spend per preset category, from the last 3 months of expenses. */
  history: Record<string, number>;
}

export type LineKind = 'need' | 'want' | 'save';
export type LineSource = 'you' | 'history' | 'estimate' | 'ai';

export interface PlanLine {
  category: string;
  amount: number;
  kind: LineKind;
  source: LineSource;
  /** One line on how this figure was reached. */
  note: string;
}

export interface Plan {
  engine: 'smart' | 'ai';
  headline?: string;
  lines: PlanLine[];
  /** Monthly income the plan assumes (lower month for irregular income). */
  planningIncome: number;
  totals: { needs: number; wants: number; savings: number; total: number };
  /** How much the plan exceeds income by (0 when it fits). */
  deficit: number;
  warnings: string[];
  tips: string[];
}
