export interface EquipmentServiceCityRegion {
  region: string;
  description: string;
  cities: string[];
}

export const equipmentServiceCities: EquipmentServiceCityRegion[] = [
  {
    region: 'Delhi NCR',
    description: 'Delhi and nearby commercial hubs',
    cities: ['Delhi', 'New Delhi', 'Noida', 'Ghaziabad', 'Gurugram', 'Faridabad'],
  },
  {
    region: 'Bihar',
    description: 'District headquarters and key commercial towns',
    cities: [
      'Araria', 'Arrah', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bettiah',
      'Bhabua', 'Bhagalpur', 'Buxar', 'Chapra', 'Darbhanga', 'Gaya', 'Gopalganj',
      'Hajipur', 'Jamui', 'Jehanabad', 'Katihar', 'Khagaria', 'Kishanganj',
      'Lakhisarai', 'Madhepura', 'Madhubani', 'Motihari', 'Munger', 'Muzaffarpur',
      'Nawada', 'Patna', 'Purnia', 'Saharsa', 'Samastipur', 'Sasaram', 'Sheikhpura',
      'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Bihar Sharif',
    ],
  },
  {
    region: 'Jharkhand',
    description: 'Main cities and district headquarters',
    cities: [
      'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'Garhwa', 'Giridih',
      'Godda', 'Gumla', 'Hazaribagh', 'Jamshedpur', 'Jamtara', 'Khunti', 'Koderma',
      'Latehar', 'Lohardaga', 'Medininagar', 'Pakur', 'Ramgarh', 'Ranchi',
      'Sahibganj', 'Seraikela', 'Chaibasa', 'Simdega',
    ],
  },
  {
    region: 'Assam',
    description: 'Major commercial cities across Assam',
    cities: ['Guwahati', 'Silchar', 'Dibrugarh', 'Jorhat', 'Tezpur', 'Tinsukia'],
  },
  {
    region: 'Arunachal Pradesh',
    description: 'Major towns and commercial centres across Arunachal Pradesh',
    cities: ['Itanagar', 'Naharlagun', 'Tawang', 'Pasighat', 'Ziro'],
  },
  {
    region: 'Meghalaya',
    description: 'Major cities and towns across Meghalaya',
    cities: ['Shillong', 'Tura', 'Jowai', 'Cherrapunji (Sohra)', 'Nongpoh'],
  },
  {
    region: 'Manipur',
    description: 'Major cities and towns across Manipur',
    cities: ['Imphal', 'Thoubal', 'Churachandpur', 'Kakching'],
  },
  {
    region: 'Mizoram',
    description: 'Major cities and towns across Mizoram',
    cities: ['Aizawl', 'Lunglei', 'Champhai', 'Kolasib', 'Serchhip'],
  },
  {
    region: 'Nagaland',
    description: 'Major cities and towns across Nagaland',
    cities: ['Dimapur', 'Kohima', 'Mokokchung', 'Wokha', 'Tuensang'],
  },
  {
    region: 'Tripura',
    description: 'Major cities and towns across Tripura',
    cities: ['Agartala', 'Udaipur', 'Dharmanagar', 'Kailashahar', 'Belonia'],
  },
  {
    region: 'North Bengal',
    description: 'Major commercial cities in North Bengal',
    cities: ['Darjeeling', 'Siliguri'],
  },
  {
    region: 'Nepal',
    description: 'Major cities and commercial hubs',
    cities: [
      'Kathmandu', 'Pokhara', 'Lalitpur', 'Bhaktapur', 'Biratnagar', 'Birgunj',
      'Bharatpur', 'Butwal', 'Dharan', 'Nepalgunj', 'Hetauda', 'Janakpur',
      'Dhangadhi', 'Itahari', 'Birtamod', 'Bhairahawa', 'Tulsipur', 'Ghorahi',
      'Damak', 'Birendranagar',
    ],
  },
];
