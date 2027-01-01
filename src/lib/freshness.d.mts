export function freshness(row:object, now?:number):{
  reason:string|null; dueAt:string|null; ageDays:number|null; overdueDays:number|null; intervalDays:number|null
};
export const day:number;
export function calendar(value:unknown):number;
export function deadlineMs(value:unknown):number;
