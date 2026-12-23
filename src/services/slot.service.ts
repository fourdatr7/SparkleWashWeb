/** Pure availability helper; callers must load eligible shifts and reservations from the database. */
export type Interval = {start:number;end:number};
export function availableSlots(shifts:Interval[],blocked:Interval[],durationMs:number,bufferMs:number,stepMs:number):Interval[]{
 if(![durationMs,stepMs].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(bufferMs)||bufferMs<0)throw new Error('Invalid slot parameters');
 const result:Interval[]=[];for(const shift of shifts){if(!Number.isSafeInteger(shift.start)||!Number.isSafeInteger(shift.end)||shift.start>=shift.end)throw new Error('Invalid shift');for(let start=shift.start;start+durationMs+bufferMs<=shift.end;start+=stepMs){const end=start+durationMs; if(!blocked.some(b=>b.start<end+bufferMs&&start<b.end))result.push({start,end})}}return result;
}