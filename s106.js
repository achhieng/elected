module.exports=async({p,clickText,shot,wait})=>{
 await clickText('Start a New Career'); await wait(300);
 await clickText('Game Settings'); await wait(300); await clickText('Start Career'); await wait(5000);
 console.log(await p.evaluate(()=>{const g=window.__elected.getState().game;const s=g.seats.aston;const m=g.people[s.memberId];return JSON.stringify({ret:s.retiring,cand:s.candidates.ALP===s.memberId,mret:m.retiringAtElection,vacant:s.vacant})}));
};
