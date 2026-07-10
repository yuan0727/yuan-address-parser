import areaData from 'province-city-china/dist/area.json';
import cityData from 'province-city-china/dist/city.json';
import provinceData from 'province-city-china/dist/province.json';
import postalCsv from '@cndiv/source-postal/data/postal.csv?raw';

type ProvinceItem = {
  code: string;
  name: string;
  province: string;
};

type CityItem = {
  code: string;
  name: string;
  province: string;
  city: string | 0;
};

type AreaItem = {
  code: string;
  name: string;
  province: string;
  city: string | 0;
  area: string | 0;
};

type ProvinceEntry = {
  name: string;
  code: string;
  prefix: string;
  isMunicipality: boolean;
};

type CityEntry = {
  name: string;
  code: string;
  province: ProvinceEntry;
};

type DistrictEntry = {
  name: string;
  code: string;
  province: ProvinceEntry;
  city: CityEntry;
};

export type AddressConfidence = 'high' | 'medium' | 'low' | 'none';

export type ParsedAddress = {
  original: string;
  normalized: string;
  province: string;
  provinceCode: string;
  city: string;
  cityCode: string;
  district: string;
  districtCode: string;
  detail: string;
  postcode: string;
  confidence: AddressConfidence;
  notes: string[];
};

const MAINLAND_PROVINCE_PREFIXES = new Set([
  '11',
  '12',
  '13',
  '14',
  '15',
  '21',
  '22',
  '23',
  '31',
  '32',
  '33',
  '34',
  '35',
  '36',
  '37',
  '41',
  '42',
  '43',
  '44',
  '45',
  '46',
  '50',
  '51',
  '52',
  '53',
  '54',
  '61',
  '62',
  '63',
  '64',
  '65'
]);
const MUNICIPALITY_PREFIXES = new Set(['11', '12', '31', '50']);

const rawProvinces = provinceData as ProvinceItem[];
const rawCities = cityData as CityItem[];
const rawAreas = areaData as AreaItem[];

const provinces = rawProvinces
  .filter((item) => MAINLAND_PROVINCE_PREFIXES.has(item.province))
  .map<ProvinceEntry>((item) => ({
    name: item.name,
    code: item.code,
    prefix: item.province,
    isMunicipality: MUNICIPALITY_PREFIXES.has(item.province)
  }));

const provinceByPrefix = new Map(provinces.map((province) => [province.prefix, province]));

const normalCities = rawCities
  .map((item) => {
    const province = provinceByPrefix.get(item.province);
    if (!province) return null;
    return { name: item.name, code: item.code, province } satisfies CityEntry;
  })
  .filter((city): city is CityEntry => Boolean(city));

const municipalityCities = provinces
  .filter((province) => province.isMunicipality)
  .map<CityEntry>((province) => ({
    name: province.name,
    code: province.code,
    province
  }));

const cities = [...normalCities, ...municipalityCities];
const cityByCode = new Map(cities.map((city) => [city.code, city]));

const districts = rawAreas
  .filter((item) => item.area !== 0)
  .map((item) => {
    const province = provinceByPrefix.get(item.province);
    if (!province) return null;

    const cityCode = province.isMunicipality ? province.code : `${item.province}${item.city}00`;
    const city = cityByCode.get(cityCode);
    if (!city) return null;

    return {
      name: item.name,
      code: item.code,
      province,
      city
    } satisfies DistrictEntry;
  })
  .filter((district): district is DistrictEntry => Boolean(district));

const provinceList = sortByNameLength(provinces);
const cityList = sortByNameLength(cities);
const districtList = sortByNameLength(districts);

const districtsByCityCode = groupBy(districts, (district) => district.city.code);
const districtsByName = groupBy(districts, (district) => district.name);

const postcodeByProvinceAndDistrict = buildPostcodeIndex(postalCsv);

export function normalizeAddressText(raw: string): string {
  return raw
    .replace(/\r?\n/g, ' ')
    .replace(/[\u3000\t]+/g, ' ')
    .replace(/[，、]/g, ' ')
    .replace(/；/g, ';')
    .replace(/：/g, ':')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseAddressBatch(text: string): ParsedAddress[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseAddressLine);
}

export function parseAddressLine(raw: string): ParsedAddress {
  const original = raw.trim();
  const normalized = normalizeAddressText(original);
  const compact = toCompact(normalized);
  const emptyResult = createEmptyResult(original, normalized);

  if (!compact) {
    return {
      ...emptyResult,
      notes: ['空行未解析']
    };
  }

  const completeMatch = matchProvinceCityDistrict(original, normalized, compact);
  if (completeMatch) return completeMatch;

  const cityMatch = matchCityDistrict(original, normalized, compact);
  if (cityMatch) return cityMatch;

  const districtOnlyMatch = matchDistrictOnly(original, normalized, compact);
  if (districtOnlyMatch) return districtOnlyMatch;

  return {
    ...emptyResult,
    confidence: 'none',
    detail: normalized,
    notes: ['未识别到中国大陆省市区，请补充更完整地址']
  };
}

export function exportParsedAddressesToCsv(rows: ParsedAddress[]): string {
  const headers = [
    '原始地址',
    '规范化地址',
    '省',
    '省代码',
    '市',
    '市代码',
    '区县',
    '区县代码',
    '详细地址',
    '邮编',
    '可信度',
    '提示信息'
  ];

  const body = rows.map((row) =>
    [
      row.original,
      row.normalized,
      row.province,
      row.provinceCode,
      row.city,
      row.cityCode,
      row.district,
      row.districtCode,
      row.detail,
      row.postcode,
      row.confidence,
      row.notes.join('；')
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...body].join('\n');
}

function matchProvinceCityDistrict(original: string, normalized: string, compact: string): ParsedAddress | null {
  for (const province of provinceList) {
    const provinceIndex = compact.indexOf(province.name);
    if (provinceIndex === -1) continue;

    if (province.isMunicipality) {
      const district = findDistrictAfter(compact, districtsByCityCode.get(province.code) ?? [], provinceIndex);
      if (district) {
        return createParsedResult(original, normalized, province, district.city, district, 'high', [
          '直辖市已按省市同名显示',
          '邮编为行政区常用参考值'
        ]);
      }
      continue;
    }

    const provinceCities = normalCities.filter((city) => city.province.code === province.code);
    for (const city of sortByNameLength(provinceCities)) {
      const cityIndex = compact.indexOf(city.name, provinceIndex + province.name.length);
      if (cityIndex === -1) continue;

      const district = findDistrictAfter(compact, districtsByCityCode.get(city.code) ?? [], cityIndex);
      if (district) {
        return createParsedResult(original, normalized, province, city, district, 'high', ['邮编为行政区常用参考值']);
      }

      return createParsedResult(original, normalized, province, city, null, 'medium', [
        '已识别省市，未识别区县',
        '邮编需补充区县后再参考'
      ]);
    }
  }

  return null;
}

function matchCityDistrict(original: string, normalized: string, compact: string): ParsedAddress | null {
  for (const city of cityList) {
    const cityIndex = compact.indexOf(city.name);
    if (cityIndex === -1) continue;

    const district = findDistrictAfter(compact, districtsByCityCode.get(city.code) ?? [], cityIndex);
    if (district) {
      return createParsedResult(original, normalized, city.province, city, district, 'medium', [
        '未写省份，已根据城市补全',
        '邮编为行政区常用参考值'
      ]);
    }
  }

  return null;
}

function matchDistrictOnly(original: string, normalized: string, compact: string): ParsedAddress | null {
  for (const district of districtList) {
    if (!compact.includes(district.name)) continue;

    const sameNameDistricts = districtsByName.get(district.name) ?? [];
    if (sameNameDistricts.length > 1) {
      const notes = [
        `存在 ${sameNameDistricts.length} 个“${district.name}”，请补充省市后再确认`,
        '邮编为首个匹配行政区参考值，需人工复核'
      ];
      return createParsedResult(original, normalized, district.province, district.city, district, 'low', notes);
    }

    return createParsedResult(original, normalized, district.province, district.city, district, 'medium', [
      '仅根据区县名称补全省市，请人工复核',
      '邮编为行政区常用参考值'
    ]);
  }

  return null;
}

function createParsedResult(
  original: string,
  normalized: string,
  province: ProvinceEntry,
  city: CityEntry,
  district: DistrictEntry | null,
  confidence: AddressConfidence,
  notes: string[]
): ParsedAddress {
  const postcode = district ? findPostcode(province.name, district.name) : '';
  const postcodeNotes = postcode ? notes : [...notes, '未找到该区县邮编参考'];

  return {
    original,
    normalized,
    province: province.name,
    provinceCode: province.code,
    city: city.name,
    cityCode: city.code,
    district: district?.name ?? '',
    districtCode: district?.code ?? '',
    detail: district ? extractDetail(normalized, [province.name, city.name, district.name]) : extractDetail(normalized, [province.name, city.name]),
    postcode,
    confidence,
    notes: postcodeNotes
  };
}

function createEmptyResult(original: string, normalized: string): ParsedAddress {
  return {
    original,
    normalized,
    province: '',
    provinceCode: '',
    city: '',
    cityCode: '',
    district: '',
    districtCode: '',
    detail: '',
    postcode: '',
    confidence: 'none',
    notes: []
  };
}

function findDistrictAfter(compact: string, candidates: DistrictEntry[], startIndex: number): DistrictEntry | null {
  return sortByNameLength(candidates).find((district) => compact.indexOf(district.name, startIndex) !== -1) ?? null;
}

function extractDetail(normalized: string, matchedNames: string[]): string {
  let end = 0;
  for (const name of matchedNames) {
    const index = normalized.indexOf(name);
    if (index !== -1) {
      end = Math.max(end, index + name.length);
    }
  }
  return normalized.slice(end).replace(/^[\s,;:，。.-]+/, '').trim();
}

function toCompact(value: string): string {
  return value.replace(/\s+/g, '');
}

function findPostcode(provinceName: string, districtName: string): string {
  return postcodeByProvinceAndDistrict.get(`${provinceName}|${districtName}`) ?? '';
}

function buildPostcodeIndex(csv: string): Map<string, string> {
  const result = new Map<string, string>();
  const lines = csv.split(/\r?\n/).slice(1);

  for (const line of lines) {
    if (!line.trim()) continue;
    const cells = parseCsvLine(line);
    const [province, name, zipCode] = cells;
    if (province && name && /^\d{6}$/.test(zipCode)) {
      result.set(`${province}|${name}`, zipCode);
    }
  }

  return result;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      quoted = !quoted;
      continue;
    }

    if (char === ',' && !quoted) {
      cells.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  cells.push(current);
  return cells;
}

function escapeCsvCell(value: string): string {
  const normalizedValue = value.replace(/\r?\n/g, ' ');
  if (/[",\n\r]/.test(value)) {
    return `"${normalizedValue.replace(/"/g, '""')}"`;
  }
  return normalizedValue;
}

function sortByNameLength<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((left, right) => right.name.length - left.name.length);
}

function groupBy<T>(items: T[], getKey: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const key = getKey(item);
    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  return groups;
}
