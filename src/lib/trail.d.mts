import type {ScoutSignal} from "./scout";
type Entry=ScoutSignal["evidence"][number];
export type Stage="funding"|"procurement"|"contractor"|"program"|"registration"|"participation";
export const stages:Stage[];
export function catalogProof(signal:ScoutSignal,offers:{id:string;isSimulation:boolean;sourceUrl:string;checkedAt:string}[]):
  {id:string;url:string;kind:string;checkedAt:string}|null;
export function evidenceStages(signal:ScoutSignal):(Entry & {stage:Stage})[];
export const projectPattern:RegExp;
export function fundingReference(signal:ScoutSignal):{id:string;url:string}|null;
export function projectRoutes(signal:ScoutSignal,records:ScoutSignal[]):Pick<ScoutSignal,"id"|"title">[];
export function procurementKeys(signal:ScoutSignal):string[];
