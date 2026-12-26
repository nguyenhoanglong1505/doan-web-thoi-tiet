export function resolveTheme(mode, hour) {
  if (mode === 'auto') return hour >= 18 || hour < 5 ? 'dark' : 'light'
  return mode === 'dark' ? 'dark' : 'light'
}

export function greeting(hour, language) {
  const period = hour >= 18 || hour < 5 ? 3 : hour >= 13 ? 2 : hour >= 11 ? 1 : 0
  return language === 'en'
    ? ['Good morning', 'Good afternoon', 'Good afternoon', 'Good evening'][period]
    : ['Chào buổi sáng', 'Chào buổi trưa', 'Chào buổi chiều', 'Chào buổi tối'][period]
}
