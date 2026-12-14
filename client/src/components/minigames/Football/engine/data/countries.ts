import type { City, Country } from "../types";

const city = (id: string, name: string, size: City["size"]): City => ({ id, name, size });

export const ANADOLU: Country = {
  id: "anadolu",
  name: "Anadolu",
  pyramid: [
    // Places are chosen so every tier receives as many clubs as it loses.
    { name: "Süper Lig", groups: ["Süper Lig"], clubsPerGroup: 18, level: 68, promotePerGroup: 0, promoteBestRunnersUp: 0, relegatePerGroup: 3 },
    { name: "1. Lig", groups: ["1. Lig"], clubsPerGroup: 18, level: 58, promotePerGroup: 3, promoteBestRunnersUp: 0, relegatePerGroup: 3 },
    { name: "2. Lig", groups: ["2. Lig Beyaz Grup", "2. Lig Kırmızı Grup"], clubsPerGroup: 18, level: 50, promotePerGroup: 1, promoteBestRunnersUp: 1, relegatePerGroup: 3 },
    {
      name: "3. Lig",
      groups: ["3. Lig 1. Grup", "3. Lig 2. Grup", "3. Lig 3. Grup", "3. Lig 4. Grup"],
      clubsPerGroup: 16,
      level: 43,
      promotePerGroup: 1,
      promoteBestRunnersUp: 2,
      relegatePerGroup: 1,
    },
    { name: "Bölgesel Amatör Lig", groups: ["Bölgesel Amatör Lig 1. Grup"], clubsPerGroup: 14, level: 35, promotePerGroup: 4, promoteBestRunnersUp: 0, relegatePerGroup: 0 },
  ],
  nationalityWeights: { TR: 60, IT: 10, ES: 10, FR: 10, EN: 10 },
  cities: [
    city("istanbul", "İstanbul", 3),
    city("ankara", "Ankara", 3),
    city("izmir", "İzmir", 3),
    city("bursa", "Bursa", 3),
    city("antalya", "Antalya", 3),
    city("adana", "Adana", 3),
    city("konya", "Konya", 3),
    city("gaziantep", "Gaziantep", 3),
    city("kocaeli", "Kocaeli", 2),
    city("kayseri", "Kayseri", 2),
    city("samsun", "Samsun", 2),
    city("trabzon", "Trabzon", 2),
    city("eskisehir", "Eskişehir", 2),
    city("denizli", "Denizli", 2),
    city("sakarya", "Sakarya", 2),
    city("malatya", "Malatya", 2),
    city("erzurum", "Erzurum", 2),
    city("mersin", "Mersin", 2),
    city("manisa", "Manisa", 2),
    city("tekirdag", "Tekirdağ", 2),
    city("balikesir", "Balıkesir", 2),
    city("sivas", "Sivas", 2),
    city("hatay", "Hatay", 2),
    city("aydin", "Aydın", 2),
    city("canakkale", "Çanakkale", 1),
    city("bolu", "Bolu", 1),
    city("rize", "Rize", 1),
    city("giresun", "Giresun", 1),
    city("ordu", "Ordu", 1),
    city("zonguldak", "Zonguldak", 1),
    city("bartin", "Bartın", 1),
    city("kastamonu", "Kastamonu", 1),
    city("amasya", "Amasya", 1),
    city("tokat", "Tokat", 1),
    city("corum", "Çorum", 1),
    city("usak", "Uşak", 1),
    city("afyon", "Afyonkarahisar", 1),
    city("isparta", "Isparta", 1),
    city("burdur", "Burdur", 1),
    city("edirne", "Edirne", 1),
    city("kirklareli", "Kırklareli", 1),
    city("bilecik", "Bilecik", 1),
    city("duzce", "Düzce", 1),
    city("sinop", "Sinop", 1),
    city("nigde", "Niğde", 1),
    city("karaman", "Karaman", 1),
    city("artvin", "Artvin", 1),
    city("kars", "Kars", 1),
  ],
};

export const COUNTRIES: readonly Country[] = [ANADOLU];

export function findCountry(id: string): Country | undefined {
  return COUNTRIES.find((c) => c.id === id);
}

export function findCity(countryId: string, cityId: string): City | undefined {
  return findCountry(countryId)?.cities.find((c) => c.id === cityId);
}
