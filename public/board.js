import {eligibility,filterValues,driveKinds} from './student-data.js';
import {isGovernment} from './notifications.js';
import { jobDistricts } from './districts.js';
import { hour, skills } from './data.js';

export const filters = [
  {key:'region',label:'Region',placeholder:'All regions',options:['Tamil Nadu','Karnataka','South India']},
  ...Object.entries(eligibility).map(([key,label])=>({key,label,placeholder:'Any'})),
  { key: 'age', label: 'Date posted', placeholder: 'Any time', options: [['.5','Last 30 minutes'], ['1','Last hour'], ['24','Last 24 hours'], ['72','Last 3 days'], ['168','Last 7 days']] },
  { key: 'workplace', label: 'Work arrangement', placeholder: 'Any arrangement', options: ['Remote', 'Hybrid', 'On-site'] },
  { key: 'location', label: 'Location', placeholder: 'All India locations' },
  { key: 'level', label: 'Experience level', placeholder: 'All levels', options: ['Entry-level', 'Mid-level', 'Senior'] },
  { key: 'type', label: 'Job type', placeholder: 'All job types', options: ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary', 'Hackathon', 'Recruitment notice'] },
  { key: 'category', label: 'Category', placeholder: 'All categories', options: ['Engineering', 'Data & AI', 'Design', 'Infrastructure', 'Quality', 'Product', 'Security', 'IT & Support', 'Hackathons', 'Government recruitment'] },
  { key: 'company', label: 'Employer', placeholder: 'All employers' },
  { key: 'provider', label: 'Feed source', placeholder: 'All feed sources' }
];

const plain = (value) => value.toLowerCase().normalize('NFKC');
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alias = { 'JavaScript': ['javascript', 'js'], 'TypeScript': ['typescript', 'ts'], 'Node.js': ['node.js', 'nodejs'], 'Next.js': ['next.js', 'nextjs'], 'React': ['react.js', 'reactjs', 'react(?![ -]native)'], 'REST APIs': ['rest apis', 'rest api', 'restful'], 'LLMs': ['llm', 'llms', 'large language models'], 'Power BI': ['power bi', 'powerbi'], 'PostgreSQL': ['postgresql', 'postgres'] };

function skillPattern(skill) {
  const terms = alias[skill]?.map((term) => term.includes('(?!') ? term : escapeRegex(term)) ?? [escapeRegex(skill)];
  return new RegExp('(?:^|[^a-z0-9_])(?:' + terms.join('|') + ')(?![a-z0-9_+#])', 'i');
}

const patterns = new Map(skills.map((skill) => [skill, skillPattern(skill)]));
export function extractSkills(input, includeAmbiguous = false) {
  const found = skills.filter((skill) => {
    if (skill === 'Go' && !includeAmbiguous) {
      return /\b(?:Golang|Go (?:language|programming|services|code)|(?:using|in) Go\b)/i.test(input);
    }
    return patterns.get(skill).test(input);
  });
  const skillsList = input.length < 150 && !/[\n.!?]\s/.test(input);
  if (includeAmbiguous && !skillsList && !/\b(?:Golang|Go (?:language|programming|services|code)|(?:using|in) Go\b)/i.test(input)) {
    return found.filter((skill) => skill !== 'Go');
  }
  return found;
}

export function matchSkills(job, profile) {
  const required = job.tags;
  const found = required.filter((skill) => profile.includes(skill));
  return { found, missing: required.filter((skill) => !profile.includes(skill)), score: required.length ? Math.round(100 * found.length / required.length) : 0 };
}

export function recency(job, now) {
  if (!job.timestamp) return 'Posting time unavailable';
  const minutes = Math.max(0, Math.floor((now - job.timestamp) / 60_000 + 0.00001));
  if (minutes === 0) return 'Just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return Math.floor(minutes / 1440) + 'd ago';
}

export function exactTime(time) {
  const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(time);
  const clock = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(time);
  return day + ' at ' + clock + ' IST';
}

function queryWords(query) {
  return plain(query).replace(/[“”"]/g, '').split(/\s+/).map((term) => term.replace(/^[,!?]+|[,!?]+$/g, '')).filter(Boolean);
}

const searchIndex=new WeakMap();
function queryMatches(job, query) {
  if(!query.trim())return true;
  let base=searchIndex.get(job);
  if(!base){base = plain([job.title, job.company, job.location, ...(job.locations ?? []), job.workplace, job.type, job.level, job.category, ...job.tags, job.summary].join(' '))
    .replace(/front[ -]end/g, 'frontend').replace(/back[ -]end/g, 'backend').replace(/full[ -]stack/g, 'fullstack');
  searchIndex.set(job,base);}
  const queryText = query.replace(/\bbangalore\b/gi, 'Bengaluru').replace(/\bgurgaon\b/gi, 'Gurugram').replace(/\b(?:bombay|madras|calcutta)\b/gi, (city) => ({ bombay: 'Mumbai', madras: 'Chennai', calcutta: 'Kolkata' })[city.toLowerCase()]).replace(/front[ -]end/gi, 'frontend').replace(/back[ -]end/gi, 'backend').replace(/full[ -]stack/gi, 'fullstack');
  const levelQuery = /\b(?:entry[- ]level|freshers?|graduates?|junior)\b/i;
  if (levelQuery.test(queryText) && job.level !== 'Entry-level') return false;
  const searchText = queryText.replace(levelQuery, '');
  const filler = /^(?:a|an|find|for|in|jobs?|roles?|with|using|show|me|and|the|based)$/;
  return queryWords(searchText).filter((term) => !filler.test(term)).every((term) => base.includes(term));
}

const regionCache=new WeakMap();
function regions(job){
  if(regionCache.has(job))return regionCache.get(job);
  const place=(job.locations || [job.location]).join(' ');
  const tn=jobDistricts(job).length>0 || /tamil nadu/i.test(place);
  const ka=/karnataka|bengaluru|bangalore|mysuru|mangaluru/i.test(place);
  const south=tn || ka || /kerala|kochi|kozhikode|telangana|hyderabad|andhra pradesh|vijayawada|visakhapatnam|thiruvananthapuram|puducherry/i.test(place);
  const rank=/chennai|vellore|coimbatore/i.test(place)?4:tn?3:ka?2:south?1:0;
  const result={'Tamil Nadu':tn,'Karnataka':ka,'South India':south,rank};
  regionCache.set(job,result);return result;
}
export function selectJobs(jobs, query, selected, order, profile, now) {
  const results = jobs.filter((job) => {
    if (!queryMatches(job, query)) return false;
    return Object.entries(selected).every(([key, value]) => {
      if (!value) return true;
      if (key === 'kind') {
        if (['Off-campus drive','Walk-in','Graduate trainee','Mass hiring'].includes(value))return driveKinds(job).includes(value);
        if (value === 'Government openings') return isGovernment(job);
        if (value === 'Tamil Nadu districts') return jobDistricts(job).length > 0;
        if (value === 'Hackathons') return job.type === 'Hackathon';
        if (value === 'Internships') return job.type === 'Internship';
        if (value === 'Remote jobs') return job.workplace === 'Remote' && job.type !== 'Hackathon';
        if (value === 'Local jobs') return job.provider !== 'Public recruitment commission' && job.type !== 'Hackathon' && job.workplace !== 'Remote' &&
          (job.locations ?? [job.location]).some(place => place.includes(', India') && place !== 'Remote, India');
      }
      if(Object.hasOwn(eligibility,key))return filterValues(job,key).includes(value);
      if(key==='region')return regions(job)[value];
      if (key === 'area') {
        const aliases = {bangalore:'bengaluru',gurgaon:'gurugram',madras:'chennai',bombay:'mumbai',calcutta:'kolkata'};
        const term = value.trim().toLowerCase();
        return (job.locations ?? [job.location]).some(place => place.toLowerCase().includes(aliases[term] || term));
      }
      if (key === 'district') return jobDistricts(job).includes(value);
      if (key === 'age') return job.timestamp && now - job.timestamp <= Number(value) * hour;
      if (key === 'location') return (job.locations ?? [job.location]).includes(value);
      return job[key] === value;
    });
  });
  const newest = (a, b) => (b.timestamp ?? -1) - (a.timestamp ?? -1) || a.title.localeCompare(b.title);
  const oldest = (a, b) => (a.timestamp ?? Infinity) - (b.timestamp ?? Infinity) || a.title.localeCompare(b.title);
  const sorts = {
    newest, oldest,regional:(a,b)=>regions(b).rank-regions(a).rank||newest(a,b),
    company: (a, b) => a.company.localeCompare(b.company) || newest(a, b),
    match: (a, b) => matchSkills(b, profile).score - matchSkills(a, profile).score || newest(a, b)
  };
  return results.sort(sorts[order] ?? newest);
}
