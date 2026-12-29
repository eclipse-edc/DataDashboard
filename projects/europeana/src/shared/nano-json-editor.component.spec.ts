/// <reference path="../types/nanojson.d.ts" />
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSONEditor, JSONEditorConfig } from '@pardnchiu/nanojson';
import {
  NanoJsonEditorComponent,
  NANO_JSON_EDITOR_FACTORY,
} from './nano-json-editor.component';

function createFakeEditor(config: JSONEditorConfig): JSONEditor {
  const body = document.createElement('section');
  body.className = 'pd-json-editor';

  const addBtn = document.createElement('button');
  addBtn.textContent = '+';
  body.appendChild(addBtn);

  const fake: any = {
    body,
    json: JSON.stringify(config.json ?? []),
    import: vi.fn((next: any) => {
      fake.json = JSON.stringify(next);
    }),
    export: vi.fn(),
    reset: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
  };

  config.when?.rendered?.();
  return fake as JSONEditor;
}

describe('NanoJsonEditorComponent', () => {
  let fixture: ComponentFixture<NanoJsonEditorComponent>;
  let component: NanoJsonEditorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NanoJsonEditorComponent],
      providers: [
        { provide: NANO_JSON_EDITOR_FACTORY, useValue: createFakeEditor },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NanoJsonEditorComponent);
    component = fixture.componentInstance;
  });

  it('should mount the NanoJSON editor inside the host container', () => {
    component.data = [{ '@type': 'Distribution', '@id': 'xml' }];
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement.querySelector('.nanojson-container');
    expect(host.children.length).toBe(1);
    expect(host.firstElementChild?.classList.contains('pd-json-editor')).toBe(true);
  });

  it('should set type="button" on all rendered buttons to prevent parent form submission', () => {
    component.data = [{ '@type': 'Distribution', '@id': 'xml' }];
    fixture.detectChanges();

    const buttons: NodeListOf<HTMLButtonElement> =
      fixture.nativeElement.querySelectorAll('button');
    expect(buttons.length).toBeGreaterThan(0);
    buttons.forEach((btn) => {
      expect(btn.getAttribute('type')).toBe('button');
    });
  });

  it('should update editor data when @Input() data changes externally', () => {
    component.data = [];
    fixture.detectChanges();

    const updated = [{ '@type': 'Distribution', '@id': 'turtle' }];
    component.data = updated;
    component.ngOnChanges({
      data: new SimpleChange([], updated, false),
    });

    expect(component.getLatestValue()).toEqual(updated);
  });

  it('should blur active element inside host and return latest JSON on getLatestValue()', () => {
    component.data = [{ '@id': 'initial' }];
    fixture.detectChanges();

    const input = document.createElement('input');
    fixture.nativeElement.querySelector('.nanojson-container').appendChild(input);
    input.focus();
    const blurSpy = vi.spyOn(input, 'blur');

    const result = component.getLatestValue();

    expect(blurSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual([{ '@id': 'initial' }]);
  });
});
