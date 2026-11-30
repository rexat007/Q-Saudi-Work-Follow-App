import type {RosterSmartImportStage} from '../../services/import/rosterSmartImportWorkflow.service';

/** Visible grouping of the seven internal roster stages into four steps. Display only: stage logic is unchanged. */
export const IMPORT_STEPS: readonly {key:'file'|'match'|'review'|'result';stages:readonly RosterSmartImportStage[]}[] = [
  {key:'file',stages:['SOURCE_DISCOVERY','MAPPING_APPROVAL']},
  {key:'match',stages:['CARRIER_RESOLUTION','MATERIAL_RESOLUTION','DRIVER_TRUCK_RESOLUTION']},
  {key:'review',stages:['FINAL_REVIEW']},
  {key:'result',stages:['COMMIT_RESULT']},
];

export function importStepIndex(stage:RosterSmartImportStage):number{
  return Math.max(0,IMPORT_STEPS.findIndex(s=>s.stages.includes(stage)));
}
