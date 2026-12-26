/** Each function returns which job runs in every slot of time. */
export const inOrder = (needs: number[]) => needs.flatMap((n, job) => Array<number>(n).fill(job));

export function takingTurns(needs: number[], turn: number): number[] {
  const left = [...needs], line = needs.map((_, i) => i), slots: number[] = [];
  while (line.length) {
    const job = line.shift()!, run = Math.min(turn, left[job]);
    for (let i = 0; i < run; i++) slots.push(job);
    left[job] -= run;
    if (left[job] > 0) line.push(job);
  }
  return slots;
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** Time spent ready but not running, averaged over jobs. Every job arrives at time 0. */
export const averageWait = (slots: number[], needs: number[]) => mean(needs.map((n, i) => slots.lastIndexOf(i) + 1 - n));
/** Time until a job first runs, averaged over jobs. */
export const averageFirst = (slots: number[], needs: number[]) => mean(needs.map((_, i) => slots.indexOf(i)));
