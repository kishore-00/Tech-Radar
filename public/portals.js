const withParams = (url, fields) => {
  const result = new URL(url);
  for (const [key, value] of Object.entries(fields)) result.searchParams.set(key, value);
  return result.href;
};

const naukriSlug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120).replace(/-$/, '');

export function portalLinks(query, location) {
  const keyword = query.trim().slice(0, 120) || 'software developer';
  const nationwide = !location || location === 'India' || location === 'Remote, India';
  const city = nationwide ? 'India' : location;
  const naukriCity = { Bengaluru: 'bangalore', Gurugram: 'gurgaon', 'Delhi NCR': 'delhi-ncr' };
  const cityOnly = city.replace(/, India$/, '');
  const slug = naukriSlug(keyword) || 'software-developer';
  const naukriArea = nationwide ? '' : '-in-' + (naukriCity[cityOnly] ?? naukriSlug(cityOnly));
  return [
    ['LinkedIn', withParams('https://www.linkedin.com/jobs/search/', { keywords: keyword, location: city })],
    ['Naukri', 'https://www.naukri.com/' + slug + '-jobs' + naukriArea],
    ['Indeed India', withParams('https://in.indeed.com/jobs', { q: keyword, l: city })],
    ['foundit', 'https://www.foundit.in/'],
    ['Wellfound', 'https://wellfound.com/location/india'],
    ['Instahyre', 'https://www.instahyre.com/search-jobs/'],
    ['Cutshort', 'https://cutshort.io/jobs'],
    ['Hirist', 'https://www.hirist.tech/'],
    ['Internshala', 'https://internshala.com/jobs/'],
    ['Glassdoor India', 'https://www.glassdoor.co.in/Job/index.htm'],
    ['Freshersworld', 'https://www.freshersworld.com/'],
    ['TimesJobs', 'https://www.timesjobs.com/'],
    ['Shine', 'https://www.shine.com/']
  ];
}
