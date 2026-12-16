export { analyzeFiles, analyzeJsonl, type AnalysisReport, type FileAnalysis, type HypothesisPair } from './analyze.ts'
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
