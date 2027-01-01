import { hoursProblems, parseDayHours } from './hours.js';

/**
 * Common schema.org LocalBusiness subtypes. Any other schema.org type name
 * still works; an unknown name only produces a warning, in case of a typo.
 */
export const BUSINESS_TYPES = [
  'LocalBusiness',
  'AccountingService', 'AutoBodyShop', 'AutoDealer', 'AutoRepair', 'AutomotiveBusiness',
  'Bakery', 'BarOrPub', 'BeautySalon', 'BikeStore', 'BookStore', 'Brewery',
  'CafeOrCoffeeShop', 'ChildCare', 'CleaningService', 'ClothingStore', 'ComputerStore', 'ConvenienceStore',
  'DaySpa', 'DayCare', 'Dentist', 'DryCleaningOrLaundry', 'Electrician', 'ElectronicsStore',
  'EntertainmentBusiness', 'FinancialService', 'Florist', 'FoodEstablishment', 'FurnitureStore',
  'GardenStore', 'GeneralContractor', 'GroceryStore', 'HairSalon', 'HardwareStore', 'HealthAndBeautyBusiness',
  'HealthClub', 'HomeAndConstructionBusiness', 'HomeGoodsStore', 'HousePainter', 'HVACBusiness',
  'IceCreamShop', 'InsuranceAgency', 'JewelryStore', 'LegalService', 'Attorney', 'Locksmith',
  'LodgingBusiness', 'MedicalBusiness', 'MovingCompany', 'MusicStore', 'NailSalon', 'Notary',
  'Optician', 'PetStore', 'Pharmacy', 'Photograph', 'Physician', 'Plumber', 'ProfessionalService',
  'RealEstateAgent', 'Restaurant', 'RoofingContractor', 'SelfStorage', 'ShoeStore', 'SportingGoodsStore',
  'SportsActivityLocation', 'Store', 'TattooParlor', 'TireShop', 'TravelAgency', 'VeterinaryCare',
  'Winery', 'ExerciseGym', 'BowlingAlley', 'GolfCourse', 'MotorcycleRepair', 'PawnShop', 'ToyStore',
];

const TYPE_SET = new Set(BUSINESS_TYPES.map((t) => t.toLowerCase()));

const ADDRESS_FIELDS = ['street', 'city', 'region', 'postalCode', 'country'];

function isAbsoluteHttpUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Check a business config before you publish it. Errors stop the structured
 * data from being correct; warnings are things Google or visitors would miss.
 *
 * @param {import('../types/index.js').Business} business
 * @returns {{ valid: boolean, errors: { field: string, message: string }[], warnings: { field: string, message: string }[] }}
 */
export function validateBusiness(business) {
  const errors = [];
  const warnings = [];
  const err = (field, message) => errors.push({ field, message });
  const warn = (field, message) => warnings.push({ field, message });

  if (business === null || typeof business !== 'object' || Array.isArray(business)) {
    err('(root)', 'The business config must be a JSON object.');
    return { valid: false, errors, warnings };
  }

  const b = business;

  if (!b.name || typeof b.name !== 'string' || !b.name.trim()) err('name', 'A business name is required.');

  if (b.type !== undefined) {
    if (typeof b.type !== 'string' || !/^[A-Za-z]+$/.test(b.type)) {
      err('type', 'type must be a single schema.org type name such as "Plumber" or "Bakery".');
    } else if (!TYPE_SET.has(b.type.toLowerCase())) {
      warn('type', `"${b.type}" isn't in the list of common types. Check the spelling against https://schema.org/LocalBusiness.`);
    } else if (!BUSINESS_TYPES.includes(b.type)) {
      warn('type', `Type names are case-sensitive. Did you mean "${BUSINESS_TYPES.find((t) => t.toLowerCase() === b.type.toLowerCase())}"?`);
    }
  } else {
    warn('type', 'No type set, so "LocalBusiness" is used. A specific type like "Plumber" helps search engines.');
  }

  if (b.url !== undefined && !isAbsoluteHttpUrl(b.url)) err('url', 'url must be a full web address starting with https://');
  if (b.url === undefined) warn('url', 'No url set. Sitemaps, canonical links and Open Graph tags need the site\'s full address.');
  if (typeof b.url === 'string' && b.url.startsWith('http://')) warn('url', 'The url uses http://. Use https:// if the site supports it.');

  const serviceAreaOnly = b.address === undefined && Array.isArray(b.areaServed) && b.areaServed.length > 0;
  if (b.address !== undefined) {
    if (typeof b.address !== 'object' || b.address === null) {
      err('address', 'address must be an object with street, city, region, postalCode and country.');
    } else {
      for (const f of ADDRESS_FIELDS) {
        if (!b.address[f]) err(`address.${f}`, `address.${f} is required.`);
      }
      if (b.address.country && !/^[A-Z]{2}$/.test(b.address.country)) {
        warn('address.country', 'Use a two-letter country code such as "US".');
      }
    }
  } else if (!serviceAreaOnly) {
    err('address', 'Give an address, or for a business that travels to customers, give areaServed instead.');
  }

  if (b.areaServed !== undefined && !Array.isArray(b.areaServed)) err('areaServed', 'areaServed must be a list, e.g. ["Springfield", "Shelbyville"].');

  if (b.phone === undefined) warn('phone', 'No phone number. Most local customers look for one.');
  else if (typeof b.phone !== 'string' || (b.phone.match(/\d/g) || []).length < 7) err('phone', 'phone doesn\'t look like a phone number.');

  if (b.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.email))) err('email', 'email doesn\'t look like an email address.');

  if (!b.description) warn('description', 'No description. One or two plain sentences about what the business does helps visitors and search engines.');
  else if (String(b.description).length > 300) warn('description', 'The description is long. Search results usually show about 155 characters.');

  if (b.hours !== undefined) {
    for (const problem of hoursProblems(b.hours)) err('hours', problem);
    if (!b.timeZone) warn('timeZone', 'No timeZone set, so "open now" can\'t be shown in the business\'s local time.');
  } else {
    warn('hours', 'No opening hours. They appear in search results and on maps.');
  }

  if (b.timeZone !== undefined && !isValidTimeZone(b.timeZone)) err('timeZone', `"${b.timeZone}" isn't a time zone name. Use one like "America/Chicago".`);

  if (b.specialHours !== undefined) {
    if (!Array.isArray(b.specialHours)) {
      err('specialHours', 'specialHours must be a list of { "date": "2027-12-25", "hours": "closed" }.');
    } else {
      b.specialHours.forEach((s, i) => {
        if (!s || typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) err(`specialHours[${i}].date`, 'Each special date needs "date" like 2027-12-25.');
        if (s && s.validThrough !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(s.validThrough))) err(`specialHours[${i}].validThrough`, 'validThrough must be a date like 2027-12-31.');
        try { parseDayHours(s?.hours ?? ''); } catch (e) { err(`specialHours[${i}].hours`, e.message); }
      });
    }
  }

  if (b.geo !== undefined) {
    const { lat, lng } = b.geo || {};
    if (typeof lat !== 'number' || lat < -90 || lat > 90) err('geo.lat', 'geo.lat must be a number between -90 and 90.');
    if (typeof lng !== 'number' || lng < -180 || lng > 180) err('geo.lng', 'geo.lng must be a number between -180 and 180.');
  }

  for (const field of ['logo', 'image']) {
    if (b[field] !== undefined && !isAbsoluteHttpUrl(b[field]) && !String(b[field]).startsWith('/')) {
      warn(field, `${field} should be a full URL or a path starting with "/".`);
    }
  }
  if (!b.image && !b.logo) warn('image', 'No image or logo. Search engines and link previews use one.');

  if (b.social !== undefined) {
    if (typeof b.social !== 'object' || b.social === null) err('social', 'social must be an object like { "facebook": "https://..." }.');
    else for (const [k, v] of Object.entries(b.social)) if (!isAbsoluteHttpUrl(v)) err(`social.${k}`, `social.${k} must be a full https:// address.`);
  }

  if (b.services !== undefined) {
    if (!Array.isArray(b.services)) err('services', 'services must be a list.');
    else b.services.forEach((s, i) => {
      const name = typeof s === 'string' ? s : s?.name;
      if (!name) err(`services[${i}]`, 'Each service needs a name.');
    });
  }

  if (b.priceRange !== undefined && String(b.priceRange).length > 100) err('priceRange', 'priceRange must be under 100 characters, e.g. "$$" or "$50-$200".');

  return { valid: errors.length === 0, errors, warnings };
}
