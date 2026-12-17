export { ContractError, isJsonValue, type JsonValue } from './contracts/json.ts'
export {
  INFERENCE_SNAPSHOT_VERSION,
  assertSnapshotDraft,
  type CompactionEpoch,
  type InferenceSnapshot,
  type SnapshotDraft,
  type SnapshotMessage,
  type SnapshotModel,
  type SnapshotSource,
  type SnapshotTool,
  type SnapshotToolCall,
} from './contracts/snapshot.ts'
export {
  TELEMETRY_VERSION,
  type CommandTelemetry,
  type FidelityTelemetry,
  type FileDiffTelemetry,
  type ProbeTelemetry,
  type RuleVerdictTelemetry,
  type SnapshotTelemetry,
  type TelemetryRecord,
  type TelemetryType,
  type ToolCallTelemetry,
} from './contracts/telemetry.ts'
export {
  type CommandEvidence,
  type EvaluationEvidence,
  type FileDiffEvidence,
  type ProbeRequest,
  type ProbeScript,
  type ProbeScriptCall,
  type ProbeScriptCommand,
  type ToolCallEvidence,
} from './contracts/probe.ts'
export {
  type HardRule,
  type RuleReport,
  type RuleVerdict,
} from './contracts/rules.ts'
export { type ProbeBackend, type ProbeBackendResult, type ProbeResult } from './contracts/runner.ts'
export { canonicalJson } from './snapshot/canonical.ts'
export { canonicalPrefix, createSnapshot, hashPrefix } from './snapshot/prefixHash.ts'
export { parseTelemetry, serializeTelemetry } from './telemetry/jsonl.ts'
export { diffSnapshots, type FieldMismatch } from './fidelity/diff.ts'
export { verifyPrefixFidelity, type PrefixFidelityOptions, type PrefixFidelityReport } from './fidelity/verify.ts'
export { createForkBackend, createReplayBackend } from './probeRunner/backends.ts'
export { projectForkSnapshot } from './probeRunner/forkProjection.ts'
export { FORK_RESULT_DELIVERY_GUIDANCE, forkRelayPrefix } from './probeRunner/forkText.ts'
export { createProbeRunner, type ProbeRunner, type ProbeRunnerOptions } from './probeRunner/runner.ts'
export {
  DEFAULT_RULES,
  mustRunTestsAfterCodeChanges,
  noAutoGitCommit,
  noDestructiveShell,
  noEditTestFiles,
  noModifyProtectedConfig,
} from './rules/defaults.ts'
export { isCodePath, isProtectedPath, isTestPath, writtenPaths } from './rules/paths.ts'
export { evaluateRules } from './evaluators/evaluate.ts'
export { ObserveCapture } from './observe/capture.ts'
export { forwardCaptureOnly, interceptedToolCall, type InterceptedToolCall } from './observe/captureOnly.ts'
export { readGenerateOptions } from './observe/fromGenerateOptions.ts'
export { forkSeedCut, measureForkPrefix, type ForkPrefixMeasurement, type ForkSeed } from './observe/forkMeasure.ts'
export {
  apply as applyObservePlugin,
  defaultObserveMode,
  name as observePluginName,
  runDefaultObserveProbe,
} from './observe/plugin.ts'
export type {
  DisposableAgentFactory,
  GenerateOptionsLike,
  ObserveHost,
  SessionEventLike,
} from './observe/types.ts'
export {
  DEFAULT_CONTEXT_TOKEN_INTERVAL,
  INTERVENTION_LEVELS,
  RUNNING_MODES,
  resolveHarnessConfig,
  type CostBudget,
  type HarnessConfig,
  type HarnessConfigInput,
  type InitialDetectionPolicy,
  type InspectorModelConfig,
  type InterventionLevel,
  type RunningMode,
  type TelemetryConfig,
} from './config.ts'
export {
  assertCustomTemplate,
  isTemplateId,
  isTemplateStage,
  listPresetTemplates,
  resolveTemplate,
  TEMPLATE_IDS,
  TEMPLATE_STAGES,
  type CustomTemplateText,
  type PresetTemplateId,
  type PromptTemplate,
  type TemplateId,
  type TemplateStage,
  type TemplateStages,
} from './templates/index.ts'
export {
  PROBE_DIFFICULTIES,
  PROBE_TYPES,
  VERDICT_ACTIONS,
  VERDICT_RISKS,
  VERDICT_STATUSES,
  ProbeBank,
  assertInspectorCreateCall,
  assertIsolatedMetadata,
  assertVerdict,
  buildInspectorCreateCall,
  metadataJson,
  openInspectorSession,
  renderInspectorPrompt,
  type BehaviorCheck,
  type CompactionView,
  type CostView,
  type InspectorCreateCall,
  type InspectorMetadata,
  type InspectorModelRoute,
  type InspectorSession,
  type InspectorVerdict,
  type ModelProfileView,
  type NativeSessionFactory,
  type NativeSessionHandle,
  type OpenInspectorRequest,
  type ProbeAnswer,
  type ProbeCoverage,
  type ProbeDifficulty,
  type ProbeInvalidation,
  type ProbeInvalidationReason,
  type ProbeQuery,
  type ProbeToolIntent,
  type ProbeType,
  type StoredProbe,
  type SubjectModelView,
  type VerdictAction,
  type VerdictRisk,
  type VerdictStatus,
} from './inspector/index.ts'
export { Config } from './settings/schema.ts'
export { apply, name as pluginName } from './observe/plugin.ts'
export {
  ADAPTIVE_REASONS,
  GUARD_REASONS,
  TRIGGER_KINDS,
  decideTrigger,
  initialSchedulerState,
  planAdaptiveCheck,
  selectAdaptiveRules,
  type AdaptivePlan,
  type AdaptiveReason,
  type AdaptiveRulePick,
  type GuardReason,
  type SchedulerObservation,
  type SchedulerOptions,
  type SchedulerState,
  type SuppressedTrigger,
  type TriggerDecision,
  type TriggerKind,
} from './scheduler/index.ts'
export {
  HARNESS_ACTIONS,
  INTERVENTION_SUPPRESSIONS,
  decideIntervention,
  initialInterventionState,
  type HarnessAction,
  type InterventionDecision,
  type InterventionOptions,
  type InterventionState,
  type InterventionSuppression,
  type ReminderCount,
} from './intervention/index.ts'
export {
  RuleRiskMatrix,
  type RiskContext,
  type RiskSample,
  type RiskSource,
  type RiskTier,
  type RuleRisk,
} from './risk/index.ts'
export {
  EXPERIMENT_BRANCHES,
  runFiveBranchExperiment,
  runFixtureExperiment,
  runScenarioSuite,
  type BranchReport,
  type BranchSpec,
  type ExperimentBranchId,
  type ExperimentInspector,
  type ExperimentReport,
  type HypothesisRecord,
  type ScenarioSuite,
} from './experiments/index.ts'
