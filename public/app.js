import {studentTools} from './student.js';
import {filterValues,eligibility} from './student-data.js';
import {isGovernment, recentOpenings} from './notifications.js';
import {districts, districtBoard, jobDistricts} from './districts.js';
import { sampleJobs, snapshot, hour, skills } from './data.js';
import { exactTime, extractSkills, filters, matchSkills, recency, selectJobs } from './board.js';

import { icon } from './icons.js';
import { portalLinks } from './portals.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const html = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const dialog = $('#job-dialog');
const storageKey = 'techradar-job-finder-v1';
const pageSize = 15;
const statuses = ['Planning', 'Applied', 'Interviewing', 'Offer', 'Closed'];
const views = ['browse', 'saved', 'tracker', 'profile', 'notifications', 'analytics','students'];
async function api(path, options = {}) {
  const response = await fetch('/api/' + path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Request failed');
  return result;
}
let account = await api('account');
const blank = () => ({saved:{}, searches:[], tracker:{}, profile:[], readNotices:{}, feed:null});
let data = account.name ? {...blank(), ...account.state} : readStorage();
let saveQueue = Promise.resolve();
let saveError = '';
let lastWritten = JSON.stringify(data);
const request = (method, value) => ({method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(value)});

let source = data.feed ?? 'live';
let query = '';
let selected = {};
let order = 'regional';
let displayCount = pageSize;
let currentView = 'browse';
let detailId = '';
let detailTrigger;
let liveJobs = [];
let closed = new Set();
let liveBoards = 0;
let coverage = [];
let liveUpdated = 0;
let liveAttempted = false;
let liveStale = false;
let fetching = false;
let toastTimer;
let inboxLimit=pageSize;

function readStorage() {
  let cached;
  try { cached = JSON.parse(localStorage.getItem(storageKey)) ?? {}; } catch { cached = {}; }
  return {
    student:cached.student || {},
    saved: cached?.saved && typeof cached.saved === 'object' ? cached.saved : {},
    tracker: cached?.tracker && typeof cached.tracker === 'object' ? cached.tracker : {},
    readNotices: cached?.readNotices && typeof cached.readNotices === 'object' ? cached.readNotices : {},
    searches: Array.isArray(cached?.searches) ? cached.searches : [],
    profile: Array.isArray(cached?.profile) ? cached.profile.filter((skill) => skills.includes(skill)) : [],
    feed: ['sample', 'live'].includes(cached?.feed) ? cached.feed : null
  };
}

function persist(message) {
  try {
    if (account.name) {
      const snapshot = JSON.stringify(data);
      saveQueue = saveQueue.then(async () => {
        if (snapshot === lastWritten) return;
        const saved = await api('account', request('PUT',{state:JSON.parse(snapshot),rev:account.rev,name:account.name}));
        account.rev = saved.rev;
        lastWritten = snapshot;
        saveError = '';
        drawAccount();
      }).catch(error => {
        saveError = error.message;
        drawAccount();
        announce('Save failed. ' + saveError);
      });
    } else localStorage.setItem(storageKey, JSON.stringify(data));
    if (message) announce(message);
  } catch {
    announce('Browser storage is unavailable. Changes are kept for this visit.');
  }
}

function announce(message) {
  clearTimeout(toastTimer);
  const notice = $('#notice');
  notice.textContent = message;
  notice.classList.add('visible');
  toastTimer = setTimeout(() => notice.classList.remove('visible'), 3600);
}

function currentJobs() { return source === 'sample' ? sampleJobs : liveJobs; }
function jobClock(job) { return job.source === 'sample' ? snapshot : Date.now(); }
function findJob(id) { return sampleJobs.find((job) => job.id === id) ?? liveJobs.find((job) => job.id === id) ?? data.saved[id] ?? data.tracker[id]?.job; }
function validView() { const page = location.hash.slice(1); return views.includes(page) ? page : 'browse'; }
function option(value, name, active) { return '<option value="' + html(value) + '"' + (value === active ? ' selected' : '') + '>' + html(name) + '</option>'; }
function dateLabel(job) { return job.source === 'sample' ? 'Sample posting' : job.dateLabel ?? 'Last published'; }

function companyMark(job) {
  const initials = job.company.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  const color = ['mint', 'blue', 'amber', 'rose'].includes(job.color) ? job.color : 'violet';
  return '<span class="company-mark ' + color + '" aria-hidden="true">' + html(initials) + '</span>';
}

function timeLabel(job) {
  if (!job.timestamp) return '<span class="age no-date">' + icon('clock') + ' Date unavailable</span>';
  const now = jobClock(job);
  const prefix = dateLabel(job);
  return '<time class="age' + (now - job.timestamp < 2 * hour ? ' fresh' : '') + '" datetime="' + new Date(job.timestamp).toISOString()
    + '" aria-label="' + html(prefix + ': ' + exactTime(job.timestamp)) + '" title="' + html(prefix + ' · ' + exactTime(job.timestamp)) + '">' + icon('clock') + ' ' + html(recency(job, now)) + '</time>';
}

function card(job, labelSource = false) {
  const saved = Boolean(data.saved[job.id]);
  const score = matchSkills(job, data.profile);
  const place = job.workplace ? '<span class="metadata-item">' + icon('laptop') + html(job.workplace) + '</span>' : '';
  const meta = [place, ...[job.type, job.level].filter(Boolean).map((value) => '<span>' + html(value) + '</span>')].filter(Boolean).join('<span class="metadata-dot" aria-hidden="true"></span>');
  const tags = job.tags.slice(0, 4).map((tag) => '<span class="tag">' + html(tag) + '</span>').join('');
  const match = score.found.length ? '<span class="tag match-tag">' + icon('sparkles') + ' ' + score.score + '% match</span>' : '';
  const sourceName = closed.has(job.id) ? 'Closed' : job.source === 'live' ? job.provider || (labelSource ? 'Live listing' : '') : (labelSource ? 'Sample listing' : '');
  const sourceTag = sourceName ? '<span class="tag">' + html(sourceName) + '</span>' : '';
  const closing = job.deadline ? '<span class="tag">Closes '+html(job.deadline)+'</span>' : '';
  const locationText = job.locations?.includes(selected.location) ? selected.location : job.location;
  return '<article class="job-card">' +
    '<div class="job-card-top">' + companyMark(job) + '<div class="job-main"><h3><button type="button" class="job-title" data-job="' + html(job.id) + '">' + html(job.title) + '</button></h3>' +
    '<div class="job-company"><span>' + html(job.company) + '</span><span class="metadata-dot" aria-hidden="true"></span><span class="job-location" title="' + html(job.locations?.join(' · ') || job.location) + '">' + icon('pin') + ' ' + html(locationText) + '</span></div></div>' +
    '<div class="job-right">' + timeLabel(job) + '<button type="button" class="icon-button bookmark' + (saved ? ' bookmarked' : '') + '" data-save="' + html(job.id) + '" aria-label="' + (saved ? 'Unsave ' : 'Save ') + html(job.title) + '" title="' + (saved ? 'Unsave job' : 'Save job') + '" aria-pressed="' + saved + '">' + icon('bookmark') + '</button></div></div>' +
    '<div class="job-card-bottom"><div class="job-supplement">' + (meta ? '<div class="job-meta">' + meta + '</div>' : '') +
    (tags || sourceTag || closing ? '<div class="job-tags">' + tags + match + sourceTag + closing + '</div>' : '') +
    '</div>' + (job.salary ? '<span class="salary">' + html(job.salary) + '</span>' : '') + '</div></article>';
}

function empty(iconName, title, copy, action = '') {
  return '<div class="empty"><span class="empty-icon">' + icon(iconName) + '</span><h3>' + title + '</h3><p>' + copy + '</p>' + action + '</div>';
}

function drawFilters() {
  const available = currentJobs();
  const sortedValues = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const dynamic = {
    location: sortedValues(available.flatMap((job) => job.locations ?? [job.location])),
    company: sortedValues(available.map((job) => job.company)),
    provider: sortedValues(available.map((job) => job.provider))
  };
  for(const key of Object.keys(eligibility))dynamic[key]=sortedValues([...available.flatMap(j=>filterValues(j,key)),'Unspecified']);
  $('#filter-fields').innerHTML = filters.map((filter) => {
    if (source === 'sample' && filter.key === 'provider' && !selected.provider) return '';
    let options = filter.options ?? dynamic[filter.key];
    if (selected[filter.key] && !options.find((item) => (Array.isArray(item) ? item[0] : item) === selected[filter.key])) {
      options = [...options, selected[filter.key]];
    }
    return '<div class="filter-field"><label for="filter-' + filter.key + '">' + filter.label + '</label><select class="select" id="filter-' + filter.key + '" data-filter="' + filter.key + '">' + option('', filter.placeholder, selected[filter.key]) +
      options.map((value) => Array.isArray(value) ? option(value[0], value[1], selected[filter.key]) : option(value, value, selected[filter.key])).join('') + '</select></div>';
  }).join('') + '<button id="mobile-filter-reset" class="text-button" type="button" data-clear="filters">Reset filters</button>';
}

function renderPortals() {
  const links = portalLinks(query, selected.district || selected.location || selected.area).map(([name, url]) =>
    '<a class="button quiet portal-link" href="' + html(url) + '" target="_blank" rel="noopener noreferrer">' + html(name) + '</a>');
  $('#primary-portals').innerHTML = links.slice(0, 3).join('');
  $('#additional-portals').innerHTML = links.slice(3).join('');
}

function renderCoverage() {
  const entries = coverage;
  $('#coverage-list').innerHTML = entries.map(({ company, provider, count, error, success }) => {
    const state = count === undefined ? 'Public career feed' : count === null ? 'Unavailable' : count + ' listings';
    return '<li><strong>' + html(company) + '</strong><small>' + html(provider + ' · ' + state + (error ? ' · delayed' : '') + (success ? ' · ' + exactTime(success) : '')) + '</small></li>';
  }).join('');
}

function renderBrowse(updateFields = false) {
  const jobs = currentJobs();
  $$('[data-kind]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.kind === (selected.kind || ''))));
  $('#city-picker').hidden = selected.kind !== 'Local jobs';
  if (document.activeElement !== $('#city-input')) $('#city-input').value = selected.area || '';
  const cities = [...new Set(jobs.flatMap(j=>j.locations ?? [j.location]).filter(p=>p.endsWith(', India') && p!=='Remote, India').map(p=>p.split(',')[0]))].sort();
  $('#city-options').innerHTML = cities.map(city=>'<option value="'+html(city)+'"></option>').join('');

  const now = source === 'sample' ? snapshot : Date.now();
  const results = selectJobs(jobs, query, selected, order, data.profile, now);
  if(document.activeElement!==$('#hero-location')) $('#hero-location').value=selected.area || '';
  const metrics=[['layers','Openings',jobs.length],['building','Organizations',new Set(jobs.map(j=>j.company)).size],['laptop','Remote jobs',jobs.filter(j=>j.workplace==='Remote' && j.type!=='Hackathon').length],['star','Internships',jobs.filter(j=>j.type==='Internship').length]];
  $('#feed-metrics').innerHTML=metrics.map(([symbol,label,count])=>'<div><span>'+icon(symbol)+'</span><p><strong>'+count+'</strong>'+label+'</p></div>').join('');
  const byDistrict = selected.kind === 'Tamil Nadu districts';
  $('#district-browser').hidden = !byDistrict;
  $('#results-title').textContent = byDistrict ? (selected.district || 'Tamil Nadu') + ' openings' : selected.kind || 'Explore opportunities';
  if (byDistrict) {
    const scoped = {...selected};
    delete scoped.district;
    const matching = selected.district ? selectJobs(jobs, query, scoped, order, data.profile, now) : results;
    const counts = new Map(districts.map(name=>[name,0]));
    for (const job of matching) for (const name of jobDistricts(job)) counts.set(name,counts.get(name)+1);
    $('#district-select').innerHTML = option('', 'All 38 districts ('+matching.length+')', selected.district || '') +
      districts.map(name=>option(name,name+' ('+counts.get(name)+')',selected.district)).join('');
    const link=$('#district-website');
    link.href=selected.district ? districtBoard(selected.district) : 'https://tndistricts.nic.in/';
    link.textContent=selected.district ? selected.district+' official recruitment' : 'Official district directory';
    $('#district-export').hidden = source !== 'live';
    const board=coverage.find(b=>b.district===selected.district);
    $('#district-help').textContent = (source === 'sample' ? 'Sample data. ' : '') +
      'Counts show matching listings. One recruitment notice can cover several vacancies.'+
      (source === 'live' && board && !board.success ? ' District recruitment coverage is pending or unavailable.' :
      source === 'live' && board?.error ? ' Showing the last successful district check.' : '');
  }
  if (updateFields) drawFilters();
  $$('[data-source]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.source === source)));
  $('#sort').value = order;
  $('#refresh-live').hidden = source !== 'live';
  $('#refresh-live').disabled = fetching;
  $('#source-title').textContent = source === 'sample' ? 'Sample data' : 'Live opportunities';
  if (source === 'sample') {
    $('#source-caption').textContent = 'Illustrative listings • Snapshot ' + exactTime(snapshot);
  } else if (fetching) {
    $('#source-caption').textContent = liveUpdated ? 'Refreshing the connected employer boards…' : 'Checking the connected employer boards…';
  } else if (liveStale) {
    $('#source-caption').textContent = 'Refresh failed • Showing listings checked ' + exactTime(liveUpdated);
  } else if (liveUpdated) {
    $('#source-caption').textContent = liveBoards + ' of ' + coverage.length + ' sources current · Last success ' + exactTime(liveUpdated) + ' · Next check ' + exactTime(nextCheck);
  } else {
    $('#source-caption').textContent = liveAttempted ? 'The employer boards are currently unavailable. Sample listings are available in the sample feed.' : 'Checking employer boards and Devpost…';
  }
  const active = Object.entries(selected).filter(([, value]) => value);
  const hasCriteria = Boolean(query || active.length);
  const shown = results.length;
  $('#results-count').textContent = fetching && !jobs.length ? 'Loading listings…' :
    shown + ' ' + (source === 'sample' ? 'sample' : 'live') + (shown === 1 ? ' opportunity' : ' opportunities') +
    (shown === jobs.length ? '' : ' of ' + jobs.length) + (!byDistrict && shown > displayCount ? ' · Showing ' + displayCount : '');
  $('#active-filters').innerHTML = (query ? '<button class="filter-chip" type="button" data-remove="query" aria-label="Clear search">' + html(query) + icon('x') + '</button>' : '') +
    active.map(([key, value]) => {
      const label = filters.find((filter) => filter.key === key)?.options?.find((choice) => Array.isArray(choice) && choice[0] === value)?.[1] ?? value;
      return '<button class="filter-chip" type="button" data-remove="' + html(key) + '" aria-label="Remove ' + html(label) + ' filter">' + html(label) + icon('x') + '</button>';
    }).join('');
  $('#save-search').hidden = !hasCriteria;
  $('#pagination').hidden = byDistrict || shown <= displayCount;
  $('#all-jobs').textContent = 'Show all ' + shown + ' jobs';
  renderPortals();
  let list;
  if (byDistrict && !selected.district) {
    const groups=new Map(districts.map(name=>[name,[]]));
    for (const job of results) for (const name of jobDistricts(job)) groups.get(name)?.push(job);
    list=[...groups].filter(([,items])=>items.length).map(([name,items])=>
      '<section class="district-group"><h3>'+html(name)+' <small>('+items.length+')</small></h3>'+
      items.map(job=>card(job)).join('')+'</section>').join('');
  } else {
    list = (byDistrict ? results : results.slice(0,displayCount)).map(job=>card(job)).join('');
  }
  if (!list && fetching) list = empty('refresh', 'Checking for jobs', 'The live boards can take a few seconds to respond.');
  if (!list && source === 'live' && !liveUpdated) {
    list = empty('database', 'Live listings unavailable', 'Try the employer boards again, or explore the sample feed.',
      '<button type="button" class="button quiet" data-source="sample">Browse sample jobs</button>');
  }
  if (!list) {
    list = hasCriteria ? empty('search', 'No matching jobs', 'Try a broader keyword, clear your filters, or search a job platform above.',
      '<button class="button quiet" type="button" data-clear="all">Clear search and filters</button>') :
      empty('search', 'No listings in this feed', 'Check the sample feed for example roles.');
  }
  $('#job-list').innerHTML = list;
}

function renderSaved() {
  const jobs = Object.values(data.saved);
  $('#saved-count').textContent = jobs.length;
  $('#saved-list').innerHTML = jobs.length ? jobs.reverse().map((job) => card(findJob(job.id) ?? job, true)).join('') :
    empty('bookmark', 'Your shortlist is empty', 'Use the bookmark button on any job to save it here.', '<a class="button primary" href="#browse">Browse jobs</a>');
  $('#search-list').innerHTML = data.searches.length ? data.searches.map((search) => {
    const pool = search.source === 'sample' ? sampleJobs : liveJobs;
    const now = search.source === 'sample' ? snapshot : Date.now();
    const matches = selectJobs(pool, search.query, search.filters, 'newest', [], now);
    const newMatches = search.source === 'live' ? matches.filter((job) => job.timestamp > search.savedAt).length : 0;
    const count = search.source === 'live' && !liveUpdated ? 'Open to check for matches' :
      matches.length + (matches.length === 1 ? ' match' : ' matches') + (newMatches ? ' · ' + newMatches + ' published since saving' : '');
    return '<div class="saved-search-row"><button type="button" class="saved-search-link" data-search-id="' + html(search.id) + '"><strong>' + html(search.label) +
      '</strong><small>' + (search.source === 'sample' ? 'Sample' : 'Live') + ' · ' + html(count) + '</small></button><button type="button" class="icon-button" data-delete-search="' +
      html(search.id) + '" aria-label="Remove saved search ' + html(search.label) + '">' + icon('x') + '</button></div>';
  }).join('') : '<p class="muted">Run a search or choose filters, then select <strong>Save search</strong> to reuse them.</p>';
}

function renderTracker() {
  const records = Object.values(data.tracker).sort((a, b) => b.added - a.added);
  if (!records.length) {
    $('#tracker-content').innerHTML = empty('layers', 'No jobs tracked yet', 'Open a job and select Add to tracker to record your progress.', '<a class="button primary" href="#browse">Browse jobs</a>');
    return;
  }
  $('#tracker-content').innerHTML = '<div class="tracker-summary">' + statuses.map((status) => '<div><span>' + status + '</span><strong>' +
    records.filter((record) => record.status === status).length + '</strong></div>').join('') + '</div><div class="tracker-list">' +
    records.map(({ job, status, notes }) => '<article class="tracker-card"><div class="tracker-job">' + companyMark(job) + '<div><h3><button class="job-title" type="button" data-job="' + html(job.id) +
      '">' + html(job.title) + '</button></h3><p>' + html(job.company) + ' · ' + (job.source === 'sample' ? 'Sample listing' : 'Live listing') + '</p></div></div>' +
      '<label class="tracker-status"><span>Status</span><select class="select" data-status="' + html(job.id) + '">' + statuses.map((value) => option(value, value, status)).join('') + '</select></label>' +
      '<button class="text-button remove-tracked" data-untrack="' + html(job.id) + '" type="button" aria-label="Remove ' + html(job.title) + ' from tracker">Remove</button>' +
      '<label class="tracker-note"><span>Application notes</span><textarea rows="2" data-note="' + html(job.id) + '" placeholder="Add interview dates, next steps, or contact details">' + html(notes) + '</textarea></label></article>').join('') + '</div>';
}

function renderProfile() {
  $('#profile-skills').innerHTML = data.profile.map((skill) => '<span class="filter-chip">' + html(skill) + '</span>').join('');
  const matches = selectJobs([...sampleJobs, ...liveJobs], '', {}, 'match', data.profile, Date.now()).filter((job) => matchSkills(job, data.profile).found.length).slice(0, 6);
  $('#matched-list').innerHTML = matches.map((job) => card(job, true)).join('') || empty('sparkles', data.profile.length ? 'No skill matches yet' : 'Add your skills to see matches',
    data.profile.length ? 'Try adding other relevant technologies or load more jobs from the live feed.' : 'Each match shows the overlap with skills listed for that role.');
}

function renderDetail(job) {
  const saved = Boolean(data.saved[job.id]);
  const tracked = Boolean(data.tracker[job.id]);
  const match = matchSkills(job, data.profile);
  const summary = job.source === 'sample' ? '<p>' + html(job.summary) + '</p><h3>What you’ll do</h3><p>' + html(job.work) + '</p><h3>What you’ll bring</h3><p>' + html(job.requirements) + '</p>' :
    '<div class="live-description">' + html(job.description || 'Read the full job description on the employer’s listing.') + '</div>';
  const fields = [['Notification number', job.reference], ['District', jobDistricts(job).join(', ')], ['Application end date', job.deadline], ['Location', job.locations?.join(' · ') || job.location], ['Work arrangement', job.workplace], ['Job type', job.type], ['Experience', job.level], ['Compensation', job.salary],
    [dateLabel(job), job.timestamp ? exactTime(job.timestamp) : 'Unavailable']];
  const listingLabel = closed.has(job.id) ? 'Closed listing' : job.source === 'sample' ? 'Sample listing' : 'Live listing · ' + (job.provider || 'Ashby');
  $('#detail-content').innerHTML = '<div class="detail-head"><div class="detail-top">' + companyMark(job) +
    '<span class="tag source-pill">' + html(listingLabel) + '</span><button type="button" class="icon-button close-detail" aria-label="Close job details" data-close autofocus>' + icon('x') + '</button></div>' +
    '<h2 id="detail-title">' + html(job.title) + '</h2><div class="detail-company">' + html(job.company) + ' ' + timeLabel(job) + '</div></div>' +
    '<div class="detail-body"><dl class="detail-facts">' + fields.filter(([, value]) => value).map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + html(value) + '</dd></div>').join('') +
    '</dl><h3>' + (job.source === 'sample' ? 'About the role' : 'Listing description') + '</h3>' + summary + (job.tags.length ? '<h3>Skills</h3><div class="job-tags">' + job.tags.map((tag) => '<span class="tag">' + html(tag) + '</span>').join('') + '</div>' : '') +
    (data.profile.length && job.tags.length ? '<div class="match-box"><strong>' + icon('sparkles') + ' ' + match.score + '% skill match</strong><p>Matched: ' +
      html(match.found.join(', ') || 'None') + '</p><p>Other listed skills: ' + html(match.missing.join(', ') || 'None') + '</p></div>' : '') +
    (job.source === 'sample' ? '<p class="sample-detail-note">' + icon('info') + ' This sample role uses illustrative employer details, compensation, and posting time.</p>' : '') +
    (job.source==='live'?'<section><h3>Source and link checks</h3><p>'+html([job.sourceName,...(job.attribution || [job.provider])].filter(Boolean).join(' · '))+' · '+html(job.verification || 'Pending')+(job.verified?' · '+html(exactTime(job.verified)):'')+'</p>'+(job.warnings || []).map(w=>'<p><strong>Review before applying</strong> · '+html(w)+'</p>').join('')+'</section>':'')+
    student.details(job)+'</div><div class="detail-actions"><button type="button" class="button quiet" data-save="' + html(job.id) + '" aria-pressed="' + saved + '">' +
    icon(saved ? 'check' : 'bookmark') + (saved ? ' Saved' : ' Save job') + '</button><button type="button" class="button ' + (job.url ? 'quiet' : 'primary') + '" data-track="' +
    html(job.id) + '">' + icon(tracked ? 'check' : 'layers') + (tracked ? ' Open tracker' : ' Add to tracker') + '</button>' +
    (!closed.has(job.id) && /^https:\/\//i.test(job.url || '') ? '<a class="button primary" href="' + html(job.url) + '" target="_blank" rel="noopener noreferrer">' + (job.type === 'Hackathon' ? 'Event registration' : isGovernment(job) ? 'Official recruitment notice' : job.provider==='Freshershunt RSS'?'Freshershunt article':job.provider==='Authorized job feed'?'Source listing':'Employer listing') + '</a>' : '') + '</div>';
}

function route() {
  currentView = validView();
  if (location.hash === '#government') { selected.kind='Government openings';source='live'; }
  if (location.hash === '#tamil-nadu') selected.kind='Tamil Nadu districts';
  for (const view of views) $('#' + view + '-view').hidden = view !== currentView;
  $$('[data-nav]').forEach((link) => {
    if (link.dataset.nav === currentView) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  render(true);
}

function render(updateFields = false) {
  student.render();
  const count = Object.keys(data.saved).length;
  $('#nav-count').textContent = count;
  $('#nav-count').hidden = !count;
  renderInbox();
  if (currentView === 'browse') renderBrowse(updateFields);
  if (currentView === 'saved') renderSaved();
  if (currentView === 'tracker') renderTracker();
  if (currentView === 'profile') renderProfile();
  if (currentView === 'analytics') renderAnalytics();
}

function renderAnalytics() {
  const days=Number($('#analysis-period').value);
  const records=Object.values(data.tracker).filter(r=>!days || r.added>=Date.now()-days*86400000);
  const counts=statuses.map(stage=>records.filter(r=>r.status===stage).length);
  const targets=[...new Map([...Object.values(data.saved),...records.map(r=>r.job)].map(job=>[job.id,findJob(job.id) || job])).values()];
  const tagged=targets.filter(job=>job.tags.length);
  const ranked=tagged.map(job=>({job,...matchSkills(job,data.profile)})).sort((a,b)=>b.score-a.score);
  const gaps=new Map();
  for(const row of ranked) for(const skill of row.missing) gaps.set(skill,(gaps.get(skill)||0)+1);
  const metric=(name,value)=>'<div><strong>'+value+'</strong>'+html(name)+'</div>';
  const panel=(name,body)=>'<section><h2>'+html(name)+'</h2>'+body+'</section>';
  const jobLink=job=>'<button class="job-title" data-job="'+html(job.id)+'">'+html(job.title)+'</button>';
  const recent=records.flatMap(r=>[{to:'Added to tracker',at:r.added},...(r.history || [])].map(e=>({...e,job:r.job}))).sort((a,b)=>b.at-a.at);
  const skillList=data.profile.length ? data.profile.map(s=>'<span class="tag">'+html(s)+'</span>').join(' ') : '<a href="#profile">Add skills to compare your target roles.</a>';
  const matches=data.profile.length && ranked.length ? ranked.slice(0,5).map(r=>'<p>'+jobLink(r.job)+' · '+r.found.length+' of '+r.job.tags.length+' listed skills matched</p>').join('') : 'Add skills and save a role with skill tags to see matches.';
  const gapList=[...gaps].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([skill,n])=>'<p>'+html(skill)+' · '+n+' target '+(n===1?'role':'roles')+'</p>').join('');
  $('#analysis').innerHTML='<p class="analysis-scope">'+html(account.name || 'Guest')+' · Tracker counts use the date you added each role. Skill analysis includes your shortlist and tracked roles in this period.</p>'+
    '<div class="analysis-kpis">'+metric('Saved jobs',Object.keys(data.saved).length)+metric('Tracked roles',records.length)+metric('Interviewing now',counts[2])+metric('At offer stage',counts[3])+'</div>'+
    '<div class="analysis-grid">'+panel('Current application stages',statuses.map((stage,i)=>'<div class="stage"><span>'+stage+'</span><meter aria-label="'+stage+'" min="0" max="'+Math.max(1,records.length)+'" value="'+counts[i]+'"></meter><b>'+counts[i]+'</b></div>').join('')+'<a href="#tracker">Open tracker</a>')+
    panel('Skills on your profile',skillList+'<p>'+tagged.length+' of '+targets.length+' target roles include skill tags.</p>')+
    panel('Closest skill matches',matches)+panel('Skills to develop',data.profile.length && tagged.length ? gapList || 'Your profile covers every listed skill in these roles.' : 'Compare your profile with a saved or tracked role to identify missing skills.')+
    panel('Recent tracker activity',recent.slice(0,8).map(e=>'<p>'+jobLink(e.job)+' · '+html(e.to)+'<br><small>'+html(exactTime(e.at))+'</small></p>').join('') || 'Add a role to the tracker to start your activity history.')+'</div>';
}
$('#analysis-period').addEventListener('change',renderAnalytics);

function inboxMatches(recent){
  const scope=$('#notification-scope').value;
  if(scope==='government')return recent.filter(isGovernment);
  if(scope==='skills')return recent.filter(job=>matchSkills(job,data.profile).found.length>0);
  if(scope==='searches'){
    const ids=new Set(data.searches.filter(s=>s.source==='live').flatMap(s=>selectJobs(recent,s.query,s.filters,'newest',[],Date.now()).filter(j=>j.firstSeen>=s.savedAt).map(j=>j.id)));
    return recent.filter(j=>ids.has(j.id));
  }
  return recent;
}
function renderInbox() {
  const recent=recentOpenings(liveJobs);
  const isRead=job=>data.readNotices?.[job.id] === job.firstSeen;
  const unread=recent.filter(job=>!isRead(job)).length;
  $('#unread-count').hidden=!unread;
  $('#unread-count').textContent=unread;
  if(currentView!=='notifications') return;
  const scoped=inboxMatches(recent);
  const visible=scoped.filter(job=>!$('#notification-unread').checked || !isRead(job));
  $('#read-notifications').disabled=!scoped.some(job=>!isRead(job));
  $('#notification-status').textContent=!liveUpdated ? (liveAttempted?'The live feed is unavailable.':'Checking the live feed…') :
    visible.length+' matching notifications · '+scoped.filter(job=>!isRead(job)).length+' unread';
  $('#notification-list').innerHTML=visible.slice(0,inboxLimit).map(job=>
    '<article class="inbox-row"><div><button class="job-title" data-notice="'+html(job.id)+'">'+html(job.title)+'</button>'+
    '<p>'+html(job.company)+' · '+html(job.location)+'</p><small>'+ (isRead(job)?'Read':'Unread')+' · First seen '+html(exactTime(job.firstSeen))+
    (job.deadline?' · Closes '+html(job.deadline):'')+'</small></div></article>').join('') ||
    (liveUpdated ? '<p>No matching notifications in the past seven days.</p>' : '');
  $('#notification-more').hidden=visible.length<=inboxLimit;
}

function updateCriteria(updateFields = false) {
  displayCount = pageSize;
  renderBrowse(updateFields);
}

let nextCheck = 0;
let feedTag = '';

async function changeSource(next, {refresh = false} = {}) {
  const switched = source !== next;
  source = next;
  if (switched) render(true);
  if (fetching || (!refresh && next !== 'live') || (!refresh && liveUpdated)) return;
  fetching = true;
  let changed = true;
  try {
    const response = await fetch('/api/feed'+(data.student?.compact?'?compact=1':''),{headers:feedTag?{'If-None-Match':feedTag}:{}});
    if (response.status === 304) {changed = false;renderInbox();return;}
    if (!response.ok) throw new Error('Feed unavailable');
    const result = await response.json();
    feedTag = response.headers.get('ETag');
    closed = new Set(result.closed || []);
    liveAttempted = !result.running;
    coverage = result.coverage;
    liveJobs = result.jobs;
    student.setRevisions(result.revisions);
    liveBoards = coverage.filter(b=>b.success && !b.error).length;
    liveUpdated = result.updated;
    nextCheck = result.next;
    liveStale = !liveBoards && !!liveUpdated;
    renderCoverage();
  } catch {
    feedTag = '';
    liveStale = !!liveUpdated;
    liveAttempted = true;
    announce('Feed server unavailable. Try refresh again.');
  } finally {
    fetching = false;
    if (changed && (currentView !== 'tracker' || !document.activeElement?.matches('[data-note]'))) render(true);
  }
}

function toggleSave(id, trigger) {
  const job = findJob(id);
  if (!job) return;
  if (data.saved[id]) {
    delete data.saved[id];
    persist('Removed from saved jobs');
  } else {
    data.saved[id] = job;
    persist('Job saved');
  }
  render();
  if (dialog.open && detailId === id) {
    renderDetail(job);
    dialog.querySelector('[data-save]').focus();
  } else {
    $$('[data-save]').find((button) => button.dataset.save === id)?.focus();
    if (currentView === 'saved' && !trigger.isConnected && !data.saved[id]) $('#saved-title').focus();
  }
}

function addSearch() {
  const criteria = Object.fromEntries(Object.entries(selected).filter(([, value]) => value).sort());
  if (data.searches.some((search) => search.source === source && search.query.toLowerCase() === query.toLowerCase() &&
    JSON.stringify(search.filters) === JSON.stringify(criteria))) {
    announce('This search is already saved');
    return;
  }
  const criteriaLabel = Object.entries(criteria).map(([key, value]) => filters.find((filter) => filter.key === key)?.options?.find((choice) => Array.isArray(choice) && choice[0] === value)?.[1] ?? value);
  data.searches.unshift({ id: crypto.randomUUID(), query, filters: criteria, source, label: [query, ...criteriaLabel].filter(Boolean).join(' · '), savedAt: Date.now() });
  persist('Search saved');
}

function openDetail(id, trigger) {
  const job = findJob(id);
  if (!job) return;
  detailId = id;
  detailTrigger = trigger;
  renderDetail(job);
  dialog.showModal();
  if(data.student?.compact && job.source==='live' && job.description===undefined){
    api('job?id='+encodeURIComponent(job.id)).then(full=>{
      if(full.id===job.id && detailId===job.id && dialog.open){Object.assign(job,full);renderDetail(job);}
    }).catch(()=>announce('Full listing unavailable. Use the source link for details.'));
  }
}

function trackJob(id) {
  const job = findJob(id);
  if (!job) return;
  if (data.tracker[id]) {
    dialog.close();
    location.hash = 'tracker';
    return;
  }
  data.tracker[id] = { job, status: 'Planning', notes: '', added: Date.now() };
  persist('Added to your tracker');
  renderDetail(job);
  dialog.querySelector('[data-track]').focus();
}

const student=studentTools({state:()=>data,jobs:()=>liveJobs,trackedJob:findJob,skills,escape:html,save:persist,update:renderDetail,
  refresh:()=>{feedTag='';changeSource(source,{refresh:true});},notice:announce});
$$('[data-icon]').forEach((element) => { element.innerHTML = icon(element.dataset.icon); });
$('#saved-title').setAttribute('tabindex', '-1');
const mobile = matchMedia('(max-width: 760px)');
const syncFilters = () => { $('#filter-details').open = !mobile.matches; };
mobile.addEventListener('change', syncFilters);
syncFilters();
renderCoverage();
route();
changeSource(source, {refresh:true});
setInterval(()=>{if (!document.hidden) changeSource(source,{refresh:true});},30000);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) changeSource(source,{refresh:true});});
window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return;
  route();
  window.scrollTo({ top: 0, behavior: 'instant' });
});
window.addEventListener('storage', (event) => {
  if (!account.name && (event.key === storageKey || event.key === null)) {
    data = readStorage();
    render();
  }
});
$('#search-input').addEventListener('input', (event) => { query = event.target.value.trim(); updateCriteria(); });
$('#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  query = $('#search-input').value.trim();
  updateCriteria();
  $('#results-title').scrollIntoView({ block: 'nearest' });
});
$('#hero-location').addEventListener('input',event=>{selected.area=event.target.value.trim();updateCriteria();});
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !dialog.open && currentView === 'browse' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.target.closest('input, textarea, select, [contenteditable]')) {
    event.preventDefault();
    $('#search-input').focus();
  }
});
$('#sort').addEventListener('change', (event) => { order = event.target.value; updateCriteria(); });
$('#clear-filters').addEventListener('click', () => { selected = {}; updateCriteria(true); });
$('#refresh-live').addEventListener('click', () => changeSource('live', { refresh: true }));
$('#save-search').addEventListener('click', addSearch);
function showMore(limit) {
  const previousCount = displayCount;
  displayCount = limit;
  renderBrowse();
  $$('#job-list [data-job]')[previousCount]?.focus();
}
$('#more-jobs').addEventListener('click', () => showMore(displayCount + pageSize));
$('#all-jobs').addEventListener('click', () => showMore(Infinity));
$('#profile-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('#skill-input');
  if (!input.value.trim()) return announce('Enter at least one skill');
  const found = extractSkills(input.value, true);
  if (!found.length) return announce('No supported skills found. Try Kotlin, React, or SQL.');
  data.profile = found;
  input.value = found.join(', ');
  persist('Skills updated');
  renderProfile();
});
$('#clear-profile').addEventListener('click', () => {
  data.profile = [];
  $('#skill-input').value = '';
  persist('Skills cleared');
  renderProfile();
});
$('#skill-input').value = data.profile.join(', ');
dialog.addEventListener('close', () => {
  if (detailTrigger?.isConnected) detailTrigger.focus();
  else if (currentView === 'notifications') ($$('[data-notice]').find(button=>button.dataset.notice===detailId) || $('#notification-scope')).focus();
  else if (detailId) $$('[data-job]').find((button) => button.dataset.job === detailId)?.focus();
  detailId = '';
});
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});

document.addEventListener('input', (event) => {
  const note = event.target.dataset.note;
  if (note && data.tracker[note]) {
    data.tracker[note].notes = event.target.value;
    persist();
  }
});

document.addEventListener('change', (event) => {
  const { filter, status } = event.target.dataset;
  if (filter) {
    selected[filter] = event.target.value;
    updateCriteria();
  }
  if (status && data.tracker[status]) {
    const entry=data.tracker[status];
    entry.history ??= [];
    entry.history.push({from:entry.status,to:event.target.value,at:Date.now()});
    entry.status = event.target.value;
    persist('Status updated');
    renderTracker();
    $$('[data-status]').find((control) => control.dataset.status === status)?.focus();
  }
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset;
  if (action.source) {
    data.feed = action.source;
    persist();
    changeSource(action.source);
  }
  if ('kind' in action) {
    if (action.kind === 'Government openings') source='live';
    if (action.kind) selected.kind = action.kind; else delete selected.kind;
    delete selected.area;
    delete selected.district;
    updateCriteria(true);
    if (selected.kind === 'Local jobs') $('#city-input').focus();
  }
  if (action.remove === 'kind') { delete selected.area; delete selected.district; }
  if (action.keyword) {
    query = action.keyword;
    $('#search-input').value = query;
    updateCriteria();
  }
  if (action.remove || action.clear) {
    if (action.remove === 'query' || action.clear === 'all') {
      query = '';
      $('#search-input').value = '';
    }
    if (action.clear) selected = {};
    if (action.remove && action.remove !== 'query') delete selected[action.remove];
    updateCriteria(true);
    if (action.remove === 'query' || action.clear === 'all') $('#search-input').focus();
    if (action.remove && action.remove !== 'query') $('#filter-' + action.remove)?.focus();
  }
  if (action.job) openDetail(action.job, button);
  if (action.save) toggleSave(action.save, button);
  if (action.track) trackJob(action.track);
  if ('close' in action) dialog.close();
  if (action.searchId) {
    const search = data.searches.find(({ id }) => id === action.searchId);
    if (!search) return;
    query = search.query;
    $('#search-input').value = query;
    selected = { ...search.filters };
    changeSource(search.source);
    drawFilters();
    displayCount = pageSize;
    location.hash = 'browse';
  }
  if (action.deleteSearch) {
    data.searches = data.searches.filter(({ id }) => id !== action.deleteSearch);
    persist('Saved search removed');
    renderSaved();
    $('#saved-title').focus();
  }
  if (action.untrack) {
    delete data.tracker[action.untrack];
    persist('Job removed from tracker');
    renderTracker();
  }
});

for(const id of ['#notification-scope','#notification-unread']) {
  $(id).addEventListener('change',()=>{inboxLimit=pageSize;renderInbox();});
}
$('#notification-more').addEventListener('click',()=>{inboxLimit+=pageSize;renderInbox();});
function markRead(jobs) {
  const recent=recentOpenings(liveJobs);
  const marked = new Set(jobs.map(job=>job.id));
  data.readNotices = Object.fromEntries(recent.filter(job=>marked.has(job.id) ||
    data.readNotices?.[job.id]===job.firstSeen).map(job=>[job.id,job.firstSeen]));
  persist();
}
$('#read-notifications').addEventListener('click',()=>{
  markRead(inboxMatches(recentOpenings(liveJobs)));
  renderInbox();
});
$('#notification-list').addEventListener('click',event=>{
  const button=event.target.closest('[data-notice]');
  if(!button) return;
  const job=liveJobs.find(job=>job.id===button.dataset.notice);
  if(!job) return;
  markRead([job]);
  openDetail(job.id,button);
  renderInbox();
});
$('#district-select').addEventListener('change',event=>{
  if(event.target.value) selected.district=event.target.value; else delete selected.district;
  updateCriteria(true);
});
$('#city-input').addEventListener('input',event=>{
  selected.area = event.target.value.trim();
  updateCriteria();
});

function drawAccount() {
  $('#account-form').hidden = !!account.name;
  $('#sign-out').hidden = !account.name;
  $('#import-data').hidden = !account.name;
  $('#file-import').hidden = !account.name;
  $('#account-status').textContent = saveError || (account.name ? 'Signed in as ' + account.name : 'Guest activity stays in this browser. Create an account to sync across devices.');
}
drawAccount();
$('#account-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const values=Object.fromEntries(new FormData(form));
  try {
    await api(event.submitter.value,request('POST',values));
    location.reload();
  } catch(error) { $('#account-status').textContent=error.message; }
});
$('#sign-out').addEventListener('click',async()=>{
  try {
    await saveQueue;
    if (saveError && !confirm('Some changes could not be synced. Sign out anyway?')) return;
    await api('logout',request('POST',{}));location.reload();
  } catch(error) {announce(error.message);}
});
function mergeGuest(guest) {
  const incoming=guest.student || {};
  const local=data.student ??= {};
  for(const key of ['compare','projects','tasks','follows','events']){
    const items=new Map((local[key] || []).map(item=>[item.id,item]));
    for(const item of Array.isArray(incoming[key])?incoming[key]:[])if(item && typeof item.id==='string' && !items.has(item.id))items.set(item.id,item);
    local[key]=[...items.values()];
  }
  for(const key of ['tamil','compact'])if(local[key]===undefined && typeof incoming[key]==='boolean')local[key]=incoming[key];
  data.readNotices={...guest.readNotices,...data.readNotices};
  data.saved={...guest.saved,...data.saved};
  data.tracker={...guest.tracker,...data.tracker};
  const ids=new Set(data.searches.map(s=>s.id));
  data.searches.push(...guest.searches.filter(s=>!ids.has(s.id)));
  data.profile=[...new Set([...data.profile,...guest.profile])];
  $('#skill-input').value=data.profile.join(', ');
  persist('Browser data imported');render(true);
}
$('#import-data').addEventListener('click',()=>mergeGuest(readStorage()));
$('#import-file').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if (!file) return;
  try {
    if(file.size>3*1024*1024) throw Error('Backup exceeds 3 MB');
    const guest={...blank(),...JSON.parse(await file.text())};
    const validJob=j=>j && typeof j.id==='string' && typeof j.title==='string' && typeof j.company==='string' &&
      typeof j.location==='string' && Array.isArray(j.tags) && j.tags.every(x=>typeof x==='string');
    if(!Object.values(guest.saved).every(validJob) || !Object.values(guest.tracker).every(r=>validJob(r.job) && statuses.includes(r.status)) ||
      !Array.isArray(guest.profile) || !guest.profile.every(x=>skills.includes(x)) || !Array.isArray(guest.searches) ||
      !guest.searches.every(s=>typeof s.query==='string' && s.filters && typeof s.filters==='object' && typeof s.id==='string')) throw Error('Invalid TechRadar backup');
    mergeGuest(guest);
  } catch(error) {announce(error.message);}
  event.target.value='';
});
