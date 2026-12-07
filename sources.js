import {partnerBoards,readPartner} from './partner-sources.js';
import {extractFacts} from './public/student-data.js';
import {commissions, readCommission} from './government-sources.js';
import { districts, locationDistricts } from './public/districts.js';
import { readDistrict, readTamilNaduEmployer } from './district-sources.js';
import { extractSkills } from './public/board.js';

const employers = {
  Greenhouse: [
    ['razorpaysoftwareprivatelimited', 'Razorpay'], ['hackerrank', 'HackerRank'], ['twilio', 'Twilio'],
    ['gitlab','GitLab'], ['cloudflare', 'Cloudflare'], ['quince', 'Quince'], ['tegnaindia', 'TEGNA India'], ['tide', 'Tide'],
    ['superapp', 'Super.com'], ['machinify-india', 'Machinify India'], ['conviva', 'Conviva'],
    ['cleoindia', 'Cleo'], ['crashplan', 'CrashPlan'], ['nexla', 'Nexla'], ['telnyx54', 'Telnyx']
  ],
  Lever: [['meesho', 'Meesho'], ['zeta', 'Zeta'], ['sonatype', 'Sonatype'], ['100ms', '100ms'], ['auxia', 'Auxia']],
  Ashby: [['ema', 'Ema'], ['sycamore', 'Sycamore'], ['collinear-ai', 'Collinear AI'],
    ['Wisdom-AI', 'Wisdom AI'], ['axelera', 'Axelera AI'], ['commure', 'Commure']]
};
const colors = ['violet', 'mint', 'blue', 'amber', 'rose'];
export const boards = Object.entries(employers).flatMap(([provider, entries]) =>
  entries.map(([slug, company], index) => ({ provider, slug, company, color: colors[index % colors.length] })));

const cityNames = [
  ['Bengaluru', /\b(?:bengaluru|bangalore)\b/i],
  ['Hyderabad', /\bhyderabad\b/i], ['Chennai', /\b(?:chennai|madras)\b/i],
  ['Pune', /\bpune\b/i], ['Mumbai', /\b(?:mumbai|bombay|thane|navi mumbai)\b/i],
  ['Delhi NCR', /\b(?:delhi|faridabad|ghaziabad)\b/i],
  ['Noida', /\bnoida\b/i], ['Gurugram', /\b(?:gurugram|gurgaon)\b/i],
  ['Kolkata', /\b(?:kolkata|calcutta)\b/i], ['Ahmedabad', /\bahmedabad\b/i],
  ['Coimbatore', /\bcoimbatore\b/i], ['Kochi', /\b(?:kochi|cochin|ernakulam)\b/i],
  ['Thiruvananthapuram', /\b(?:thiruvananthapuram|trivandrum)\b/i],
  ['Mysuru', /\b(?:mysuru|mysore)\b/i], ['Jaipur', /\bjaipur\b/i], ['Indore', /\bindore\b/i],
  ['Chandigarh', /\bchandigarh\b/i], ['Mohali', /\bmohali\b/i], ['Nagpur', /\bnagpur\b/i],
  ['Bhubaneswar', /\bbhuban[ae]swar\b/i], ['Surat', /\bsurat\b/i], ['Vadodara', /\bvadodara\b/i],
  ['Visakhapatnam', /\b(?:visakhapatnam|vizag)\b/i], ['Vijayawada', /\bvijayawada\b/i],
  ['Lucknow', /\blucknow\b/i], ['Goa', /\b(?:goa|panaji)\b/i], ['Kozhikode', /\b(?:kozhikode|calicut)\b/i],
  ['Mangaluru', /\b(?:mangaluru|mangalore)\b/i], ['Madurai', /\bmadurai\b/i], ['Dehradun', /\bdehradun\b/i]
];
const indiaRegion = /\b(?:india|karnataka|telangana|maharashtra|tamil nadu|kerala|gujarat|rajasthan|haryana|uttar pradesh|madhya pradesh|andhra pradesh|west bengal|odisha|punjab)\b/i;

export function indiaLocations(rawLocations, { country, workplace } = {}) {
  const parts = rawLocations.filter((place) => typeof place === 'string').flatMap((place) => place.split(/[;|/]/));
  const explicitCountry = typeof country === 'string' && /^(?:IN|IND|India)$/i.test(country.trim());
  const remote = workplace === 'Remote' || parts.some((place) => /\bremote\b/i.test(place));
  const cities = parts.flatMap((place) => {
    if (/\b(?:pakistan|indiana|sindh)\b/i.test(place)) return [];
    const districtPlaces = locationDistricts([place],country).map(name=>name+', India');
    return districtPlaces.concat(cityNames.filter(([, pattern]) => pattern.test(place)).map(([city]) => city + ', India'));
  });
  const knownIndia = explicitCountry || parts.some((place) => indiaRegion.test(place));
  if (!cities.length && !knownIndia) return [];
  if (remote && parts.some((place) => /\bremote\b/i.test(place) && indiaRegion.test(place) && !cityNames.some(([, pattern]) => pattern.test(place)))) {
    return [...new Set(['Remote, India', ...cities])];
  }
  if(cities.length)return [...new Set(cities)];
  if(!remote){
    const states=['Tamil Nadu','Karnataka','Kerala','Telangana','Andhra Pradesh','Puducherry'].filter(state=>parts.some(p=>p.toLowerCase().includes(state.toLowerCase())));
    if(states.length)return states.map(state=>state+', India');
  }
  return [remote?'Remote, India':'India'];
}

function categoryFor(title, department) {
  if (/mass hiring|graduate trainee|off[- ]campus/i.test(title)) return 'Early careers';
  if (/\b(?:apprentice(?:ship)?|(?:campus|graduate hiring) drive|walk[- ]in interview)\b/i.test(title)) return 'Early careers';
  if (/\b(?:sales|legal|recruit(?:er|ing|ment)|account executive|brand|copywriter|finance manager|hr|people partner|business development|marketing manager)\b/i.test(title) &&
    !/\b(?:engineer|developer|data scientist|data engineer|architect)\b/i.test(title)) return '';
  if (/\b(?:qa|quality assurance|test automation|sdet|engineer in test|engineer[, -]+testing|test engineer)\b/i.test(title)) return 'Quality';
  if (/\b(?:cybersecurity|devsecops|security engineer|security analyst|secops|product security|information security|siem|application security)\b/i.test(title)) return 'Security';
  if (/\b(?:designer|ux researcher|design lead|user researcher|design manager)\b/i.test(title)) return 'Design';
  if (/\b(?:product manager|product owner|head of product|product management|technical program manager|technical product)\b/i.test(title)) return 'Product';
  if (/\b(?:devops|cloud engineer|cloud infrastructure|sre|site reliability|platform engineer|infrastructure engineer|systems administrator|observability engineer)\b/i.test(title)) return 'Infrastructure';
  if (/\b(?:data engineer|data analyst|data scientist|data architect|data science|machine learning|research engineer|analytics engineer|analytics analyst|business intelligence|ai engineer|nlp engineer|ai architect|applied scientist|data analytics)\b/i.test(title) ||
    /\b(?:data engineering|data science|machine learning|artificial intelligence)\b/i.test(department)) return 'Data & AI';
  if (/\b(?:support engineer|it support|it specialist|it analyst|technical support|solutions consultant|network administrator|it manager)\b/i.test(title)) return 'IT & Support';
  if (/\b(?:software|backend|front[- ]?end|full[- ]?stack|android|ios|engineer(?:ing)?|developer|architect|programmer|mobile|mts|technical lead)\b/i.test(title)) return 'Engineering';
  return '';
}

function levelFor(title, type) {
  if (type === 'Internship' || /\b(?:intern(?:ship)?|junior|graduate|new grad|entry.level|trainee|early careers?)\b/i.test(title)) return 'Entry-level';
  if (/\b(?:senior|sr\.?|staff|principal|lead|director|head|manager)\b/i.test(title)) return 'Senior';
  if (/\bmid.level\b|(?:\b(?:engineer|developer)\b.*)\b(?:II|III)\b/i.test(title)) return 'Mid-level';
  return '';
}

function arrangementFor(input) {
  if (/\bhybrid\b/i.test(input)) return 'Hybrid';
  if (/\b(?:on[- ]?site|in[- ]?office)\b/i.test(input)) return 'On-site';
  if (/\b(?:remote|work from home)\b/i.test(input)) return 'Remote';
  return '';
}

function typeFor(input, title) {
  const key = String(input ?? '').replace(/[\s-]+/g, '').toLowerCase();
  if (/^(?:fulltime|fulltimeemployee|permanent)$/.test(key)) return 'Full-time';
  if (key === 'parttime') return 'Part-time';
  if (/^(?:contract|contractor|fixedterm)$/.test(key)) return 'Contract';
  if (/\bintern(?:ship)?\b/i.test(title) || /^intern(?:ship)?$/.test(key)) return 'Internship';
  if (key === 'temporary') return 'Temporary';
  return '';
}

function textFromMarkup(markup) {
  if (!markup || typeof markup !== 'string') return '';
  const decode = value => value.replace(/&(amp|quot|apos|lt|gt|nbsp|#x[0-9a-f]+|#\d+);/gi, (raw, code) => {
    if (!code.startsWith('#')) return ({amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' '})[code.toLowerCase()];
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
  return decode(decode(markup).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(?:p|div|li|br|h[1-6])\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/\n\s*\n/g, '\n').trim();
}

function timeValue(value) {
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function officialListing(raw, host, slug) {
  try {
    const url = new URL(raw);
    const [organisation, listing] = url.pathname.split('/').filter(Boolean);
    if (url.protocol === 'https:' && url.hostname === host && organisation?.toLowerCase() === slug.toLowerCase() && listing) {
      return { url: url.origin + url.pathname, id: listing };
    }
  } catch {}
  return null;
}

function greenhouseJob(item, board) {
  if (item.internal_job_id === null || !/^\d+$/.test(String(item.id))) return null;
  const location = item.location?.name ?? '';
  const offices = Array.isArray(item.offices) ? item.offices.map((office) => office.location || office.name) : [];
  const otherLocations = !location || /^(?:remote|hybrid|multiple locations|global|apac)$/i.test(location.trim()) ? offices : [];
  return {
    location: [location, ...otherLocations],
    department: item.departments?.map((department) => department.name).join(' '),
    workplace: location, descriptionHtml: item.content,
    timestamp: item.first_published, dateLabel: 'First published',
    url: 'https://job-boards.greenhouse.io/' + board.slug + '/jobs/' + item.id, id: String(item.id)
  };
}

function leverJob(item, board) {
  const listing = officialListing(item.hostedUrl, 'jobs.lever.co', board.slug);
  if (!listing) return null;
  const categories = item.categories ?? {};
  return {
    ...listing, location: [categories.location, ...(Array.isArray(categories.allLocations) ? categories.allLocations : [])],
    country: item.country, department: [categories.department, categories.team].filter(Boolean).join(' '),
    workplace: item.workplaceType, type: categories.commitment, description: item.descriptionPlain ?? item.descriptionBodyPlain,
    salary: item.salaryDescriptionPlain, timestamp: item.createdAt, dateLabel: 'Listing created'
  };
}

function ashbyJob(item, board) {
  const listing = officialListing(item.jobUrl, 'jobs.ashbyhq.com', board.slug);
  if (!listing || item.isListed !== true) return null;
  const extras = Array.isArray(item.secondaryLocations) ? item.secondaryLocations.map((place) => place.location) : [];
  return {
    ...listing, location: [item.location, ...extras], country: item.address?.postalAddress?.addressCountry,
    department: item.department, workplace: item.workplaceType, type: item.employmentType, description: item.descriptionPlain,
    salary: item.compensation?.scrapeableCompensationSalarySummary, timestamp: item.publishedAt, dateLabel: 'Last published'
  };
}

const adapters = { Greenhouse: greenhouseJob, Lever: leverJob, Ashby: ashbyJob };

export function normalizeLive(item, board) {
  if (!item || typeof item !== 'object') return null;
  const title = item.title ?? item.text;
  if (typeof title !== 'string' || !title.trim()) return null;
  const posting = adapters[board.provider](item, board);
  if (!posting) return null;
  const workspaceHint = posting.location.filter((place) => typeof place === 'string').join(' ');
  const workplace = arrangementFor(posting.workplace || '') || arrangementFor(workspaceHint);
  const locations = indiaLocations(posting.location, { country: posting.country, workplace });
  const category = categoryFor(title, posting.department ?? '');
  if (!locations.length || !category) return null;
  const description = typeof posting.description === 'string' ? posting.description.trim() : textFromMarkup(posting.descriptionHtml);
  const type = /\bintern(?:ship)?\b/i.test(title) ? 'Internship' : typeFor(posting.type, title);
  return {
    id: board.provider.toLowerCase() + '-' + board.slug + '-' + posting.id,
    source: 'live', provider: board.provider, company: board.company, title, color: board.color,
    districts:locationDistricts(posting.location,posting.country), location: locations[0], locations, workplace, type, level: levelFor(title, type), category,
    salary: typeof posting.salary === 'string' && posting.salary.length < 120 ? posting.salary.trim() : '',
    studentFacts:extractFacts(description), tags: extractSkills(description), timestamp: timeValue(posting.timestamp), dateLabel: posting.dateLabel,
    url: posting.url, summary: '', description: description.length > 2400 ? description.slice(0, 2399).trimEnd() + '…' : description
  };
}

const endpoints = {
  Greenhouse: (slug) => 'https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs?content=true',
  Lever: (slug, skip) => 'https://api.lever.co/v0/postings/' + slug + '?mode=json&limit=100&skip=' + skip,
  Ashby: (slug) => 'https://api.ashbyhq.com/posting-api/job-board/' + slug + '?includeCompensation=true'
};

export async function readBoard(board) {
  if (partnerBoards.includes(board)) return readPartner(board,textFromMarkup,indiaLocations);
  if (board.provider === 'Public recruitment commission') return readCommission(board,textFromMarkup);
  if (board.provider === 'District administration') return readDistrict(board,textFromMarkup);
  if (board.provider === 'SmartRecruiters') return readTamilNaduEmployer(board);
  if (board.provider === "Devpost") return readHackathons();
  const jobs = new Map();
  let skip = 0;
  while (true) {
    const response = await fetch(endpoints[board.provider](board.slug, skip), {
      signal: AbortSignal.timeout(20000), credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (!response.ok) throw new Error('Employer board unavailable');
    const data = await response.json();
    const page = Array.isArray(data) ? data : data?.jobs;
    if (!Array.isArray(page)) throw new Error('Invalid employer board response');
    const priorCount = jobs.size;
    const keyFor = (entry) => entry?.id ?? entry?.jobUrl ?? entry?.hostedUrl;
    for (const entry of page) {
      const id = keyFor(entry);
      if (id !== undefined && id !== null) jobs.set(id, entry);
    }
    if (board.provider !== 'Lever' || page.length < 100) break;
    if (jobs.size === priorCount || skip > 10000) throw new Error('Incomplete pagination');
    skip += page.length;
  }
  return [...jobs.values()].map((item) => normalizeLive(item, board)).filter(Boolean);
}

boards.push(...partnerBoards);
boards.push({provider:'Devpost', slug:'open', company:'Devpost hackathons', color:'mint'});

async function readHackathons() {
  const jobs = new Map();
  let received = 0;
  for (let page = 1; page <= 100; page++) {
    const url = new URL('https://devpost.com/api/hackathons');
    url.searchParams.set('status[]', 'open');
    url.searchParams.set('page', page);
    const response = await fetch(url, {signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('Devpost HTTP ' + response.status);
    const payload = await response.json();
    if (!Array.isArray(payload.hackathons) || !Number.isInteger(payload.meta?.total_count)) throw new Error('Invalid event feed');
    for (const event of payload.hackathons) {
      const place = event.displayed_location?.location ?? '';
      const online = /^online$/i.test(place);
      const locations = online ? ['Online'] : indiaLocations([place]);
      if (event.open_state !== 'open' || !locations.length || event.invite_only || !/^https:\/\/([a-z\d-]+\.)*devpost\.com\//i.test(event.url)) continue;
      const title = textFromMarkup(event.title);
      const themes = (event.themes ?? []).map(t => t.name).join(', ');
      const id = 'devpost-' + event.id;
      jobs.set(id, {id, source:'live', provider:'Devpost', company:event.organization_name || 'Devpost',
        title, color:'mint', locations, location:locations[0], workplace:online?'Remote':'On-site', type:'Hackathon', category:'Hackathons',
        level:'', salary:'', tags:extractSkills(title + ' ' + themes), timestamp:null, url:event.url, summary:themes,
        description:[themes, event.submission_period_dates && 'Submission period: ' + event.submission_period_dates, 'See the organizer page for eligibility, rules and submission details.'].filter(Boolean).join('\n')});
    }
    received += payload.hackathons.length;
    if (received >= payload.meta.total_count) return [...jobs.values()];
    if (!payload.hackathons.length) break;
  }
  throw new Error('Incomplete event pagination');
}

for (const [slug,company] of [['Freshworks','Freshworks'],['BoschGroup','Bosch Group'],['Sutherland','Sutherland']]) {
  boards.push({provider:'SmartRecruiters',slug,company,color:'blue'});
}
for (const district of districts) {
  boards.push({provider:'District administration',slug:district.toLowerCase(),district,company:district+' District Administration',color:'mint'});
}

boards.push(...commissions);
