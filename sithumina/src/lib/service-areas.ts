export interface AreaGroup {
  id: string;
  en: { title: string; text: string };
  si: { title: string; text: string };
  places: { en: string; si: string }[];
}

const place = (en: string, si: string) => ({ en, si });

/** Towns shown on the About page and given to search engines (see lib/seo.ts). */
export const AREA_GROUPS: AreaGroup[] = [
  {
    id: "gampaha",
    en: { title: "Kadawatha and Gampaha transport", text: "Lorries for house moving, shop goods and parcels, day or night." },
    si: { title: "කඩවත සහ ගම්පහ ට්‍රාන්ස්පෝර්ට්", text: "ගෙවල් මාරු කිරීම්, කඩ බඩු සහ පාර්සල් සඳහා දිවා රෑ ලොරි." },
    places: [
      place("Kadawatha", "කඩවත"), place("Kiribathgoda", "කිරිබත්ගොඩ"), place("Kelaniya", "කැලණිය"), place("Peliyagoda", "පෑලියගොඩ"),
      place("Wattala", "වත්තල"), place("Ragama", "රාගම"), place("Ja-Ela", "ජා-ඇල"), place("Gampaha", "ගම්පහ"), place("Negombo", "මීගමුව"),
    ],
  },
  {
    id: "colombo",
    en: { title: "Colombo transport", text: "Home and office moving, and deliveries across the city and suburbs." },
    si: { title: "කොළඹ ට්‍රාන්ස්පෝර්ට්", text: "නගරය සහ අවට ගෙවල්, කාර්යාල මාරු කිරීම් සහ බඩු ප්‍රවාහනය." },
    places: [
      place("Colombo", "කොළඹ"), place("Nugegoda", "නුගේගොඩ"), place("Maharagama", "මහරගම"), place("Dehiwala", "දෙහිවල"), place("Moratuwa", "මොරටුව"),
      place("Battaramulla", "බත්තරමුල්ල"), place("Malabe", "මාලබේ"), place("Kottawa", "කොට්ටාව"), place("Kaduwela", "කඩුවෙල"),
    ],
  },
  {
    id: "economic-centres",
    en: { title: "Economic centre transport", text: "Vegetables, fruit and wholesale goods, to and from the markets." },
    si: { title: "ආර්ථික මධ්‍යස්ථාන ට්‍රාන්ස්පෝර්ට්", text: "එළවළු, පලතුරු සහ තොග බඩු ආර්ථික මධ්‍යස්ථාන වෙත සහ එතැනින්." },
    places: [
      place("Dambulla", "දඹුල්ල"), place("Thambuttegama", "තඹුත්තේගම"), place("Keppetipola", "කැප්පෙටිපොළ"), place("Meegoda", "මීගොඩ"),
      place("Narahenpita", "නාරාහේන්පිට"), place("Welisara", "වැලිසර"), place("Veyangoda", "වේයන්ගොඩ"), place("Embilipitiya", "ඇඹිලිපිටිය"),
    ],
  },
  {
    id: "island-wide",
    en: { title: "Island-wide transport", text: "Long trips to every district, with return loads for less." },
    si: { title: "දිවයින පුරා ට්‍රාන්ස්පෝර්ට්", text: "සෑම දිස්ත්‍රික්කයකටම දුර ගමන්, ආපසු එන ලොරි අඩු ගාස්තුවට." },
    places: [
      place("Kandy", "මහනුවර"), place("Kurunegala", "කුරුණෑගල"), place("Galle", "ගාල්ල"), place("Matara", "මාතර"), place("Anuradhapura", "අනුරාධපුරය"),
      place("Jaffna", "යාපනය"), place("Trincomalee", "ත්‍රිකුණාමලය"), place("Ratnapura", "රත්නපුරය"), place("Badulla", "බදුල්ල"),
    ],
  },
];
