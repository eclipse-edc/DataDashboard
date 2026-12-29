/// <reference path="../types/nanojson.d.ts" />
import {
  Component,
  InjectionToken,
  PLATFORM_ID,
  ViewEncapsulation,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { JSONEditor, JSONEditorConfig } from '@pardnchiu/nanojson';

export type NanoJsonEditorFactory = (config: JSONEditorConfig) => JSONEditor;

export const NANO_JSON_EDITOR_FACTORY = new InjectionToken<NanoJsonEditorFactory>(
  'NANO_JSON_EDITOR_FACTORY',
  {
    providedIn: 'root',
    factory: () => (config: JSONEditorConfig) => new JSONEditor(config),
  },
);

@Component({
  selector: 'app-nano-json-editor',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  template: `<div #host class="nanojson-container w-full" (click)="onHostClick()"></div>`,
  styles: [`
    app-nano-json-editor .nanojson-container,
    app-nano-json-editor .pd-json-editor,
    app-nano-json-editor section.pd-json-editor {
      position: relative !important;
      top: auto !important;
      left: auto !important;
      right: auto !important;
      bottom: auto !important;
      inset: auto !important;
      width: 100% !important;
      max-width: 100% !important;
      height: auto !important;
      min-height: 120px;
      z-index: 1 !important;
    }

    app-nano-json-editor .nanojson-item-summary {
      display: inline-flex !important;
      visibility: visible !important;
      opacity: 1 !important;
      align-items: center;
      margin-left: 0.5rem;
      padding: 0.125rem 0.5rem;
      font-size: 0.75rem;
      line-height: 1rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      border-radius: 0.25rem;
      background-color: var(--color-neutral, #1f2937);
      color: var(--color-neutral-content, #ffffff);
      pointer-events: none;
      user-select: none;
      white-space: nowrap;
      align-self: center;
    }
  `],
})
export class NanoJsonEditorComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly createEditor = inject(NANO_JSON_EDITOR_FACTORY);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly hostRef = viewChild.required<ElementRef<HTMLDivElement>>('host');

  readonly data = input<any>([]);
  readonly title = input<string>('');
  readonly summarizeItem = input<((item: any, index: number) => string) | undefined>(undefined);
  readonly dataChange = output<any>();

  private readonly editor = signal<JSONEditor | undefined>(undefined);
  private lastSyncedJson = '';
  private isImporting = false;

  readonly itemSummaries = computed<string[]>(() => {
    const formatter = this.summarizeItem();
    const current = this.data();
    if (!formatter || !Array.isArray(current)) return [];
    return current.map((item, idx) =>
      item && typeof item === 'object' ? formatter(item, idx) : '',
    );
  });

  constructor() {
    afterNextRender(() => {
      if (!this.isBrowser) return;

      const host = this.hostRef().nativeElement;
      const initialJson = JSON.stringify(untracked(this.data) ?? []) ?? '[]';
      this.lastSyncedJson = initialJson;

      const instance = this.createEditor({
        json: JSON.parse(initialJson),
        title: untracked(this.title),
        button: { import: false, export: false, reset: false },
        when: {
          rendered: () => this.attachAndNormalize(host, instance),
          updated: () => {
            this.attachAndNormalize(host, instance);

            if (this.isImporting) {
              this.isImporting = false;
              return;
            }

            const next = this.readEditorValue(instance);
            const serialized = JSON.stringify(next);
            if (serialized !== this.lastSyncedJson) {
              this.lastSyncedJson = serialized;
              this.dataChange.emit(next);
            }
          },
        },
      });

      this.attachAndNormalize(host, instance);
      this.editor.set(instance);
    });

    effect(() => {
      const incoming = this.data();
      const instance = this.editor();
      if (!instance) return;

      const nextJson = JSON.stringify(incoming ?? []) ?? '[]';
      if (nextJson === this.lastSyncedJson) {
        this.renderBadges(this.hostRef().nativeElement);
        return;
      }

      this.lastSyncedJson = nextJson;
      this.isImporting = true;
      instance.import(JSON.parse(nextJson));

      // Re-attach badges after NanoJSON's 300ms import transition replaces the DOM nodes
      setTimeout(() => {
        this.isImporting = false;
        this.attachAndNormalize(this.hostRef().nativeElement, instance);
      }, 360);
    });
  }

  onHostClick(): void {
    const host = this.hostRef().nativeElement;
    // Re-attach badges both immediately and after NanoJSON's expand/collapse transition
    setTimeout(() => this.renderBadges(host), 50);
    setTimeout(() => this.renderBadges(host), 360);
  }

  getLatestValue(): any {
    const host = this.hostRef().nativeElement;
    const active = document.activeElement as HTMLElement | null;

    if (active && host.contains(active)) {
      active.blur();
    }

    return this.readEditorValue(this.editor());
  }

  private attachAndNormalize(host: HTMLElement, instance: JSONEditor): void {
    if (instance.body && !host.contains(instance.body)) {
      host.replaceChildren(instance.body);
    }
    host.querySelectorAll('button').forEach((btn) => {
      if (btn.getAttribute('type') !== 'button') {
        btn.setAttribute('type', 'button');
      }
    });
    this.renderBadges(host);
  }

  private renderBadges(host: HTMLElement): void {
    host.querySelectorAll('.nanojson-item-summary').forEach((el) => el.remove());

    const summaries = untracked(this.itemSummaries);
    if (summaries.length === 0) return;

    const topGroups = host.querySelectorAll(
      '.pd-json-editor > section > .pd-json-editor-child > .pair-wrapper > .input-group',
    );

    topGroups.forEach((group, index) => {
      const label = summaries[index] ?? '';
      if (!label) return;

      const badge = document.createElement('span');
      badge.className = 'nanojson-item-summary';
      badge.textContent = label;

      const trailingBtn = group.querySelector(':scope > button:last-of-type');
      if (trailingBtn) {
        group.insertBefore(badge, trailingBtn);
      } else {
        group.appendChild(badge);
      }
    });
  }

  private readEditorValue(instance?: JSONEditor): any {
    const raw = instance?.json;
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw);
      } catch {
        return untracked(this.data) ?? [];
      }
    }
    return raw ?? untracked(this.data) ?? [];
  }
}
