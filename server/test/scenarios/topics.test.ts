import { describe, expect, it } from 'vitest';
import { MUTATION_OPERATORS, OPERATOR_TOPIC, TOPICS, TOPIC_IDS, isTopicId } from '@lp/shared';

describe('OPERATOR_TOPIC', () => {
  it('has a key for every mutation operator and no others', () => {
    expect(Object.keys(OPERATOR_TOPIC).sort()).toEqual([...MUTATION_OPERATORS].sort());
  });

  it('maps only to bug topics', () => {
    for (const operator of MUTATION_OPERATORS) {
      const topic = OPERATOR_TOPIC[operator];
      expect(isTopicId(topic), operator).toBe(true);
      expect(topic, operator).not.toBe('workflow');
    }
  });
});

describe('TOPICS', () => {
  it('derives TOPIC_IDS in order with no duplicates', () => {
    expect(TOPIC_IDS).toEqual(TOPICS.map((t) => t.id));
    expect(new Set(TOPIC_IDS).size).toBe(TOPIC_IDS.length);
  });

  it('gives every topic an integer step of at least 0', () => {
    for (const t of TOPICS) {
      expect(Number.isInteger(t.step), t.id).toBe(true);
      expect(t.step, t.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('puts the workflow topic first', () => {
    expect(TOPICS[0]).toMatchObject({ id: 'workflow', step: 0 });
  });

  it('isTopicId accepts only listed ids', () => {
    expect(isTopicId('boundaries')).toBe(true);
    expect(isTopicId('Boundaries')).toBe(false);
    expect(isTopicId(3)).toBe(false);
    expect(isTopicId(undefined)).toBe(false);
  });
});
