import { learningLanguages, type LearningLanguage } from '../domain/learning-languages.js';
import { escapeHtml } from './dom.js';

const flags = {
  cs: {
    viewBox: '0 0 60 40',
    shapes: '<path fill="#fff" d="M0 0h60v40H0z"/><path fill="#d7141a" d="M0 20h60v20H0z"/><path fill="#11457e" d="M0 0v40l30-20z"/>'
  },
  en: {
    viewBox: '0 0 60 30',
    shapes: '<path fill="#012169" d="M0 0h60v30H0z"/><path stroke="#fff" stroke-width="6" d="m0 0 60 30m0-30L0 30"/><path fill="#c8102e" d="m0 0 20 10h-4L0 2zm60 0L40 10H36L56 0zM0 30l20-10h4L4 30zm60 0L40 20h4l16 8z"/><path fill="#fff" d="M25 0h10v10h25v10H35v10H25V20H0V10h25z"/><path fill="#c8102e" d="M27 0h6v12h27v6H33v12h-6V18H0v-6h27z"/>'
  }
} satisfies Record<LearningLanguage, { viewBox: string; shapes: string }>;

export function renderLanguageButton(language: LearningLanguage): string {
  const flag = flags[language];
  return `<svg data-language="${language}" aria-hidden="true" width="20" height="14" viewBox="${flag.viewBox}" preserveAspectRatio="none" style="border-radius:2px;vertical-align:-2px">${flag.shapes}</svg> ${escapeHtml(learningLanguages[language].name)} <span aria-hidden="true">▾</span>`;
}
