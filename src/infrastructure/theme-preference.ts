export interface ThemePreference { isDark(): boolean; save(dark: boolean): void }
export class LocalThemePreference implements ThemePreference {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}
  isDark(): boolean { return this.storage.getItem('slovicka-theme') === 'dark'; }
  save(dark: boolean): void { this.storage.setItem('slovicka-theme', dark ? 'dark' : 'light'); }
}
