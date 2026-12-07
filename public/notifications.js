export function isGovernment(job) {
  return job.provider === 'District administration' || job.provider === 'Public recruitment commission';
}

export function recentOpenings(jobs, now = Date.now()) {
  const cutoff=now-7*86400000;
  return jobs.filter(job => job.source === 'live' && job.type !== 'Hackathon' &&
    job.firstSeen >= cutoff && job.firstSeen <= now && (!job.expires || job.expires > now))
    .sort((a,b)=>b.firstSeen-a.firstSeen || a.title.localeCompare(b.title));
}
