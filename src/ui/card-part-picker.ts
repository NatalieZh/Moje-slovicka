import { copy } from '../locales/index.js';
import { element } from './dom.js';

const czechParts = [
  'podstatné jméno', 'přídavné jméno', 'sloveso', 'příslovce',
  'zájmeno', 'číslovka', 'předložka', 'spojka', 'částice', 'citoslovce'
];

export class CardPartPicker {
  private readonly root = element('cardPartPicker');
  private readonly trigger = element<HTMLButtonElement>('ePart');
  private readonly label = element('cardPartValue');
  private readonly menu = element('cardPartOptions');
  private options: HTMLButtonElement[] = [];
  value = '';

  constructor() {
    this.trigger.addEventListener('click', () => this.menu.hidden ? this.open() : this.close(true));
    this.trigger.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      this.open();
    });
    this.menu.addEventListener('keydown', event => this.handleOptionKey(event));
    this.root.addEventListener('focusout', event => {
      if (!this.root.contains(event.relatedTarget as Node | null)) this.close();
    });
    document.addEventListener('pointerdown', event => {
      if (!this.root.contains(event.target as Node)) this.close();
    });
  }

  reset(value: string): void {
    this.close();
    this.setValue(value);
  }

  private setValue(value: string): void {
    this.value = value;
    const choices: { value: string; label: string; lang?: string }[] = [
      { value: '', label: copy.partNotSpecified },
      ...czechParts.map(part => ({ value: part, label: part, lang: 'cs' })),
      { value: 'výraz', label: copy.partExpression }
    ];
    if (!choices.some(choice => choice.value === value)) choices.push({ value, label: value });
    this.options = choices.map(choice => {
      const selected = choice.value === value;
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(selected));
      const label = document.createElement('span');
      label.textContent = choice.label;
      if (choice.lang) label.lang = choice.lang;
      button.append(label);
      if (selected) {
        this.label.textContent = choice.label;
        this.label.lang = choice.lang ?? '';
        const check = document.createElement('span');
        check.className = 'card-part-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = '✓';
        button.append(check);
      }
      button.addEventListener('click', () => {
        this.close(true);
        this.setValue(choice.value);
      });
      return button;
    });
    this.menu.replaceChildren(...this.options);
  }

  private open(): void {
    const { top, bottom } = this.trigger.getBoundingClientRect();
    const below = window.innerHeight - bottom;
    const above = top;
    const opensAbove = below < 300 && above > below;
    this.menu.classList.toggle('opens-above', opensAbove);
    this.menu.style.setProperty('--card-part-space', `${Math.max(0, (opensAbove ? above : below) - 14)}px`);
    this.menu.hidden = false;
    this.trigger.setAttribute('aria-expanded', 'true');
    this.options.find(option => option.getAttribute('aria-selected') === 'true')?.focus();
  }

  close(returnFocus = false): void {
    if (this.menu.hidden) return;
    if (returnFocus) this.trigger.focus({ preventScroll: true });
    this.menu.hidden = true;
    this.trigger.setAttribute('aria-expanded', 'false');
  }

  private handleOptionKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      this.close(true);
      return;
    }
    const index = this.options.indexOf(event.target as HTMLButtonElement);
    const last = this.options.length - 1;
    const next = {
      ArrowDown: Math.min(last, index + 1),
      ArrowUp: Math.max(0, index - 1),
      Home: 0,
      End: last
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.options[next].focus();
  }
}
