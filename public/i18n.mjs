import english from "./locales/en.mjs";

export const languages = {
  en: ["English", "en-IN"],
  as: ["অসমীয়া", "as-IN"],
  bn: ["বাংলা", "bn-IN"],
  brx: ["बर’", "brx-IN"],
  doi: ["डोगरी", "doi-IN"],
  gu: ["ગુજરાતી", "gu-IN"],
  hi: ["हिन्दी", "hi-IN"],
  kn: ["ಕನ್ನಡ", "kn-IN"],
  ks: ["کٲشُر", "ks-Arab-IN", "rtl"],
  kok: ["कोंकणी", "kok-IN"],
  mai: ["मैथिली", "mai-IN"],
  ml: ["മലയാളം", "ml-IN"],
  mni: ["ꯃꯤꯇꯩ ꯂꯣꯟ", "mni-Mtei-IN"],
  mr: ["मराठी", "mr-IN"],
  ne: ["नेपाली", "ne-IN"],
  or: ["ଓଡ଼ିଆ", "or-IN"],
  pa: ["ਪੰਜਾਬੀ", "pa-IN"],
  sa: ["संस्कृतम्", "sa-IN"],
  sat: ["ᱥᱟᱱᱛᱟᱲᱤ", "sat-Olck-IN"],
  sd: ["سنڌي", "sd-Arab-IN", "rtl"],
  ta: ["தமிழ்", "ta-IN"],
  te: ["తెలుగు", "te-IN"],
  ur: ["اردو", "ur-IN", "rtl"],
};

let current = "en";
let messages = english;
let requested;

export const currentLanguage = () => current;

export function t(key, values = {}) {
  return (messages[key] ?? english[key]).replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ""));
}

export async function useLanguage(code) {
  if (!Object.hasOwn(languages, code)) return false;
  requested = code;
  const next = code === "en" ? english : (await import(`./locales/${code}.mjs`)).default;
  if (requested !== code) return false;
  messages = next;
  current = code;
  return true;
}
