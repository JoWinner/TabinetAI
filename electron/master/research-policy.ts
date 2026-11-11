/** Only host-observed disclosure/dismissal metadata grants a research click. */
export function permitsResearchClick(control:{reading?:'dismiss'|'disclose'|'tab';submits:boolean;password:boolean;file:boolean;name:string}):boolean {
  return !!control.reading&&!control.submits&&!control.password&&!control.file&&!/\b(buy|purchase|checkout|pay|add to (?:cart|basket)|place order|sign.?in|log.?in|register|subscribe|send|submit|delete|remove account|close account|accept|agree|authorize|grant)\b/i.test(control.name);
}
