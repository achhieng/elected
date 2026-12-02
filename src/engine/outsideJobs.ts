import { OUTSIDE_JOBS, outsideJob } from '../data/outsideJobs';
import { addVolunteers } from './nation';
import { addHistory } from './people';
import { clamp, isMP, msg, player, practise, skill } from './helpers';
import type { GameState } from './types';

export function takeOutsideJob(s: GameState, id: string) {
  const j = outsideJob(id);
  if (!j) return 'That job is not available.';
  if (isMP(s)) return 'Sitting members cannot take a second job.';
  if (j.needs && skill(s, j.needs.skill) < j.needs.min) return `You need ${j.needs.min} ${j.needs.skill} for this job.`;
  s.player.outsideJob = { id, since: s.date };
  addHistory(player(s), s.date, `Took a job as ${j.title.toLowerCase()}`);
  s.player.hours = Math.max(0, s.player.hours - j.hours);
  return `You start as ${j.title.toLowerCase()} on Monday. It takes ${j.hours} hours a week and pays $${j.income.toLocaleString()} a week.`;
}

export function quitOutsideJob(s: GameState) {
  const j = outsideJob(s.player.outsideJob?.id);
  if (!j) return 'You do not have an outside job.';
  addHistory(player(s), s.date, `Left the job as ${j.title.toLowerCase()}`);
  s.player.outsideJob = undefined;
  return `You resigned as ${j.title.toLowerCase()}.`;
}

/** Weekly effects of the player's job outside politics. */
export function outsideJobTick(s: GameState) {
  const cur = s.player.outsideJob;
  if (!cur) return;
  const j = outsideJob(cur.id);
  if (!j) return;
  if (isMP(s)) {
    s.player.outsideJob = undefined;
    msg(s, { from: s.chiefOfStaffId, title: `You have left your job as ${j.title.toLowerCase()}`, body: 'Members of Parliament cannot keep a second job. You resigned on being elected.', kind: 'info' });
    return;
  }
  const st = s.player.stats;
  s.player.money += j.income;
  s.player.pc += j.pc ?? 0;
  st.recognition += j.recognition ?? 0;
  st.localPopularity = clamp(st.localPopularity + (j.localPopularity ?? 0), 0, 100);
  addVolunteers(s, j.volunteers ?? 0);
  st.integrity = clamp(st.integrity + (j.integrity ?? 0), 0, 100);
  st.partyLoyalty = clamp(st.partyLoyalty + (j.loyalty ?? 0), 0, 100);
  s.player.scandalRisk += j.scandalRisk ?? 0;
  for (const k of j.skills) practise(s, k, 0.25);
}

/** Preselection bonus from the player's outside job. */
export function outsidePreselBonus(s: GameState) {
  const j = outsideJob(s.player.outsideJob?.id);
  if (!j) return 0;
  if (j.preselParties && !j.preselParties.includes(player(s).party)) return Math.min(0, j.presel);
  return j.presel;
}

export { OUTSIDE_JOBS };
