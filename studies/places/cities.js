// Every city the product lists, one line each. This is the only file to edit when a city gains a pack.
// pack: true once data/<id>.json and stories/<id>.json exist and report.py says it is ready. first: six places to open with, a spread of kinds.
export const LIST = [
  { id: 'new-york', name: 'New York', country: 'United States', lat: 40.7484, lng: -73.9857, pack: true, first: 'grand-central-terminal central-park katz-s-delicatessen the-high-line tenement-museum village-vanguard' },
  { id: 'jaipur', name: 'Jaipur', country: 'India', lat: 26.9196, lng: 75.788, pack: true, first: 'hawa-mahal amber-fort laxmi-misthan-bhandar johari-bazaar nahargarh-fort jantar-mantar' },
  { id: 'los-angeles', name: 'Los Angeles', country: 'United States', lat: 34.0537, lng: -118.2428, pack: true, first: 'griffith-observatory grand-central-market venice-canals the-last-bookstore the-getty-center echo-park-lake' },
  { id: 'goa', name: 'Goa', country: 'India', lat: 15.4909, lng: 73.8278 },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', lat: 37.7793, lng: -122.4193 },
  { id: 'mumbai', name: 'Mumbai', country: 'India', lat: 18.9582, lng: 72.8321 },
  { id: 'chicago', name: 'Chicago', country: 'United States', lat: 41.8756, lng: -87.6244 },
  { id: 'delhi', name: 'Delhi', country: 'India', lat: 28.6139, lng: 77.209 },
  { id: 'miami', name: 'Miami', country: 'United States', lat: 25.7743, lng: -80.1937 },
  { id: 'kolkata', name: 'Kolkata', country: 'India', lat: 22.5726, lng: 88.3639 },
  { id: 'seattle', name: 'Seattle', country: 'United States', lat: 47.6038, lng: -122.3301 },
  { id: 'bengaluru', name: 'Bengaluru', country: 'India', lat: 12.9767, lng: 77.5901 },
  { id: 'las-vegas', name: 'Las Vegas', country: 'United States', lat: 36.1147, lng: -115.1728 },
  { id: 'hyderabad', name: 'Hyderabad', country: 'India', lat: 17.3606, lng: 78.4741 },
  { id: 'boston', name: 'Boston', country: 'United States', lat: 42.3554, lng: -71.0605 },
  { id: 'chennai', name: 'Chennai', country: 'India', lat: 13.0837, lng: 80.2702 },
  { id: 'phoenix', name: 'Phoenix and Tempe', country: 'United States', lat: 33.4484, lng: -112.0741 },
  { id: 'ahmedabad', name: 'Ahmedabad', country: 'India', lat: 23.0216, lng: 72.5797 },
  { id: 'washington-dc', name: 'Washington DC', country: 'United States', lat: 38.895, lng: -77.0365 },
  { id: 'chandigarh', name: 'Chandigarh', country: 'India', lat: 30.7334, lng: 76.7797 },
];
export const cityEntry = (id) => LIST.find((c) => c.id === id);
