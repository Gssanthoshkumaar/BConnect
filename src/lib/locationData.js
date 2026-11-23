export const ALL_STATES = [
  "Tamil Nadu",
  "Andhra Pradesh",
  "Delhi",
  "Gujarat",
  "Karnataka",
  "Kerala",
  "Maharashtra",
  "Rajasthan",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Madhya Pradesh",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Sikkim",
  "Tripura",
  "Uttarakhand",
  "Puducherry",
];

export const STATES_AND_DISTRICTS = {
  "Tamil Nadu": [
    "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore", "Dharmapuri", "Dindigul", "Erode", 
    "Kallakurichi", "Kanchipuram", "Kanyakumari", "Karur", "Krishnagiri", "Madurai", "Mayiladuthurai", 
    "Nagapattinam", "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai", "Ramanathapuram", "Ranipet", 
    "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli", 
    "Tirupathur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "Tiruvarur", "Vellore", "Viluppuram", "Virudhunagar"
  ],
  "Kerala": [
    "Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam", "Kottayam", 
    "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta", "Thiruvananthapuram", "Thrissur", "Wayanad"
  ],
  "Karnataka": [
    "Bengaluru Urban", "Bengaluru Rural", "Belagavi", "Ballari", "Bidar", "Chamarajanagar", 
    "Chikkaballapur", "Chikkamagaluru", "Dakshina Kannada", "Dharwad", "Hassan", "Kolar", 
    "Mysuru", "Shivamogga", "Tumakuru", "Udupi", "Uttara Kannada", "Vijayapura", "Yadgir"
  ],
  "Andhra Pradesh": [
    "Anantapur", "Chittoor", "East Godavari", "Guntur", "Krishna", "Kurnool", "Prakasam", 
    "Srikakulam", "Visakhapatnam", "Vizianagaram", "West Godavari", "YSR Kadapa"
  ],
  "Telangana": [
    "Adilabad", "Bhadradri Kothagudem", "Hyderabad", "Karimnagar", "Khammam", "Mahabubnagar", 
    "Medak", "Nalgonda", "Nizamabad", "Rangareddy", "Sangareddy", "Warangal Urban", "Warangal Rural"
  ],
  "Maharashtra": [
    "Mumbai City", "Mumbai Suburban", "Pune", "Nagpur", "Thane", "Nashik", "Aurangabad", 
    "Solapur", "Amravati", "Kolhapur", "Navi Mumbai"
  ],
  "Delhi": [
    "New Delhi", "North Delhi", "South Delhi", "East Delhi", "West Delhi", "Central Delhi"
  ],
  "Gujarat": [
    "Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "Bhavnagar", "Jamnagar"
  ],
  "Rajasthan": [
    "Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner", "Alwar"
  ],
  "Uttar Pradesh": [
    "Lucknow", "Kanpur", "Noida", "Ghaziabad", "Varanasi", "Agra", "Meerut", "Prayagraj"
  ],
  "West Bengal": [
    "Kolkata", "Howrah", "Darjeeling", "Asansol", "Siliguri", "Durgapur", "Kharagpur"
  ]
};

// Major cities per state and a few other countries. Combined with the district
// list above so registration and the profile page offer the same choices.
const CITIES_BY_COUNTRY = {
  India: {
    'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Thoothukudi', 'Dindigul', 'Erode', 'Vellore'],
    Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Belagavi', 'Davanagere', 'Shimoga', 'Tumakuru', 'Udupi', 'Kalaburagi'],
    Kerala: ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Kollam', 'Thrissur', 'Alappuzha', 'Palakkad', 'Kannur', 'Malappuram', 'Kottayam'],
    Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Aurangabad', 'Solapur', 'Kolhapur', 'Amravati', 'Sangli', 'Jalgaon'],
    Delhi: ['New Delhi', 'Dwarka', 'Noida', 'Gurugram', 'Faridabad', 'Ghaziabad', 'Delhi Cantt'],
    Telangana: ['Hyderabad', 'Warangal', 'Karimnagar', 'Nizamabad', 'Khammam', 'Ramagundam', 'Mahabubnagar'],
    'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Tirupati', 'Kurnool', 'Rajahmundry', 'Nellore'],
    Rajasthan: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Bikaner', 'Ajmer', 'Alwar'],
    Gujarat: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Jamnagar', 'Anand'],
    Punjab: ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Bathinda', 'Mohali', 'Chandigarh'],
  },
  USA: {
    California: ['Los Angeles', 'San Francisco', 'San Diego', 'Sacramento', 'Fresno', 'Oakland'],
    Texas: ['Houston', 'Austin', 'Dallas', 'San Antonio', 'Fort Worth', 'El Paso'],
    Florida: ['Miami', 'Orlando', 'Tampa', 'Jacksonville', 'St. Petersburg', 'Fort Lauderdale'],
    'New York': ['New York', 'Buffalo', 'Rochester', 'Albany', 'Syracuse'],
    Illinois: ['Chicago', 'Aurora', 'Rockford', 'Joliet', 'Naperville'],
  },
  UK: {
    England: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Liverpool', 'Bristol'],
    Scotland: ['Edinburgh', 'Glasgow', 'Aberdeen', 'Dundee', 'Inverness'],
    Wales: ['Cardiff', 'Swansea', 'Newport', 'Wrexham', 'Bangor'],
  },
}

export const countries = Object.keys(CITIES_BY_COUNTRY)

export function statesFor(country) {
  return country === 'India' ? ALL_STATES : Object.keys(CITIES_BY_COUNTRY[country] || {})
}

export function citiesFor(country, state) {
  if (!country || !state) return []
  const major = CITIES_BY_COUNTRY[country]?.[state] || []
  const districts = country === 'India' ? STATES_AND_DISTRICTS[state] || [] : []
  return [...new Set([...major, ...districts])]
}
