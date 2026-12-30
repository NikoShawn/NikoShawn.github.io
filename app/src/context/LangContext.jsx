import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const LangContext = createContext({
  lang: 'zh',
  setLang: () => {},
  toggleLang: () => {},
});

export function LangProvider({ children }) {
  const [lang, setLang] = useState('zh');

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'zh' ? 'en' : 'zh'));
  }, []);

  return (
    <LangContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
