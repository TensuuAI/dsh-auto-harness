export { analyzeFiles, analyzeJsonl, type AnalysisReport, type AgreementSummary, type DissociationSummary, type FileAnalysis, type HypothesisPair, type ReactivationSummary, type ScenarioSummary } from './analyze.ts'
export { runScenarioSuite, type ScenarioSuite } from './scenarios/run.ts'
export { runFixtureExperiment } from './cli.ts'
export {
  EXPERIMENT_BRANCHES,
  runFiveBranchExperiment,
  type BranchReport,
  type BranchSpec,
  type ExperimentBranchId,
  type ExperimentInspector,
  type ExperimentReport,
  type HypothesisRecord,
} from './run.ts'
