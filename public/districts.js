// District names and websites follow https://tndistricts.nic.in/
export const districts = [
  "Ariyalur",
  "Chengalpattu",
  "Chennai",
  "Coimbatore",
  "Cuddalore",
  "Dharmapuri",
  "Dindigul",
  "Erode",
  "Kallakurichi",
  "Kancheepuram",
  "Kanniyakumari",
  "Karur",
  "Krishnagiri",
  "Madurai",
  "Mayiladuthurai",
  "Nagapattinam",
  "Namakkal",
  "Nilgiris",
  "Perambalur",
  "Pudukkottai",
  "Ramanathapuram",
  "Ranipet",
  "Salem",
  "Sivaganga",
  "Tenkasi",
  "Thanjavur",
  "Theni",
  "Thoothukudi",
  "Tiruchirappalli",
  "Tirunelveli",
  "Tirupathur",
  "Tiruppur",
  "Tiruvallur",
  "Tiruvannamalai",
  "Tiruvarur",
  "Vellore",
  "Viluppuram",
  "Virudhunagar"
];
const aliases = {
  Chennai:['Madras'], Coimbatore:['Kovai','Pollachi','Mettupalayam'], Chengalpattu:['Chengalpet','Chengalpat','Mahabalipuram','Tambaram'],
  Kancheepuram:['Kanchipuram','Sriperumbudur'], Kanniyakumari:['Kanyakumari','Nagercoil'],
  Krishnagiri:['Hosur'], Nilgiris:['Ooty','Udhagamandalam','Coonoor'], Thanjavur:['Tanjore','Kumbakonam'],
  Tiruchirappalli:['Tiruchirapalli','Trichy','Tiruchi'], Tirupathur:['Tirupattur','Ambur','Vaniyambadi'],
  Tiruppur:['Tirupur'], Tiruvallur:['Thiruvallur','Avadi'], Tiruvannamalai:['Thiruvannamalai'],
  Thoothukudi:['Tuticorin'], Tiruvarur:['Thiruvarur'], Viluppuram:['Villupuram'],
  Ramanathapuram:['Ramnad','Rameswaram'], Sivaganga:['Sivagangai','Karaikudi'], Virudhunagar:['Sivakasi'],
  Dindigul:['Palani','Kodaikanal'], Erode:['Gobichettipalayam'], Ranipet:['Ranipettai','Arakkonam']
};
export const districtBoard = district => 'https://' + district.toLowerCase() + '.nic.in/notice_category/' + (district === 'Tiruvannamalai' ? 'recruitment-en/' : 'recruitment/');
const patterns = districts.map(name=>[name,new RegExp('\\b(?:'+[name,...(aliases[name] || [])].join('|')+')\\b','i')]);
export function locationDistricts(locations, country) {
  const found = new Set();
  for (const place of locations) {
    if (typeof place !== 'string') continue;
    const india = /\b(?:india|tamil\s*nadu)\b/i.test(place);
    if (country && !/^(?:in|ind|india)$/i.test(country) && !india) continue;
    for (const [name,pattern] of patterns) {
      if (!pattern.test(place)) continue;
      if (name === 'Salem' && !india && !/^(?:in|ind|india)$/i.test(country || '')) continue;
      found.add(name);
    }
  }
  return [...found];
}
export function jobDistricts(job) {
  if (job.type === 'Hackathon') return [];
  return job.districts ?? locationDistricts(job.locations ?? [job.location]);
}
