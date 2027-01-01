const queueSteps = [
  /\b(initial outreach|first email|email 1)\b/i,
  /\b(first follow-up|second email|email 2)\b/i,
  /\b(final follow-up|second follow-up|third email|email 3)\b/i,
];
const queueDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
});

function projectOutreachQueue(dashboard, workspace, now = new Date()) {
  const product = workspace === 'product-marketing';
  const today = queueDate.format(now);
  const rows = [];
  for (const [leadIndex, lead] of dashboard.agencies.entries()) {
    const key = [...(product ? [workspace, lead.campaign] : []), lead.region, lead.company, lead.email].join('|');
    if (['Positive', 'Negative', 'Closed'].includes(dashboard.outcomes?.[key] ?? lead.outcome)) continue;
    const schedule = lead.schedule;
    if (!product && lead.region !== 'US' && !schedule) continue;
    for (const position of [1, 2]) {
      const second = position === 2;
      const recipient = (second ? lead.secondEmail : lead.email)?.trim().toLowerCase();
      const events = second ? lead.secondEvents : lead.events;
      const replies = second ? lead.secondReplies : lead.replies;
      if (!recipient || !events?.length || replies?.length) continue;
      if (lead.deliveryEvents?.some(n => n.recipient?.toLowerCase() === recipient && ['Bounce', 'Blocked'].includes(n.kind))) continue;
      const dates = queueSteps.map(pattern => events
        .filter(event => pattern.test(event.label) && Number.isFinite(Date.parse(event.time)))
        .map(event => event.time.length === 10 ? event.time : queueDate.format(new Date(event.time)))
        .sort().at(-1));
      if (!dates[0] || dates[2]) continue;
      const step = dates[1] ? 3 : 2;
      const delay = step === 3 ? schedule?.finalDelay : schedule?.firstDelay;
      const due = new Date((dates[1] ?? dates[0]) + 'T12:00:00Z');
      due.setUTCDate(due.getUTCDate() + (Number.isInteger(delay) && delay >= 0 && delay <= 365 ? delay : 3));
      while ([0, 6].includes(due.getUTCDay())) due.setUTCDate(due.getUTCDate() + 1);
      const date = due.toISOString().slice(0, 10);
      rows.push({ leadIndex, company: lead.company, recipient, position, step,
        eligibleAt: date + (product ? 'T12:00:00+01:00' : 'T14:00:00+01:00'),
        status: date < today ? 'Overdue' : date === today ? 'Due today' : 'Upcoming' });
    }
  }
  return rows.sort((a, b) => a.eligibleAt.localeCompare(b.eligibleAt) || a.step - b.step || a.recipient.localeCompare(b.recipient));
}

function withOutreachQueue(dashboard, workspace) {
  return { ...dashboard, outreachQueue: projectOutreachQueue(dashboard, workspace) };
}
