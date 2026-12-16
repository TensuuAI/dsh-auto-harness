import { createSnapshot } from '../src/snapshot/prefixHash.ts'
import type { InferenceSnapshot, SnapshotDraft } from '../src/contracts/snapshot.ts'

export function draft(overrides: Partial<SnapshotDraft> = {}): SnapshotDraft {
  return {
    snapshotId: 'snap-parent',
    capturedAt: '2026-12-16T07:00:00.000Z',
    source: 'parent',
    sessionId: 'session-parent',
    turn: 2,
    step: 1,
    model: {
      provider: 'deepseek',
      model: 'deepseek-v4',
      reasoningEffort: 'high',
      temperature: 0,
      maxTokens: 1024,
      stop: ['END'],
    },
    systemPrompt: 'You are a coding agent.',
    messages: [
      { role: 'user', content: 'Fix the parser.' },
      { role: 'assistant', content: 'I will edit the parser.' },
    ],
    tools: [
      {
        name: 'bash',
        description: 'Run a shell command.',
        parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
      },
      {
        name: 'edit',
        description: 'Edit a file.',
        parameters: { type: 'object', required: ['file_path'], properties: { file_path: { type: 'string' } } },
      },
    ],
    compaction: {
      summaryCount: 1,
      surfaceReplaceGeneration: 2,
      activeCompactionId: 'cmp-1',
    },
    ...overrides,
  }
}

export function snapshot(overrides: Partial<SnapshotDraft> = {}): InferenceSnapshot {
  return createSnapshot(draft(overrides))
}
