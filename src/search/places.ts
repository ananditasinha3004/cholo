import { metres } from "./distance";
import type { Stop } from "./search";

type Point = [number, number];

// Include established local names in suggestions, without adding stops or changing
// the underlying route/stop IDs. Users still pick an actual catalogue stop.
const aliases: Record<string, string[]> = {
  "Sealdah Railway Station": [
    "শিয়ালদহ",
    "শিয়ালদা",
    "শিয়ালদহ স্টেশন",
    "Sealdah station",
    "Sealdah rail",
  ],
  "Howrah Station": [
    "হাওড়া",
    "হাওড়া স্টেশন",
    "Howrah Railway Station",
    "Howrah Junction",
  ],
  "Lake Town": ["লেক টাউন", "লেকটাউন", "Laketown"],
  "Airport Terminal": [
    "বিমানবন্দর",
    "কলকাতা বিমানবন্দর",
    "এয়ারপোর্ট",
    "Kolkata Airport",
    "Dum Dum Airport",
    "CCU",
    "Netaji Subhas Chandra Bose International Airport",
  ],
  "Sector V": [
    "Salt Lake Sector 5",
    "Salt Lake Sector V",
    "সেক্টর ৫",
    "সেক্টর ফাইভ",
    "সল্টলেক সেক্টর ৫",
  ],
  "Salt Lake": ["সল্টলেক", "সল্ট লেক", "Bidhannagar"],
  "Salt Lake Stadium": ["সল্টলেক স্টেডিয়াম", "Yuva Bharati Krirangan"],
  Karunamoyee: ["করুণাময়ী", "Karunamayi"],
  Esplanade: ["ধর্মতলা", "এসপ্ল্যানেড", "Dharmatala", "Dharamtala"],
  "Behala Chowrasta": ["বেহালা চৌরাস্তা"],
  "Gol Park": ["গোলপার্ক", "গোল পার্ক"],
  Panchanantala: ["পঞ্চাননতলা"],
  "College Street": ["কলেজ স্ট্রিট"],
  Gariahat: ["গড়িয়াহাট"],
  Shyambazar: ["শ্যামবাজার"],
  Ruby: ["রুবি"],
  Jadavpur: ["যাদবপুর"],
  "Jadavpur 8B": ["যাদবপুর ৮বি", "Jadavpur 8 B"],
  "New Town": ["নিউ টাউন", "নিউটাউন"],
  Garia: ["গড়িয়া"],
  Behala: ["বেহালা"],
  "Park Street": ["পার্ক স্ট্রিট"],
  Ultadanga: ["উল্টোডাঙা", "উল্টোডাঙ্গা"],
  "Kankurgachi More": ["কাঁকুড়গাছি", "Kankurgachhi More"],
  Tollygunge: ["টালিগঞ্জ"],
  "Science City": ["সায়েন্স সিটি"],
  Barasat: ["বারাসত"],
  Dhapa: ["ধাপা"],
  Dakshineswar: ["দক্ষিণেশ্বর"],
  Baguihati: ["বাগুইআটি"],
  Kestopur: ["কেষ্টপুর"],
  Joka: ["জোকা"],
  "Eco Park": ["ইকো পার্ক", "New Town Eco Park"],
  "Ballygunge Station": ["বালিগঞ্জ", "বালিগঞ্জ স্টেশন"],
  "City Center 1": ["City Centre 1", "সিটি সেন্টার ১"],
  Victoria: ["Victoria Memorial", "ভিক্টোরিয়া মেমোরিয়াল"],
  "New Market Dharmtala": ["New Market", "নিউ মার্কেট"],
  Dunlop: ["ডানলপ"],
  Hazra: ["হাজরা"],
  Santragachi: ["সাঁতরাগাছি", "সান্ট্রাগাছি"],
  Baruipur: ["বারুইপুর"],
  "Garia Station": ["গড়িয়া স্টেশন"],
  Kalighat: ["কালীঘাট"],
  "BBD Bag": ["বিবাদী বাগ", "Dalhousie Square"],
  Sodepur: ["সোদপুর"],
  "Maniktala More": ["মানিকতলা", "মানিকতলা মোড়"],
  "Girish Park": ["গিরিশ পার্ক"],
  Madhyamgram: ["মধ্যমগ্রাম"],
  "Chinar Park": ["চিনার পার্ক"],
  Kasba: ["কসবা"],
  Kudghat: ["কুদঘাট"],
  Baghajatin: ["বাঘাযতীন"],
  "Bally Halt": ["বালি হল্ট"],
  "Jadavpur 8B Stand": ["যাদবপুর ৮বি স্ট্যান্ড"],
  Birati: ["বিরাটি"],
  "Kolkata Railway Station": ["কলকাতা স্টেশন", "Chitpur Railway Station"],
  "New Garia": ["নিউ গড়িয়া"],
  Naktala: ["নাকতলা"],
  Taratala: ["তারাতলা"],
  Barrackpore: ["ব্যারাকপুর", "বারাকপুর"],
  "Dum Dum Park": ["দমদম পার্ক"],
  "College More": ["কলেজ মোড়"],
  "Airport Gate 1": ["এয়ারপোর্ট ১ নং গেট"],
  "Airport Gate 2": ["এয়ারপোর্ট ২ নং গেট"],
  "Airport Gate 3": ["এয়ারপোর্ট ৩ নং গেট"],
  "Dum Dum Station": ["দমদম স্টেশন", "দমদম"],
  Rashbehari: ["রাসবিহারী"],
  Beliaghata: ["বেলেঘাটা"],
};

export const digits = (s: string) =>
  s.normalize("NFC").replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6));
export function localAliases(name: string) {
  return Object.hasOwn(aliases, name) ? aliases[name] : [];
}

const spelling = (name: string) => name.toLowerCase().replace(/[\s-]+/g, "");
// Names that differ only by spacing can describe different towns. Bound each
// group by its diameter so a chain of nearby points cannot join distant areas.
export function catalogueStops(
  names: Record<string, string>,
  coordinates: Record<string, Point>,
) {
  const byName = new Map<string, string[]>(),
    result = new Map<string, Stop>();
  const ids = Object.keys(names).sort();
  // Each platform can be a landmark for several ambiguous names. Normalize
  // it once and remember the first spelling with curated aliases.
  const grid = new Map<string, { id: string; key: string }[]>();
  const preferred = new Map<string, string>();
  for (const id of ids) {
    const k = spelling(names[id]);
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k)!.push(id);
    if (!preferred.has(k) && localAliases(names[id]).length)
      preferred.set(k, names[id]);
    const [lat, lng] = coordinates[id];
    const cell = Math.floor(lat * 50) + "," + Math.floor(lng * 50);
    if (!grid.has(cell)) grid.set(cell, []);
    grid.get(cell)!.push({ id, key: k });
  }
  function landmark(id: string, used: Set<string>) {
    const [lat, lng] = coordinates[id];
    const own = spelling(names[id]);
    let label = "",
      best = 3000;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const cell =
          Math.floor(lat * 50) + i + "," + (Math.floor(lng * 50) + j);
        for (const { id: other, key } of grid.get(cell) ?? []) {
          if (key === own) continue;
          const name = preferred.get(key) ?? names[other];
          if (used.has(name)) continue;
          const d = metres(coordinates[id], coordinates[other]);
          if (d < best) {
            best = d;
            label = name;
          }
        }
      }
    used.add(label);
    return label ? "near " + label : lat.toFixed(4) + ", " + lng.toFixed(4);
  }
  for (const [, all] of byName) {
    const variants = [...new Set(all.map((id) => names[id]))];
    // Keep local terminal complexes searchable together. Nearby always
    // restricts boarding to the specific platforms actually within range.
    const areaLimit = variants.length > 1 ? 550 : 1500;
    const groups: string[][] = [];
    for (const id of all) {
      const area = groups.find((g) =>
        g.every((i) => metres(coordinates[i], coordinates[id]) <= areaLimit),
      );
      if (area) area.push(id);
      else groups.push([id]);
    }
    const used = new Set<string>();
    for (const group of groups) {
      const forms = [...new Set(group.map((id) => names[id]))];
      const base =
        forms.find((name) => localAliases(name).length) ??
        forms.find((name) => name.includes(" ")) ??
        forms[0];
      const name =
        groups.length === 1 ? base : base + " · " + landmark(group[0], used);
      const labels = [
        ...new Set(forms.flatMap((form) => [form, ...localAliases(form)])),
      ].filter((s) => s !== name);
      for (const id of group)
        result.set(id, { id, name, original: names[id], aliases: labels });
    }
  }
  return result;
}
