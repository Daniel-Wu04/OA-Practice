import type { TokenUsage } from './provider';

/** The five process dimensions of docs/rubric.md. */
export type RubricDimension = 'approach' | 'ai-control' | 'verification' | 'communication' | 'code-quality';

export const RUBRIC_DIMENSIONS: readonly RubricDimension[] = [
  'approach',
  'ai-control',
  'verification',
  'communication',
  'code-quality',
];

/** 1 weak signals dominate · 2 mixed · 3 consistent strong signals (pass bar) · 4 strong plus a standout moment. */
export type DimensionScore = 1 | 2 | 3 | 4;

/** A pointer into events.jsonl. A judgement without evidence is invalid. */
export interface Evidence {
  seq: number;
  note: string;
}

export interface DimensionResult {
  dimension: RubricDimension;
  score: DimensionScore;
  evidence: Evidence[];
  comment: string;
}

export type HardFlagKind =
  | 'weakened-test'
  | 'edited-readonly'
  | 'shipped-flaw'
  | 'special-cased-test'
  | 'unexplained-code';

/** Each hard flag caps its dimension at 1 (docs/rubric.md). */
export interface HardFlag {
  kind: HardFlagKind;
  seq?: number;
  detail: string;
}

export interface Moment {
  seq: number;
  kind: 'strength' | 'improve';
  text: string;
}

export interface GraderReport {
  gradedAt: string;
  model: string;
  dimensions: DimensionResult[];
  hardFlags: HardFlag[];
  moments: Moment[];
  summary: string;
  /** Tokens the grading call used. */
  usage?: TokenUsage;
}

/** A block of AI-sourced code the candidate must explain at session end. Chosen by code, not a model. */
export interface ExplainBlock {
  /** `${responseId}:${blockIndex}` */
  blockId: string;
  responseId: string;
  blockIndex: number;
  path: string;
  /** 1-based, inclusive, in the final version of the file. */
  startLine: number;
  endLine: number;
  code: string;
  /**
   * Set on interviewer-style probes (Meta profile), which ask a question instead of pointing at code.
   * Probes have blockId `probe:<name>`, empty `path`/`code`, and line numbers 0.
   */
  question?: string;
}
