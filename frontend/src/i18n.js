import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import Backend from "i18next-http-backend";
i18n
  .use(Backend)
  .use(initReactI18next)
  .init({
    debug: false,
    lng: "en",
    fallbackLng: "en",
    supportedLngs: [
      "en",
      "zh",
      "es",
      "ar",
      "pt",
      "id",
      "fr",
      "ja",
      "ru",
      "de",
      "hi",
      "it",
      "tr",
      "ko",
      "vi",
    ],
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
